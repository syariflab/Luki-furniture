(() => {
'use strict';
const SUPABASE_URL='https://qargnijwavdqcspwqmlu.supabase.co';
const SUPABASE_KEY='sb_publishable_YGPdNyRX8n7ryQhh5a6EAQ_aWc-Ggeg';
const $=id=>document.getElementById(id);
const preview=new URLSearchParams(location.search).get('preview')==='1';
let db=null,session=null;
function message(text,type=''){const el=$('loginMessage');el.textContent=text;el.className='form-message'+(type?' '+type:'')}
function showLogin(){ $('adminApp').hidden=true;$('previewBanner').hidden=true;$('loginScreen').hidden=false; }
function showApp(user){$('loginScreen').hidden=true;$('previewBanner').hidden= !preview;$('adminApp').hidden=false;$('userEmail').textContent=user?.email||'Admin';$('userAvatar').textContent=(user?.email||'L').slice(0,1).toUpperCase();}
function setView(name){
 const dashboard=name==='dashboard';
 $('dashboardView').classList.toggle('active',dashboard);
 $('productsView').classList.toggle('active',!dashboard);
 $('topbarTitle').textContent=dashboard?'Dashboard':'Produk';
 document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===name));
 $('sidebar').classList.remove('open');$('mobileOverlay').classList.remove('open');
}
async function requestLogin(event){
 event.preventDefault();
 const email=$('loginEmail').value.trim().toLowerCase();
 if(!email)return;
 const button=$('loginButton');button.disabled=true;button.textContent='Mengirim tautan...';message('Mengirim tautan masuk ke email Anda.');
 try{
  const {error}=await db.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname,shouldCreateUser:true}});
  if(error)throw error;
  message('Tautan masuk telah diminta. Periksa kotak masuk dan folder spam email Anda.','success');
 }catch(error){message(error.message||'Tautan masuk gagal dikirim. Coba lagi.','error')}
 finally{button.disabled=false;button.innerHTML='<span class="material-symbols-outlined">mail</span>Kirim tautan masuk'}
}
async function authorize(user){
 session=user;
 const {data,error}=await db.from('admin_users').select('user_id').eq('user_id',user.id).maybeSingle();
 if(error){
  showLogin();
  message('Autentikasi berhasil, tetapi daftar izin admin belum siap. Panel belum dapat dibuka.','error');
  console.error('Admin allowlist check:',error);
  return;
 }
 if(!data){
  showLogin();
  message('Akun ini belum diberi izin pengelola. Hubungi pemilik LUKI Furniture.','error');
  return;
 }
 showApp(user);await loadOverview();
}
async function loadOverview(){
 const [all,active,categories,images,recent]=await Promise.all([
  db.from('products').select('id',{count:'exact',head:true}),
  db.from('products').select('id',{count:'exact',head:true}).eq('is_active',true),
  db.from('categories').select('id',{count:'exact',head:true}),
  db.from('product_images').select('id',{count:'exact',head:true}),
  db.from('products').select('id,name,is_active,cover_image,categories(name)').order('created_at',{ascending:false}).limit(5)
 ]);
 const errors=[all,active,categories,images,recent].filter(x=>x.error);
 if(errors.length){console.error('Dashboard data:',errors);return}
 $('statProducts').textContent=all.count??0;
 $('statActive').textContent=active.count??0;
 $('statCategories').textContent=categories.count??0;
 $('statImages').textContent=images.count??0;
 const body=$('recentProducts');body.replaceChildren();
 if(!recent.data?.length){const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=3;cell.innerHTML='<div class="empty-state"><strong>Belum ada produk.</strong>Produk yang ditambahkan akan muncul di sini.</div>';row.append(cell);body.append(row);return}
 recent.data.forEach(product=>{
  const row=document.createElement('tr'),nameCell=document.createElement('td'),categoryCell=document.createElement('td'),statusCell=document.createElement('td'),productCell=document.createElement('div'),thumb=document.createElement('div'),copy=document.createElement('div'),name=document.createElement('div'),category=document.createElement('div'),status=document.createElement('span');
  productCell.className='product-cell';thumb.className='product-thumb';thumb.textContent='—';
  if(product.cover_image&&/^https:\/\//i.test(product.cover_image)){const img=document.createElement('img');img.src=product.cover_image;img.alt='';img.loading='lazy';img.addEventListener('error',()=>{img.remove();thumb.textContent='—'},{once:true});thumb.replaceChildren(img)}
  name.className='product-name';name.textContent=product.name||'Produk tanpa nama';
  category.className='product-category';category.textContent=product.categories?.name||'Tanpa kategori';
  copy.append(name,category);productCell.append(thumb,copy);nameCell.append(productCell);
  categoryCell.textContent=product.categories?.name||'—';
  status.className='status'+(product.is_active?'':' off');status.textContent=product.is_active?'Aktif':'Disembunyikan';statusCell.append(status);
  row.append(nameCell,categoryCell,statusCell);body.append(row);
 });
}
function previewMode(){
 showApp({email:'Pratinjau dashboard'});
 $('statProducts').textContent='4';$('statActive').textContent='4';$('statCategories').textContent='6';$('statImages').textContent='4';
 $('recentProducts').innerHTML='<tr><td><div class="product-cell"><div class="product-thumb">—</div><div><div class="product-name">Olive Matte Handleless Kitchen Set</div><div class="product-category">Kitchen Set</div></div></div></td><td>Kitchen Set</td><td><span class="status">Aktif</span></td></tr><tr><td><div class="product-cell"><div class="product-thumb">—</div><div><div class="product-name">Kitchen Set Modern Abu-Abu</div><div class="product-category">Kitchen Set</div></div></div></td><td>Kitchen Set</td><td><span class="status">Aktif</span></td></tr>';
 $('addProductButton').disabled=true;
}
async function init(){
 if(!window.supabase){message('Library Supabase gagal dimuat. Periksa koneksi internet.','error');return}
 db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 if(preview){previewMode();return}
 $('loginForm').addEventListener('submit',requestLogin);
 document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.view)));
 $('menuButton').addEventListener('click',()=>{$('sidebar').classList.add('open');$('mobileOverlay').classList.add('open')});
 $('mobileOverlay').addEventListener('click',()=>{$('sidebar').classList.remove('open');$('mobileOverlay').classList.remove('open')});
 $('logoutButton').addEventListener('click',async()=>{await db.auth.signOut();session=null;showLogin();message('Anda telah keluar.','success')});
 const {data:{session:currentSession}}=await db.auth.getSession();
 if(currentSession?.user)await authorize(currentSession.user);
 db.auth.onAuthStateChange((event,nextSession)=>{
  if(event==='SIGNED_IN'&&nextSession?.user)authorize(nextSession.user);
  if(event==='SIGNED_OUT'){session=null;showLogin()}
 });
}
document.addEventListener('DOMContentLoaded',init);
})();