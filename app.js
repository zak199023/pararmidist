/* Rmi-Dist storefront. Configure Supabase in this file before launch. */
const CONFIG = { supabaseUrl: "https://hzosrdvaajjfenbzjxhg.supabase.co", supabaseAnonKey: "sb_publishable_AF7DhI63sGlRQXtnGZ3l-w_9EBLu1yQ", whatsapp: "212660622369" };
const money = n => new Intl.NumberFormat("fr-MA",{style:"currency",currency:"MAD"}).format(Number(n||0));
const $ = s => document.querySelector(s);
let db = null, products = [], cart = JSON.parse(localStorage.getItem("prd-cart")||"[]"), isAdmin = false;
let promoConfig = {active:false, discount_rate:5, starts_at:null, ends_at:null};
let promoConfigLoaded = false;
let adminOrders = [], adminProducts = [], adminCustomers = [], adminPromo = null, adminPromoError = null, adminAdvertisements = [], adminTab = "overview";
let csvImportRows = [], csvImportFileName = "", csvValidationErrors = [];
const sample = [
 {id:"demo-1",name:"Sérum éclat visage",brand:"Sélection beauté",category:"Cosmétiques & Beauté",description:"Un essentiel pour compléter votre routine beauté.",price:189,promo_price:null,image_url:"",sku:"PRD-001",stock:10,published:true},
 {id:"demo-2",name:"Crème hydratante",brand:"Soin quotidien",category:"Soins dermatologiques",description:"Une texture confortable pour le soin quotidien.",price:145,promo_price:129,image_url:"",sku:"PRD-002",stock:10,published:true},
 {id:"demo-3",name:"Gel nettoyant doux",brand:"Hygiène",category:"Parapharmacie",description:"Un geste simple dans votre routine d'hygiène.",price:99,promo_price:null,image_url:"",sku:"PRD-003",stock:10,published:true},
 {id:"demo-4",name:"Soin douceur bébé",brand:"Bébé & Maman",category:"Bébé & Maman",description:"Un produit douceur pour les petits moments.",price:119,promo_price:null,image_url:"",sku:"PRD-004",stock:10,published:true}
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
 const hasProductPromo=p.promo_price!==null&&p.promo_price!==undefined&&Number(p.promo_price)>0;
 const base=hasProductPromo?Number(p.promo_price):Number(p.price);
 const hasReferenceDiscount=p.price_mode==="automatic"&&Number(p.competitor_reference_price)>base;
 const compareAt=hasProductPromo?Number(p.price):(hasReferenceDiscount?Number(p.competitor_reference_price):Number(p.price));
 const rate=(!hasProductPromo&&!hasReferenceDiscount&&promoIsActive()&&isVerifiedLacdpProduct(p))?Number(promoConfig.discount_rate||5):0;
 const final=Math.round((base*(1-rate/100)+Number.EPSILON)*100)/100;
 return {base,final,rate,hasProductPromo,hasReferenceDiscount,compareAt,saving:Math.round((base-final+Number.EPSILON)*100)/100};
}
async function loadPromoConfig(){
 if(!db)return;
 const {data,error}=await db.from("promotion_settings").select("active,discount_rate,starts_at,ends_at").eq("id",1).maybeSingle();
 if(!error&&data){promoConfig=data;promoConfigLoaded=true}else{promoConfig={active:false,discount_rate:5,starts_at:null,ends_at:null};promoConfigLoaded=false;if(error)console.warn("Paramètres promotionnels non chargés :",error.message)}
}
async function loadProducts(){
 if(db){
  const all=[];let start=0,batch=1000,failed=null;
  while(true){const {data,error}=await db.from("products").select("*").eq("published",true).order("is_featured",{ascending:false}).order("featured_sort",{ascending:true}).order("created_at",{ascending:false}).range(start,start+batch-1);if(error){failed=error;break}all.push(...(data||[]));if(!data||data.length<batch)break;start+=batch}
  if(failed){console.error(failed);toast("Impossible de charger le catalogue.");products=[]}else products=all;
 }else products=sample;
 renderProducts();
}
async function loadAdvertisements(){
 if(!db)return;
 const now=new Date().toISOString();
 const {data,error}=await db.from("advertisements").select("*").eq("is_active",true).order("sort_order",{ascending:true}).order("created_at",{ascending:false});
 if(error){console.warn("Annonces indisponibles :",error.message);return}
 const host=$("#advertisements");if(!host)return;
 const rows=(data||[]).filter(a=>(!a.starts_at||new Date(a.starts_at)<=new Date(now))&&(!a.ends_at||new Date(a.ends_at)>new Date(now)));
 host.innerHTML=rows.length?rows.map(a=>`<article class="ad-card">${a.image_url?`<img src="${esc(a.image_url)}" alt="${esc(a.title)}" loading="lazy">`:""}<div><p class="eyebrow">À LA UNE</p><h3>${esc(a.title)}</h3>${a.body?`<p>${esc(a.body)}</p>`:""}${a.link_url?`<a class="btn btn-dark" href="${esc(a.link_url)}" target="_blank" rel="noopener noreferrer">${esc(a.button_label||"Découvrir")}</a>`:""}</div></article>`).join(""):"";
 host.hidden=!rows.length;
}
function isVerifiedLacdpProduct(p){
 if(p?.lacdp_verified!==true||!p?.source_url)return false;
 try{const u=new URL(p.source_url);return ["lacdp.ma","www.lacdp.ma"].includes(u.hostname.toLowerCase())&&u.protocol==="https:"}catch{return false}
}
function renderWeeklyOffers(){
 const host=$("#weekly-offers");if(!host)return;
 const offers=products.filter(p=>p.is_featured===true&&p.published!==false&&Number(p.stock||0)>0&&isVerifiedLacdpProduct(p)).sort((a,b)=>Number(a.featured_sort||0)-Number(b.featured_sort||0));
 host.innerHTML=offers.length?offers.map(p=>{const pi=priceInfo(p);return '<article class="product-card is-featured"><div class="product-image">'+(p.image_url?'<img src="'+esc(p.image_url)+'" alt="'+esc(p.name)+'" loading="lazy">':'<div class="product-placeholder">✿</div>')+'<span class="featured-tag">Offre de la semaine</span></div><div class="product-info"><div class="product-brand">'+esc(p.brand||"Rmi-Dist")+'</div><div class="product-name">'+esc(p.name)+'</div><div class="product-meta">'+esc(p.category||"")+(productPackLabel(p)?' · '+esc(productPackLabel(p)):'')+'</div><button class="product-detail-link" type="button" data-product-detail="'+esc(p.id)+'">Voir la description</button><div class="product-buy"><div class="price">'+money(pi.base)+((pi.hasProductPromo&&pi.compareAt>pi.base||pi.hasReferenceDiscount)?' <span class="old-price">'+money(pi.compareAt)+'</span>':'')+'</div><button class="mini-btn" data-add="'+esc(p.id)+'"'+(Number(p.stock||0)<=0?' disabled':'')+'>'+(Number(p.stock||0)<=0?'Indisponible':'Ajouter +')+'</button></div></div></article>'}).join(''):'<div class="empty">Nos prochaines offres seront bientôt disponibles.</div>';
 host.hidden=false;
}
function renderProducts(){
 const q=$("#search").value.toLowerCase(),cat=$("#category-filter").value,sort=$("#sort").value;
 let list=products.filter(p=>{const matchesQuery=!q||[p.name,p.brand,p.category,p.sku].join(" ").toLowerCase().includes(q);const matchesCategory=!cat||(cat==="__promotions__"?(isVerifiedLacdpProduct(p)&&(Number(p.promo_price)>0||(!p.promo_price&&promoIsActive()))):p.category===cat);return matchesQuery&&matchesCategory});
 if(sort==="price-asc")list.sort((a,b)=>Number(b.is_featured===true)-Number(a.is_featured===true)||priceInfo(a).final-priceInfo(b).final);
 if(sort==="price-desc")list.sort((a,b)=>Number(b.is_featured===true)-Number(a.is_featured===true)||priceInfo(b).final-priceInfo(a).final);
 if(sort==="name")list.sort((a,b)=>Number(b.is_featured===true)-Number(a.is_featured===true)||a.name.localeCompare(b.name,"fr"));
 $("#product-total").textContent=`${list.length} produit(s)`;
 renderWeeklyOffers();
 $("#products").innerHTML=list.length?list.map(p=>{const pi=priceInfo(p);return `<article class="product-card ${p.is_featured?"is-featured":""}"><div class="product-image">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">`:`<div class="product-placeholder">✿</div>`}${p.is_featured?`<span class="featured-tag">Offre de la semaine</span>`:""}${Number(p.stock||0)<=0?`<span class="stock-tag stock-out">Rupture de stock</span>`:Number(p.stock)<=5?`<span class="stock-tag stock-low">Stock faible</span>`:""}</div><div class="product-info"><div class="product-brand">${esc(p.brand||"Rmi-Dist")}</div><div class="product-name">${esc(p.name)}</div><div class="product-meta">${esc(p.category||"")}</div>${productPackLabel(p)?`<div class="product-pack-label">${esc(productPackLabel(p))}</div>`:""}<button class="product-detail-link" type="button" data-product-detail="${esc(p.id)}">Voir la description</button><div class="product-buy"><div class="price">${money(pi.base)} ${(pi.hasProductPromo&&pi.compareAt>pi.base||pi.hasReferenceDiscount)?`<span class="price-discount-note">−${Math.round((1-pi.base/pi.compareAt)*100)}%</span>`:pi.rate?`<span class="price-discount-note">−${pi.rate}% au panier</span>`:""} ${(pi.hasProductPromo&&pi.compareAt>pi.base||pi.hasReferenceDiscount)?`<span class="old-price">${money(pi.compareAt)}</span>`:""}</div><button class="mini-btn" data-add="${esc(p.id)}" ${Number(p.stock||0)<=0?"disabled":""}>${Number(p.stock||0)<=0?"Indisponible":"Ajouter +"}</button></div></div></article>`}).join(''):'<div class="empty">Aucun produit trouvé. Contactez-nous pour un conseil personnalisé.</div>';
}

function productPackLabel(p){
 const text=[p.name||"",p.description||""].join(" ");
 const match=text.match(/\b\d+(?:[.,]\d+)?\s?(?:ml|cl|l|g|kg|mg|µg|mcg|gelules?|capsules?|comprim[eé]s?|sachets?|pi[eè]ces?|pcs|unit[eé]s?)\b/i);
 return match?match[0].replace(/\s+/g," ").trim():"";
}
function showProductDetails(id){
 const p=products.find(x=>String(x.id)===String(id));if(!p)return;
 const old=document.getElementById("product-detail-modal");if(old)old.remove();
 const pi=priceInfo(p),pack=productPackLabel(p),desc=String(p.description||"").trim();
 const modal=document.createElement("section");modal.id="product-detail-modal";modal.className="product-detail-modal";
 modal.setAttribute("role","dialog");modal.setAttribute("aria-modal","true");modal.setAttribute("aria-labelledby","product-detail-title");
 modal.innerHTML="<div class='product-detail-card'><button type='button' class='close-btn product-detail-close' aria-label='Fermer'>×</button><div class='product-detail-image'>"+(p.image_url?"<img src='"+esc(p.image_url)+"' alt='"+esc(p.name)+"'>":"<div class='product-placeholder'>✿</div>")+"</div><div class='product-detail-content'><p class='product-brand'>"+esc(p.brand||"Rmi-Dist")+"</p><h2 id='product-detail-title'>"+esc(p.name)+"</h2>"+(pack?"<p class='product-detail-pack'><span>Format / quantité</span><strong>"+esc(pack)+"</strong></p>":"")+"<div class='product-detail-description'><h3>Description</h3><p>"+(desc?esc(desc):"La description détaillée de ce produit n’est pas encore renseignée. Contactez notre équipe pour plus d’informations.")+"</p></div><p class='product-detail-price'>"+money(pi.final)+((pi.hasProductPromo&&pi.compareAt>pi.base||pi.hasReferenceDiscount)?" <del>"+money(pi.compareAt)+"</del>":"")+"</p><p class='product-detail-stock'>"+(Number(p.stock||0)>0?"Disponible":"Rupture de stock")+"</p><button type='button' class='btn btn-dark full' data-detail-add='"+esc(p.id)+"' "+(Number(p.stock||0)<=0?"disabled":"")+">"+(Number(p.stock||0)>0?"Ajouter au panier":"Indisponible")+"</button></div></div>";
 document.body.appendChild(modal);
 const close=()=>modal.remove();modal.querySelector(".product-detail-close").onclick=close;
 modal.addEventListener("click",e=>{if(e.target===modal)close()});
 modal.querySelector("[data-detail-add]")?.addEventListener("click",()=>{addCart(p.id);close()});
}

function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function saveCart(){localStorage.setItem("prd-cart",JSON.stringify(cart));renderCart()}
function addCart(id){const p=products.find(x=>x.id===id);if(!p)return;if(Number(p.stock||0)<=0){toast("Ce produit est en rupture de stock.");return}const line=cart.find(x=>x.id===id);if(line&&line.qty>=Number(p.stock)){toast("Quantité maximale disponible atteinte.");return}if(line)line.qty++;else cart.push({id,qty:1});saveCart();toast("Produit ajouté au panier.")}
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
function startWebsiteOrder(){
 if(!cart.length){toast("Votre panier est vide.");return}
 if(!db){toast("Configurez Supabase pour enregistrer les commandes.");return}
 if(!promoConfigLoaded){toast("Les tarifs sont en cours de vérification. Réessayez dans un instant.");return}
 const lines=cart.map(x=>{const p=products.find(z=>z.id===x.id)||sample.find(z=>z.id===x.id);return p?{...p,qty:x.qty}:null}).filter(Boolean);
 const base=lines.reduce((s,p)=>s+priceInfo(p).base*p.qty,0),discount=lines.reduce((s,p)=>s+priceInfo(p).saving*p.qty,0),total=base-discount;
 const summary=$("#checkout-price-summary");if(summary)summary.innerHTML=`<div><span>Sous-total</span><b>${money(base)}</b></div>${discount?`<div><span>Remise Rmi-Dist</span><b>− ${money(discount)}</b></div>`:''}<div class="checkout-grand-total"><span>Total à payer</span><b>${money(total)}</b></div><small>La remise générale ne se cumule pas avec un prix déjà promotionnel. Le montant définitif est recalculé par notre serveur.</small>`;
 checkoutModal(true);
}
function showOrderConfirmation(order,reference){
 const old=document.getElementById("order-success-modal");if(old)old.remove();
 const waText="Bonjour Rmi-Dist, je viens de passer la commande "+reference+". Pouvez-vous me confirmer sa prise en charge ?";
 const el=document.createElement("section");el.id="order-success-modal";el.className="order-success-modal";
 el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-labelledby","order-success-title");
 el.innerHTML="<div class=\"order-success-card\"><button type=\"button\" class=\"close-btn order-success-close\" aria-label=\"Fermer\">×</button><div class=\"order-success-mark\">✓</div><p class=\"eyebrow\">RMI-DIST</p><h2 id=\"order-success-title\">Merci pour votre commande !</h2><p>Votre commande <b>"+esc(reference)+"</b> a bien été enregistrée.</p><p class=\"order-success-total\">Total à payer : <b>"+money(order.total)+"</b></p><p class=\"order-success-note\">Votre bon de commande est obligatoire et vient d’être généré. Imprimez-le ou enregistrez-le en PDF pour conserver votre preuve de commande.</p><button type=\"button\" class=\"btn btn-dark full order-success-print\">Imprimer mon bon de commande</button><a class=\"btn btn-light full\" href=\"https://wa.me/"+CONFIG.whatsapp+"?text="+encodeURIComponent(waText)+"\" target=\"_blank\" rel=\"noopener noreferrer\">Contacter Rmi-Dist sur WhatsApp</a><button type=\"button\" class=\"btn btn-light full order-success-done\">Continuer mes achats</button></div>";
 document.body.appendChild(el);
 const close=()=>el.remove();el.querySelector(".order-success-close").onclick=close;el.querySelector(".order-success-done").onclick=close;el.querySelector(".order-success-print").onclick=()=>printOrder(order,"Bon de commande");
 el.addEventListener("click",e=>{if(e.target===el)close()});
}

async function submitOrder(){
 const form=$("#checkout-form");if(!form.reportValidity())return;
 const zoneOption=$("#c-zone")?.selectedOptions?.[0];const customer={customer_name:$("#c-name").value.trim(),phone:$("#c-phone").value.trim(),email:$("#c-email").value.trim(),city:$("#c-city").value.trim(),address:$("#c-address").value.trim(),notes:$("#c-notes").value.trim(),zone_code:zoneOption?.value||null,customer_zone:zoneOption?.dataset.label||null};
 const items=cart.map(x=>({product_id:x.id,quantity:Number(x.qty)}));
 const btn=$("#place-order");btn.disabled=true;btn.textContent="Enregistrement…";
 try{
  const {data,error}=await db.functions.invoke("create-order",{body:{customer,items}});
  if(error)throw error;
  const o=data?.order;
  if(!o?.id)throw new Error(data?.error||"Le serveur n’a pas confirmé l’enregistrement de la commande.");
  cart=[];saveCart();checkoutModal(false);drawer(false);
  const ref=o.order_number||String(o.id).slice(0,8).toUpperCase();
  toast(`Merci ! Votre commande ${ref} a bien été enregistrée.`);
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
const CASA_ZONES=[{code:"ANF",label:"Anfa",group:"Casablanca-Anfa"},{code:"ANS",label:"Anfa Supérieur",group:"Casablanca-Anfa"},{code:"AID",label:"Aïn Diab",group:"Casablanca-Anfa"},{code:"COR",label:"La Corniche",group:"Casablanca-Anfa"},{code:"BOU",label:"Bourgogne",group:"Casablanca-Anfa"},{code:"RAC",label:"Racine",group:"Casablanca-Anfa"},{code:"GAU",label:"Gauthier",group:"Casablanca-Anfa"},{code:"MAA",label:"Maârif",group:"Casablanca-Anfa"},{code:"PAL",label:"Palmier",group:"Casablanca-Anfa"},{code:"OAS",label:"Oasis",group:"Casablanca-Anfa"},{code:"CIL",label:"CIL",group:"Casablanca-Anfa"},{code:"CFC",label:"Casa Anfa / CFC",group:"Casablanca-Anfa"},{code:"VFL",label:"Val Fleuri",group:"Casablanca-Anfa"},{code:"RIV",label:"Riviera",group:"Casablanca-Anfa"},{code:"FBR",label:"Ferme Bretonne",group:"Casablanca-Anfa"},{code:"BEA",label:"Beauséjour",group:"Casablanca-Anfa"},{code:"SBY",label:"Sidi Belyout",group:"Casablanca-Anfa"},{code:"AFD",label:"Al Fida",group:"Al Fida-Mers Sultan"},{code:"MST",label:"Mers Sultan",group:"Al Fida-Mers Sultan"},{code:"AME",label:"Ancienne Médina",group:"Al Fida-Mers Sultan"},{code:"HAB",label:"Habous",group:"Al Fida-Mers Sultan"},{code:"DER",label:"Derb Sultan",group:"Al Fida-Mers Sultan"},{code:"BEL",label:"Belvédère",group:"Al Fida-Mers Sultan"},{code:"HOP",label:"2 Mars / Les Hôpitaux",group:"Al Fida-Mers Sultan"},{code:"DGH",label:"Derb Ghallef",group:"Al Fida-Mers Sultan"},{code:"ASE",label:"Aïn Sebaâ",group:"Aïn Sebaâ-Hay Mohammadi"},{code:"HMO",label:"Hay Mohammadi",group:"Aïn Sebaâ-Hay Mohammadi"},{code:"RNO",label:"Roches Noires",group:"Aïn Sebaâ-Hay Mohammadi"},{code:"HHA",label:"Hay Hassani",group:"Hay Hassani"},{code:"ACH",label:"Aïn Chock",group:"Aïn Chock"},{code:"SBE",label:"Sidi Bernoussi",group:"Sidi Bernoussi"},{code:"SMO",label:"Sidi Moumen",group:"Sidi Bernoussi"},{code:"BMS",label:"Ben M'sick",group:"Ben M'sick"},{code:"SBT",label:"Sbata",group:"Ben M'sick"},{code:"MRD",label:"Moulay Rachid",group:"Moulay Rachid"},{code:"SOT",label:"Sidi Othmane",group:"Moulay Rachid"},{code:"MCH",label:"Méchouar de Casablanca",group:"Statut spécial"},{code:"CAL",label:"Californie",group:"Sud et Sud-Est"},{code:"SMA",label:"Sidi Maârouf / Casanearshore / Zénith",group:"Sud et Sud-Est"},{code:"POL",label:"Polo",group:"Sud et Sud-Est"},{code:"INA",label:"Inara",group:"Sud et Sud-Est"},{code:"OUL",label:"Oulfa",group:"Sud et Sud-Est"},{code:"LIS",label:"Lissasfa",group:"Sud et Sud-Est"},{code:"BSK",label:"Bouskoura",group:"Périphérie proche"},{code:"VVE",label:"Ville Verte",group:"Périphérie proche"},{code:"DAB",label:"Dar Bouazza",group:"Périphérie proche"},{code:"TAM",label:"Tamaris",group:"Périphérie proche"},{code:"NOU",label:"Nouaceur",group:"Périphérie proche"},{code:"TMI",label:"Tit Mellil",group:"Périphérie proche"},{code:"MED",label:"Médiouna",group:"Périphérie proche"},{code:"ZEN",label:"Zenata",group:"Périphérie proche"},{code:"MOH",label:"Mohammedia",group:"Périphérie proche"}];
function normalizeCityName(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()}
function initCasaZoneSelector(){const city=$("#c-city"),wrap=$("#c-zone-wrap"),select=$("#c-zone");if(!city||!wrap||!select)return;let currentGroup="";let html='<option value="">Choisissez votre quartier</option>';CASA_ZONES.forEach(z=>{if(z.group!==currentGroup){if(currentGroup)html+="</optgroup>";currentGroup=z.group;html+='<optgroup label="'+esc(currentGroup)+'">'}html+='<option value="'+esc(z.code)+'" data-label="'+esc(z.label)+'">'+esc(z.label)+'</option>'});if(currentGroup)html+="</optgroup>";select.innerHTML=html;const sync=()=>{const isCasa=normalizeCityName(city.value)==="casablanca";wrap.hidden=!isCasa;select.required=isCasa;if(!isCasa)select.value=""};city.addEventListener("input",sync);city.addEventListener("change",sync);sync()}

const statusLabel=s=>({pending:"En attente",confirmed:"Confirmée",preparing:"En préparation",shipped:"Expédiée",delivered:"Livrée",cancelled:"Annulée"}[s]||s||"—");
function adminDashboard(){
 adminTab="overview";
 $("#admin-modal").classList.add("admin-modal-wide");
 $("#admin-content").innerHTML=`<div class="admin-shell"><div class="admin-topline"><div><p class="eyebrow">CENTRE DE PILOTAGE</p><h3>Gestion Rmi-Dist</h3><p class="admin-hint">Vue centralisée de votre activité commerciale. Les données proviennent de Supabase.</p></div><button class="btn btn-light" id="admin-refresh">Actualiser</button></div><nav class="admin-tabs" aria-label="Navigation administration"><button data-admin-tab="overview" class="active">Vue générale</button><button data-admin-tab="orders">Commandes</button><button data-admin-tab="customers">Clients</button><button data-admin-tab="products">Produits</button><button data-admin-tab="promotion">Promotions</button><button data-admin-tab="advertisements">Publicités</button><button data-admin-tab="reports">Rapports</button></nav><div id="admin-workspace"><div class="admin-loading">Chargement des données commerciales…</div></div><div class="admin-footer"><span>Session administrateur sécurisée</span><button class="btn btn-light" id="admin-logout">Déconnexion</button></div></div>`;
 $("#admin-refresh").onclick=loadAdminData;
 $("#admin-logout").onclick=async()=>{await db.auth.signOut();isAdmin=false;$("#admin-modal").classList.remove("admin-modal-wide");adminLogin()};
 loadAdminData();
}
async function fetchAllRows(table,orderColumn){let all=[],start=0,batch=1000;while(true){const {data,error}=await db.from(table).select("*").order(orderColumn,{ascending:false}).range(start,start+batch-1);if(error)return {data:null,error};all.push(...(data||[]));if(!data||data.length<batch)break;start+=batch}return {data:all,error:null};}
async function loadAdminData(){
 if(!db||!isAdmin)return;
 const [ordersRes,productsRes,customersRes,promoRes,adsRes]=await Promise.all([
  db.from("orders").select("*").order("created_at",{ascending:false}).limit(2000),
  fetchAllRows("products","created_at"),
  db.from("customers").select("*").order("last_order_at",{ascending:false}).limit(5000),
  db.from("promotion_settings").select("*").eq("id",1).maybeSingle(),
  db.from("advertisements").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:false})
 ]);
 if(ordersRes.error||productsRes.error||customersRes.error){$("#admin-workspace").innerHTML=`<div class="admin-error">Impossible de charger les données : ${esc(ordersRes.error?.message||productsRes.error?.message||customersRes.error?.message||'Erreur Supabase')}. Vérifiez la migration professionnelle V6.</div>`;return}
 adminOrders=ordersRes.data||[];adminProducts=productsRes.data||[];adminCustomers=customersRes.data||[];adminPromo=promoRes.data||null;adminPromoError=promoRes.error?.message||null;adminAdvertisements=adsRes.data||[];
 if(adminPromo)promoConfig=adminPromo;
 renderAdminTab();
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
function downloadProductCSVTemplate(){const content='sku;name;brand;category;description;price;price_mode;competitor_reference_price;promo_price;stock;is_featured;image_url;published;source_url;lacdp_verified\\r\\nPRD-1001;Crème hydratante;Nivea;Cosmétiques & Beauté;Crème visage;85;manual;;75;12;false;;true;;;false\\r\\nPRD-1002;Soin exemple;Marque;Cosmétiques & Beauté;Description;;automatic;100;;;10;false;;false;;;false\\r\\n';const blob=new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='modele-produits-pararmidist.csv';a.click();URL.revokeObjectURL(url)}
function csvRowToProduct(r){
 const name=r.name||'',category=r.category||'',priceMode=(r.price_mode||'manual').toLowerCase().trim();
 if(!name||!category)throw new Error('Nom et catégorie sont obligatoires.');
 if(!['manual','automatic','manuel','automatique'].includes(priceMode))throw new Error('price_mode doit être manual ou automatic.');
 const automatic=['automatic','automatique'].includes(priceMode),referenceRaw=r.competitor_reference_price??'',reference=referenceRaw===''?null:Number(referenceRaw);
 let price;
 if(automatic){if(reference===null||!Number.isFinite(reference)||reference<=0)throw new Error('Le mode automatic exige competitor_reference_price : le prix barré vérifié de parauniversdiscount.ma.');price=Math.round(reference*62)/100;}
 else{const raw=r.price??'';price=Number(raw);if(raw===''||!Number.isFinite(price)||price<=0)throw new Error('Le mode manual exige un prix valide supérieur à 0.');}
 const out={name,category,price,price_mode:automatic?'automatic':'manual',competitor_reference_price:automatic?reference:null,price_formula:automatic?'competitor_struck_price_minus_38_percent':'manual',updated_at:new Date().toISOString()};
 if(r.stock!==undefined&&r.stock!==''){const stock=Number(r.stock);if(!Number.isInteger(stock)||stock<0)throw new Error('Le stock doit être un entier positif ou nul.');out.stock=stock}
 if(r.is_featured!==undefined&&r.is_featured!==''){const v=r.is_featured.toLowerCase();if(!['true','false','1','0','oui','non'].includes(v))throw new Error('is_featured doit être true/false ou oui/non.');out.is_featured=['true','1','oui'].includes(v)}
 for(const key of ['sku','brand','description','image_url','source_url'])if(r[key]!==undefined&&r[key]!=='')out[key]=r[key];
 const verifiedRaw=(r.lacdp_verified||'false').toLowerCase();
 if(!['true','false','1','0','oui','non',''].includes(verifiedRaw))throw new Error('lacdp_verified doit être true/false ou oui/non.');
 out.lacdp_verified=['true','1','oui'].includes(verifiedRaw);
 if(out.lacdp_verified){try{const u=new URL(out.source_url||'');if(u.protocol!=='https:'||!['lacdp.ma','www.lacdp.ma'].includes(u.hostname.toLowerCase()))throw new Error();}catch{throw new Error('La vérification LACDP exige une URL HTTPS de lacdp.ma.');}}
 if((out.is_featured===true||Number(r.promo_price)>0)&&!out.lacdp_verified)throw new Error('Les offres et promotions sont réservées aux produits vérifiés chez LACDP.MA.');
 if(r.promo_price!==undefined&&r.promo_price!==''){const promo=Number(r.promo_price);if(!Number.isFinite(promo)||promo<=0||promo>=price)throw new Error('Prix promotionnel invalide : il doit être inférieur au prix de vente calculé ou manuel.');out.promo_price=promo}else if(r.promo_price==='')out.promo_price=null;
 if(r.published!==undefined&&r.published!==''){const v=r.published.toLowerCase();if(!['true','false','1','0','oui','non'].includes(v))throw new Error('published doit être true/false ou oui/non.');out.published=['true','1','oui'].includes(v)}
 return out;
}
function prepareCSVImport(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{try{const rows=parseCSV(String(reader.result||''));if(!rows.length)throw new Error('Le fichier CSV est vide.');const required=['name','category'];const headers=Object.keys(rows[0]||{});const missing=required.filter(k=>!headers.includes(k));if(missing.length)throw new Error('Colonnes obligatoires manquantes : '+missing.join(', '));const seen=new Set();let duplicate=0,valid=0,errors=[];const normalized=[];for(const r of rows){try{const product=csvRowToProduct(r);if(product.sku){const k=product.sku.toLowerCase();if(seen.has(k)){duplicate++;errors.push(`Ligne ${r._line} : SKU répété dans le fichier (${product.sku}).`);continue}seen.add(k)}normalized.push({...product,_line:r._line});valid++}catch(e){errors.push(`Ligne ${r._line} : ${e.message}`)}}resolve({rows:normalized,errors,duplicate,valid,total:rows.length})}catch(e){reject(e)}};reader.onerror=()=>reject(new Error('Lecture du fichier impossible.'));reader.readAsText(file,'UTF-8')})}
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
  host.innerHTML=`<div class="admin-section-head"><div><h4>Fichier clients</h4><p>Fiches reconstituées à partir des commandes existantes, comptes et invités confondus.</p></div><input id="customers-search" placeholder="Rechercher un client…"></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Client</th><th>Code client</th><th>Contact</th><th>Ville</th><th>Quartier / zone</th><th>Commandes</th><th>CA livré / payé</th><th>Dernière commande</th></tr></thead><tbody id="customers-table-body">${customers.map(customerTableRow).join('')||'<tr><td colspan="8">Aucun client identifié.</td></tr>'}</tbody></table></div><p class="admin-note">Les clients invités sont identifiés par leur téléphone. Les comptes authentifiés restent dans Supabase Authentication. Aucun compte client n'est créé automatiquement par ce tableau.</p>`;
  $("#customers-search").oninput=()=>{const q=$("#customers-search").value.toLowerCase();$("#customers-table-body").innerHTML=customers.filter(c=>[c.full_name,c.customer_code,c.phone,c.email,c.city,c.customer_zone,c.zone_code].join(' ').toLowerCase().includes(q)).map(customerTableRow).join('')};
 } else if(adminTab==='products'){
  const opts=ADMIN_CATEGORIES.map(c=>`<option>${esc(c)}</option>`).join('');
  host.innerHTML=`<div class="admin-section-head"><div><h4>Catalogue produits</h4><p>Le stock est suivi en temps réel : les produits à zéro sont signalés en rupture et ne peuvent pas être ajoutés au panier. Nom, catégorie, prix et stock sont obligatoires.</p></div><span class="admin-count">${adminProducts.length} produits</span></div><section class="admin-card csv-import-card"><div class="admin-card-head"><h4>Importation massive CSV</h4><button type="button" id="csv-template" class="admin-edit">Télécharger le modèle CSV</button></div><p class="admin-note">Importez 1 000 produits ou plus. Colonnes utiles : name, category, price, price_mode, competitor_reference_price, promo_price, stock, is_featured, SKU, marque, description, image_url, published. En automatique, renseignez le prix barré dans competitor_reference_price ; en manuel, renseignez price. Séparateur ; ou , accepté. Traitement par lots de 100.</p><div class="csv-import-controls"><label>Choisir un fichier CSV<input type="file" id="csv-file" accept=".csv,text/csv"></label><label class="csv-update-option"><input type="checkbox" id="csv-update-existing"> Actualiser les produits existants si le SKU existe</label></div><div id="csv-preview" class="csv-preview" aria-live="polite">Aucun fichier sélectionné.</div><button type="button" class="btn btn-dark" id="csv-run" disabled>Confirmer l’importation</button></section><div class="admin-product-form"><label>Nom du produit<input id="p-name" placeholder="Nom du produit" required></label><label>Catégorie<select id="p-category">${opts}</select></label><label>Mode de fixation du prix<select id="p-price-mode"><option value="manual">Manuel — l’administrateur saisit le prix</option><option value="automatic">Automatique — prix barré concurrent − 38 %</option></select></label><label>Prix barré de référence du concurrent (MAD)<input id="p-competitor-reference" type="number" min="0.01" step="0.01" placeholder="À renseigner pour le calcul automatique"><small>Source obligatoire : parauniversdiscount.ma. Reprendre son prix barré/original, jamais son prix promotionnel actuel.</small></label><label>Prix de vente Rmi-Dist (MAD)<input id="p-price" type="number" min="0.01" step="0.01" placeholder="Prix calculé ou saisi manuellement" required><small id="p-price-help">En mode automatique : prix barré × 0,62. En mode manuel : prix saisi par l’administrateur. La règle vaut aussi pour « Nos offres de la semaine ».</small></label><label>Marque (facultatif)<input id="p-brand" placeholder="Marque"></label><label>Référence SKU (facultatif)<input id="p-sku" placeholder="Référence"></label><label>Prix promotionnel (facultatif)<input id="p-promo" type="number" min="0.01" step="0.01" placeholder="Vide si aucune promotion"></label><label>Quantité en stock<input id="p-stock" type="number" min="0" step="1" value="0" required></label><label>URL du produit chez LACDP.MA<input id="p-source-url" type="url" placeholder="https://lacdp.ma/…"><small>Obligatoire pour toute offre ou promotion.</small></label><label class="admin-toggle"><input id="p-lacdp-verified" type="checkbox"> Produit vérifié sur LACDP.MA</label><label class="admin-toggle"><input id="p-featured" type="checkbox"> Afficher dans « Nos offres de la semaine »</label><label>URL photo (facultatif)<input id="p-image" type="url" placeholder="https://…"></label><label class="wide">Description (facultatif)<textarea id="p-desc"></textarea></label><input id="p-id" type="hidden"><button class="btn btn-dark" id="p-save">Ajouter le produit</button><button class="btn btn-light" id="p-cancel-edit" type="button" hidden>Annuler</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Produit</th><th>Catégorie</th><th>Prix</th><th>Promotion</th><th>Offre de la semaine</th><th>Stock</th><th>Publication</th><th></th></tr></thead><tbody>${adminProducts.map(p=>`<tr><td><b>${esc(p.name)}</b><small>${esc(p.sku||'Sans référence')}</small></td><td>${esc(p.category)}</td><td>${money(p.price)}</td><td>${p.promo_price?money(p.promo_price):'—'}</td><td>${p.is_featured?'Oui':'—'}</td><td>${Number(p.stock||0)<=0?'<span class="status-pill stock-out">Rupture</span>':Number(p.stock)<=5?`<span class="status-pill stock-low">${Number(p.stock)} restant(s)</span>`:Number(p.stock)}</td><td>${p.published?'Publié':'Masqué'}</td><td><button class="admin-edit" data-edit-product="${esc(p.id)}">Modifier</button> <button class="admin-danger" data-delete="${esc(p.id)}">Supprimer</button></td></tr>`).join('')||'<tr><td colspan="8">Aucun produit.</td></tr>'}</tbody></table></div>`;
  $("#p-save").onclick=saveAdminProduct; $("#p-price-mode").onchange=()=>{const automatic=$("#p-price-mode").value==="automatic";$("#p-price").readOnly=automatic;$("#p-competitor-reference").required=automatic;if(automatic){const ref=Number($("#p-competitor-reference").value);if(ref>0)$("#p-price").value=(Math.round(ref*62)/100).toFixed(2)}$("#p-price-help").textContent=automatic?"Prix calculé automatiquement : prix barré de parauniversdiscount.ma × 0,62.":"L’administrateur saisit librement le prix final.";}; $("#p-competitor-reference").oninput=()=>{if($("#p-price-mode").value==="automatic"){const ref=Number($("#p-competitor-reference").value);$("#p-price").value=ref>0?(Math.round(ref*62)/100).toFixed(2):""}};
  $("#p-cancel-edit").onclick=()=>{["p-id","p-name","p-brand","p-sku","p-price","p-competitor-reference","p-promo","p-source-url","p-image","p-desc","p-stock"].forEach(id=>$("#"+id).value="");$("#p-featured").checked=false;$("#p-lacdp-verified").checked=false;$("#p-price-mode").value="manual";$("#p-price").readOnly=false;$("#p-save").textContent="Ajouter le produit";$("#p-cancel-edit").hidden=true};
 } else if(adminTab==='promotion'){
  const pr=adminPromo||{active:true,discount_rate:5,starts_at:null,ends_at:null};
  host.innerHTML=`${adminPromoError?`<div class="admin-error">La table de campagne n’est pas disponible. Exécutez la migration 20261122_professional_commerce.sql dans Supabase. Détail : ${esc(adminPromoError)}</div>`:''}<div class="admin-card promotion-editor"><h4>Campagne Rmi-Dist</h4><p>La remise générale s'applique uniquement aux produits sans prix promotionnel. Un article déjà en promotion ne reçoit pas une deuxième réduction.</p><label class="admin-toggle"><input id="promo-active" type="checkbox" ${pr.active?'checked':''}> Campagne active</label><label>Taux de remise (%)<input id="promo-rate" type="number" min="0" max="90" step="0.5" value="${Number(pr.discount_rate||5)}"></label><div class="admin-form-grid"><label>Début de la campagne<input id="promo-start" type="datetime-local" value="${toLocalInput(pr.starts_at)}"></label><label>Fin de la campagne<input id="promo-end" type="datetime-local" value="${toLocalInput(pr.ends_at)}"></label></div><button class="btn btn-dark" id="promo-save">Enregistrer la campagne</button><p class="admin-note">Le serveur recalcule les prix et la remise au moment de la commande. Le montant envoyé par le navigateur n'est jamais considéré comme fiable.</p></div>`;
  $("#promo-save").onclick=savePromotion;
 } else if(adminTab==='advertisements'){
  host.innerHTML=`<section class="admin-card"><h4>Gérer les annonces publicitaires</h4><p>Les annonces actives s'affichent automatiquement sur la page d'accueil selon leurs dates.</p><div class="admin-product-form"><label>Titre<input id="ad-title" required></label><label>Texte<input id="ad-body"></label><label>Image (URL)<input id="ad-image" type="url"></label><label>Lien (URL)<input id="ad-link" type="url"></label><label>Texte du bouton<input id="ad-button" value="Découvrir"></label><label>Ordre d'affichage<input id="ad-order" type="number" value="0"></label><label>Début<input id="ad-start" type="datetime-local"></label><label>Fin<input id="ad-end" type="datetime-local"></label><label class="admin-toggle"><input id="ad-active" type="checkbox" checked> Annonce active</label><input id="ad-id" type="hidden"><button class="btn btn-dark" id="ad-save">Enregistrer l'annonce</button><button class="btn btn-light" id="ad-cancel" type="button">Effacer le formulaire</button></div></section><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Titre</th><th>Période</th><th>État</th><th>Ordre</th><th>Actions</th></tr></thead><tbody>${adminAdvertisements.map(a=>`<tr><td><b>${esc(a.title)}</b><small>${esc(a.body||"")}</small></td><td>${a.starts_at?new Date(a.starts_at).toLocaleString("fr-MA"):"Dès maintenant"}<small>${a.ends_at?new Date(a.ends_at).toLocaleString("fr-MA"):"Sans date de fin"}</small></td><td>${a.is_active?"Active":"Masquée"}</td><td>${Number(a.sort_order||0)}</td><td><button class="admin-edit" data-ad-edit="${esc(a.id)}">Modifier</button> <button class="admin-danger" data-ad-delete="${esc(a.id)}">Supprimer</button></td></tr>`).join("")||'<tr><td colspan="5">Aucune annonce créée.</td></tr>'}</tbody></table></div>`;
  $("#ad-save").onclick=saveAdvertisement;
  $("#ad-cancel").onclick=()=>{["ad-id","ad-title","ad-body","ad-image","ad-link","ad-start","ad-end"].forEach(id=>$("#"+id).value="");$("#ad-button").value="Découvrir";$("#ad-order").value="0";$("#ad-active").checked=true};
 } else if(adminTab==='reports'){
  host.innerHTML=`<div class="admin-section-head"><div><h4>Rapports commerciaux</h4><p>Choisissez une période pour analyser les commandes et les ventes.</p></div><button class="btn btn-light" id="report-print">Imprimer / Enregistrer en PDF</button></div><div class="report-filters"><label>Du<input id="report-from" type="date"></label><label>Au<input id="report-to" type="date"></label><button class="btn btn-dark" id="report-apply">Appliquer</button></div><div id="report-result">${renderReportHtml(adminOrders)}</div>`;
  $("#report-apply").onclick=()=>{$("#report-result").innerHTML=renderReportHtml(filteredOrders())};
  $("#report-print").onclick=()=>window.print();
 }
}
function toLocalInput(v){if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function monthlyRevenueSeries(){const now=new Date(),rows=[];for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),next=new Date(d.getFullYear(),d.getMonth()+1,1);const value=adminOrders.filter(o=>isRevenueOrder(o)&&orderDate(o)>=d&&orderDate(o)<next).reduce((s,o)=>s+Number(o.total||0),0);rows.push({label:d.toLocaleDateString('fr-MA',{month:'short'}),value})}const max=Math.max(1,...rows.map(x=>x.value));return rows.map(x=>({...x,height:Math.max(4,Math.round(x.value/max*100))}))}
function orderRow(o){return `<div class="admin-row"><span><b>${esc(o.customer_name||'Client')}</b><br><small>${esc(o.phone||'')} · ${esc(o.city||'')} · ${new Date(o.created_at).toLocaleDateString('fr-MA')}</small></span><strong>${money(o.total)}</strong><span class="status-pill">${esc(statusLabel(o.status))}</span></div>`}
function orderTableRow(o){return `<tr><td><b>${esc(String(o.id).slice(0,8).toUpperCase())}</b><small>${esc(o.payment_reference||'')}</small></td><td>${esc(o.customer_name||'')}<small>${esc(o.phone||'')} · ${esc(o.city||'')}</small></td><td>${new Date(o.created_at).toLocaleDateString('fr-MA')}</td><td><b>${money(o.total)}</b><small>${Number(o.discount_amount||0)>0?`Remise ${money(o.discount_amount)}`:''}</small></td><td>${esc(o.payment_status||o.payment_method||'—')}</td><td><select data-order-status="${esc(o.id)}">${ORDER_STATUSES.map(s=>`<option value="${s}" ${o.status===s?'selected':''}>${statusLabel(s)}</option>`).join('')}</select></td><td class="order-actions"><button class="admin-edit" type="button" data-print-order="${esc(o.id)}">Bon de commande</button><button class="admin-edit" type="button" data-print-invoice="${esc(o.id)}">Créer facture</button><button class="admin-edit" type="button" data-email-order="${esc(o.id)}" ${o.email?'':'disabled title="Aucune adresse e-mail enregistrée"'}>Gmail</button><button class="admin-edit" type="button" data-whatsapp-order="${esc(o.id)}" ${o.phone?'':'disabled title="Aucun téléphone enregistré"'}>WhatsApp</button></td></tr>`}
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
function printOrder(o,documentType="Bon de commande"){
 const w=window.open('','_blank','width=850,height=900');
 if(!w){toast('Autorisez les fenêtres pop-up pour imprimer la commande.');return}
 const rows=(Array.isArray(o.items)?o.items:[]).map(i=>`<tr><td>${esc(i.name||'Produit')}</td><td>${Number(i.quantity||1)}</td><td>${money(i.unit_price||0)}</td><td>${money(i.line_total??(Number(i.unit_price||0)*Number(i.quantity||1)))}</td></tr>`).join('');
 const content=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(documentType)} ${esc(orderReference(o))}</title><style>body{font:14px Arial,sans-serif;color:#28202a;margin:36px}h1{color:#7b173c;margin-bottom:4px}.muted{color:#766b73}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}th{background:#f8eef2}.totals{margin-left:auto;width:300px}.totals div{display:flex;justify-content:space-between;padding:6px}.grand{font-size:19px;font-weight:bold;border-top:2px solid #7b173c;margin-top:8px;padding-top:12px}.contact{margin-top:28px;white-space:pre-line}@media print{button{display:none}}</style></head><body><h1>Rmi-Dist</h1><div class="muted">${esc(documentType)}</div><h2>${esc(orderReference(o))}</h2><p>Date : ${esc(o.created_at?new Date(o.created_at).toLocaleString('fr-MA'):'—')}</p><h3>Informations client</h3><p>${esc(o.customer_name||'Client')}<br>${esc(o.phone||'')}<br>${esc(o.email||'')}<br>${esc(o.address||'')} ${esc(o.city||'')}</p><h3>Articles commandés</h3><table><thead><tr><th>Produit</th><th>Qté</th><th>Prix unitaire</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Sous-total</span><b>${money(o.subtotal_before_discount??o.subtotal??o.total)}</b></div><div><span>Remise</span><b>− ${money(o.discount_amount||0)}</b></div><div class="grand"><span>${documentType==="Facture"?"Total TTC":"Total à payer"}</span><span>${money(o.total)}</span></div></div><p class="contact">Paiement : ${esc(o.payment_method||'—')}<br>Statut : ${esc(statusLabel(o.status))}<br>Notes : ${esc(o.notes||'—')}</p><p class="muted">Merci pour votre confiance.</p><script>window.onload=()=>window.print()<\/script></body></html>`;
 w.document.open();w.document.write(content);w.document.close();
}
function customerTableRow(c){return "<tr><td><b>"+esc(c.full_name||"Client")+"</b></td><td><b>"+esc(c.customer_code||"En attente")+"</b></td><td>"+esc(c.phone||"")+"<small>"+esc(c.email||"")+"</small></td><td>"+esc(c.city||"")+"</td><td>"+esc(c.customer_zone||"—")+" <small>"+esc(c.zone_code||"")+"</small></td><td>"+Number(c.order_count||0)+"</td><td><b>"+money(c.total_spent)+"</b></td><td>"+(c.last_order_at?new Date(c.last_order_at).toLocaleDateString("fr-MA"):"—")+"</td></tr>"}
function topProducts(orders){const map=new Map();orders.forEach(o=>(Array.isArray(o.items)?o.items:[]).forEach(i=>{const k=i.product_id||i.name;const x=map.get(k)||{name:i.name||'Produit',quantity:0,revenue:0};x.quantity+=Number(i.quantity||0);x.revenue+=Number(i.line_total??(Number(i.unit_price||0)*Number(i.quantity||0)));map.set(k,x)}));return [...map.values()].sort((a,b)=>b.quantity-a.quantity)}
function renderReportHtml(orders){const paid=orders.filter(isRevenueOrder),revenue=paid.reduce((s,o)=>s+Number(o.total||0),0),discount=orders.reduce((s,o)=>s+Number(o.discount_amount||0),0),avg=paid.length?revenue/paid.length:0;return `<div class="admin-kpis"><article><span>CA livré / payé</span><b>${money(revenue)}</b></article><article><span>Commandes</span><b>${orders.length}</b></article><article><span>Panier moyen encaissé</span><b>${money(avg)}</b></article><article><span>Remises accordées</span><b>${money(discount)}</b></article></div><div class="admin-card"><h4>Produits les plus vendus</h4>${topProducts(orders.filter(isRevenueOrder)).slice(0,15).map(x=>`<div class="admin-ranking"><span>${esc(x.name)}</span><b>${x.quantity} unité(s)</b><strong>${money(x.revenue)}</strong></div>`).join('')||'<p class="admin-empty">Aucune vente sur cette période.</p>'}</div><p class="admin-note">Le chiffre d'affaires est fondé sur les commandes livrées ou payées. Les montants historiques antérieurs à la nouvelle migration ne contiendront pas de champ de remise séparé. La marge nette n'est pas calculée car les coûts d'achat ne sont pas encore enregistrés.</p>`}
async function saveAdminProduct(){
 const name=$("#p-name").value.trim(),category=$("#p-category").value,priceMode=$("#p-price-mode").value,competitorReferenceRaw=$("#p-competitor-reference").value.trim(),competitorReference=competitorReferenceRaw===""?null:Number(competitorReferenceRaw),price=Number($("#p-price").value),promoRaw=$("#p-promo").value.trim(),promo=promoRaw===''?null:Number(promoRaw),sourceUrl=$("#p-source-url").value.trim(),lacdpVerified=$("#p-lacdp-verified").checked,featured=$("#p-featured").checked;
 if(priceMode==="automatic"&&(!Number.isFinite(competitorReference)||competitorReference<=0)){toast("Saisissez le prix barré vérifié de parauniversdiscount.ma.");return}
 if(!name||!ADMIN_CATEGORIES.includes(category)||!Number.isFinite(price)||price<=0){toast('Nom, catégorie et prix valide sont obligatoires.');return}
 if(promo!==null&&(!Number.isFinite(promo)||promo<=0||promo>=price)){toast('Le prix promotionnel doit être supérieur à 0 et inférieur au prix normal.');return}
 if(lacdpVerified){try{const u=new URL(sourceUrl);if(u.protocol!=="https:"||!["lacdp.ma","www.lacdp.ma"].includes(u.hostname.toLowerCase()))throw new Error()}catch{toast("Pour valider le fournisseur, saisissez une URL HTTPS de lacdp.ma.");return}}
 if((featured||promo!==null)&&!lacdpVerified){toast("Seuls les produits vérifiés sur LACDP.MA peuvent être en promotion ou dans les offres de la semaine.");return}
 const productId=$("#p-id").value;
 const existing=productId?adminProducts.find(x=>String(x.id)===productId):null;
 const stock=Math.max(0,Math.floor(Number($("#p-stock").value||0)));const payload={name,category,price,price_mode:priceMode,competitor_reference_price:competitorReference,price_formula:priceMode==="automatic"?"competitor_struck_price_minus_38_percent":"manual",stock,is_featured:featured,featured_sort:existing?.featured_sort??0,brand:$("#p-brand").value.trim()||null,sku:$("#p-sku").value.trim()||null,promo_price:promo,source_url:sourceUrl||null,lacdp_verified:lacdpVerified,lacdp_verified_at:lacdpVerified?(existing?.lacdp_verified_at||new Date().toISOString()):null,image_url:$("#p-image").value.trim()||null,description:$("#p-desc").value.trim()||null,published:existing?existing.published:true};
 const result=productId?await db.from('products').update(payload).eq('id',productId):await db.from('products').insert(payload);
 if(result.error){toast('Erreur : '+result.error.message);return}toast(productId?'Produit modifié.':'Produit ajouté.');await loadProducts();await loadAdminData();adminTab='products';renderAdminTab();
}
async function saveAdvertisement(){
 const id=$("#ad-id").value,title=$("#ad-title").value.trim(),image=$("#ad-image").value.trim(),link=$("#ad-link").value.trim(),start=$("#ad-start").value||null,end=$("#ad-end").value||null;
 if(!title){toast("Le titre de l'annonce est obligatoire.");return}
 if(start&&end&&new Date(end)<=new Date(start)){toast("La date de fin doit être après la date de début.");return}
 const validUrl=u=>!u||/^https:\/\//i.test(u);
 if(!validUrl(image)||!validUrl(link)){toast("Les liens doivent commencer par https://.");return}
 const payload={title,body:$("#ad-body").value.trim()||null,image_url:image||null,link_url:link||null,button_label:$("#ad-button").value.trim()||"Découvrir",sort_order:Number($("#ad-order").value||0),starts_at:start?new Date(start).toISOString():null,ends_at:end?new Date(end).toISOString():null,is_active:$("#ad-active").checked,updated_at:new Date().toISOString()};
 const result=id?await db.from("advertisements").update(payload).eq("id",id):await db.from("advertisements").insert(payload);
 if(result.error){toast("Annonce non enregistrée : "+result.error.message);return}
 toast(id?"Annonce mise à jour.":"Annonce créée.");await loadAdminData();adminTab="advertisements";renderAdminTab();await loadAdvertisements();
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
 if(e.target.id==='csv-file'){const preview=$('#csv-preview'),run=$('#csv-run');csvImportRows=[];csvValidationErrors=[];run.disabled=true;if(!e.target.files?.[0]){preview.textContent='Aucun fichier sélectionné.';return}csvImportFileName=e.target.files[0].name;preview.textContent='Analyse du fichier…';try{const result=await prepareCSVImport(e.target.files[0]);csvImportRows=result.rows;csvValidationErrors=result.errors;const sample=result.rows.slice(0,20);preview.innerHTML=`<b>${esc(csvImportFileName)}</b><p>${result.total} ligne(s) détectée(s) · ${result.valid} valide(s) · ${result.duplicate} doublon(s) interne(s)</p><p>${result.errors.length?`${result.errors.length} erreur(s) détectée(s)`:'Aucune erreur de validation.'}</p><div class="csv-preview-table"><table><thead><tr><th>Ligne</th><th>SKU</th><th>Nom</th><th>Catégorie</th><th>Prix</th></tr></thead><tbody>${sample.map(r=>`<tr><td>${r._line}</td><td>${esc(r.sku||'—')}</td><td>${esc(r.name)}</td><td>${esc(r.category)}</td><td>${esc(r.price)}</td></tr>`).join('')}</tbody></table></div>${result.errors.length?`<details><summary>Voir les erreurs</summary><ul>${result.errors.slice(0,50).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}`;run.disabled=!result.rows.length}catch(err){preview.textContent=err.message;run.disabled=true}}
 const status=e.target.closest('[data-order-status]');
 if(status&&db&&isAdmin){const {error}=await db.from('orders').update({status:status.value}).eq('id',status.dataset.orderStatus);if(error){toast('Statut non modifié : '+error.message);await loadAdminData()}else{const order=adminOrders.find(x=>String(x.id)===status.dataset.orderStatus);if(order)order.status=status.value;toast('Statut de commande mis à jour.');renderAdminTab()}}
});
document.addEventListener("click",async e=>{
 if(e.target.closest("#place-order")){await submitOrder();return}
 const printBtn=e.target.closest('[data-print-order]');
 if(printBtn){const order=adminOrders.find(o=>String(o.id)===printBtn.dataset.printOrder);if(order)printOrder(order,"Bon de commande");return}
 const invoiceBtn=e.target.closest("[data-print-invoice]");if(invoiceBtn){const order=adminOrders.find(o=>String(o.id)===invoiceBtn.dataset.printInvoice);if(order)printOrder(order,"Facture");return}
 const emailBtn=e.target.closest('[data-email-order]');
 if(emailBtn){const order=adminOrders.find(o=>String(o.id)===emailBtn.dataset.emailOrder);if(order){if(!order.email){toast("Aucune adresse e-mail n'est enregistrée pour ce client.");return}const subject=encodeURIComponent(`Rmi-Dist — commande ${orderReference(order)}`);const body=encodeURIComponent(orderShareText(order));window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(order.email)}&su=${subject}&body=${body}`,'_blank','noopener')}return}
 const whatsappBtn=e.target.closest('[data-whatsapp-order]');
 if(whatsappBtn){const order=adminOrders.find(o=>String(o.id)===whatsappBtn.dataset.whatsappOrder);if(order){const phone=normalizedWhatsAppNumber(order.phone);if(!phone){toast("Aucun numéro de téléphone valide n'est enregistré.");return}window.open(`https://wa.me/${phone}?text=${encodeURIComponent(orderShareText(order))}`,'_blank','noopener')}return}
 const template=e.target.closest('#csv-template');if(template){downloadProductCSVTemplate();return}
 const csvRun=e.target.closest('#csv-run');if(csvRun){await runCSVImport();return}
 const tab=e.target.closest('[data-admin-tab]');if(tab){adminTab=tab.dataset.adminTab;renderAdminTab();return}
 const jump=e.target.closest('[data-jump-tab]');if(jump){adminTab=jump.dataset.jumpTab;renderAdminTab();return}
 if(e.target.closest("#checkout-close")||e.target.id==="checkout-backdrop")checkoutModal(false);
 const detailAdd=e.target.closest("[data-detail-add]");if(detailAdd){addCart(detailAdd.dataset.detailAdd);return}
 const detail=e.target.closest("[data-product-detail]");if(detail){showProductDetails(detail.dataset.productDetail);return}
 const add=e.target.closest("[data-add]");if(add)addCart(add.dataset.add);
 const qty=e.target.closest("[data-qty]");if(qty){const l=cart.find(x=>x.id===qty.dataset.qty);if(l){const p=products.find(x=>x.id===l.id);const next=l.qty+Number(qty.dataset.delta);if(next<=0)cart=cart.filter(x=>x.id!==l.id);else if(p&&next>Number(p.stock||0)){toast("Quantité maximale disponible atteinte.");return}else l.qty=next;saveCart()}}
 const rem=e.target.closest("[data-remove]");if(rem){cart=cart.filter(x=>x.id!==rem.dataset.remove);saveCart()}
 const edit=e.target.closest('[data-edit-product]');if(edit&&db&&isAdmin){const product=adminProducts.find(x=>String(x.id)===edit.dataset.editProduct);if(product){adminTab='products';renderAdminTab();$("#p-id").value=product.id;$("#p-name").value=product.name||'';$("#p-category").value=product.category||ADMIN_CATEGORIES[0];$("#p-price").value=product.price??'';$("#p-price-mode").value=product.price_mode||"manual";$("#p-competitor-reference").value=product.competitor_reference_price??"";$("#p-price").readOnly=product.price_mode==="automatic";$("#p-brand").value=product.brand||'';$("#p-sku").value=product.sku||'';$("#p-promo").value=product.promo_price??'';$("#p-stock").value=product.stock??0;$("#p-featured").checked=product.is_featured===true;$("#p-source-url").value=product.source_url||'';$("#p-lacdp-verified").checked=product.lacdp_verified===true;$("#p-image").value=product.image_url||'';$("#p-desc").value=product.description||'';$("#p-save").textContent='Enregistrer les modifications';$("#p-cancel-edit").hidden=false;$("#p-name").focus()}return}
 const adEdit=e.target.closest("[data-ad-edit]");if(adEdit&&db&&isAdmin){const a=adminAdvertisements.find(x=>String(x.id)===adEdit.dataset.adEdit);if(a){adminTab="advertisements";renderAdminTab();$("#ad-id").value=a.id;$("#ad-title").value=a.title||"";$("#ad-body").value=a.body||"";$("#ad-image").value=a.image_url||"";$("#ad-link").value=a.link_url||"";$("#ad-button").value=a.button_label||"Découvrir";$("#ad-order").value=a.sort_order??0;$("#ad-start").value=toLocalInput(a.starts_at);$("#ad-end").value=toLocalInput(a.ends_at);$("#ad-active").checked=a.is_active===true;$("#ad-title").focus()}return}
 const adDelete=e.target.closest("[data-ad-delete]");if(adDelete&&db&&isAdmin){if(confirm("Supprimer cette annonce ?")){const {error}=await db.from("advertisements").delete().eq("id",adDelete.dataset.adDelete);if(error)toast("Suppression impossible : "+error.message);else{await loadAdminData();adminTab="advertisements";renderAdminTab();await loadAdvertisements();toast("Annonce supprimée.")}}return}
 const del=e.target.closest("[data-delete]");if(del&&db&&isAdmin){if(confirm("Supprimer ce produit ?")){const {error}=await db.from("products").delete().eq("id",del.dataset.delete);if(error)toast(error.message);else{await loadProducts();await loadAdminData();adminTab="products";renderAdminTab();toast("Produit supprimé.")}}}
 const cat=e.target.closest("[data-category]");if(cat){$("#category-filter").value=cat.dataset.category;renderProducts();$("#boutique").scrollIntoView()}
});
$("#search").addEventListener("input",renderProducts);$("#category-filter").addEventListener("change",renderProducts);$("#sort").addEventListener("change",renderProducts);
$("#cart-open").onclick=()=>drawer(true);$("#account-open").onclick=async()=>{await refreshAuth();$("#account-modal").classList.add("open");$("#account-backdrop").classList.add("open");accountPanel()};$("#account-backdrop").onclick=()=>{$("#account-modal").classList.remove("open");$("#account-backdrop").classList.remove("open")};$("#account-close").onclick=()=>{$("#account-modal").classList.remove("open");$("#account-backdrop").classList.remove("open")};$("#drawer-backdrop").onclick=()=>drawer(false);document.querySelectorAll("[data-close]").forEach(x=>x.onclick=()=>drawer(false));
$("#checkout").onclick=startWebsiteOrder;$("#admin-open").onclick=()=>{modal(true);adminLogin()};$("#modal-backdrop").onclick=()=>modal(false);document.querySelectorAll("[data-modal-close]").forEach(x=>x.onclick=()=>modal(false));
$("#menu-toggle").onclick=()=>$("#main-nav").classList.toggle("show");document.querySelectorAll("#main-nav a").forEach(a=>a.onclick=()=>$("#main-nav").classList.remove("show"));
$("#year").textContent=new Date().getFullYear();initCasaZoneSelector();loadProducts();renderCart();refreshAuth();if(db){loadAdvertisements();loadPromoConfig().then(()=>{renderProducts();renderCart()});db.auth.onAuthStateChange(()=>refreshAuth())}
if(!configured())console.info("Mode aperçu local actif. Consultez README.md pour connecter Supabase.");
