(() => {
'use strict';
const SUPABASE_URL='https://qargnijwavdqcspwqmlu.supabase.co';
const SUPABASE_KEY='sb_publishable_YGPdNyRX8n7ryQhh5a6EAQ_aWc-Ggeg';

const MAX_PHOTOS=3,MAX_FILE_SIZE=8*1024*1024;
const ALLOWED_TYPES=['image/jpeg','image/png','image/webp','image/avif'];
const $=id=>document.getElementById(id);
const preview=new URLSearchParams(location.search).get('preview')==='1';
let db=null,session=null,products=[],categories=[],editingId=null,existingImages=[],previewUrls=[];
function message(text,type=''){const el=$('loginMessage');el.textContent=text;el.className='form-message'+(type?' '+type:'')}
function formMessage(text,type=''){const el=$('productFormMessage');el.textContent=text;el.className='form-message'+(type?' '+type:'')}
function showLogin(){$('adminApp').hidden=true;$('previewBanner').hidden=true;$('loginScreen').hidden=false}
function showApp(user){$('loginScreen').hidden=true;$('previewBanner').hidden=!preview;$('adminApp').hidden=false;$('userEmail').textContent=user?.email||'Admin';$('userAvatar').textContent=(user?.email||'L').slice(0,1).toUpperCase()}
function setView(name){const dashboard=name==='dashboard';$('dashboardView').classList.toggle('active',dashboard);$('productsView').classList.toggle('active',!dashboard);$('topbarTitle').textContent=dashboard?'Dashboard':'Produk';document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===name));$('sidebar').classList.remove('open');$('mobileOverlay').classList.remove('open')}
function setProductMessage(text,type=''){formMessage(text,type)}
async function requestLogin(event){
 event.preventDefault();
 const email=$('loginEmail').value.trim().toLowerCase();
 const password=$('loginPassword').value;
 if(!email||!password){message('Email dan password wajib diisi.','error');return}
 const button=$('loginButton');button.disabled=true;button.textContent='Memeriksa akun...';message('Memverifikasi akun melalui Supabase.');
 try{
  const {error}=await db.auth.signInWithPassword({email,password});
  if(error)throw error;
 }catch(error){
  const code=error?.code||error?.name||'';
  const msg=code==='invalid_credentials'?'Email atau password tidak sesuai.':
   code==='email_not_confirmed'?'Email akun belum dikonfirmasi. Minta konfirmasi akun melalui Supabase terlebih dahulu.':
   code==='too_many_requests'?'Terlalu banyak percobaan. Tunggu beberapa menit sebelum mencoba lagi.':
   /fetch|network/i.test(error?.message||'')?'Koneksi ke Supabase gagal. Periksa internet lalu coba lagi.':
   'Login gagal: '+(error?.message||'periksa email dan password.');
  message(msg,'error');console.error('Admin sign-in:',error)
 }
 finally{button.disabled=false;button.innerHTML='<span class="material-symbols-outlined">lock_open</span>Masuk ke panel'}
}
async function authorize(user){
 session=user;const {data,error}=await db.from('admin_users').select('email').eq('email',(user.email||'').toLowerCase()).maybeSingle();
 if(error){showLogin();message('Autentikasi berhasil, tetapi daftar izin admin belum siap. Panel belum dapat dibuka.','error');console.error('Admin allowlist check:',error);return}
 if(!data){showLogin();message('Akun ini belum diberi izin pengelola. Hubungi pemilik LUKI Furniture.','error');return}
 showApp(user);await loadData();
}
function safeImageUrl(value){if(!value)return '';try{const url=new URL(value,location.href);return url.protocol==='https:'?url.href:''}catch{return ''}}
function storagePath(url){
 try{const parsed=new URL(url);if(parsed.origin!==new URL(SUPABASE_URL).origin)return null;const prefix='/storage/v1/object/public/product-images/';if(!parsed.pathname.startsWith(prefix))return null;return decodeURIComponent(parsed.pathname.slice(prefix.length))}catch{return null}
}
function makeCell(text){const el=document.createElement('td');el.textContent=text||'—';return el}
function makeStatus(active){const el=document.createElement('span');el.className='status'+(active?'':' off');el.textContent=active?'Aktif':'Disembunyikan';return el}
function renderRecent(){
 const body=$('recentProducts');body.replaceChildren();const rows=products.slice(0,5);
 if(!rows.length){const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=3;cell.innerHTML='<div class="empty-state"><strong>Belum ada produk.</strong>Produk yang ditambahkan akan muncul di sini.</div>';row.append(cell);body.append(row);return}
 rows.forEach(p=>{const row=document.createElement('tr'),nameCell=document.createElement('td'),categoryCell=makeCell(p.categories?.name),statusCell=document.createElement('td'),wrap=document.createElement('div'),thumb=document.createElement('div'),copy=document.createElement('div'),name=document.createElement('div'),category=document.createElement('div');wrap.className='product-cell';thumb.className='product-thumb';thumb.textContent='—';const url=safeImageUrl(p.cover_image);if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>{img.remove();thumb.textContent='—'};thumb.replaceChildren(img)}name.className='product-name';name.textContent=p.name;category.className='product-category';category.textContent=p.categories?.name||'Tanpa kategori';copy.append(name,category);wrap.append(thumb,copy);nameCell.append(wrap);statusCell.append(makeStatus(p.is_active));row.append(nameCell,categoryCell,statusCell);body.append(row)})
}
function renderProducts(){
 const body=$('productRows');if(!body)return;body.replaceChildren();
 const q=$('productSearch').value.trim().toLocaleLowerCase('id'),status=$('productStatusFilter').value;
 const rows=products.filter(p=>{const hay=[p.name,p.categories?.name,p.material,p.dimensions].filter(Boolean).join(' ').toLocaleLowerCase('id');return (!q||hay.includes(q))&&(status==='all'||(status==='active'?p.is_active:!p.is_active))});
 if(!rows.length){const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=5;const empty=document.createElement('div');empty.className='empty-state';const strong=document.createElement('strong');strong.textContent=products.length?'Produk tidak ditemukan.':'Belum ada produk.';empty.append(strong,document.createTextNode(products.length?'Ubah kata kunci atau filter status.':'Tambahkan produk pertama untuk mulai mengisi katalog.'));cell.append(empty);row.append(cell);body.append(row)}
 rows.forEach(p=>{
  const row=document.createElement('tr'),productCell=document.createElement('td'),wrap=document.createElement('div'),thumb=document.createElement('div'),copy=document.createElement('div'),name=document.createElement('div'),desc=document.createElement('div'),categoryCell=makeCell(p.categories?.name||'Tanpa kategori'),statusCell=document.createElement('td'),featuredCell=document.createElement('td'),actions=document.createElement('td'),actionWrap=document.createElement('div');
  wrap.className='product-cell';thumb.className='product-thumb';thumb.textContent='—';const image=safeImageUrl(p.cover_image);if(image){const img=document.createElement('img');img.src=image;img.alt='';img.loading='lazy';img.onerror=()=>{img.remove();thumb.textContent='—'};thumb.replaceChildren(img)}
  name.className='product-name';name.textContent=p.name||'Tanpa nama';desc.className='product-category';desc.textContent=p.short_description||p.material||'Informasi produk';copy.append(name,desc);wrap.append(thumb,copy);productCell.append(wrap);statusCell.append(makeStatus(p.is_active));featuredCell.textContent=p.is_featured?'Unggulan':'—';if(p.is_featured)featuredCell.className='featured-mark';
  actionWrap.className='row-actions';actionWrap.append(actionButton('edit','edit','Edit produk'),actionButton(p.is_active?'hide':'show',p.is_active?'visibility_off':'visibility',p.is_active?'Sembunyikan produk':'Tampilkan produk'),actionButton('delete','delete','Hapus produk','danger'));actions.append(actionWrap);row.append(productCell,categoryCell,statusCell,featuredCell,actions);body.append(row);
  actionWrap.querySelector('[data-action="edit"]').addEventListener('click',()=>openProductModal(p));
  actionWrap.querySelector('[data-action="'+(p.is_active?'hide':'show')+'"]').addEventListener('click',()=>toggleProduct(p));
  actionWrap.querySelector('[data-action="delete"]').addEventListener('click',()=>deleteProduct(p));
 });
 $('productTableFoot').textContent='Menampilkan '+rows.length+' dari '+products.length+' produk.';
}
function actionButton(action,icon,label,extra=''){const b=document.createElement('button');b.type='button';b.className='row-action'+(extra?' '+extra:'');b.dataset.action=action;b.title=label;b.setAttribute('aria-label',label);const span=document.createElement('span');span.className='material-symbols-outlined';span.textContent=icon;b.append(span);return b}
async function loadData(){
 $('recentProducts').innerHTML='<tr><td colspan="3"><div class="empty-state">Memuat ringkasan produk...</div></td></tr>';
 $('productRows').innerHTML='<tr><td colspan="5"><div class="empty-state">Memuat produk...</div></td></tr>';
 const [pr,cr,ir]=await Promise.all([
  db.from('products').select('id,name,slug,category_id,short_description,description,material,dimensions,color,stock,cover_image,is_featured,is_active,created_at,categories(name)').order('created_at',{ascending:false}),
  db.from('categories').select('id,name,is_active').order('sort_order'),
  db.from('product_images').select('id,product_id,image_url,alt_text,sort_order').order('sort_order')
 ]);
 if(pr.error||cr.error||ir.error){console.error('Load admin data:',pr.error,cr.error,ir.error);$('productRows').innerHTML='<tr><td colspan="5"><div class="empty-state"><strong>Data katalog gagal dimuat.</strong>Periksa izin database dan koneksi Supabase.</div></td></tr>';return}
 products=pr.data||[];categories=cr.data||[];const imageMap=new Map();(ir.data||[]).forEach(img=>{if(!imageMap.has(img.product_id))imageMap.set(img.product_id,[]);imageMap.get(img.product_id).push(img)});products=products.map(p=>({...p,images:imageMap.get(p.id)||[]}));
 $('statProducts').textContent=products.length;$('statActive').textContent=products.filter(p=>p.is_active).length;$('statCategories').textContent=categories.length;$('statImages').textContent=(ir.data||[]).length;
 renderRecent();renderProducts();populateCategories();
}
function populateCategories(selected=''){
 const select=$('productCategory');if(!select)return;select.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Pilih kategori';select.append(placeholder);
 categories.filter(c=>c.is_active||products.some(p=>p.category_id===c.id&&p.id===editingId)).forEach(c=>{const option=document.createElement('option');option.value=c.id;option.textContent=c.name;select.append(option)});select.value=selected;
}
function revokePreviews(){previewUrls.forEach(url=>URL.revokeObjectURL(url));previewUrls=[]}
function renderPhotoPreview(files=[],current=[]){
 revokePreviews();const target=$('photoPreview');target.replaceChildren();
 if(files.length){files.forEach((file,index)=>{const url=URL.createObjectURL(file);previewUrls.push(url);target.append(photoTile(url,'Foto baru '+(index+1)))})}
 else current.slice(0,3).forEach((img,index)=>target.append(photoTile(safeImageUrl(img.image_url),'Foto saat ini '+(index+1))));
}
function photoTile(url,label){const box=document.createElement('div');box.className='photo-item';if(url){const img=document.createElement('img');img.src=url;img.alt=label;box.append(img)}const tag=document.createElement('span');tag.textContent=label;box.append(tag);return box}
function openProductModal(product=null){
 editingId=product?.id||null;existingImages=product?.images||[];$('productForm').reset();$('productModalTitle').textContent=product?'Edit produk':'Tambah produk';$('saveProductButton').textContent=product?'Simpan perubahan':'Simpan produk';$('productName').value=product?.name||'';$('productShortDescription').value=product?.short_description||'';$('productDescription').value=product?.description||'';$('productMaterial').value=product?.material||'';$('productDimensions').value=product?.dimensions||'';$('productColor').value=product?.color||'';$('productStock').value=product?.stock??0;$('productFeatured').checked=!!product?.is_featured;$('productActive').checked=product?!!product.is_active:true;populateCategories(product?.category_id||'');$('productPhotos').value='';renderPhotoPreview([],existingImages);setProductMessage('');$('productModal').showModal?.();if(!$('productModal').open)$('productModal').setAttribute('open','');
}
function closeProductModal(){$('productModal').close?.();$('productModal').removeAttribute('open');revokePreviews();editingId=null;existingImages=[]}
function slugify(text){return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'produk'}
function fileNameSafe(name){return name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-90)||'foto'}
async function uploadPhotos(productId,files){
 const uploaded=[];for(let index=0;index<files.length;index++){const file=files[index],path=productId+'/'+Date.now()+'-'+index+'-'+fileNameSafe(file.name);const {error}=await db.storage.from('product-images').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});if(error){if(uploaded.length)await db.storage.from('product-images').remove(uploaded.map(item=>item.path));throw error}const {data}=db.storage.from('product-images').getPublicUrl(path);uploaded.push(path);uploaded[index]={path,url:data.publicUrl}}
 return uploaded;
}
async function saveProduct(event){
 event.preventDefault();const button=$('saveProductButton'),files=[...$('productPhotos').files];const name=$('productName').value.trim(),categoryId=$('productCategory').value,stock=Number($('productStock').value||0);
 if(!name||!categoryId){setProductMessage('Nama produk dan kategori wajib diisi.','error');return}
 if(!Number.isInteger(stock)||stock<0){setProductMessage('Stok harus berupa bilangan bulat minimal 0.','error');return}
 if(files.length>MAX_PHOTOS){setProductMessage('Maksimal 3 foto untuk setiap produk.','error');return}
 for(const file of files){if(!ALLOWED_TYPES.includes(file.type)){setProductMessage('Format foto harus JPG, PNG, WebP, atau AVIF.','error');return}if(file.size>MAX_FILE_SIZE){setProductMessage('Ukuran setiap foto maksimal 8 MB.','error');return}}
 button.disabled=true;button.textContent='Menyimpan...';
 const id=editingId||crypto.randomUUID(),oldProduct=products.find(p=>p.id===id),oldImages=oldProduct?.images||[];
 let uploaded=[],productSaved=false;
 try{
  let slug=slugify(name);const duplicate=await db.from('products').select('id').eq('slug',slug).neq('id',id).maybeSingle();if(duplicate.error)throw duplicate.error;if(duplicate.data)slug=slug+'-'+id.slice(0,6);
  const payload={name,slug,category_id:categoryId,short_description:$('productShortDescription').value.trim()||null,description:$('productDescription').value.trim()||null,material:$('productMaterial').value.trim()||null,dimensions:$('productDimensions').value.trim()||null,color:$('productColor').value.trim()||null,stock,is_featured:$('productFeatured').checked,is_active:$('productActive').checked};
  if(editingId){const {error}=await db.from('products').update(payload).eq('id',id);if(error)throw error}
  else{const {error}=await db.from('products').insert({...payload,id,cover_image:null});if(error)throw error}
  productSaved=true;
  if(files.length){
   uploaded=await uploadPhotos(id,files);
   const {error:deleteError}=await db.from('product_images').delete().eq('product_id',id);if(deleteError)throw deleteError;
   const rows=uploaded.map((photo,index)=>({product_id:id,image_url:photo.url,alt_text:name+' — foto '+(index+1),sort_order:index}));
   const {error:insertError}=await db.from('product_images').insert(rows);if(insertError){if(oldImages.length){const restore=oldImages.map(({id,product_id,image_url,alt_text,sort_order})=>({id,product_id,image_url,alt_text,sort_order}));const {error:restoreError}=await db.from('product_images').insert(restore);if(restoreError)console.error('Restore previous gallery failed:',restoreError)}throw insertError;}
   const {error:coverError}=await db.from('products').update({cover_image:uploaded[0]?.url||null}).eq('id',id);if(coverError){await db.from('product_images').delete().eq('product_id',id);if(oldImages.length){const restore=oldImages.map(({id,product_id,image_url,alt_text,sort_order})=>({id,product_id,image_url,alt_text,sort_order}));const {error:restoreError}=await db.from('product_images').insert(restore);if(restoreError)console.error('Restore previous gallery failed:',restoreError)}throw coverError;}
   const oldPaths=[...new Set(oldImages.map(x=>storagePath(x.image_url)).filter(Boolean))];if(oldProduct?.cover_image){const p=storagePath(oldProduct.cover_image);if(p)oldPaths.push(p)}
   if(oldPaths.length)await db.storage.from('product-images').remove([...new Set(oldPaths)]);
  }
  closeProductModal();await loadData();setView('products');
 }catch(error){
  console.error('Save product:',error);
  if(uploaded.length){const paths=uploaded.map(x=>x.path);await db.storage.from('product-images').remove(paths).catch(()=>{})}
  if(!editingId&&productSaved)await db.from('products').delete().eq('id',id);
  setProductMessage(productSaved?'Data produk tersimpan sebagian. Foto belum berhasil diperbarui: '+(error.message||'periksa koneksi dan izin Storage'):(error.message||'Produk gagal disimpan.'),'error');
 }finally{button.disabled=false;button.textContent=editingId?'Simpan perubahan':'Simpan produk'}
}
async function toggleProduct(product){
 const {error}=await db.from('products').update({is_active:!product.is_active}).eq('id',product.id);if(error){alert('Status produk gagal diubah: '+error.message);return}await loadData();
}
async function deleteProduct(product){
 if(!confirm('Hapus produk "'+product.name+'" secara permanen? Foto galeri yang terkait juga akan dihapus dari katalog.'))return;
 const paths=[...new Set([...(product.images||[]).map(x=>storagePath(x.image_url)),storagePath(product.cover_image)].filter(Boolean))];
 const {error}=await db.from('products').delete().eq('id',product.id);if(error){alert('Produk gagal dihapus: '+error.message);return}
 if(paths.length){const {error:storageError}=await db.storage.from('product-images').remove(paths);if(storageError)console.warn('Produk terhapus, tetapi sebagian file Storage perlu dibersihkan:',storageError)}
 await loadData();
}
function previewMode(){
 showApp({email:'Pratinjau dashboard'});$('statProducts').textContent='4';$('statActive').textContent='4';$('statCategories').textContent='6';$('statImages').textContent='4';
 const sample=[['Olive Matte Handleless Kitchen Set','Kitchen Set'],['Kitchen Set Modern Abu-Abu','Kitchen Set'],['Kitchen Set Glossy Pastel','Kitchen Set'],['Kitchen Set Minimalis L-Shape','Kitchen Set']];
 $('recentProducts').replaceChildren();$('productRows').replaceChildren();
 sample.forEach(([name,category])=>{const row=document.createElement('tr');row.innerHTML='<td><div class="product-cell"><div class="product-thumb">—</div><div><div class="product-name"></div><div class="product-category"></div></div></div></td><td></td><td><span class="status">Aktif</span></td><td>—</td><td>—</td>';row.querySelector('.product-name').textContent=name;row.querySelector('.product-category').textContent=category;row.children[1].textContent=category;$('productRows').append(row)});
 $('productTableFoot').textContent='4 produk · mode pratinjau';$('addProductButton').disabled=true;
}
async function init(){
 const authError=new URLSearchParams(location.hash.slice(1));
 if(authError.has('error_code')){const code=authError.get('error_code');const description=authError.get('error_description')||'Autentikasi gagal.';history.replaceState(null,'',location.pathname+location.search);message(code==='otp_expired'?'Tautan login sudah kedaluwarsa atau pernah digunakan. Minta tautan baru dan buka segera dari email terbaru.':description,'error')}
 if(!window.supabase){message('Library Supabase gagal dimuat. Periksa koneksi internet.','error');return}
 db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 if(preview){
  previewMode();
  document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.view)));
  $('menuButton').addEventListener('click',()=>{$('sidebar').classList.add('open');$('mobileOverlay').classList.add('open')});
  $('mobileOverlay').addEventListener('click',()=>{$('sidebar').classList.remove('open');$('mobileOverlay').classList.remove('open')});
  return;
 }
 $('loginForm').addEventListener('submit',requestLogin);
 document.querySelectorAll('[data-view]').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.view)));
 $('menuButton').addEventListener('click',()=>{$('sidebar').classList.add('open');$('mobileOverlay').classList.add('open')});
 $('mobileOverlay').addEventListener('click',()=>{$('sidebar').classList.remove('open');$('mobileOverlay').classList.remove('open')});
 $('logoutButton').addEventListener('click',async()=>{await db.auth.signOut();session=null;showLogin();message('Anda telah keluar.','success')});
 $('addProductButton').addEventListener('click',()=>openProductModal());
 $('closeProductModal').addEventListener('click',closeProductModal);$('cancelProduct').addEventListener('click',closeProductModal);
 $('productModal').addEventListener('click',event=>{if(event.target===$('productModal'))closeProductModal()});
 $('productForm').addEventListener('submit',saveProduct);
 $('productPhotos').addEventListener('change',()=>{const files=[...$('productPhotos').files];if(files.length>MAX_PHOTOS){$('productPhotos').value='';setProductMessage('Maksimal 3 foto. Pilih ulang foto yang diperlukan.','error');renderPhotoPreview([],existingImages);return}renderPhotoPreview(files,existingImages);setProductMessage(files.length?'Foto baru akan menggantikan galeri saat ini.':'')});
 $('productSearch').addEventListener('input',renderProducts);$('productStatusFilter').addEventListener('change',renderProducts);
 const {data:{session:currentSession}}=await db.auth.getSession();if(currentSession?.user)await authorize(currentSession.user);
 db.auth.onAuthStateChange((event,nextSession)=>{if(event==='SIGNED_IN'&&nextSession?.user)setTimeout(()=>authorize(nextSession.user),0);if(event==='SIGNED_OUT'){session=null;showLogin()}});
}
document.addEventListener('DOMContentLoaded',init);
})();