-- LUKI Furniture: add Interior Custom category
-- Apply to the Supabase project connected to this repository.
-- Safe to rerun: the slug is unique and the row is upserted.

insert into public.categories (
  name,
  slug,
  description,
  sort_order,
  is_active
)
values (
  'Interior Custom',
  'interior-custom',
  'Layanan interior custom untuk berbagai kebutuhan ruang.',
  6,
  true
)
on conflict (slug) do update
set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_active = true;
