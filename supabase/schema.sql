-- Luki Furniture catalog database
-- Run this file in Supabase Dashboard > SQL Editor.
-- Public visitors can read active catalog data. Writes remain dashboard/admin-only.

create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  short_description text,
  description text,
  price numeric(14,2),
  discount_price numeric(14,2),
  material text,
  dimensions text,
  color text,
  stock integer not null default 0 check (stock >= 0),
  cover_image text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_price_nonnegative check (price is null or price >= 0),
  constraint products_discount_nonnegative check (discount_price is null or discount_price >= 0)
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

create index if not exists products_category_id_idx on public.products(category_id);
create index if not exists products_active_featured_idx on public.products(is_active, is_featured);
create index if not exists products_created_at_idx on public.products(created_at desc);
create index if not exists product_images_product_sort_idx on public.product_images(product_id, sort_order);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.site_settings enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.product_images, public.site_settings to anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.categories, public.products, public.product_images, public.site_settings from public, anon, authenticated;

drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories"
on public.categories for select
to anon, authenticated
using (is_active = true);

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products"
on public.products for select
to anon, authenticated
using (is_active = true);

drop policy if exists "Public can read images of active products" on public.product_images;
create policy "Public can read images of active products"
on public.product_images for select
to anon, authenticated
using (
  exists (
    select 1 from public.products p
    where p.id = product_images.product_id and p.is_active = true
  )
);

drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings"
on public.site_settings for select
to anon, authenticated
using (true);

-- Public image bucket. RLS allows public image reads only; no write policies are defined.
-- Restrict uploads to common image formats and 8 MB per file.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set
  public = true,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif'];

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'product-images');

-- Starter categories (safe to run repeatedly).
insert into public.categories (name, slug, sort_order) values
  ('Living Room', 'living-room', 1),
  ('Bedroom', 'bedroom', 2),
  ('Dining Room', 'dining-room', 3),
  ('Workspace', 'workspace', 4),
  ('Storage', 'storage', 5)
on conflict (slug) do nothing;

-- Optional store settings. Replace values when store details are ready.
insert into public.site_settings (key, value) values
  ('store_name', 'Luki Furniture'),
  ('whatsapp_number', ''),
  ('instagram_url', '')
on conflict (key) do nothing;


-- Admin dashboard access. Only the verified owner email below is allowlisted.
-- The browser uses the publishable key; all write access is enforced by RLS.
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint admin_users_email_normalized check (
    email = lower(btrim(email)) and position('@' in email) > 1
  )
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from public, anon, authenticated;
grant select on table public.admin_users to authenticated;

drop policy if exists "Admins can read their own allowlist entry" on public.admin_users;
create policy "Admins can read their own allowlist entry"
on public.admin_users for select to authenticated
using (email = lower(((select auth.jwt()) ->> 'email')));

insert into public.admin_users (email)
values ('ccsaripudin23@gmail.com')
on conflict (email) do nothing;

-- Public catalogue reads use the anon role; authenticated reads are admin-only.
alter policy "Public can read active categories" on public.categories to anon;
alter policy "Public can read active products" on public.products to anon;
alter policy "Public can read images of active products" on public.product_images to anon;

grant select on public.categories to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_images to authenticated;

drop policy if exists "Admins can read all categories" on public.categories;
create policy "Admins can read all categories"
on public.categories for select to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can read all products" on public.products;
create policy "Admins can read all products"
on public.products for select to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products"
on public.products for insert to authenticated
with check (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products"
on public.products for update to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
))
with check (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products"
on public.products for delete to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can read all product images" on public.product_images;
create policy "Admins can read all product images"
on public.product_images for select to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can insert product images" on public.product_images;
create policy "Admins can insert product images"
on public.product_images for insert to authenticated
with check (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can update product images" on public.product_images;
create policy "Admins can update product images"
on public.product_images for update to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
))
with check (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

drop policy if exists "Admins can delete product images" on public.product_images;
create policy "Admins can delete product images"
on public.product_images for delete to authenticated
using (exists (
  select 1 from public.admin_users a
  where a.email = lower(((select auth.jwt()) ->> 'email'))
));

-- Storage grants to authenticated are still guarded by the policies below.
grant select, insert, update, delete on storage.objects to authenticated;

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users a
    where a.email = lower(((select auth.jwt()) ->> 'email'))
  )
);

drop policy if exists "Admins can update product images in storage" on storage.objects;
create policy "Admins can update product images in storage"
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users a
    where a.email = lower(((select auth.jwt()) ->> 'email'))
  )
)
with check (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users a
    where a.email = lower(((select auth.jwt()) ->> 'email'))
  )
);

drop policy if exists "Admins can delete product images in storage" on storage.objects;
create policy "Admins can delete product images in storage"
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and exists (
    select 1 from public.admin_users a
    where a.email = lower(((select auth.jwt()) ->> 'email'))
  )
);
