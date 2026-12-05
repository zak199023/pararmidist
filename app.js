/* Rmi-Dist storefront. Configure Supabase in this file before launch. */
const CONFIG = { supabaseUrl: "https://mtvejafjdxitkcwfswux.supabase.co", supabaseAnonKey: "sb_publishable_K60sK8GOtg9k32fTvfkyzg_u2X29z-L", whatsapp: "212660622369" };
const money = n => new Intl.NumberFormat("fr-MA",{style:"currency",currency:"MAD"}).format(Number(n||0));
const $ = s => document.querySelector(s);
let db = null, products = [], categoryCatalog = [], subcategoryCatalog = [], shippingRates = [], cart = JSON.parse(localStorage.getItem("prd-cart")||"[]"), isAdmin = false;
let promoConfig = {active:false, discount_rate:0, starts_at:null, ends_at:null};
let promoConfigLoaded = false;
let adminOrders = [], adminProducts = [], adminCustomers = [], adminCategories = [], adminSubcategories = [], adminAds = [], adminBrands = [], adminCategoryError = null, adminPromo = null, adminPromoError = null, adminTab = "overview";
let csvImportRows = [], csvImportFileName = "", csvValidationErrors = [];
let advertisements = [], brands = [];
let currentProductResults = [], mostSearchedProducts = [], lastSearchLoggedAt = 0;
let favoriteIds = [];
try { const savedFavorites = JSON.parse(localStorage.getItem("rmi-favorites") || "[]"); if (Array.isArray(savedFavorites)) favoriteIds = savedFavorites.map(String); } catch { favoriteIds = []; }
const sample = [
 {id:"demo-1",name:"Sérum éclat visage",brand:"Sélection beauté",category:"Cosmétiques & Beauté",description:"Un essentiel pour compléter votre routine beauté.",price:189,promo_price:null,image_url:"",sku:"PRD-001",published:true},
 {id:"demo-2",name:"Crème hydratante",brand:"Soin quotidien",category:"Soins dermatologiques",description:"Une texture confortable pour le soin quotidien.",price:145,promo_price:129,image_url:"",sku:"PRD-002",published:true},
 {id:"demo-3",name:"Gel nettoyant doux",brand:"Hygiène",category:"Parapharmacie",description:"Un geste simple dans votre routine d'hygiène.",price:99,promo_price:null,image_url:"",sku:"PRD-003",published:true},
 {id:"demo-4",name:"Soin douceur bébé",brand:"Bébé & Maman",category:"Bébé & Maman",description:"Un produit douceur pour les petits moments.",price:119,promo_price:null,image_url:"",sku:"PRD-004",published:true}
];
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600)}
function configured(){return !!(CONFIG.supabaseUrl&&CONFIG.supabaseAnonKey)}
if(configured()&&window.supabase){db=window.supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseAnonKey)}
function promoIsActive(){
 if(!promoConfig.active)return false;
 const now=Date.now();
 return (!promoConfig.starts_at||now>=new Date(promoConfig.starts_at).getTime())&&(!promoConfig.ends_at||now<=new Date(promoConfig.ends_at).getTime());
}
function priceInfo(p){
 const hasProductPromo=p.promo_price!==null&&p.promo_price!==undefined&&Number(p.promo_price)>0&&Number(p.promo_price)<Number(p.price);
 const automaticDiscount=!hasProductPromo&&p.price_mode==='automatic'&&Number(p.competitor_reference_price)>Number(p.price);
 const base=hasProductPromo?Number(p.promo_price):Number(p.price);
 const compareAt=automaticDiscount?Number(p.competitor_reference_price):Number(p.price);
 const rate=(!hasProductPromo&&promoIsActive())?Number(promoConfig.discount_rate||0):0;
 const final=Math.round((base*(1-rate/100)+Number.EPSILON)*100)/100;
 return {base,final,rate,hasProductPromo,automaticDiscount,compareAt,saving:Math.round((base-final+Number.EPSILON)*100)/100};
}
async function loadPromoConfig(){
 if(!db)return;
 const {data,error}=await db.from("promotion_settings").select("active,discount_rate,starts_at,ends_at").eq("id",1).maybeSingle();
 if(!error&&data){promoConfig=data;promoConfigLoaded=true}else{promoConfig={active:false,discount_rate:0,starts_at:null,ends_at:null};promoConfigLoaded=false;if(error)console.warn("Paramètres promotionnels non chargés :",error.message)}
}
function sortByDisplayOrder(a,b){
 return Number(a.sort_order||0)-Number(b.sort_order||0)||String(a.name||'').localeCompare(String(b.name||''),'fr');
}
function populateCategoryFilter(){
 const select=$('#category-filter');if(!select)return;
 const current=select.value;
 let html='<option value="">Toutes les catégories</option>';
 categoryCatalog.slice().sort(sortByDisplayOrder).forEach(category=>{
  const children=subcategoryCatalog.filter(x=>String(x.category_id)===String(category.id)).slice().sort(sortByDisplayOrder);
  html+='<optgroup label="'+esc(category.name)+'">';
  html+='<option value="cat:'+esc(category.id)+'">'+esc(category.name)+' — Tous les produits</option>';
  children.forEach(sub=>{html+='<option value="sub:'+esc(sub.id)+'">'+esc(sub.name)+'</option>'});
  html+='</optgroup>';
 });
 html+='<option value="__promotions__">Promotions</option>';
 select.innerHTML=html;
 if(Array.from(select.options).some(o=>o.value===current))select.value=current;
}
async function fetchAllRows(queryFactory,pageSize=1000){
 const rows=[];
 for(let from=0;;from+=pageSize){
  const {data,error}=await queryFactory().range(from,from+pageSize-1);
  if(error)throw error;
  const page=data||[];rows.push(...page);
  if(page.length<pageSize)break;
 }
 return rows;
}
async function loadProducts(){
 if(db){
  let allProducts=[];
  const [productsResult,categoriesRes,subcategoriesRes,shippingRes,adsRes,brandsRes]=await Promise.all([
   fetchAllRows(()=>db.from('products').select('*').eq('published',true).order('created_at',{ascending:false}).order('id',{ascending:true})).then(data=>({data,error:null})).catch(error=>({data:null,error})),
   db.from('categories').select('*'),
   db.from('subcategories').select('*'),
   db.from('shipping_rates').select('city,shipping_fee').eq('is_active',true),
   db.from('advertisements').select('*').order('sort_order'),
   db.from('brands').select('*').order('sort_order')
  ]);
  if(categoriesRes.error){console.warn('Catégories non chargées :',categoriesRes.error.message);categoryCatalog=[]}
  else categoryCatalog=(categoriesRes.data||[]).filter(x=>x.is_active!==false).sort(sortByDisplayOrder);
  if(productsResult.error){console.error(productsResult.error);toast('Impossible de charger le catalogue.');products=[]}
  else {allProducts=productsResult.data||[];products=categoryCatalog.length?allProducts.filter(p=>categoryCatalog.some(c=>String(c.id)===String(p.category_id)||String(p.category||"").split("|").map(x=>x.trim()).includes(c.name))):allProducts;}
  if(subcategoriesRes.error){console.warn('Sous-catégories non chargées :',subcategoriesRes.error.message);subcategoryCatalog=[]}
  else subcategoryCatalog=(subcategoriesRes.data||[]).filter(x=>x.is_active!==false&&categoryCatalog.some(c=>String(c.id)===String(x.category_id))).sort(sortByDisplayOrder);
  if(shippingRes.error){console.warn('Tarifs de livraison non chargés :',shippingRes.error.message);shippingRates=[]}else shippingRates=shippingRes.data||[];
  if(adsRes.error){console.warn('Publicités non chargées :',adsRes.error.message);advertisements=[]}else advertisements=adsRes.data||[];
  if(brandsRes.error){console.warn('Marques non chargées :',brandsRes.error.message);brands=[]}else brands=brandsRes.data||[];
  populateCategoryFilter();
 }else products=sample;
 renderProducts();
 renderAdvertisements();
 renderBrands();
 loadMostSearchedProducts();
}
function renderAdvertisements(){
 const section=$("#advertisement-section"),host=$("#advertisement-grid");if(!section||!host)return;
 const now=Date.now();
 const active=advertisements.filter(ad=>ad.is_active!==false&&(!ad.starts_at||now>=new Date(ad.starts_at).getTime())&&(!ad.ends_at||now<=new Date(ad.ends_at).getTime())).slice(0,8);
 section.hidden=!active.length;
 host.innerHTML=active.map((ad,i)=>`<a class="advertisement-card ad-size-${i%4}" href="${esc(ad.link_url||"#boutique")}" ${ad.link_url?'target="_blank" rel="noopener noreferrer"':''}><img src="${esc(ad.image_url||"")}" alt="${esc(ad.title)}" loading="lazy"><span class="advertisement-shade"></span><span class="advertisement-copy"><small>RMI-DIST · OFFRE</small><b>${esc(ad.title)}</b>${ad.body?`<span>${esc(ad.body)}</span>`:""}<em>${esc(ad.button_label||"Découvrir")}</em></span></a>`).join('');
}
function renderBrands(){
 const host=$("#brand-logos");if(!host)return;
 const active=brands.filter(b=>b.is_active!==false).slice(0,50);
 host.innerHTML=active.length?active.map(b=>`<div class="brand-logo-item" title="${esc(b.name)}">${b.logo_url?`<img src="${esc(b.logo_url)}" alt="${esc(b.name)}" loading="lazy">`:`<span>${esc(b.name)}</span>`}</div>`).join(''):'<div class="empty">Nos marques partenaires seront bientôt affichées.</div>';
}
function productCategoryLabel(product){
 const main=categoryCatalog.find(c=>String(c.id)===String(product.category_id));
 const sub=subcategoryCatalog.find(x=>String(x.id)===String(product.subcategory_id));
 return [main?.name||product.category,sub?.name].filter(Boolean).join(' › ');
}
function renderProducts(){
 const q=$("#search").value.toLowerCase(),cat=$("#category-filter").value,sort=$("#sort").value;
 let list=products.filter(p=>{
  const matchesQuery=!q||[p.name,p.brand,p.category,p.sku].join(" ").toLowerCase().includes(q);
  const mainCategory=categoryCatalog.find(c=>String(c.id)===String(p.category_id));
  const legacyCategories=String(p.category||"").split("|").map(x=>x.trim()).filter(Boolean);
  let matchesCategory=!cat;
  if(cat==="__promotions__")matchesCategory=Number(p.promo_price)>0||(!p.promo_price&&promoIsActive());
  else if(cat.startsWith("sub:"))matchesCategory=String(p.subcategory_id||"")===cat.slice(4);
  else if(cat.startsWith("cat:")){const id=cat.slice(4),selected=categoryCatalog.find(c=>String(c.id)===id);matchesCategory=String(p.category_id||"")===id||!!(selected&&legacyCategories.includes(selected.name));}
  else if(cat)matchesCategory=(mainCategory?.name===cat)||legacyCategories.includes(cat);
  return matchesQuery&&matchesCategory;
 });
 if(sort==="featured")list.sort((a,b)=>Number(!!b.is_featured)-Number(!!a.is_featured)||(Number(a.featured_sort)||0)-(Number(b.featured_sort)||0));
 if(sort==="price-asc")list.sort((a,b)=>priceInfo(a).final-priceInfo(b).final);
 if(sort==="price-desc")list.sort((a,b)=>priceInfo(b).final-priceInfo(a).final);
 if(sort==="name")list.sort((a,b)=>a.name.localeCompare(b.name,"fr"));
 $("#product-total").textContent=`${list.length} produit(s)`;
 currentProductResults=list;
 $("#products").innerHTML=list.length?list.map(renderProductCard).join(''):'<div class="empty">Aucun produit trouvé. Contactez-nous pour un conseil personnalisé.</div>';
 renderFavorites();
 renderBestSellers();
}
function renderBestSellers(){
 const host=$("#best-sellers-products");if(!host)return;
 const picks=products.filter(p=>p.is_featured===true||Number(p.promo_price)>0).slice().sort((x,y)=>Number(!!y.is_featured)-Number(!!x.is_featured)||(Number(y.featured_sort)||0)-(Number(x.featured_sort)||0)).slice(0,8);
 host.innerHTML=picks.length?picks.map(renderProductCard).join(''):'<div class="empty">Notre sélection spéciale arrive bientôt.</div>';
}
function renderMostSearchedProducts(){
 const host=$("#most-searched-products");if(!host)return;
 host.innerHTML=mostSearchedProducts.length?mostSearchedProducts.map(renderProductCard).join(''):'<div class="empty">Les tendances apparaîtront après les premières recherches.</div>';
}
async function loadMostSearchedProducts(){
 if(!db){renderMostSearchedProducts();return}
 const {data,error}=await db.rpc('get_most_searched_products',{p_limit:8});
 if(error){console.warn('Tendances de recherche indisponibles :',error.message);mostSearchedProducts=[];renderMostSearchedProducts();return}
 mostSearchedProducts=(data||[]).map(row=>{const product=products.find(p=>String(p.id)===String(row.product_id));return product?{...product,search_count:Number(row.search_count||0)}:null}).filter(Boolean);
 renderMostSearchedProducts();
}
async function recordSearchResults(){
 const query=$('#search')?.value.trim()||'';
 if(!db||query.length<2||Date.now()-lastSearchLoggedAt<15000)return;
 const ids=currentProductResults.slice(0,8).map(p=>p.id);
 if(!ids.length)return;
 lastSearchLoggedAt=Date.now();
 const {error}=await db.from('product_search_events').insert(ids.map(product_id=>({product_id})));
 if(error)console.warn('Statistique de recherche non enregistrée :',error.message);
 else await loadMostSearchedProducts();
}
function isFavorite(id){return favoriteIds.includes(String(id))}
function toggleFavorite(id){
 const key=String(id);
 favoriteIds=isFavorite(key)?favoriteIds.filter(x=>x!==key):[...favoriteIds,key];
 localStorage.setItem("rmi-favorites",JSON.stringify(favoriteIds));
 renderProducts();
 toast(isFavorite(key)?"Produit ajouté aux favoris.":"Produit retiré des favoris.");
}
function renderFavorites(){
 const host=$("#favorites-products");if(!host)return;
 const selected=products.filter(p=>isFavorite(p.id));
 host.innerHTML=selected.length?selected.map(renderProductCard).join(''):'<div class="empty">Ajoutez vos produits préférés avec le cœur pour les retrouver ici.</div>';
}
function renderProductCard(p){
 const pi=priceInfo(p),favorite=isFavorite(p.id);
 return `<article class="product-card"><div class="product-image">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">`:`<div class="product-placeholder">✿</div>`}<button type="button" class="favorite-toggle ${favorite?'is-active':''}" data-favorite="${esc(p.id)}" aria-pressed="${favorite?'true':'false'}" aria-label="${favorite?'Retirer des favoris':'Ajouter aux favoris'}" title="${favorite?'Retirer des favoris':'Ajouter aux favoris'}">${favorite?'♥':'♡'}</button></div><div class="product-info"><div class="product-brand">${esc(p.brand||"Rmi-Dist")}</div><div class="product-name">${esc(p.name)}</div><div class="product-meta">${esc(productCategoryLabel(p))}</div><div class="product-buy"><div class="price">${money(pi.base)} ${(pi.hasProductPromo||pi.automaticDiscount)&&pi.compareAt>pi.base?`<span class="price-discount-note">−${Math.round((1-pi.base/pi.compareAt)*100)}%</span>`:pi.rate?`<span class="price-discount-note">−${pi.rate}% au panier</span>`:""} ${(pi.hasProductPromo||pi.automaticDiscount)&&pi.compareAt>pi.base?`<span class="old-price">${money(pi.compareAt)}</span>`:""} ${pi.rate&&(pi.hasProductPromo||pi.automaticDiscount)?`<span class="price-discount-note">−${pi.rate}% supplémentaire au panier</span>`:""} </div><button class="mini-btn" data-add="${esc(p.id)}">Ajouter +</button></div></div></article>`;
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function saveCart(){localStorage.setItem("prd-cart",JSON.stringify(cart));renderCart()}
function addCart(id){const p=products.find(x=>x.id===id);if(!p)return;const line=cart.find(x=>x.id===id);if(line)line.qty++;else cart.push({id,qty:1});saveCart();toast("Produit ajouté au panier.")}
function renderCart(){
 const count=cart.reduce((s,x)=>s+x.qty,0);$("#cart-count").textContent=count;
 const lines=cart.map(x=>{const p=products.find(z=>z.id===x.id)||sample.find(z=>z.id===x.id);return p?{...p,qty:x.qty}:null}).filter(Boolean);
 const before=lines.reduce((s,p)=>s+priceInfo(p).base*p.qty,0),savings=lines.reduce((s,p)=>s+priceInfo(p).saving*p.qty,0),total=Math.max(0,before-savings);
 $("#cart-lines").innerHTML=lines.length?lines.map(p=>{const pi=priceInfo(p);return `<div class="cart-line"><div><b>${esc(p.name)}</b><small>${money(pi.final)} ${pi.rate?`· remise ${pi.rate}% non cumulable`:pi.hasProductPromo?'· prix promotionnel':''} · ${esc(p.sku||'')}</small><div class="qty-controls" role="group" aria-label="Quantité de ${esc(p.name)}"><button class="qty-step" data-qty="${esc(p.id)}" data-delta="-1" aria-label="Diminuer la quantité" title="Diminuer">−</button><span class="qty-value" aria-live="polite">${p.qty}</span><button class="qty-step qty-plus" data-qty="${esc(p.id)}" data-delta="1" aria-label="Augmenter la quantité" title="Augmenter">+</button><button class="qty-remove" data-remove="${esc(p.id)}" aria-label="Supprimer ${esc(p.name)} du panier" title="Supprimer du panier"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m3 3v7m6-7v7"/></svg></button></div></div><strong>${money(pi.final*p.qty)}</strong></div>`}).join(''):'<div class="empty">Votre panier est encore vide.</div>';
 $("#cart-total").textContent=money(total);
 const foot=$(".cart-foot");let summary=$("#cart-discount-summary");if(!summary&&foot){summary=document.createElement('div');summary.id='cart-discount-summary';summary.className='cart-discount-summary';foot.insertBefore(summary,foot.querySelector('.cart-total'))}if(summary)summary.innerHTML=savings>0?`<span>Sous-total</span><b>${money(before)}</b><span>Remise Rmi-Dist</span><b>− ${money(savings)}</b>`:'';
}
function drawer(open){$("#cart-drawer").classList.toggle("open",open);$("#drawer-backdrop").classList.toggle("open",open)}
function checkoutModal(open){
 const el=$("#checkout-modal"),back=$("#checkout-backdrop");
 if(el)el.classList.toggle("open",open);
 if(back)back.classList.toggle("open",open);
}
function normalizeCityName(value){return String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").trim().replace(/\\s+/g," ").toLowerCase()}
function estimateShippingFee(city){
 const normalized=normalizeCityName(city);
 if(normalized==="casablanca")return 0;
 const rate=shippingRates.find(x=>normalizeCityName(x.city)===normalized);
 return rate?Number(rate.shipping_fee):50;
}
function renderCheckoutPriceSummary(){
 const summary=$("#checkout-price-summary");if(!summary)return;
 const lines=cart.map(x=>{const p=products.find(z=>z.id===x.id)||sample.find(z=>z.id===x.id);return p?{...p,qty:x.qty}:null}).filter(Boolean);
 const base=lines.reduce((s,p)=>s+priceInfo(p).base*p.qty,0);
 const discount=lines.reduce((s,p)=>s+priceInfo(p).saving*p.qty,0);
 const subtotal=Math.max(0,base-discount);
 const city=$("#c-city")?.value.trim()||"";
 const shipping=city?estimateShippingFee(city):null;
 const total=subtotal+(shipping??0);
 summary.innerHTML=`<div><span>Sous-total</span><b>${money(base)}</b></div>${discount?`<div><span>Remise produit</span><b>− ${money(discount)}</b></div>`:''}<div><span>Livraison</span><b>${shipping===null?"À calculer":shipping===0?"Offerte":money(shipping)}</b></div><div class="checkout-grand-total"><span>Total estimé</span><b>${money(total)}${shipping===null?" + livraison":""}</b></div><small>Le serveur vérifie les prix et les frais de livraison avant d’enregistrer la commande. Pour une ville non répertoriée, le tarif standard appliqué est de 50 DH.</small>`;
}
function startWebsiteOrder(){
 if(!cart.length){toast("Votre panier est vide.");return}
 if(!db){toast("Configurez Supabase pour enregistrer les commandes.");return}
 if(!promoConfigLoaded){toast("Les tarifs sont en cours de vérification. Réessayez dans un instant.");return}
 checkoutModal(true);
 renderCheckoutPriceSummary();
}
function showOrderConfirmation(order,reference){
 const old=document.getElementById("order-success-modal");if(old)old.remove();
 const waText="Bonjour Rmi-Dist, je viens de passer la commande "+reference+". Pouvez-vous me confirmer sa prise en charge ?";
 const el=document.createElement("section");el.id="order-success-modal";el.className="order-success-modal";
 el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","order-success-title");
 el.innerHTML="<div class=\"order-success-card\"><button type=\"button\" class=\"close-btn order-success-close\" aria-label=\"Fermer\">×</button><div class=\"order-success-mark\">✓</div><p class=\"eyebrow\">RMI-DIST</p><h2 id=\"order-success-title\">Merci pour votre commande !</h2><p>Votre commande <b>"+esc(reference)+"</b> a bien été enregistrée.</p><button type=\"button\" class=\"order-success-confirmed\" disabled>✓ Commande enregistrée</button><p class=\"order-success-total\">Total de la commande : <b>"+money(order.total)+"</b></p><p class=\"order-success-note\">Notre équipe vous contactera pour confirmer la prise en charge. Le total affiché inclut les frais de livraison.</p><a class=\"btn btn-dark full\" href=\"https://wa.me/"+CONFIG.whatsapp+"?text="+encodeURIComponent(waText)+"\" target=\"_blank\" rel=\"noopener noreferrer\">Contacter Rmi-Dist sur WhatsApp</a><button type=\"button\" class=\"btn btn-light full order-success-done\">Continuer mes achats</button></div>";
 document.body.appendChild(el);
 const close=()=>el.remove();el.querySelector(".order-success-close").onclick=close;el.querySelector(".order-success-done").onclick=close;
 el.addEventListener("click",e=>{if(e.target===el)close()});
}

async function submitOrder(){
 const form=$("#checkout-form");if(!form.reportValidity())return;
 const customer={customer_name:$("#c-name").value.trim(),phone:$("#c-phone").value.trim(),email:$("#c-email").value.trim(),city:$("#c-city").value.trim(),address:$("#c-address").value.trim(),notes:$("#c-notes").value.trim()};
 const items=cart.map(x=>({product_id:x.id,quantity:Number(x.qty)}));
 const paymentMethod=document.querySelector('input[name="payment-method"]:checked')?.value||"cash_on_delivery";
 const btn=$("#place-order");btn.disabled=true;btn.textContent="Enregistrement…";
 try{
  const {data,error}=await db.functions.invoke("create-order",{body:{customer,items,payment_method:paymentMethod,terms_accepted:$("#terms-accepted").checked}});
  if(error)throw error;
  const o=data?.order;
  if(!o?.id)throw new Error(data?.error||"Le serveur n’a pas confirmé l’enregistrement de la commande.");
  cart=[];saveCart();checkoutModal(false);drawer(false);
  const ref=o.order_number||String(o.id).slice(0,8).toUpperCase();
  toast(`Merci ! Votre commande ${ref} a bien été enregistrée${paymentMethod==="cmi"?" — paiement CMI à configurer":""}.`);
  showOrderConfirmation(o,ref);
 }catch(err){console.error(err);toast("Commande non enregistrée : "+(err.message||"erreur Supabase."))}
 finally{btn.disabled=false;btn.textContent="Confirmer ma commande"}
}

let currentUser = null;
async function refreshAuth(){
 if(!db)return;
 const {data}=await db.auth.getUser(); currentUser=data?.user||null;
 const b=$("#account-open");
 if(b){b.querySelector("small").textContent=currentUser?"Mon compte":"Compte";b.title=currentUser?`Connecté : ${currentUser.email}`:"Créer un compte / Se connecter";}
}
function accountPanel(){
 const host=$("#account-content");
 if(!db){host.innerHTML='<p class="admin-hint">La connexion Supabase est nécessaire pour créer un compte client.</p>';return}
 if(!currentUser){
  host.innerHTML=`<div class="admin-panel"><p class="admin-hint">Créez votre compte pour retrouver vos commandes à tout moment.</p><label>Nom complet</label><input id="acc-name" autocomplete="name"><label>E-mail</label><input id="acc-email" type="email" autocomplete="email"><label>Mot de passe</label><input id="acc-password" type="password" minlength="8" autocomplete="new-password"><div class="account-actions"><button class="btn btn-dark full" id="acc-signup">Créer mon compte</button><button class="btn btn-light full" id="acc-login">J'ai déjà un compte</button></div></div>`;
  $("#acc-signup").onclick=async()=>{const name=$("#acc-name").value.trim(),email=$("#acc-email").value.trim(),password=$("#acc-password").value;if(!name||!email||password.length<8){toast("Indiquez votre nom, un e-mail et un mot de passe de 8 caractères minimum.");return}const {data,error}=await db.auth.signUp({email,password,options:{data:{full_name:name}}});if(error){toast("Inscription impossible : "+error.message);return}if(data.session){await refreshAuth();accountPanel();toast("Compte créé avec succès.")}else toast("Compte créé. Vérifiez votre e-mail pour confirmer l'inscription.")};
  $("#acc-login").onclick=async()=>{const email=$("#acc-email").value.trim(),password=$("#acc-password").value;if(!email||!password){toast("Saisissez votre e-mail et votre mot de passe.");return}const {error}=await db.auth.signInWithPassword({email,password});if(error){toast("Connexion refusée : "+error.message);return}await refreshAuth();accountPanel();toast("Bienvenue sur Rmi-Dist.")};
 }else{
  host.innerHTML=`<div class="admin-panel"><p class="admin-hint">Connecté avec ${esc(currentUser.email||"votre compte")}</p><h4>Mes commandes</h4><div id="customer-orders">Chargement…</div><button class="btn btn-light full" id="acc-logout">Me déconnecter</button></div>`;
  loadCustomerOrders();
  $("#acc-logout").onclick=async()=>{await db.auth.signOut();await refreshAuth();accountPanel();toast("Vous êtes déconnecté.")};
 }
 const adminLink=document.createElement("button");
 adminLink.className="admin-access-link";
 adminLink.type="button";
 adminLink.textContent="Accès administrateur";
 adminLink.onclick=()=>{document.querySelector("#account-modal").classList.remove("open");document.querySelector("#account-backdrop").classList.remove("open");modal(true);adminLogin()};
 host.appendChild(adminLink);
}
async function loadCustomerOrders(){
 const target=$("#customer-orders");if(!target||!currentUser)return;
 const {data,error}=await db.from("orders").select("id,customer_name,city,total,status,created_at,items").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(50);
 if(error){target.textContent="Historique indisponible. Vérifiez la migration SQL et les règles de sécurité.";return}
 target.innerHTML=data?.length?data.map(o=>`<div class="admin-row"><span><b>Commande ${esc(String(o.id).slice(0,8).toUpperCase())}</b><br><small>${new Date(o.created_at).toLocaleDateString("fr-MA")} · ${esc(o.city)} · ${money(o.total)} · ${esc(o.status)}</small></span></div>`).join(""):"Vous n'avez pas encore de commande.";
}

function modal(open){$("#admin-modal").classList.toggle("open",open);$("#modal-backdrop").classList.toggle("open",open)}
function adminLogin(){
 $("#admin-content").innerHTML=`<div class="admin-panel"><p class="admin-hint">${configured()?"Connectez-vous avec le compte administrateur créé dans Supabase.":"Mode aperçu : le catalogue affiché est une démonstration locale. Configurez Supabase pour activer l'administration sécurisée et la base de données."}</p>${configured()?`<label>E-mail administrateur</label><input id="admin-email" type="email"><label>Mot de passe</label><input id="admin-password" type="password"><button class="btn btn-dark full" id="admin-login">Se connecter</button>`:`<button class="btn btn-dark full" id="admin-ok">Fermer</button>`}</div>`;
 if(!configured())$("#admin-ok").onclick=()=>modal(false);
 else $("#admin-login").onclick=async()=>{const {data,error}=await db.auth.signInWithPassword({email:$("#admin-email").value,password:$("#admin-password").value});if(error){toast("Connexion refusée : "+error.message);return}const {data:profile}=await db.from("profiles").select("role").eq("id",data.user.id).single();if(profile?.role!=="admin"){await db.auth.signOut();toast("Ce compte n'a pas le rôle administrateur.");return}isAdmin=true;adminDashboard()};
}

const ADMIN_CATEGORIES=["Cosmétiques & Beauté","Soins dermatologiques","Parapharmacie","Bébé & Maman","Bien-être","Soins capillaires","Produits naturels"];
const ORDER_STATUSES=["pending","confirmed","preparing","shipped","delivered","cancelled"];
const statusLabel=s=>({pending:"En attente",confirmed:"Confirmée",preparing:"En préparation",shipped:"Expédiée",delivered:"Livrée",cancelled:"Annulée"}[s]||s||"—");
function adminDashboard(){
 adminTab="overview";
 $("#admin-modal").classList.add("admin-modal-wide");
 $("#admin-content").innerHTML=`<div class="admin-shell"><div class="admin-topline"><div><p class="eyebrow">CENTRE DE PILOTAGE</p><h3>Gestion Rmi-Dist</h3><p class="admin-hint">Vue centralisée de votre activité commerciale. Les données proviennent de Supabase.</p></div><button class="btn btn-light" id="admin-refresh">Actualiser</button></div><nav class="admin-tabs" aria-label="Navigation administration"><button data-admin-tab="overview" class="active">Vue générale</button><button data-admin-tab="orders">Commandes</button><button data-admin-tab="customers">Clients</button><button data-admin-tab="products">Produits</button><button data-admin-tab="categories">Catégories</button><button data-admin-tab="promotion">Promotions</button><button data-admin-tab="ads">Publicités</button><button data-admin-tab="brands">Marques</button><button data-admin-tab="reports">Rapports</button></nav><div id="admin-workspace"><div class="admin-loading">Chargement des données commerciales…</div></div><div class="admin-footer"><span>Session administrateur sécurisée</span><button class="btn btn-light" id="admin-logout">Déconnexion</button></div></div>`;
 $("#admin-refresh").onclick=loadAdminData;
 $("#admin-logout").onclick=async()=>{await db.auth.signOut();isAdmin=false;$("#admin-modal").classList.remove("admin-modal-wide");adminLogin()};
 loadAdminData();
}
function buildCustomerDirectoryFromOrders(orders,profiles=[]){
 const directory=new Map(),aliases=new Map();
 const remember=(key,row)=>{
  directory.set(key,row);
  const phone=String(row.phone||'').replace(/\D/g,'');
  const email=String(row.email||'').trim().toLowerCase();
  if(phone)aliases.set('phone:'+phone,key);
  if(email)aliases.set('email:'+email,key);
 };
 (orders||[]).forEach(order=>{
  const phone=String(order.phone||'').replace(/\D/g,'');
  const email=String(order.email||'').trim().toLowerCase();
  const fallback=[String(order.customer_name||'').trim().toLowerCase(),String(order.city||'').trim().toLowerCase()].join('|');
  const key=(phone&&aliases.get('phone:'+phone))||(email&&aliases.get('email:'+email))||(phone?'phone:'+phone:email?'email:'+email:'guest:'+fallback);
  const current=directory.get(key)||{full_name:order.customer_name||'Client',phone:order.phone||'',email:order.email||'',city:order.city||'',order_count:0,total_spent:0,last_order_at:null};
  current.order_count+=1;
  if(isRevenueOrder(order))current.total_spent+=Number(order.total||0);
  if(order.created_at&&(!current.last_order_at||new Date(order.created_at)>new Date(current.last_order_at))){
   current.last_order_at=order.created_at;
   current.full_name=order.customer_name||current.full_name;
   current.phone=order.phone||current.phone;
   current.email=order.email||current.email;
   current.city=order.city||current.city;
  }
  remember(key,current);
 });
 (profiles||[]).forEach((profile,profileIndex)=>{
  if(String(profile.role||'').toLowerCase()==='admin')return;
  const phone=String(profile.phone||'').replace(/\D/g,'');
  const email=String(profile.email||'').trim().toLowerCase();
  const key=(phone&&aliases.get('phone:'+phone))||(email&&aliases.get('email:'+email))||(phone?'phone:'+phone:email?'email:'+email:'profile:'+(profile.id||profileIndex));
  const current=directory.get(key)||{full_name:'Client',phone:'',email:'',city:'',order_count:0,total_spent:0,last_order_at:null};
  current.full_name=profile.full_name||profile.name||current.full_name;
  current.phone=profile.phone||current.phone;
  current.email=profile.email||current.email;
  current.city=profile.city||current.city;
  remember(key,current);
 });
 return [...directory.values()].sort((a,b)=>new Date(b.last_order_at||0)-new Date(a.last_order_at||0));
}
async function loadAdminData(){
 if(!db||!isAdmin)return;
 const [ordersRes,productsResult,promoRes,categoriesRes,subcategoriesRes,profilesRes,adsRes,brandsRes]=await Promise.all([
  fetchAllRows(()=>db.from("orders").select("*").order("created_at",{ascending:false}).order("id",{ascending:true})).then(data=>({data,error:null})).catch(error=>({data:null,error})),
  fetchAllRows(()=>db.from("products").select("*").order("created_at",{ascending:false}).order("id",{ascending:true})).then(data=>({data,error:null})).catch(error=>({data:null,error})),
  db.from("promotion_settings").select("*").eq("id",1).maybeSingle(),
  db.from("categories").select("*"),
  db.from("subcategories").select("*"),
  db.from("profiles").select("*"),
  db.from("advertisements").select("*").order("sort_order"),
  db.from("brands").select("*").order("sort_order")
 ]);
 if(ordersRes.error||productsResult.error){$("#admin-workspace").innerHTML=`<div class="admin-error">Impossible de charger les données : ${esc(ordersRes.error?.message||productsResult.error?.message||'Erreur Supabase')}. Vérifiez les tables orders et products ainsi que les droits Supabase.</div>`;return}
 adminOrders=ordersRes.data||[];
 adminProducts=productsResult.data||[];
 if(profilesRes.error)console.warn("Profils clients non chargés ; affichage des clients issus des commandes uniquement :",profilesRes.error.message);
 adminCustomers=buildCustomerDirectoryFromOrders(adminOrders,profilesRes.data||[]);
 adminPromo=promoRes.data||null;adminPromoError=promoRes.error?.message||null;
 adminCategoryError=categoriesRes.error?.message||subcategoriesRes.error?.message||null;
 adminCategories=(categoriesRes.data||[]).slice().sort(sortByDisplayOrder);
 adminSubcategories=(subcategoriesRes.data||[]).slice().sort(sortByDisplayOrder);
 adminAds=(adsRes.data||[]).slice().sort(sortByDisplayOrder);adminBrands=(brandsRes.data||[]).slice().sort(sortByDisplayOrder);
 if(adsRes.error)console.warn("Publicités non chargées :",adsRes.error.message);
 if(brandsRes.error)console.warn("Marques non chargées :",brandsRes.error.message);
 advertisements=adminAds;brands=adminBrands;renderAdvertisements();renderBrands();
 if(adminPromo)promoConfig=adminPromo;
 renderAdminTab();
}
function slugifyCategory(value){
 return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function renderCategoryAdmin(){
 const host=$('#admin-workspace');if(!host)return;
 if(adminCategoryError){host.innerHTML='<div class="admin-error">Impossible de charger les catégories : '+esc(adminCategoryError)+'. Vérifiez la structure et les droits Supabase.</div>';return}
 const categories=adminCategories.slice().sort(sortByDisplayOrder);
 const nextOrder=(categories.reduce((m,c)=>Math.max(m,Number(c.sort_order)||0),0)||0)+10;
 let html='<div class="admin-section-head"><div><h4>Catégories et sous-catégories</h4><p>Organisation hiérarchique du catalogue. La suppression des catégories principales est bloquée ; désactivez-les pour les masquer.</p></div><span class="admin-count">'+categories.length+' catégorie(s)</span></div>';
 html+='<section class="admin-card category-create-card"><h4>Créer une catégorie principale</h4><div class="category-create-row"><label>Nom de la catégorie<input id="new-category-name" maxlength="80" placeholder="Ex. Soins du visage"></label><label>Ordre<input id="new-category-order" type="number" step="1" value="'+nextOrder+'"></label><button class="btn btn-dark" type="button" data-category-create>Ajouter la catégorie</button></div></section>';
 categories.forEach(category=>{
  const children=adminSubcategories.filter(x=>String(x.category_id)===String(category.id)).slice().sort(sortByDisplayOrder);
  const status=category.is_active===false?'Inactive':'Active';
  html+='<section class="admin-card category-admin-card"><div class="category-admin-head"><div><span class="category-admin-kicker">CATÉGORIE PRINCIPALE</span><h4>'+esc(category.name)+'</h4><small>'+esc(category.slug||'')+' · '+status+'</small></div><span class="admin-count">'+children.length+' sous-catégorie(s)</span></div>';
  html+='<div class="category-edit-row"><label>Nom<input data-category-name="'+esc(category.id)+'" value="'+esc(category.name)+'" maxlength="80"></label><label>Ordre<input data-category-sort="'+esc(category.id)+'" type="number" step="1" value="'+Number(category.sort_order||0)+'"></label><button class="admin-edit" type="button" data-category-save="'+esc(category.id)+'">Enregistrer</button><button class="admin-edit" type="button" data-category-toggle="'+esc(category.id)+'" data-next-active="'+(category.is_active===false?'true':'false')+'">'+(category.is_active===false?'Activer':'Désactiver')+'</button></div>';
  html+='<div class="subcategory-admin-list"><div class="subcategory-admin-title"><b>Sous-catégories</b><span>Les éléments désactivés restent conservés.</span></div>';
  if(children.length){
   children.forEach(sub=>{
    const productCount=adminProducts.filter(p=>String(p.subcategory_id||'')===String(sub.id)).length;
    const parentOptions=categories.map(c=>'<option value="'+esc(c.id)+'" '+(String(c.id)===String(sub.category_id)?'selected':'')+'>'+esc(c.name)+'</option>').join('');
    html+='<div class="subcategory-admin-row"><label>Nom<input data-sub-name="'+esc(sub.id)+'" value="'+esc(sub.name)+'" maxlength="80"></label><label>Catégorie principale<select data-sub-parent="'+esc(sub.id)+'">'+parentOptions+'</select></label><label>Ordre<input data-sub-sort="'+esc(sub.id)+'" type="number" step="1" value="'+Number(sub.sort_order||0)+'"></label><span class="subcategory-product-count">'+productCount+' produit(s) dans la liste chargée</span><button class="admin-edit" type="button" data-sub-save="'+esc(sub.id)+'">Enregistrer</button><button class="admin-edit" type="button" data-sub-toggle="'+esc(sub.id)+'" data-next-active="'+(sub.is_active===false?'true':'false')+'">'+(sub.is_active===false?'Activer':'Désactiver')+'</button><button class="admin-danger" type="button" data-sub-delete="'+esc(sub.id)+'">Supprimer</button></div>';
   });
  }else html+='<p class="admin-empty">Aucune sous-catégorie enregistrée.</p>';
  html+='</div><div class="subcategory-create-row"><label>Nouvelle sous-catégorie<input data-new-sub-name="'+esc(category.id)+'" maxlength="80" placeholder="Nom de la sous-catégorie"></label><label>Ordre<input data-new-sub-order="'+esc(category.id)+'" type="number" step="1" value="'+((children.reduce((m,x)=>Math.max(m,Number(x.sort_order)||0),0)||0)+10)+'"></label><button class="btn btn-light" type="button" data-sub-create="'+esc(category.id)+'" '+(category.is_active===false?'disabled':'')+'>Ajouter la sous-catégorie</button></div>';
  html+='<p class="category-delete-block-note">Suppression de cette catégorie principale : bloquée. Pour la retirer de la boutique, utilisez « Désactiver ».</p></section>';
 });
 host.innerHTML=html;
}
async function refreshCategoryAdmin(){await loadAdminData();adminTab='categories';renderAdminTab()}
async function handleCategoryAdminClick(e){
 let el=e.target.closest('[data-category-create]');
 if(el){
  const name=$('#new-category-name')?.value.trim()||'',sort=Number($('#new-category-order')?.value||0);
  if(!name){toast('Saisissez le nom de la catégorie.');return true}
  const slug=slugifyCategory(name);if(!slug){toast('Nom de catégorie invalide.');return true}
  const {error}=await db.from('categories').insert({name,slug,sort_order:Number.isFinite(sort)?sort:0,is_active:true});
  if(error)toast('Création impossible : '+error.message);else{toast('Catégorie créée.');await refreshCategoryAdmin()}
  return true;
 }
 el=e.target.closest('[data-category-save]');
 if(el){
  const id=el.dataset.categorySave,name=$('[data-category-name="'+id+'"]')?.value.trim()||'',sort=Number($('[data-category-sort="'+id+'"]')?.value||0);
  if(!name||!slugifyCategory(name)){toast('Nom de catégorie invalide.');return true}
  const {error}=await db.from('categories').update({name,slug:slugifyCategory(name),sort_order:Number.isFinite(sort)?sort:0}).eq('id',id);
  if(error)toast('Modification impossible : '+error.message);else{toast('Catégorie mise à jour.');await refreshCategoryAdmin()}
  return true;
 }
 el=e.target.closest('[data-category-toggle]');
 if(el){
  const id=el.dataset.categoryToggle,active=el.dataset.nextActive==='true';
  const {error}=await db.from('categories').update({is_active:active}).eq('id',id);
  if(error)toast('Statut non modifié : '+error.message);else{toast(active?'Catégorie activée.':'Catégorie désactivée.');await refreshCategoryAdmin()}
  return true;
 }
 el=e.target.closest('[data-sub-create]');
 if(el){
  const parentId=el.dataset.subCreate,name=$('[data-new-sub-name="'+parentId+'"]')?.value.trim()||'',sort=Number($('[data-new-sub-order="'+parentId+'"]')?.value||0);
  const parent=adminCategories.find(c=>String(c.id)===String(parentId));
  if(!parent||parent.is_active===false){toast('Activez d’abord la catégorie principale.');return true}
  if(!name){toast('Saisissez le nom de la sous-catégorie.');return true}
  const slug=slugifyCategory(parent.slug+'-'+name);
  const {error}=await db.from('subcategories').insert({category_id:parentId,name,slug,sort_order:Number.isFinite(sort)?sort:0,is_active:true});
  if(error)toast('Création impossible : '+error.message);else{toast('Sous-catégorie créée.');await refreshCategoryAdmin()}
  return true;
 }
 el=e.target.closest('[data-sub-save]');
 if(el){
  const id=el.dataset.subSave,name=$('[data-sub-name="'+id+'"]')?.value.trim()||'',parentId=$('[data-sub-parent="'+id+'"]')?.value||'',sort=Number($('[data-sub-sort="'+id+'"]')?.value||0),parent=adminCategories.find(c=>String(c.id)===String(parentId));
  if(!name||!parent){toast('Nom ou catégorie principale invalide.');return true}
  const currentSub=adminSubcategories.find(x=>String(x.id)===String(id));
  if(currentSub&&String(currentSub.category_id)!==String(parentId)){
   const usage=await db.from('products').select('id',{count:'exact',head:true}).eq('subcategory_id',id);
   if(usage.error){toast('Vérification impossible : '+usage.error.message);return true}
   if((usage.count||0)>0){toast('Déplacement bloqué : réaffectez les produits liés avant de changer la catégorie principale.');return true}
  }
  const {error}=await db.from('subcategories').update({name,category_id:parentId,slug:slugifyCategory(parent.slug+'-'+name),sort_order:Number.isFinite(sort)?sort:0}).eq('id',id);
  if(error)toast('Modification impossible : '+error.message);else{toast('Sous-catégorie mise à jour.');await refreshCategoryAdmin()}
  return true;
 }
 el=e.target.closest('[data-sub-toggle]');
 if(el){
  const id=el.dataset.subToggle,active=el.dataset.nextActive==='true';
  const {error}=await db.from('subcategories').update({is_active:active}).eq('id',id);
  if(error)toast('Statut non modifié : '+error.message);else{toast(active?'Sous-catégorie activée.':'Sous-catégorie désactivée.');await refreshCategoryAdmin()}
  return true;
 }
 el=e.target.closest('[data-sub-delete]');
 if(el){
  const id=el.dataset.subDelete;
  if(!confirm('Supprimer cette sous-catégorie ? Les produits qui y sont rattachés doivent d’abord être réaffectés.'))return true;
  const usage=await db.from('products').select('id',{count:'exact',head:true}).eq('subcategory_id',id);
  if(usage.error){toast('Vérification impossible : '+usage.error.message);return true}
  if((usage.count||0)>0){toast('Suppression bloquée : '+usage.count+' produit(s) utilisent cette sous-catégorie. Réaffectez-les d’abord.');return true}
  const {error}=await db.from('subcategories').delete().eq('id',id);
  if(error)toast('Suppression impossible : '+error.message);else{toast('Sous-catégorie supprimée.');await refreshCategoryAdmin()}
  return true;
 }
 return false;
}
function isRevenueOrder(o){return o.status==='delivered'||o.payment_status==='paid'}
function orderDate(o){return new Date(o.created_at||Date.now())}
function customerRows(){return adminCustomers}
function filteredOrders(){const from=$("#report-from")?.value,to=$("#report-to")?.value;return adminOrders.filter(o=>{const d=orderDate(o);return (!from||d>=new Date(from+'T00:00:00'))&&(!to||d<=new Date(to+'T23:59:59'))})}
function parseCSV(text){
 const first=(text.split(/\r?\n/,1)[0]||"");
 const delimiters=[";",",","\t"];const delimiter=delimiters.sort((a,b)=>first.split(b).length-first.split(a).length)[0];
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c;}else if(c==='"'){quoted=true}else if(c===delimiter){row.push(field.trim());field=""}else if(c==='\n'){row.push(field.trim().replace(/\r$/,''));if(row.some(v=>v!==''))rows.push(row);row=[];field=""}else field+=c;}
 row.push(field.trim());if(row.some(v=>v!==''))rows.push(row);
 if(!rows.length)return [];
 const headers=rows.shift().map(h=>h.replace(/^\uFEFF/,"").trim().toLowerCase());
 return rows.map((r,index)=>{const o={_line:index+2};headers.forEach((h,i)=>o[h]=(r[i]??'').trim());return o});
}
function csvCell(v){const s=String(v??'');return /[;"\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function downloadProductCSVTemplate(){
 const firstCategory=adminCategories.filter(c=>c.is_active!==false).slice().sort(sortByDisplayOrder)[0];
 const firstSubcategory=firstCategory?adminSubcategories.filter(x=>x.is_active!==false&&String(x.category_id)===String(firstCategory.id)).slice().sort(sortByDisplayOrder)[0]:null;
 const headers=['sku','name','brand','category','subcategory','description','price','promo_price','image_url','published'];
 const sampleRow=['PRD-1001','Crème hydratante','Nivea',firstCategory?.name||'Choisir une catégorie existante',firstSubcategory?.name||'','Crème visage',85,75,'','true'];
 const newline=String.fromCharCode(13,10);
 const content=headers.map(csvCell).join(';')+newline+sampleRow.map(csvCell).join(';')+newline;
 const blob=new Blob([String.fromCharCode(0xFEFF),content],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='modele-produits-pararmidist.csv';a.click();URL.revokeObjectURL(url);
}
function csvRowToProduct(r){
 const name=r.name||'',categoryInput=(r.category||'').split('|')[0].trim(),priceRaw=r.price??'';const price=Number(priceRaw);
 if(!name||!categoryInput||priceRaw===''||!Number.isFinite(price)||price<=0)throw new Error('Nom, catégorie et prix valide sont obligatoires.');
 const categoryRecord=adminCategories.find(c=>c.is_active!==false&&slugifyCategory(c.name)===slugifyCategory(categoryInput));
 if(!categoryRecord)throw new Error('Catégorie inconnue ou inactive : '+categoryInput+'. Créez-la ou activez-la dans Administration > Catégories.');
 const subcategoryInput=(r.subcategory||'').trim();
 const subcategoryRecord=subcategoryInput?adminSubcategories.find(x=>x.is_active!==false&&String(x.category_id)===String(categoryRecord.id)&&slugifyCategory(x.name)===slugifyCategory(subcategoryInput)):null;
 if(subcategoryInput&&!subcategoryRecord)throw new Error('Sous-catégorie introuvable dans « '+categoryRecord.name+' » : '+subcategoryInput+'.');
 const out={name,category:categoryRecord.name,category_id:categoryRecord.id,subcategory_id:subcategoryRecord?subcategoryRecord.id:null,price,updated_at:new Date().toISOString()};
 for(const key of ['sku','brand','description','image_url'])if(r[key]!==undefined&&r[key]!=='')out[key]=r[key];
 if(r.promo_price!==undefined&&r.promo_price!==''){const promo=Number(r.promo_price);if(!Number.isFinite(promo)||promo<0||promo>=price)throw new Error('Prix promotionnel invalide.');out.promo_price=promo}
 // Le stock est volontairement ignore : les ventes sont independantes de tout inventaire.
 if(r.published!==undefined&&r.published!==''){const v=r.published.toLowerCase();if(!['true','false','1','0','oui','non'].includes(v))throw new Error('published doit etre true/false ou oui/non.');out.published=['true','1','oui'].includes(v)}
 return out;
}
function prepareCSVImport(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{try{const rows=parseCSV(String(reader.result||''));if(!rows.length)throw new Error('Le fichier CSV est vide.');const required=['name','category','price'];const headers=Object.keys(rows[0]||{});const missing=required.filter(k=>!headers.includes(k));if(missing.length)throw new Error('Colonnes obligatoires manquantes : '+missing.join(', '));const seen=new Set();let duplicate=0,valid=0,errors=[];const normalized=[];for(const r of rows){try{const product=csvRowToProduct(r);if(product.sku){const k=product.sku.toLowerCase();if(seen.has(k)){duplicate++;errors.push(`Ligne ${r._line} : SKU répété dans le fichier (${product.sku}).`);continue}seen.add(k)}normalized.push({...product,_line:r._line});valid++}catch(e){errors.push(`Ligne ${r._line} : ${e.message}`)}}resolve({rows:normalized,errors,duplicate,valid,total:rows.length})}catch(e){reject(e)}};reader.onerror=()=>reject(new Error('Lecture du fichier impossible.'));reader.readAsText(file,'UTF-8')})}
async function runCSVImport(){
 if(!db||!isAdmin){toast('Connexion administrateur requise.');return}
 const updateExisting=$('#csv-update-existing')?.checked===true;const btn=$('#csv-run');if(!csvImportRows.length){toast('Aucun produit valide à importer.');return}if(!confirm(`${csvImportRows.length} produit(s) vont être traités. Continuer ?`))return;
 btn.disabled=true;btn.textContent='Importation…';let inserted=0,updated=0,skipped=0,failed=csvValidationErrors.slice();const rows=csvImportRows.slice();
 try{
  const withSku=rows.filter(x=>x.sku),withoutSku=rows.filter(x=>!x.sku);
  for(let i=0;i<withSku.length;i+=100){const batch=withSku.slice(i,i+100);const skus=batch.map(x=>x.sku);let existing=[];const {data:found,error:findError}=await db.from('products').select('id,sku').in('sku',skus);if(findError)throw findError;existing=found||[];const existingMap=new Map(existing.map(x=>[String(x.sku).toLowerCase(),x]));const existingSet=new Set(existingMap.keys());let payload=batch.map(({_line,...x})=>x);if(!updateExisting){const before=payload.length;payload=payload.filter(x=>!existingSet.has(String(x.sku).toLowerCase()));skipped+=before-payload.length;}else updated+=payload.filter(x=>existingSet.has(String(x.sku).toLowerCase())).length;
   if(payload.length){const {error}=await db.from('products').upsert(payload,{onConflict:'sku'});if(error){for(const x of batch)failed.push(`Ligne ${x._line} : ${error.message}`)}else inserted+=payload.length-(updateExisting?payload.filter(x=>existingSet.has(String(x.sku).toLowerCase())).length:0)}
   btn.textContent=`Importation ${Math.min(i+100,withSku.length)}/${withSku.length+withoutSku.length}…`;
  }
  for(let i=0;i<withoutSku.length;i+=100){const batch=withoutSku.slice(i,i+100).map(({_line,...x})=>x);const {error}=await db.from('products').insert(batch);if(error)failed.push(`Produits sans SKU (lot ${Math.floor(i/100)+1}) : ${error.message}`);else inserted+=batch.length;btn.textContent=`Importation ${withSku.length+Math.min(i+100,withoutSku.length)}/${rows.length}…`}
  await loadProducts();await loadAdminData();adminTab='products';renderAdminTab();const report=[`Résultat import CSV`,`Importés : ${inserted}`,`Actualisés : ${updated}`,`Ignorés : ${skipped}`,`Erreurs : ${failed.length}`, ...failed];const blob=new Blob(['\uFEFF'+report.join('\r\n')],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='rapport-import-pararmidist.csv';a.click();URL.revokeObjectURL(url);toast(`Import terminé : ${inserted} ajouté(s), ${updated} actualisé(s), ${skipped} ignoré(s), ${failed.length} erreur(s).`);csvImportRows=[];
 }catch(e){console.error(e);toast('Import interrompu : '+(e.message||'erreur Supabase.'))}finally{if($('#csv-run')){$('#csv-run').disabled=false;$('#csv-run').textContent='Confirmer l’importation'}}
}
function populateAdminProductSubcategories(selectedId){
 const select=$('#p-subcategory'),categoryId=$('#p-category')?.value||'';if(!select)return;
 const options=adminSubcategories.filter(x=>String(x.category_id)===String(categoryId)&&(x.is_active!==false||String(x.id)===String(selectedId||''))).slice().sort(sortByDisplayOrder);
 select.innerHTML='<option value="">Aucune sous-catégorie</option>'+options.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+(x.is_active===false?' (inactive)':'')+'</option>').join('');
 if(selectedId&&options.some(x=>String(x.id)===String(selectedId)))select.value=selectedId;
}
function renderAdminTab(){
 const host=$("#admin-workspace");if(!host)return;
 document.querySelectorAll('[data-admin-tab]').forEach(b=>b.classList.toggle('active',b.dataset.adminTab===adminTab));
 const now=new Date(),monthStart=new Date(now.getFullYear(),now.getMonth(),1);
 const monthly=adminOrders.filter(o=>orderDate(o)>=monthStart),revenue=monthly.filter(isRevenueOrder).reduce((s,o)=>s+Number(o.total||0),0),customers=customerRows();
 if(adminTab==='overview'){
  const pending=adminOrders.filter(o=>o.status==='pending').length,delivered=adminOrders.filter(o=>o.status==='delivered').length;
  const top=topProducts(monthly.filter(isRevenueOrder)).slice(0,5), trend=monthlyRevenueSeries();
  host.innerHTML=`<div class="admin-kpis"><article><span>CA encaissé / livré ce mois</span><b>${money(revenue)}</b><small>Commandes livrées ou paiements confirmés</small></article><article><span>Commandes du mois</span><b>${monthly.length}</b><small>${pending} en attente · ${delivered} livrées</small></article><article><span>Clients identifiés</span><b>${customers.length}</b><small>Dédupliqués par numéro de téléphone</small></article><article><span>Catalogue publié</span><b>${adminProducts.filter(p=>p.published).length}</b><small>${adminProducts.length} produits au total</small></article></div><section class="admin-card"><div class="admin-card-head"><h4>Évolution du chiffre d’affaires</h4><small>6 derniers mois · commandes livrées ou payées</small></div><div class="admin-month-chart">${trend.map(x=>`<div class="admin-month-col"><b>${money(x.value)}</b><span class="admin-month-bar" style="height:${x.height}%"></span><small>${x.label}</small></div>`).join('')}</div></section><div class="admin-two-col"><section class="admin-card"><div class="admin-card-head"><h4>Commandes récentes</h4><button data-jump-tab="orders">Voir tout</button></div>${adminOrders.slice(0,7).map(orderRow).join('')||'<p class="admin-empty">Aucune commande enregistrée.</p>'}</section><section class="admin-card"><div class="admin-card-head"><h4>Meilleures ventes</h4><button data-jump-tab="reports">Rapports</button></div>${top.map(x=>`<div class="admin-ranking"><span>${esc(x.name)}</span><b>${x.quantity} unité(s)</b><strong>${money(x.revenue)}</strong></div>`).join('')||'<p class="admin-empty">Les ventes apparaîtront ici après les premières commandes.</p>'}</section></div><p class="admin-note">Le chiffre d'affaires est calculé sur les commandes livrées ou les paiements marqués comme payés. Les commandes annulées et en attente sont exclues. La marge bénéficiaire nécessite l'enregistrement du coût d'achat des produits.</p>`;
 } else if(adminTab==='orders'){
  host.innerHTML=`<div class="admin-section-head"><div><h4>Gestion des commandes</h4><p>Imprimez une commande ou transmettez son récapitulatif au client par Gmail ou WhatsApp.</p></div><input id="orders-search" placeholder="Rechercher client, téléphone, ville…"></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Commande</th><th>Client</th><th>Date</th><th>Total</th><th>Paiement</th><th>Statut</th><th>Actions</th></tr></thead><tbody id="orders-table-body">${adminOrders.map(orderTableRow).join('')||'<tr><td colspan="7">Aucune commande.</td></tr>'}</tbody></table></div>`;
  $("#orders-search").oninput=()=>{const q=$("#orders-search").value.toLowerCase();$("#orders-table-body").innerHTML=adminOrders.filter(o=>[o.customer_name,o.phone,o.city,String(o.id)].join(' ').toLowerCase().includes(q)).map(orderTableRow).join('')};
 } else if(adminTab==='customers'){
  host.innerHTML=`<div class="admin-section-head"><div><h4>Fichier clients</h4><p>Fiches reconstituées à partir des commandes existantes, comptes et invités confondus.</p></div><input id="customers-search" placeholder="Rechercher un client…"></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Client</th><th>Contact</th><th>Ville</th><th>Commandes</th><th>CA livré / payé</th><th>Dernière commande</th></tr></thead><tbody id="customers-table-body">${customers.map(customerTableRow).join('')||'<tr><td colspan="6">Aucun client identifié.</td></tr>'}</tbody></table></div><p class="admin-note">Les clients invités sont identifiés par leur téléphone. Les comptes authentifiés restent dans Supabase Authentication. Aucun compte client n'est créé automatiquement par ce tableau.</p>`;
  $("#customers-search").oninput=()=>{const q=$("#customers-search").value.toLowerCase();$("#customers-table-body").innerHTML=customers.filter(c=>[c.full_name,c.phone,c.email,c.city].join(' ').toLowerCase().includes(q)).map(customerTableRow).join('')};
 } else if(adminTab==='products'){
  const opts=adminCategories.filter(c=>c.is_active!==false).slice().sort(sortByDisplayOrder).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  host.innerHTML=`<div class="admin-section-head"><div><h4>Catalogue produits</h4><p>Vente directe : aucun stock n’est suivi ni contrôlé. Le prix de vente est facultatif lors d’une modification ; il reste obligatoire pour un nouveau produit.</p></div><span class="admin-count">${adminProducts.length} produits</span></div><section class="admin-card csv-import-card"><div class="admin-card-head"><h4>Importation massive CSV</h4><button type="button" id="csv-template" class="admin-edit">Télécharger le modèle CSV</button></div><p class="admin-note">Importez 1 000 produits ou plus. Colonnes : name, category, price, subcategory (facultatif), promo_price, SKU, marque, description, image_url, published. Toute colonne stock éventuelle est ignorée. Séparateur ; ou , accepté. Traitement par lots de 100.</p><div class="csv-import-controls"><label>Choisir un fichier CSV<input type="file" id="csv-file" accept=".csv,text/csv"></label><label class="csv-update-option"><input type="checkbox" id="csv-update-existing"> Actualiser les produits existants si le SKU existe</label></div><div id="csv-preview" class="csv-preview" aria-live="polite">Aucun fichier sélectionné.</div><button type="button" class="btn btn-dark" id="csv-run" disabled>Confirmer l’importation</button></section><div class="admin-product-form"><label>Nom du produit<input id="p-name" placeholder="Nom du produit" required></label><label>Catégorie principale<select id="p-category">${opts}</select></label><label>Sous-catégorie (facultatif)<select id="p-subcategory"><option value="">Aucune sous-catégorie</option></select></label><label>Prix de vente (MAD) — facultatif lors d’une modification<input id="p-price" type="number" min="0.01" step="0.01" placeholder="Vide = conserver le prix actuel"></label><label>Marque (facultatif)<input id="p-brand" placeholder="Marque"></label><label>Référence SKU (facultatif)<input id="p-sku" placeholder="Référence"></label><label>Prix promotionnel (facultatif)<input id="p-promo" type="number" min="0.01" step="0.01" placeholder="Vide si aucune promotion"></label><label>URL photo (facultatif)<input id="p-image" type="url" placeholder="https://…"></label><label class="wide">Description (facultatif)<textarea id="p-desc"></textarea></label><input id="p-id" type="hidden"><button class="btn btn-dark" id="p-save">Ajouter le produit</button><button class="btn btn-light" id="p-cancel-edit" type="button" hidden>Annuler</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Produit</th><th>Catégorie</th><th>Prix</th><th>Promotion</th><th>Publication</th><th></th></tr></thead><tbody>${adminProducts.map(p=>`<tr><td><b>${esc(p.name)}</b><small>${esc(p.sku||'Sans référence')}</small></td><td>${esc(productCategoryLabel(p))}</td><td>${money(p.price)}</td><td>${p.promo_price?money(p.promo_price):'—'}</td><td>${p.published?'Publié':'Masqué'}</td><td><button class="admin-edit" data-edit-product="${esc(p.id)}">Modifier</button> <button class="admin-danger" data-delete="${esc(p.id)}">Supprimer</button></td></tr>`).join('')||'<tr><td colspan="6">Aucun produit.</td></tr>'}</tbody></table></div>`;
  $("#p-save").onclick=saveAdminProduct;
  $("#p-cancel-edit").onclick=()=>{["p-id","p-name","p-brand","p-sku","p-price","p-promo","p-image","p-desc"].forEach(id=>$("#"+id).value="");$("#p-save").textContent="Ajouter le produit";$("#p-cancel-edit").hidden=true};
 } else if(adminTab==='categories'){
   renderCategoryAdmin();
  } else if(adminTab==='promotion'){
  const pr=adminPromo||{active:false,discount_rate:0,starts_at:null,ends_at:null};
  host.innerHTML=`${adminPromoError?`<div class="admin-error">La table de campagne n’est pas disponible. Exécutez la migration 20261122_professional_commerce.sql dans Supabase. Détail : ${esc(adminPromoError)}</div>`:''}<div class="admin-card promotion-editor"><h4>Campagne Rmi-Dist</h4><p>La remise générale s'applique uniquement aux produits sans prix promotionnel. Un article déjà en promotion ne reçoit pas une deuxième réduction.</p><label class="admin-toggle"><input id="promo-active" type="checkbox" ${pr.active?'checked':''}> Campagne active</label><label>Taux de remise (%)<input id="promo-rate" type="number" min="0" max="90" step="0.5" value="${pr.active?Number(pr.discount_rate??0):0}"></label><div class="admin-form-grid"><label>Début de la campagne<input id="promo-start" type="datetime-local" value="${toLocalInput(pr.starts_at)}"></label><label>Fin de la campagne<input id="promo-end" type="datetime-local" value="${toLocalInput(pr.ends_at)}"></label></div><button class="btn btn-dark" id="promo-save">Enregistrer la campagne</button><p class="admin-note">Le serveur recalcule les prix et la remise au moment de la commande. Le montant envoyé par le navigateur n'est jamais considéré comme fiable.</p></div>`;
  $("#promo-save").onclick=savePromotion;
 } else if(adminTab==='ads'){
  renderAdvertisementAdmin();
 } else if(adminTab==='brands'){
  renderBrandAdmin();
 } else if(adminTab==='reports'){
  host.innerHTML=`<div class="admin-section-head"><div><h4>Rapports commerciaux</h4><p>Choisissez une période pour analyser les commandes et les ventes.</p></div><button class="btn btn-light" id="report-print">Imprimer / Enregistrer en PDF</button></div><div class="report-filters"><label>Du<input id="report-from" type="date"></label><label>Au<input id="report-to" type="date"></label><button class="btn btn-dark" id="report-apply">Appliquer</button></div><div id="report-result">${renderReportHtml(adminOrders)}</div>`;
  $("#report-apply").onclick=()=>{$("#report-result").innerHTML=renderReportHtml(filteredOrders())};
  $("#report-print").onclick=()=>window.print();
 }
}
function renderAdvertisementAdmin(){
 const host=$("#admin-workspace");if(!host)return;
 let html='<div class="admin-section-head"><div><h4>Gestion des publicités</h4><p>Les annonces actives et planifiées sont affichées sur la boutique.</p></div><span class="admin-count">'+adminAds.length+' annonce(s)</span></div>';
 html+='<section class="admin-card"><h4>Ajouter une publicité</h4><div class="admin-form-grid"><label>Titre<input id="ad-new-title" maxlength="120"></label><label>Texte du bouton<input id="ad-new-button" maxlength="40" value="Découvrir"></label><label>Image URL<input id="ad-new-image" type="url" placeholder="https://..."></label><label>Lien URL<input id="ad-new-link" type="url" placeholder="https://..."></label><label>Ordre<input id="ad-new-sort" type="number" value="0"></label></div><label>Texte descriptif<textarea id="ad-new-body" rows="2"></textarea></label><label class="admin-toggle"><input id="ad-new-active" type="checkbox" checked> Publicité active</label><div class="admin-form-grid"><label>Début<input id="ad-new-start" type="datetime-local"></label><label>Fin<input id="ad-new-end" type="datetime-local"></label></div><button class="btn btn-dark" type="button" data-ad-create>Ajouter la publicité</button></section>';
 adminAds.forEach(ad=>{
  html+='<section class="admin-card"><div class="admin-section-head"><h4>'+esc(ad.title)+'</h4><span class="admin-count">'+(ad.is_active?'Active':'Inactive')+'</span></div><div class="admin-form-grid"><label>Titre<input data-ad-title="'+esc(ad.id)+'" maxlength="120" value="'+esc(ad.title)+'"></label><label>Bouton<input data-ad-button="'+esc(ad.id)+'" maxlength="40" value="'+esc(ad.button_label||'')+'"></label><label>Image URL<input data-ad-image="'+esc(ad.id)+'" type="url" value="'+esc(ad.image_url||'')+'"></label><label>Lien URL<input data-ad-link="'+esc(ad.id)+'" type="url" value="'+esc(ad.link_url||'')+'"></label><label>Ordre<input data-ad-sort="'+esc(ad.id)+'" type="number" value="'+Number(ad.sort_order||0)+'"></label></div><label>Texte<textarea data-ad-body="'+esc(ad.id)+'" rows="2">'+esc(ad.body||'')+'</textarea></label><label class="admin-toggle"><input data-ad-active="'+esc(ad.id)+'" type="checkbox" '+(ad.is_active?'checked':'')+'> Publicité active</label><div class="admin-form-grid"><label>Début<input data-ad-start="'+esc(ad.id)+'" type="datetime-local" value="'+toLocalInput(ad.starts_at)+'"></label><label>Fin<input data-ad-end="'+esc(ad.id)+'" type="datetime-local" value="'+toLocalInput(ad.ends_at)+'"></label></div><button class="admin-edit" type="button" data-ad-save="'+esc(ad.id)+'">Enregistrer</button> <button class="admin-danger" type="button" data-ad-delete="'+esc(ad.id)+'">Supprimer</button></section>';
 });
 host.innerHTML=html;
}
function renderBrandAdmin(){
 const host=$("#admin-workspace");if(!host)return;
 let html='<div class="admin-section-head"><div><h4>Gestion des marques</h4><p>Gérez les noms, logos et liens des marques affichées sur la boutique.</p></div><span class="admin-count">'+adminBrands.length+' marque(s)</span></div>';
 html+='<section class="admin-card"><h4>Ajouter une marque</h4><div class="admin-form-grid"><label>Nom<input id="brand-new-name" maxlength="120"></label><label>Logo URL<input id="brand-new-logo" type="url" placeholder="https://..."></label><label>Site web<input id="brand-new-website" type="url" placeholder="https://..."></label><label>Ordre<input id="brand-new-sort" type="number" value="0"></label></div><label class="admin-toggle"><input id="brand-new-active" type="checkbox" checked> Marque active</label><button class="btn btn-dark" type="button" data-brand-create>Ajouter la marque</button></section>';
 adminBrands.forEach(brand=>{
  html+='<section class="admin-card"><div class="admin-form-grid"><label>Nom<input data-brand-name="'+esc(brand.id)+'" maxlength="120" value="'+esc(brand.name)+'"></label><label>Logo URL<input data-brand-logo="'+esc(brand.id)+'" type="url" value="'+esc(brand.logo_url||'')+'"></label><label>Site web<input data-brand-website="'+esc(brand.id)+'" type="url" value="'+esc(brand.website_url||'')+'"></label><label>Ordre<input data-brand-sort="'+esc(brand.id)+'" type="number" value="'+Number(brand.sort_order||0)+'"></label></div><label class="admin-toggle"><input data-brand-active="'+esc(brand.id)+'" type="checkbox" '+(brand.is_active?'checked':'')+'> Marque active</label><button class="admin-edit" type="button" data-brand-save="'+esc(brand.id)+'">Enregistrer</button> <button class="admin-danger" type="button" data-brand-delete="'+esc(brand.id)+'">Supprimer</button></section>';
 });
 host.innerHTML=html;
}
function validOptionalHttpUrl(value){return !value||/^https?:\/\//i.test(value)}
async function handleMarketingAdminClick(e){
 let el=e.target.closest('[data-ad-create]');
 if(el){
  const title=$('#ad-new-title').value.trim(),image=$('#ad-new-image').value.trim(),link=$('#ad-new-link').value.trim(),start=$('#ad-new-start').value,end=$('#ad-new-end').value;
  if(title.length<2||!validOptionalHttpUrl(image)||!validOptionalHttpUrl(link)||(end&&(!start||new Date(end)<=new Date(start)))){toast('Vérifiez le titre, les URL et les dates de la publicité.');return true}
  const {error}=await db.from('advertisements').insert({title,body:$('#ad-new-body').value.trim()||null,image_url:image||null,link_url:link||null,button_label:$('#ad-new-button').value.trim()||'Découvrir',sort_order:Number($('#ad-new-sort').value||0),is_active:$('#ad-new-active').checked,starts_at:start?new Date(start).toISOString():null,ends_at:end?new Date(end).toISOString():null});
  if(error)toast('Création impossible : '+error.message);else{toast('Publicité ajoutée.');await loadAdminData()}
  return true;
 }
 el=e.target.closest('[data-ad-save]');
 if(el){
  const id=el.dataset.adSave,title=$('[data-ad-title="'+id+'"]').value.trim(),image=$('[data-ad-image="'+id+'"]').value.trim(),link=$('[data-ad-link="'+id+'"]').value.trim(),start=$('[data-ad-start="'+id+'"]').value,end=$('[data-ad-end="'+id+'"]').value;
  if(title.length<2||!validOptionalHttpUrl(image)||!validOptionalHttpUrl(link)||(end&&(!start||new Date(end)<=new Date(start)))){toast('Vérifiez le titre, les URL et les dates de la publicité.');return true}
  const {error}=await db.from('advertisements').update({title,body:$('[data-ad-body="'+id+'"]').value.trim()||null,image_url:image||null,link_url:link||null,button_label:$('[data-ad-button="'+id+'"]').value.trim()||'Découvrir',sort_order:Number($('[data-ad-sort="'+id+'"]').value||0),is_active:$('[data-ad-active="'+id+'"]').checked,starts_at:start?new Date(start).toISOString():null,ends_at:end?new Date(end).toISOString():null,updated_at:new Date().toISOString()}).eq('id',id);
  if(error)toast('Modification impossible : '+error.message);else{toast('Publicité mise à jour.');await loadAdminData()}
  return true;
 }
 el=e.target.closest('[data-ad-delete]');
 if(el){if(!confirm('Supprimer cette publicité ?'))return true;const {error}=await db.from('advertisements').delete().eq('id',el.dataset.adDelete);if(error)toast('Suppression impossible : '+error.message);else{toast('Publicité supprimée.');await loadAdminData()}return true}
 el=e.target.closest('[data-brand-create]');
 if(el){
  const name=$('#brand-new-name').value.trim(),logo=$('#brand-new-logo').value.trim(),website=$('#brand-new-website').value.trim();
  if(name.length<2||!validOptionalHttpUrl(logo)||!validOptionalHttpUrl(website)){toast('Vérifiez le nom et les URL de la marque.');return true}
  const {error}=await db.from('brands').insert({name,logo_url:logo||null,website_url:website||null,sort_order:Number($('#brand-new-sort').value||0),is_active:$('#brand-new-active').checked});
  if(error)toast('Création impossible : '+error.message);else{toast('Marque ajoutée.');await loadAdminData()}
  return true;
 }
 el=e.target.closest('[data-brand-save]');
 if(el){
  const id=el.dataset.brandSave,name=$('[data-brand-name="'+id+'"]').value.trim(),logo=$('[data-brand-logo="'+id+'"]').value.trim(),website=$('[data-brand-website="'+id+'"]').value.trim();
  if(name.length<2||!validOptionalHttpUrl(logo)||!validOptionalHttpUrl(website)){toast('Vérifiez le nom et les URL de la marque.');return true}
  const {error}=await db.from('brands').update({name,logo_url:logo||null,website_url:website||null,sort_order:Number($('[data-brand-sort="'+id+'"]').value||0),is_active:$('[data-brand-active="'+id+'"]').checked,updated_at:new Date().toISOString()}).eq('id',id);
  if(error)toast('Modification impossible : '+error.message);else{toast('Marque mise à jour.');await loadAdminData()}
  return true;
 }
 el=e.target.closest('[data-brand-delete]');
 if(el){if(!confirm('Supprimer cette marque ?'))return true;const {error}=await db.from('brands').delete().eq('id',el.dataset.brandDelete);if(error)toast('Suppression impossible : '+error.message);else{toast('Marque supprimée.');await loadAdminData()}return true}
 return false;
}
function toLocalInput(v){if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function monthlyRevenueSeries(){const now=new Date(),rows=[];for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),next=new Date(d.getFullYear(),d.getMonth()+1,1);const value=adminOrders.filter(o=>isRevenueOrder(o)&&orderDate(o)>=d&&orderDate(o)<next).reduce((s,o)=>s+Number(o.total||0),0);rows.push({label:d.toLocaleDateString('fr-MA',{month:'short'}),value})}const max=Math.max(1,...rows.map(x=>x.value));return rows.map(x=>({...x,height:Math.max(4,Math.round(x.value/max*100))}))}
function orderRow(o){return `<div class="admin-row"><span><b>${esc(o.customer_name||'Client')}</b><br><small>${esc(o.phone||'')} · ${esc(o.city||'')} · ${new Date(o.created_at).toLocaleDateString('fr-MA')}</small></span><strong>${money(o.total)}</strong><span class="status-pill">${esc(statusLabel(o.status))}</span></div>`}
function orderTableRow(o){return `<tr><td><b>${esc(String(o.id).slice(0,8).toUpperCase())}</b><small>${esc(o.payment_reference||'')}</small></td><td>${esc(o.customer_name||'')}<small>${esc(o.phone||'')} · ${esc(o.city||'')}</small></td><td>${new Date(o.created_at).toLocaleDateString('fr-MA')}</td><td><b>${money(o.total)}</b><small>${Number(o.discount_amount||0)>0?`Remise ${money(o.discount_amount)}`:''}</small></td><td>${esc(o.payment_status||o.payment_method||'—')}</td><td><select data-order-status="${esc(o.id)}">${ORDER_STATUSES.map(s=>`<option value="${s}" ${o.status===s?'selected':''}>${statusLabel(s)}</option>`).join('')}</select></td><td class="order-actions"><button class="admin-edit" type="button" data-print-order="${esc(o.id)}">Imprimer</button><button class="admin-edit" type="button" data-email-order="${esc(o.id)}" ${o.email?'':'disabled title="Aucune adresse e-mail enregistrée"'}>Gmail</button><button class="admin-edit" type="button" data-whatsapp-order="${esc(o.id)}" ${o.phone?'':'disabled title="Aucun téléphone enregistré"'}>WhatsApp</button></td></tr>`}
function orderItemsForMessage(o){
 const items=Array.isArray(o.items)?o.items:[];
 return items.map(i=>`• ${i.name||'Produit'} × ${Number(i.quantity||1)} : ${money(i.line_total??(Number(i.unit_price||0)*Number(i.quantity||1)))}`).join("\n")||"Détail des produits non disponible.";
}
function orderReference(o){return o.order_number||`PRD-${String(o.id).slice(0,8).toUpperCase()}`}
function orderShareText(o){
 const date=o.created_at?new Date(o.created_at).toLocaleString('fr-MA'):'—';
 return `Rmi-Dist — Récapitulatif de commande\nCommande : ${orderReference(o)}\nDate : ${date}\nClient : ${o.customer_name||'Client'}\nTéléphone : ${o.phone||'—'}\nE-mail : ${o.email||'—'}\nAdresse : ${o.address||'—'}, ${o.city||''}\n\nArticles :\n${orderItemsForMessage(o)}\n\nSous-total : ${money(o.subtotal_before_discount??o.subtotal??o.total)}\nRemise : ${money(o.discount_amount||0)}\nTotal à payer : ${money(o.total)}\nPaiement : ${o.payment_method||'—'}\nÉtat : ${statusLabel(o.status)}\n\nMerci pour votre confiance.`;
}
function normalizedWhatsAppNumber(phone){
 let n=String(phone||'').replace(/\D/g,'');
 if(n.startsWith('00'))n=n.slice(2);
 if(n.startsWith('0'))n='212'+n.slice(1);
 if(n.length===9 && /^[5-7]/.test(n))n='212'+n;
 return n;
}
function printOrder(o){
 const w=window.open('','_blank','width=850,height=900');
 if(!w){toast('Autorisez les fenêtres pop-up pour imprimer la commande.');return}
 const rows=(Array.isArray(o.items)?o.items:[]).map(i=>`<tr><td>${esc(i.name||'Produit')}</td><td>${Number(i.quantity||1)}</td><td>${money(i.unit_price||0)}</td><td>${money(i.line_total??(Number(i.unit_price||0)*Number(i.quantity||1)))}</td></tr>`).join('');
 const content=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Commande ${esc(orderReference(o))}</title><style>body{font:14px Arial,sans-serif;color:#28202a;margin:36px}h1{color:#7b173c;margin-bottom:4px}.muted{color:#766b73}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}th{background:#f8eef2}.totals{margin-left:auto;width:300px}.totals div{display:flex;justify-content:space-between;padding:6px}.grand{font-size:19px;font-weight:bold;border-top:2px solid #7b173c;margin-top:8px;padding-top:12px}.contact{margin-top:28px;white-space:pre-line}@media print{button{display:none}}</style></head><body><h1>Rmi-Dist</h1><div class="muted">Bon de commande</div><h2>${esc(orderReference(o))}</h2><p>Date : ${esc(o.created_at?new Date(o.created_at).toLocaleString('fr-MA'):'—')}</p><h3>Informations client</h3><p>${esc(o.customer_name||'Client')}<br>${esc(o.phone||'')}<br>${esc(o.email||'')}<br>${esc(o.address||'')} ${esc(o.city||'')}</p><h3>Articles commandés</h3><table><thead><tr><th>Produit</th><th>Qté</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Sous-total</span><b>${money(o.subtotal_before_discount??o.subtotal??o.total)}</b></div><div><span>Remise</span><b>− ${money(o.discount_amount||0)}</b></div><div class="grand"><span>Total à payer</span><span>${money(o.total)}</span></div></div><p class="contact">Paiement : ${esc(o.payment_method||'—')}<br>Statut : ${esc(statusLabel(o.status))}<br>Notes : ${esc(o.notes||'—')}</p><p class="muted">Merci pour votre confiance.</p><script>window.onload=()=>window.print()<\/script></body></html>`;
 w.document.open();w.document.write(content);w.document.close();
}
function customerTableRow(c){return `<tr><td><b>${esc(c.full_name||'Client')}</b></td><td>${esc(c.phone||'')}<small>${esc(c.email||'')}</small></td><td>${esc(c.city||'')}</td><td>${Number(c.order_count||0)}</td><td><b>${money(c.total_spent)}</b></td><td>${c.last_order_at?new Date(c.last_order_at).toLocaleDateString('fr-MA'):'—'}</td></tr>`}
function topProducts(orders){const map=new Map();orders.forEach(o=>(Array.isArray(o.items)?o.items:[]).forEach(i=>{const k=i.product_id||i.name;const x=map.get(k)||{name:i.name||'Produit',quantity:0,revenue:0};x.quantity+=Number(i.quantity||0);x.revenue+=Number(i.line_total??(Number(i.unit_price||0)*Number(i.quantity||0)));map.set(k,x)}));return [...map.values()].sort((a,b)=>b.quantity-a.quantity)}
function renderReportHtml(orders){const paid=orders.filter(isRevenueOrder),revenue=paid.reduce((s,o)=>s+Number(o.total||0),0),discount=orders.reduce((s,o)=>s+Number(o.discount_amount||0),0),avg=paid.length?revenue/paid.length:0;return `<div class="admin-kpis"><article><span>CA livré / payé</span><b>${money(revenue)}</b></article><article><span>Commandes</span><b>${orders.length}</b></article><article><span>Panier moyen encaissé</span><b>${money(avg)}</b></article><article><span>Remises accordées</span><b>${money(discount)}</b></article></div><div class="admin-card"><h4>Produits les plus vendus</h4>${topProducts(orders.filter(isRevenueOrder)).slice(0,15).map(x=>`<div class="admin-ranking"><span>${esc(x.name)}</span><b>${x.quantity} unité(s)</b><strong>${money(x.revenue)}</strong></div>`).join('')||'<p class="admin-empty">Aucune vente sur cette période.</p>'}</div><p class="admin-note">Le chiffre d'affaires est fondé sur les commandes livrées ou payées. Les montants historiques antérieurs à la nouvelle migration ne contiendront pas de champ de remise séparé. La marge nette n'est pas calculée car les coûts d'achat ne sont pas encore enregistrés.</p>`}
async function saveAdminProduct(){
 const name=$('#p-name').value.trim(),categoryId=$('#p-category').value,subcategoryId=$('#p-subcategory')?.value||'',priceRaw=$('#p-price').value.trim(),promoRaw=$('#p-promo').value.trim(),promo=promoRaw===''?null:Number(promoRaw);
 const productId=$('#p-id').value;
 const existing=productId?adminProducts.find(x=>String(x.id)===productId):null;
 const category=adminCategories.find(c=>String(c.id)===String(categoryId)&&c.is_active!==false);
 const subcategory=subcategoryId?adminSubcategories.find(x=>String(x.id)===String(subcategoryId)&&String(x.category_id)===String(categoryId)&&(x.is_active!==false||(existing&&String(existing.subcategory_id)===String(subcategoryId)))):null;
 const price=priceRaw===''?Number(existing?.price):Number(priceRaw);
 if(!name||!category|| (subcategoryId&&!subcategory) || !Number.isFinite(price)||price<=0){
  toast(priceRaw===''&&!existing?'Le prix de vente est nécessaire pour créer un nouveau produit. Lors d’une modification, laissez le champ vide pour conserver le prix actuel.':'Nom, catégorie principale, sous-catégorie cohérente et prix valide sont obligatoires.');
  return;
 }
 if(promo!==null&&(!Number.isFinite(promo)||promo<=0||promo>=price)){toast('Le prix promotionnel doit être supérieur à 0 et inférieur au prix normal.');return}
 const payload={name,category:category.name,category_id:category.id,subcategory_id:subcategory?subcategory.id:null,price,brand:$('#p-brand').value.trim()||null,sku:$('#p-sku').value.trim()||null,promo_price:promo,image_url:$('#p-image').value.trim()||null,description:$('#p-desc').value.trim()||null,published:existing?existing.published:true};
 const result=productId?await db.from('products').update(payload).eq('id',productId):await db.from('products').insert(payload);
 if(result.error){toast('Erreur : '+result.error.message);return}toast(productId?'Produit modifié.':'Produit ajouté.');await loadProducts();await loadAdminData();adminTab='products';renderAdminTab();
}
async function savePromotion(){
 const rate=Number($("#promo-rate").value),active=$("#promo-active").checked,start=$("#promo-start").value||null,end=$("#promo-end").value||null;
 if(!Number.isFinite(rate)||rate<0||rate>90){toast('Le taux doit être compris entre 0 et 90 %.');return}
 if(start&&end&&new Date(end)<=new Date(start)){toast('La date de fin doit être après la date de début.');return}
 const payload={active,discount_rate:rate,starts_at:start?new Date(start).toISOString():null,ends_at:end?new Date(end).toISOString():null,updated_at:new Date().toISOString()};
 const {error}=await db.from('promotion_settings').upsert({id:1,...payload});if(error){toast('Impossible d’enregistrer la campagne : '+error.message);return}
 toast('Campagne enregistrée.');await loadPromoConfig();await loadAdminData();adminTab='promotion';renderAdminTab();renderCart();renderProducts();
}
document.addEventListener('change',async e=>{
 if(e.target.id==='p-category')populateAdminProductSubcategories(null);
 if(e.target.id==='csv-file'){const preview=$('#csv-preview'),run=$('#csv-run');csvImportRows=[];csvValidationErrors=[];run.disabled=true;if(!e.target.files?.[0]){preview.textContent='Aucun fichier sélectionné.';return}csvImportFileName=e.target.files[0].name;preview.textContent='Analyse du fichier…';try{const result=await prepareCSVImport(e.target.files[0]);csvImportRows=result.rows;csvValidationErrors=result.errors;const sample=result.rows.slice(0,20);preview.innerHTML=`<b>${esc(csvImportFileName)}</b><p>${result.total} ligne(s) détectée(s) · ${result.valid} valide(s) · ${result.duplicate} doublon(s) interne(s)</p><p>${result.errors.length?`${result.errors.length} erreur(s) détectée(s)`:'Aucune erreur de validation.'}</p><div class="csv-preview-table"><table><thead><tr><th>Ligne</th><th>SKU</th><th>Nom</th><th>Catégorie</th><th>Prix</th></tr></thead><tbody>${sample.map(r=>`<tr><td>${r._line}</td><td>${esc(r.sku||'—')}</td><td>${esc(r.name)}</td><td>${esc(r.category)}</td><td>${esc(r.price)}</td></tr>`).join('')}</tbody></table></div>${result.errors.length?`<details><summary>Voir les erreurs</summary><ul>${result.errors.slice(0,50).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}`;run.disabled=!result.rows.length}catch(err){preview.textContent=err.message;run.disabled=true}}
 const status=e.target.closest('[data-order-status]');
 if(status&&db&&isAdmin){const {error}=await db.from('orders').update({status:status.value}).eq('id',status.dataset.orderStatus);if(error){toast('Statut non modifié : '+error.message);await loadAdminData()}else{const order=adminOrders.find(x=>String(x.id)===status.dataset.orderStatus);if(order)order.status=status.value;toast('Statut de commande mis à jour.');renderAdminTab()}}
});
document.addEventListener("click",async e=>{
 if(e.target.closest("#place-order")){await submitOrder();return}
 const favorite=e.target.closest("[data-favorite]");if(favorite){toggleFavorite(favorite.dataset.favorite);return}
  if(db&&isAdmin&&await handleCategoryAdminClick(e))return;
  if(db&&isAdmin&&await handleMarketingAdminClick(e))return;
 const printBtn=e.target.closest('[data-print-order]');
 if(printBtn){const order=adminOrders.find(o=>String(o.id)===printBtn.dataset.printOrder);if(order)printOrder(order);return}
 const emailBtn=e.target.closest('[data-email-order]');
 if(emailBtn){const order=adminOrders.find(o=>String(o.id)===emailBtn.dataset.emailOrder);if(order){if(!order.email){toast("Aucune adresse e-mail n'est enregistrée pour ce client.");return}const subject=encodeURIComponent(`Rmi-Dist — commande ${orderReference(order)}`);const body=encodeURIComponent(orderShareText(order));window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(order.email)}&su=${subject}&body=${body}`,'_blank','noopener')}return}
 const whatsappBtn=e.target.closest('[data-whatsapp-order]');
 if(whatsappBtn){const order=adminOrders.find(o=>String(o.id)===whatsappBtn.dataset.whatsappOrder);if(order){const phone=normalizedWhatsAppNumber(order.phone);if(!phone){toast("Aucun numéro de téléphone valide n'est enregistré.");return}window.open(`https://wa.me/${phone}?text=${encodeURIComponent(orderShareText(order))}`,'_blank','noopener')}return}
 const template=e.target.closest('#csv-template');if(template){downloadProductCSVTemplate();return}
 const csvRun=e.target.closest('#csv-run');if(csvRun){await runCSVImport();return}
 const tab=e.target.closest('[data-admin-tab]');if(tab){adminTab=tab.dataset.adminTab;renderAdminTab();return}
 const jump=e.target.closest('[data-jump-tab]');if(jump){adminTab=jump.dataset.jumpTab;renderAdminTab();return}
 if(e.target.closest("#checkout-close")||e.target.id==="checkout-backdrop")checkoutModal(false);
 const add=e.target.closest("[data-add]");if(add)addCart(add.dataset.add);
 const qty=e.target.closest("[data-qty]");if(qty){const l=cart.find(x=>x.id===qty.dataset.qty);if(l){l.qty+=Number(qty.dataset.delta);if(l.qty<=0)cart=cart.filter(x=>x.id!==l.id);saveCart()}}
 const rem=e.target.closest("[data-remove]");if(rem){cart=cart.filter(x=>x.id!==rem.dataset.remove);saveCart()}
 const edit=e.target.closest('[data-edit-product]');if(edit&&db&&isAdmin){const product=adminProducts.find(x=>String(x.id)===edit.dataset.editProduct);if(product){adminTab='products';renderAdminTab();$("#p-id").value=product.id;$("#p-name").value=product.name||'';$("#p-category").value=product.category_id||adminCategories.find(c=>c.name===product.category)?.id||"";populateAdminProductSubcategories(product.subcategory_id||null);$("#p-price").value=product.price??'';$("#p-brand").value=product.brand||'';$("#p-sku").value=product.sku||'';$("#p-promo").value=product.promo_price??'';$("#p-image").value=product.image_url||'';$("#p-desc").value=product.description||'';$("#p-save").textContent='Enregistrer les modifications';$("#p-cancel-edit").hidden=false;$("#p-name").focus()}return}
 const del=e.target.closest("[data-delete]");if(del&&db&&isAdmin){if(confirm("Supprimer ce produit ?")){const {error}=await db.from("products").delete().eq("id",del.dataset.delete);if(error)toast(error.message);else{await loadProducts();await loadAdminData();adminTab="products";renderAdminTab();toast("Produit supprimé.")}}}
 const cat=e.target.closest("[data-category]");if(cat){const raw=cat.dataset.category;const match=adminCategories.find(c=>slugifyCategory(c.name)===slugifyCategory(raw))||categoryCatalog.find(c=>slugifyCategory(c.name)===slugifyCategory(raw))||(String(raw).toLowerCase().includes("maman")||String(raw).toLowerCase().includes("bébé")?categoryCatalog.find(c=>/maman|bébé/i.test(c.name)):null);$("#category-filter").value=match?"cat:"+match.id:raw;renderProducts();$("#boutique").scrollIntoView()}
});
$("#search").addEventListener("input",renderProducts);$("#search").addEventListener("keydown",e=>{if(e.key==="Enter"){recordSearchResults();$("#boutique").scrollIntoView({behavior:"smooth"})}});$("#search-submit").addEventListener("click",recordSearchResults);$("#category-filter").addEventListener("change",renderProducts);$("#sort").addEventListener("change",renderProducts);
$("#cart-open").onclick=()=>drawer(true);$("#account-open").onclick=async()=>{await refreshAuth();$("#account-modal").classList.add("open");$("#account-backdrop").classList.add("open");accountPanel()};$("#account-backdrop").onclick=()=>{$("#account-modal").classList.remove("open");$("#account-backdrop").classList.remove("open")};$("#account-close").onclick=()=>{$("#account-modal").classList.remove("open");$("#account-backdrop").classList.remove("open")};$("#drawer-backdrop").onclick=()=>drawer(false);document.querySelectorAll("[data-close]").forEach(x=>x.onclick=()=>drawer(false));
$("#checkout").onclick=startWebsiteOrder;$("#c-city").addEventListener("input",renderCheckoutPriceSummary);$("#admin-open").onclick=()=>{modal(true);adminLogin()};$("#modal-backdrop").onclick=()=>modal(false);document.querySelectorAll("[data-modal-close]").forEach(x=>x.onclick=()=>modal(false));
$("#menu-toggle").onclick=()=>$("#main-nav").classList.toggle("show");document.querySelectorAll("#main-nav a").forEach(a=>a.onclick=()=>$("#main-nav").classList.remove("show"));
$("#year").textContent=new Date().getFullYear();loadProducts();renderCart();refreshAuth();if(db){loadPromoConfig().then(()=>{renderProducts();renderCart()});db.auth.onAuthStateChange(()=>refreshAuth())}
if(!configured())console.info("Mode aperçu local actif. Consultez README.md pour connecter Supabase.");


/* Langue FR/AR et accueil vocal unique */
const RD_TRANSLATIONS = {
 "Accueil":"الرئيسية","Cosmétiques & Beauté":"التجميل والجمال","Soins dermatologiques":"العناية الجلدية","Parapharmacie":"شبه الصيدلة","Maman & Bébé":"الأم والطفل","Bien-être":"الصحة والرفاه","Soins capillaires":"العناية بالشعر","Produits naturels":"منتجات طبيعية","Promotions":"العروض","Contact":"اتصل بنا","Compte":"حسابي","Panier":"السلة","Rechercher un produit...":"ابحث عن منتج...","Découvrir notre univers →":"اكتشف عالمنا ←","Prenez soin de vous,":"اعتنِ بنفسك،","naturellement.":"بطبيعية.","Livraison rapide":"توصيل سريع","Qualité garantie":"جودة مضمونة","Service client":"خدمة العملاء","Nos Catégories":"فئاتنا","Produits en vedette":"منتجات مميزة","Toutes les catégories":"كل الفئات","À découvrir":"اكتشف","Prix croissant":"السعر تصاعدياً","Prix décroissant":"السعر تنازلياً","Nom A–Z":"الاسم أ–ي","Votre panier":"سلتك","Total estimatif":"المجموع التقديري","Passer ma commande":"إتمام الطلب","Vos coordonnées":"معلوماتك","Nom complet *":"الاسم الكامل *","Téléphone *":"الهاتف *","Adresse e-mail (pour la facture)":"البريد الإلكتروني (للفاتورة)","Ville *":"المدينة *","Adresse de livraison *":"عنوان التوصيل *","Notes (facultatif)":"ملاحظات (اختياري)","Mode de paiement *":"طريقة الدفع *","COD — Paiement à la livraison":"الدفع عند الاستلام COD","CMI — Paiement en ligne":"الدفع الإلكتروني CMI","Confirmer ma commande":"تأكيد الطلب","À VOTRE ÉCOUTE":"نحن في خدمتكم","Une question ?":"هل لديك سؤال؟","Nous sommes là.":"نحن هنا لمساعدتك.","Boutique":"المتجر","À propos":"من نحن","Confidentialité":"الخصوصية"
};
const RD_REVERSE_TRANSLATIONS=Object.fromEntries(Object.entries(RD_TRANSLATIONS).map(([fr,ar])=>[ar,fr]));
function setSiteLanguage(lang){
 const ar=lang==="ar";document.documentElement.lang=ar?"ar":"fr";document.document.documentElement.dir=ar?"rtl":"ltr";
 document.querySelectorAll("#lang-fr,#lang-ar").forEach(b=>b.setAttribute("aria-pressed",String((b.id==="lang-ar")===ar)));
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;
 while((node=walker.nextNode())){const raw=node.nodeValue,trim=raw.trim();if(!trim)continue;const translated=ar?RD_TRANSLATIONS[trim]:RD_REVERSE_TRANSLATIONS[trim];if(translated)node.nodeValue=raw.replace(trim,translated);}
 document.querySelectorAll("input[placeholder],textarea[placeholder]").forEach(el=>{const t=ar?RD_TRANSLATIONS[el.placeholder]:RD_REVERSE_TRANSLATIONS[el.placeholder];if(t)el.placeholder=t});
 localStorage.setItem("rmi-dist-language",ar?"ar":"fr");
}
document.addEventListener("click",e=>{if(e.target.closest("#lang-fr"))setSiteLanguage("fr");if(e.target.closest("#lang-ar"))setSiteLanguage("ar")});
(function firstArabicVoicePrompt(){
 if(localStorage.getItem("rmi-dist-arabic-prompted")==="yes")return;
 localStorage.setItem("rmi-dist-arabic-prompted","yes");
 const ask=()=>{if(!("speechSynthesis" in window))return;const utterance=new SpeechSynthesisUtterance("هل تريد متابعة التصفح باللغة العربية؟");utterance.lang="ar-SA";utterance.rate=.88;window.speechSynthesis.speak(utterance);utterance.onend=()=>{const yes=window.confirm("هل تريد متابعة التصفح باللغة العربية؟");if(yes)setSiteLanguage("ar")}};
 if(document.readyState==="complete")setTimeout(ask,1200);else window.addEventListener("load",()=>setTimeout(ask,1200),{once:true});
})();
const savedLanguage=localStorage.getItem("rmi-dist-language");if(savedLanguage)setSiteLanguage(savedLanguage);
