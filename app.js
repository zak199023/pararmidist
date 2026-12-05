/* Rmi-Dist storefront. Configure Supabase in this file before launch. */
const CONFIG = { supabaseUrl: "https://hzosrdvaajjfenbzjxhg.supabase.co", supabaseAnonKey: "sb_publishable_AF7DhI63sGlRQXtnGZ3l-w_9EBLu1yQ", whatsapp: "212660622369" };
const money = n => new Intl.NumberFormat("fr-MA",{style:"currency",currency:"MAD"}).format(Number(n||0));
const $ = s => document.querySelector(s);
let db = null, products = [], cart = JSON.parse(localStorage.getItem("prd-cart")||"[]"), isAdmin = false;
let promoConfig = {active:false, discount_rate:0, starts_at:null, ends_at:null};
let promoConfigLoaded = false;
let adminOrders = [], adminProducts = [], adminCustomers = [], adminSearches = [], adminSearchError = null, adminPromo = null, adminPromoError = null, adminTab = "overview";
let categories = [], categoryLoadError = null, editingCategoryId = null, selectedBrand = "";
const sample = [
 {id:"demo-1",name:"Sérum éclat visage",brand:"Sélection beauté",category:"Cosmétiques & Beauté",description:"Un essentiel pour compléter votre routine beauté.",price:189,promo_price:null,stock:12,image_url:"",sku:"PRD-001",published:true},
 {id:"demo-2",name:"Crème hydratante",brand:"Soin quotidien",category:"Soins dermatologiques",description:"Une texture confortable pour le soin quotidien.",price:145,promo_price:129,stock:8,image_url:"",sku:"PRD-002",published:true},
 {id:"demo-3",name:"Gel nettoyant doux",brand:"Hygiène",category:"Parapharmacie",description:"Un geste simple dans votre routine d'hygiène.",price:99,promo_price:null,stock:20,image_url:"",sku:"PRD-003",published:true},
 {id:"demo-4",name:"Soin douceur bébé",brand:"Bébé & Maman",category:"Bébé & Maman",description:"Un produit douceur pour les petits moments.",price:119,promo_price:null,stock:6,image_url:"",sku:"PRD-004",published:true}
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
 // Prix barré = prix catalogue + 10 %, puis remise fixe de 15 %.
 // Le prix enregistré dans le catalogue reste inchangé.
 const initial=Number(p.price||0);
 const compareAt=Math.round((initial*1.10+Number.EPSILON)*100)/100;
 const final=Math.round((compareAt*0.85+Number.EPSILON)*100)/100;
 const saving=Math.round((compareAt-final+Number.EPSILON)*100)/100;
 return {base:compareAt,initial,final,rate:15,hasProductPromo:false,compareAt,saving};
}
async function loadPromoConfig(){
 if(!db)return;
 const {data,error}=await db.from("promotion_settings").select("active,discount_rate,starts_at,ends_at").eq("id",1).maybeSingle();
 if(!error&&data){promoConfig=data;promoConfigLoaded=true}else{promoConfig={active:false,discount_rate:0,starts_at:null,ends_at:null};promoConfigLoaded=false;if(error)console.warn("Paramètres promotionnels non chargés :",error.message)}
}
async function loadCategories(){
 if(!db){categories=[];return}
 const [parents,children]=await Promise.all([
  db.from("categories").select("id,name,slug,created_at").order("name"),
  db.from("subcategories").select("id,category_id,name,slug,created_at").order("name")
 ]);
 if(parents.error||children.error){categoryLoadError=parents.error?.message||children.error?.message;categories=[];console.warn("Catégories non chargées :",categoryLoadError)}
 else{
  categoryLoadError=null;
  categories=[...(parents.data||[]).map((c,i)=>({...c,parent_id:null,is_active:true,sort_order:i})),...(children.data||[]).map((c,i)=>({...c,parent_id:c.category_id,is_active:true,sort_order:i}))];
 }
 renderCategoryControls();
}
async function loadProducts(){
 if(db){const {data,error}=await db.from("products").select("*").eq("published",true).order("created_at",{ascending:false});if(error){console.error(error);toast("Impossible de charger le catalogue.");products=[]}else products=data||[]}
 else products=sample;
 renderProducts();
 renderWeeklyOffers();
 renderBrandMarquee();
}

function productFamilyKey(p){
 const brand=String(p.brand||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 let name=String(p.name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 // Retirer les quantités explicites (ml, cl, l, g, kg, unités et lots) pour reconnaître les variantes.
 name=name.replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l|g|kg|mg|µg|mcg|oz)\b/gi," ");
 name=name.replace(/\b(?:x|×)\s*\d+\b/gi," ");
 name=name.replace(/\b\d+\s*(?:pcs?|pieces?|pi[eè]ces?|unit[eé]s?)\b/gi," ");
 name=name.replace(/\b(?:pack|lot|duo|trio)\s*\d*\b/gi," ");
 // Ignorer les couleurs pour reconnaître les variantes d’un même produit.
 name=name.replace(/\b(?:blanc(?:he)?|noir(?:e)?|rose|rouge|bleu(?:e)?|vert(?:e)?|jaune|orange|violet(?:te)?|mauve|beige|brun(?:e)?|marron|gris(?:e)?|dor[eé]|argent[eé]|transparent(?:e)?|white|black|pink|red|blue|green|yellow|purple|brown|grey|gray|gold|silver)\b/gi," ");
 name=name.replace(/[()[\]{}.,:;_+/\\-]+/g," ").replace(/\s+/g," ").trim();
 return `${brand}::${name}`;
}
function productVariants(p){
 const key=productFamilyKey(p);
 return products.filter(x=>productFamilyKey(x)===key).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"fr",{numeric:true}));
}
function uniqueProductRepresentatives(list){
 const groups=new Map();
 list.forEach(p=>{
  const key=productFamilyKey(p);
  const old=groups.get(key);
  const score=x=>(x.image_url?10:0)+(x.description?3:0)+(Number(x.stock||0)>0?2:0)+(x.is_featured?1:0);
  if(!old||score(p)>score(old))groups.set(key,p);
 });
 return [...groups.values()];
}
// Répartir les variantes dans la grille au lieu de les afficher côte à côte.
function spreadProductVariants(list){
 const families=new Map();
 list.forEach(p=>{
  const key=productFamilyKey(p);
  if(!families.has(key))families.set(key,[]);
  families.get(key).push(p);
 });
 const queues=[...families.values()];
 const result=[];
 while(queues.some(group=>group.length)){
  for(const group of queues)if(group.length)result.push(group.shift());
 }
 return result;
}
function productDetailsMarkup(p){
 const variants=productVariants(p);
 const pi=priceInfo(p);
 return `<div class="product-detail-backdrop" data-product-detail-close></div><section class="product-detail-modal" role="dialog" aria-modal="true" aria-label="Détails du produit"><button class="product-detail-close" type="button" data-product-detail-close aria-label="Fermer">×</button><div class="product-detail-content"><div class="product-detail-image">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}">`:'<div class="product-placeholder">✿</div>'}</div><div class="product-detail-info"><div class="product-brand">${esc(p.brand||"Rmi-Dist")}</div><h2>${esc(p.name)}</h2><p class="product-detail-description">${esc(p.description||"Description non renseignée pour ce produit.")}</p><div class="price">${money(pi.final)} ${(pi.hasProductPromo||pi.rate)?`<span class="old-price">${money(pi.compareAt)}</span>`:""}</div>${variants.length>1?`<div class="product-variants"><b>Choisir un format ou une quantité</b><div class="product-variant-list">${variants.map(v=>`<button type="button" class="product-variant ${String(v.id)===String(p.id)?"active":""}" data-select-variant="${esc(v.id)}"><span>${esc(v.name)}</span><strong>${money(priceInfo(v).final)}</strong></button>`).join("")}</div></div>`:""}<button type="button" class="btn btn-dark product-detail-add" data-add="${esc(p.id)}">Ajouter au panier</button></div></div></section>`;
}
function openProductDetails(id){
 const p=products.find(x=>String(x.id)===String(id));
 if(!p)return;
 let modal=document.querySelector("#product-detail-root");
 if(!modal){modal=document.createElement("div");modal.id="product-detail-root";document.body.appendChild(modal);}
 modal.innerHTML=productDetailsMarkup(p);
 modal.classList.add("open");
 document.body.classList.add("product-detail-open");
}
function closeProductDetails(){
 const modal=document.querySelector("#product-detail-root");
 if(modal){modal.classList.remove("open");modal.innerHTML="";}
 document.body.classList.remove("product-detail-open");
}

function productCardMarkup(p){
 const pi=priceInfo(p);
 const variants=productVariants(p); return `<article class="product-card" data-open-product="${esc(p.id)}" tabindex="0" role="button" aria-label="Voir les détails et les formats de ${esc(p.name)}"><div class="product-image">${p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">`:`<div class="product-placeholder">✿</div>`}</div>${pi.hasProductPromo?'<span class="badge-sale">PROMO</span>':pi.rate?`<span class="badge-sale">−${pi.rate}%</span>`:''}<div class="product-info"><div class="product-brand">${esc(p.brand||"Rmi-Dist")}</div><div class="product-name">${esc(p.name)}</div><div class="product-meta">${esc(p.category||"")}${p.subcategory_id&&categories.find(c=>c.id===p.subcategory_id)?` · ${esc(categories.find(c=>c.id===p.subcategory_id).name)}`:""}</div><div class="product-buy"><div class="price">${money(pi.final)} ${(pi.hasProductPromo||pi.rate)?`<span class="old-price">${money(pi.compareAt)}</span>`:""}</div><button class="mini-btn" data-add="${esc(p.id)}">Ajouter +</button></div>${variants.length>1?`<div class="product-variant-hint">${variants.length} formats disponibles · Voir détails</div>`:`<div class="product-variant-hint">Voir détails</div>`}</div></article>`;
}
function renderWeeklyOffers(){
 const host=document.querySelector('#weekly-products');if(!host)return;
 // Sélection éditoriale de 50 références déjà publiées dans le catalogue.
 // Aucun prix, stock, image ou enregistrement Supabase n'est modifié.
 const beautyTerms=['visage','beauté','cosmétique','cheveux','capillaire','corps','solaire','maquillage','hygiène','parfum','lèvres','anti rides','anti-age','anti âge','sérum','crème','nettoyant'];
 const isBeauty=p=>beautyTerms.some(term=>`${p.category||''} ${p.name||''}`.toLocaleLowerCase('fr').includes(term));
 const unique=new Map();
 products.filter(p=>p.published!==false&&Number(p.stock??0)>0&&p.image_url&&isBeauty(p)).forEach(p=>{
  const key=String(p.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  if(!key)return;
  const previous=unique.get(key);
  const score=x=>{const pi=priceInfo(x);return (pi.hasProductPromo?100:0)+(x.is_featured?35:0)+(x.brand?8:0)+(x.image_url?5:0)+Math.min(Number(x.stock||0),20)/10;};
  if(!previous||score(p)>score(previous))unique.set(key,p);
 });
 const brandPriority=['la roche','bioderma','avène','avene','eucerin','vichy','nuxe','filorga','uriage','neutrogena','weleda','beauty of joseon','l’oréal','loreal','maybelline','roger & gallet','bio-oil','cerave'];
 const sorted=[...unique.values()].sort((a,b)=>{
  const ap=priceInfo(a),bp=priceInfo(b);
  const brandScore=p=>{const n=String(p.brand||p.name||'').toLocaleLowerCase('fr');const i=brandPriority.findIndex(x=>n.includes(x));return i<0?0:brandPriority.length-i;};
  return Number(bp.hasProductPromo)-Number(ap.hasProductPromo)||Number(!!b.is_featured)-Number(!!a.is_featured)||brandScore(b)-brandScore(a)||new Date(b.created_at||0)-new Date(a.created_at||0);
 });
 const weekly=uniqueProductRepresentatives(sorted).slice(0,50);
 host.innerHTML=weekly.length?weekly.map(productCardMarkup).join(''):'<div class="empty">Aucun produit disponible pour le moment.</div>';
 host.dataset.count=String(weekly.length);
 host.setAttribute('aria-label',`${weekly.length} produits sélectionnés dans notre catalogue`);
}
// Bandeau évolutif : plus de 100 marques internationales candidates, seules celles présentes dans le catalogue et avec logo chargé sont affichées.
// Les logos sont affichés comme images, mais aucun logo ni nom ne renvoie vers un site externe.
// Un clic filtre exclusivement le catalogue local Rmi-Dist.
const featuredBrands=[["ACM","acm.fr"],["Aromatica","aromatica.com"],["Auracos",null],["Avril","avril-beaute.fr"],["Bepanthen","bepanthen.com"],["CAP Hair",null],["CC Pharma",null],["CeraVe","cerave.com"],["Covermark","covermark.com"],["Cytelane",null],["DCP",null],["DermaDoc",null],["Dermo-Soins",null],["Dermoderm",null],["DUO LP",null],["Ecosnug",null],["Elementrē",null],["Eucerin","eucerin.com"],["Forte Pharma","fortepharma.com"],["Gilbert","laboratoires-gilbert.fr"],["GPH Diffusion",null],["Hérôme","herome.com"],["Kundal","kundal.com"],["La Roche-Posay","laroche-posay.com"],["LCP",null],["Lilyeve",null],["Mammia",null],["Maraya Skin Lab",null],["Medicube","medicube.us"],["NeoSoins",null],["Neutrogena","neutrogena.com"],["NiacinAZ",null],["Niya Skin Cosmetics",null],["Novafix",null],["Nuhanciam","nuhanciam.com"],["Numbuzin","numbuzin.com"],["Nuxe","nuxe.com"],["NYDA","nyda.de"],["Perfectil","perfectil.com"],["Rayonnelle",null],["Rogé Cavaillès","rogecavailles.fr"],["Santarome","santarome.fr"],["Spirit Pharma",null],["SVR","svr.com"],["Touderm",null],["Uriage","uriage.com"],["Vichy","vichy.com"],["Vitall+","vitallplus.com"],["Zeera",null],["Zenska",null]];
function brandKey(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').replace(/[^a-z0-9]+/g,' ').trim();}
function productBelongsToBrand(product, brandName){
 const key=brandKey(brandName);if(!key)return false;
 const productBrand=brandKey(product.brand||''),productName=brandKey(product.name||'');
 if(productBrand===key||productBrand.startsWith(key+' ')||productBrand.includes(' '+key+' '))return true;
 // Les fiches importées peuvent avoir un champ brand vide : reconnaître alors
 // uniquement une marque présente au début du nom du produit.
 return productName===key||productName.startsWith(key+' ');
}
function renderBrandMarquee(){
 const track=document.querySelector('#brands-track');if(!track)return;
 // Ajouter les marques réellement présentes dans les noms du catalogue lorsque
 // l'import historique n'a pas renseigné le champ products.brand.
 const inferredBrands=[
  ['Essence','essence.eu'],['Golden Rose','goldenrose.com.tr'],['Catrice','catrice.eu'],['Bibs','bibsworld.com'],['Lierac','lierac.com'],['Tommee Tippee','tommeetippee.com'],['Phyto','phyto.com'],['Bionuva','bionuva.ma'],['Reistill','reistill.com'],['Fenioux','fenioux.com'],['Bbox','bbox.com.au'],['Frudia','frudia.com'],['Miniland','minilandgroup.com'],['Roger & Gallet','roger-gallet.com'],['Lactovit','lactovit.com'],['L’Oreal','lorealparis.com'],['Keyra','keyra.com'],['Hipertin','hipertin.com'],['Vitall Plus','vitallplus.com'],['Awa','awa.ma'],['Dr.Melaxin','drmelaxin.com'],['Filorga','filorga.com'],['Gudslip','gudslip.com'],['Isdin','isdin.com'],['Erborian','erborian.com'],['Dietaroma','dietaroma.fr'],['Miradent','miradent.de'],['Jonzac','eauthermalejonzac.com'],['Oxyskin','oxyskin.com'],['Hanso','hanso.com'],['Olyq','olyq.com'],['Indoka','indoka.com'],['Wileo','wileo.com'],['Frezyderm','frezyderm.com'],['Itasept','itasept.com'],['Oral-B','oralb.com'],['Skin 1004','skin1004.com'],['Ultraform','ultraform.com'],['Vilena','vilena.com'],['Weleda','weleda.com'],['Argivit','argivit.com'],['Oclean','oclean.com'],['Bodour','bodour.ma'],['Beauty Of Joseon','beautyofjoseon.com'],['Garnier','garnier.com'],['Cantabria Labs','cantabrialabs.com'],['Mesoestetic','mesoestetic.com'],['Mixa','mixa.com'],['L’Oréal Paris','lorealparis.com'],['Maybelline','maybelline.com'],['Nivea','nivea.com'],['Bioderma','bioderma.com'],['Avène','eau-thermale-avene.com'],['Mustela','mustela.com'],['Klorane','klorane.com'],['Ducray','ducray.com'],['A-Derma','aderma.com'],['Caudalie','caudalie.com'],['Clarins','clarins.com'],['Clinique','clinique.com'],['Dove','dove.com'],['Pampers','pampers.com'],['Chicco','chicco.com'],['Philips','philips.com'],['Braun','braun.com'],['Sebamed','sebamed.com'],['The Ordinary','theordinary.com'],['COSRX','cosrx.com'],['Anua','anua.com'],['Avene','eau-thermale-avene.com'],['Balea','dm.de'],['Bioderma','bioderma.com'],['Biotherm','biotherm.com'],['Bobbi Brown','bobbibrowncosmetics.com'],['Bourjois','bourjois.com'],['Byoma','byoma.com'],['Cetaphil','cetaphil.com'],['Chanel','chanel.com'],['Cien','lidl.com'],['Clarins','clarins.com'],['Cleanance','eau-thermale-avene.com'],['Clinique','clinique.com'],['Colgate','colgate.com'],['Comfort Zone','comfortzoneskin.com'],['Coup d’Eclat','coupdeclat.com'],['Dalan','dalan.com'],['Dermaceutic','dermaceutic.com'],['Dermalogica','dermalogica.com'],['Dior','dior.com'],['Dr. Jart+','drjart.com'],['Elizabeth Arden','elizabetharden.com'],['Embryolisse','embryolisse.com'],['Estee Lauder','esteelauder.com'],['Etat Pur','etatpur.com'],['Filorga','filorga.com'],['Garnier','garnier.com'],['Givenchy','givenchybeauty.com'],['Guerlain','guerlain.com'],['Hada Labo','hadalabo.com'],['Head & Shoulders','headandshoulders.com'],['Heliocare','heliocare.com'],['Himalaya','himalayawellness.com'],['Hourglass','hourglasscosmetics.com'],['Ialuset','ialuset.com'],['Innisfree','innisfree.com'],['Institut Esthederm','esthederm.com'],['Isadora','isadora.com'],['K18','k18hair.com'],['Kérastase','kerastase.com'],['Kiko Milano','kikocosmetics.com'],['Kimberly-Clark','kimberly-clark.com'],['La Roche Posay','laroche-posay.com'],['Lacoste','lacoste.com'],['Lancaster','lancaster-beauty.com'],['Lancôme','lancome-usa.com'],['Laneige','laneige.com'],['Lashilé','lashilebeauty.com'],['Lavera','lavera.com'],['Lierac','lierac.com'],['L’Occitane','loccitane.com'],['MAC','maccosmetics.com'],['Make Up For Ever','makeupforever.com'],['Mario Badescu','mariobadescu.com'],['Max Factor','maxfactor.com'],['Medela','medela.com'],['Merck','merck.com'],['Missha','misshaus.com'],['Moroccanoil','moroccanoil.com'],['Narciso Rodriguez','narcisorodriguezparfums.com'],['Nars',' narscosmetics.com'],['Natura Siberica','naturasiberica.com'],['Olaplex','olaplex.com'],['Origins','origins.com'],['Paco Rabanne','rabanne.com'],['Pantene','pantene.com'],['Payot','payot.com'],['Peter Thomas Roth',' peterthomasroth.com'],['Revlon','revlon.com'],['Rimmel','rimmellondon.com'],['Rituals','rituals.com'],['Schwarzkopf','schwarzkopf.com'],['Sesderma','sesderma.com'],['Shiseido','shiseido.com'],['Sisley','sisley-paris.com'],['Some By Mi','somebymi.com'],['The Body Shop','thebodyshop.com'],['The Inkey List','theinkeylist.com'],['Too Faced','toofaced.com'],['TRESemmé','tresemme.com'],['Vaseline','vaseline.com'],['Vita Liberata','vitaliberata.com'],['Wella','wella.com'],['Yves Rocher','yves-rocher.com'],['Ziaja','ziaja.com']
 ];
 const byKey=new Map();
 [...featuredBrands,...inferredBrands].forEach(([name,domain])=>{const key=brandKey(name);if(!byKey.has(key))byKey.set(key,[name,domain]);});
 // Les marques sans aucun produit correspondant ne sont pas présentées comme cliquables.
 const available=[...byKey.values()].map(([name,domain])=>({name,domain,count:products.filter(p=>productBelongsToBrand(p,name)).length})).filter(b=>b.count>0&&Boolean(b.domain));
 available.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
 for(let i=available.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[available[i],available[j]]=[available[j],available[i]];}
 const tiles=available.map(({name,domain})=>{
  const safe=esc(name),logoDomain=domain;
  const logo=`<img src="https://logo.clearbit.com/${logoDomain}?size=160" alt="Logo ${safe}" loading="lazy" onerror="if(!this.dataset.fallback){this.dataset.fallback='1';this.src='https://www.google.com/s2/favicons?domain=${logoDomain}&sz=128'}else{this.closest('.brand-logo-tile')?.remove()}">`;
  return `<button type="button" class="brand-logo-tile" data-brand-name="${safe}" title="Voir les produits ${safe} et leurs gammes" aria-label="Afficher les produits de ${safe}">${logo}<span>${safe}</span></button>`;
 }).join('');
 track.innerHTML=tiles+tiles;
}
function setupWeeklyCarousel(){
 const host=document.querySelector('#weekly-products');if(!host||host.dataset.autoplayReady)return;
 host.dataset.autoplayReady='1';
 let timer=null;
 const step=()=>{const card=host.querySelector('.product-card');if(!card)return;const gap=parseFloat(getComputedStyle(host).columnGap||getComputedStyle(host).gap)||14;const distance=card.getBoundingClientRect().width+gap;const atEnd=host.scrollLeft+host.clientWidth>=host.scrollWidth-8;host.scrollTo({left:atEnd?0:host.scrollLeft+distance,behavior:'smooth'});};
 const start=()=>{if(timer)clearInterval(timer);timer=setInterval(step,3200);};
 const stop=()=>{if(timer)clearInterval(timer);timer=null;};
 host.addEventListener('mouseenter',stop);host.addEventListener('mouseleave',start);host.addEventListener('focusin',stop);host.addEventListener('focusout',start);host.addEventListener('touchstart',stop,{passive:true});host.addEventListener('touchend',start,{passive:true});
 document.querySelector('.carousel-prev')?.addEventListener('click',()=>{const c=host.querySelector('.product-card');if(c)host.scrollBy({left:-(c.getBoundingClientRect().width+14),behavior:'smooth'});});
 document.querySelector('.carousel-next')?.addEventListener('click',()=>{const c=host.querySelector('.product-card');if(c)host.scrollBy({left:c.getBoundingClientRect().width+14,behavior:'smooth'});});
 start();
}
function renderCategoryControls(){
 const filter=$("#category-filter"),subfilter=$("#subcategory-filter");
 if(filter){const selected=filter.value;filter.innerHTML='<option value="">Toutes les catégories</option>'+categories.filter(c=>!c.parent_id&&c.is_active).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');if(categories.some(c=>c.id===selected))filter.value=selected;}
 if(subfilter){const parent=filter?.value||"",selected=subfilter.value;subfilter.innerHTML='<option value="">Toutes les sous-catégories</option>'+categories.filter(c=>c.parent_id&&c.is_active&&(!parent||c.parent_id===parent)).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');if([...subfilter.options].some(o=>o.value===selected))subfilter.value=selected;}
 const grid=document.querySelector('.category-grid');
 if(grid&&categories.length){
  grid.querySelectorAll('[data-category-name]').forEach(card=>{
   const wanted=normalizeCategoryLabel(card.dataset.categoryName);
   const match=categories.find(c=>!c.parent_id&&c.is_active&&normalizeCategoryLabel(c.name)===wanted)
    || categories.find(c=>!c.parent_id&&c.is_active&&wanted.includes(normalizeCategoryLabel(c.name)));
   if(match)card.dataset.category=match.id;
   else card.dataset.category='';
  });
 }
}
function normalizeCategoryLabel(value){
 return String(value??"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").trim().toLocaleLowerCase("fr");
}
function legacyCategoryTokens(value){
 return String(value??"").split("|").map(token=>normalizeCategoryLabel(token)).filter(Boolean);
}
function renderProducts(){
 const q=$("#search").value.toLowerCase(),cat=$("#category-filter").value,subcat=$("#subcategory-filter")?.value||"",sort=$("#sort").value;
 const activeCategoryIds=new Set(categories.filter(c=>c.is_active).map(c=>c.id));
 const selectedCategory=categories.find(c=>c.id===cat);
 const selectedSubcategory=categories.find(c=>c.id===subcat);
 let list=products.filter(p=>{
  const tokens=legacyCategoryTokens(p.category);
  const categoryMatch=!cat||p.category_id===cat||(!p.category_id&&selectedCategory&&tokens.includes(normalizeCategoryLabel(selectedCategory.name)));
  const subcategoryMatch=!subcat||p.subcategory_id===subcat||(!p.subcategory_id&&selectedSubcategory&&tokens.includes(normalizeCategoryLabel(selectedSubcategory.name)));
  const categoryIsActive=!p.category_id||!categories.length||(activeCategoryIds.has(p.category_id)&&(!p.subcategory_id||activeCategoryIds.has(p.subcategory_id)));
  return categoryIsActive&&categoryMatch&&subcategoryMatch&&(!selectedBrand||productBelongsToBrand(p,selectedBrand))&&(!q||[p.name,p.brand,p.category,p.sku].join(" ").toLowerCase().includes(q));
 });
 if(sort==="price-asc")list.sort((a,b)=>priceInfo(a).final-priceInfo(b).final);
 if(sort==="price-desc")list.sort((a,b)=>priceInfo(b).final-priceInfo(a).final);
 if(sort==="name")list.sort((a,b)=>a.name.localeCompare(b.name,"fr"));
 if(sort==="featured")list.sort((a,b)=>Number(!!b.is_featured)-Number(!!a.is_featured)||Number(a.featured_sort||0)-Number(b.featured_sort||0)||new Date(b.created_at||0)-new Date(a.created_at||0));
 list=spreadProductVariants(list);
 $("#product-total").textContent=`${list.length} produit(s)`;
 const brandNotice=document.querySelector('#selected-brand-notice');
 if(brandNotice){
  const gammeNames=[...new Set(list.map(p=>categories.find(c=>c.id===p.subcategory_id)?.name||p.category||categories.find(c=>c.id===p.category_id)?.name).filter(Boolean))];
  brandNotice.innerHTML=selectedBrand?`<div><b>Marque : ${esc(selectedBrand)}</b> · ${list.length} produit(s)<div class="brand-gammes">Gammes : ${gammeNames.length?gammeNames.map(esc).join(' · '):'Catégories à compléter dans le catalogue'}</div></div><button type="button" id="clear-brand-filter">Voir toutes les marques</button>`:'';
 }
 $("#products").innerHTML=list.length?list.map(productCardMarkup).join(''):(selectedBrand?`<div class="empty">Aucun produit de la marque ${esc(selectedBrand)} n’est actuellement associé dans le catalogue Rmi-Dist. Vérifiez le champ « Marque » des produits dans l’administration.</div>`:'<div class="empty">Aucun produit trouvé. Contactez-nous pour un conseil personnalisé.</div>');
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
function startWebsiteOrder(){
 if(!cart.length){toast("Votre panier est vide.");return}
 if(!db){toast("Configurez Supabase pour enregistrer les commandes.");return}
 const lines=cart.map(x=>{const p=products.find(z=>z.id===x.id)||sample.find(z=>z.id===x.id);return p?{...p,qty:x.qty}:null}).filter(Boolean);
 const base=lines.reduce((s,p)=>s+priceInfo(p).base*p.qty,0),discount=lines.reduce((s,p)=>s+priceInfo(p).saving*p.qty,0),total=base-discount;
 const summary=$("#checkout-price-summary");if(summary)summary.innerHTML=`<div><span>Sous-total</span><b>${money(base)}</b></div>${discount?`<div><span>Remise Rmi-Dist</span><b>− ${money(discount)}</b></div>`:''}<div><span>Livraison</span><b>Selon votre ville</b></div><div class="checkout-grand-total"><span>Total produits</span><b>${money(total)}</b></div><small>Les frais exacts sont calculés par le serveur selon les tarifs actifs de votre ville.</small>`;
 checkoutModal(true);
}
async function submitOrder(){
 const form=$("#checkout-form");if(!form.reportValidity())return;
 if(!$("#c-terms")?.checked){toast("Veuillez accepter les Conditions Générales de Vente.");return}
 const customer={customer_name:$("#c-name").value.trim(),phone:$("#c-phone").value.trim(),email:$("#c-email").value.trim(),city:$("#c-city").value.trim(),address:$("#c-address").value.trim(),notes:$("#c-notes").value.trim()};
 const items=cart.map(x=>({product_id:x.id,quantity:Number(x.qty)}));
 const btn=$("#place-order");btn.disabled=true;btn.textContent="Enregistrement…";
 try{
  const {data,error}=await db.functions.invoke("create-order",{body:{customer,items,terms_accepted:true}});
  if(error)throw error;
  const o=data.order;
  cart=[];saveCart();checkoutModal(false);drawer(false);
  toast(`Merci pour votre commande ! Votre référence est ${o.order_number||o.id}. Notre équipe vous contactera rapidement.`);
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
 target.innerHTML=data?.length?data.map(o=>`<div class="admin-row"><span><b>Commande ${esc(orderReference(o))}</b><br><small>${new Date(o.created_at).toLocaleDateString("fr-MA")} · ${esc(o.city)} · ${money(o.total)} · ${esc(o.status)}</small></span></div>`).join(""):"Vous n'avez pas encore de commande.";
}

function modal(open){$("#admin-modal").classList.toggle("open",open);$("#modal-backdrop").classList.toggle("open",open)}
function adminLogin(){
 $("#admin-content").innerHTML=`<div class="admin-panel"><p class="admin-hint">${configured()?"Connectez-vous avec le compte administrateur créé dans Supabase.":"Mode aperçu : le catalogue affiché est une démonstration locale. Configurez Supabase pour activer l'administration sécurisée et la base de données."}</p>${configured()?`<label>E-mail administrateur</label><input id="admin-email" type="email"><label>Mot de passe</label><input id="admin-password" type="password"><button class="btn btn-dark full" id="admin-login">Se connecter</button>`:`<button class="btn btn-dark full" id="admin-ok">Fermer</button>`}</div>`;
 if(!configured())$("#admin-ok").onclick=()=>modal(false);
 else $("#admin-login").onclick=async()=>{const {data,error}=await db.auth.signInWithPassword({email:$("#admin-email").value,password:$("#admin-password").value});if(error){toast("Connexion refusée : "+error.message);return}const {data:profile}=await db.from("profiles").select("role").eq("id",data.user.id).single();if(profile?.role!=="admin"){await db.auth.signOut();toast("Ce compte n'a pas le rôle administrateur.");return}isAdmin=true;adminDashboard()};
}

const ORDER_STATUSES=["pending","confirmed","preparing","shipped","delivered","cancelled"];
const statusLabel=s=>({pending:"En attente",confirmed:"Confirmée",preparing:"En préparation",shipped:"Expédiée",delivered:"Livrée",cancelled:"Annulée"}[s]||s||"—");
function adminDashboard(){
 adminTab="overview";
 $("#admin-modal").classList.add("admin-modal-wide");
 $("#admin-content").innerHTML=`<div class="admin-shell"><div class="admin-topline"><div><p class="eyebrow">CENTRE DE PILOTAGE</p><h3>Gestion Rmi-Dist</h3><p class="admin-hint">Vue centralisée de votre activité commerciale. Les données proviennent de Supabase.</p></div><button class="btn btn-light" id="admin-refresh">Actualiser</button></div><nav class="admin-tabs" aria-label="Navigation administration"><button data-admin-tab="overview" class="active">Vue générale</button><button data-admin-tab="orders">Commandes</button><button data-admin-tab="customers">Clients</button><button data-admin-tab="products">Produits</button><button data-admin-tab="categories">Catégories</button><button data-admin-tab="promotion">Promotions</button><button data-admin-tab="calculator">Calcul manuel</button><button data-admin-tab="searches">Recherches</button><button data-admin-tab="reports">Rapports</button></nav><div id="admin-workspace"><div class="admin-loading">Chargement des données commerciales…</div></div><div class="admin-footer"><span>Session administrateur sécurisée</span><button class="btn btn-light" id="admin-logout">Déconnexion</button></div></div>`;
 $("#admin-refresh").onclick=loadAdminData;
 $("#admin-logout").onclick=async()=>{await db.auth.signOut();isAdmin=false;$("#admin-modal").classList.remove("admin-modal-wide");adminLogin()};
 loadAdminData();
}
async function loadAdminData(){
 if(!db||!isAdmin)return;
 const [ordersRes,productsRes,customersRes,promoRes]=await Promise.all([
  db.from("orders").select("*").order("created_at",{ascending:false}).limit(2000),
  db.from("products").select("*").order("created_at",{ascending:false}).limit(2000),
  db.from("customers").select("*").order("last_order_at",{ascending:false}).limit(5000),
  db.from("promotion_settings").select("*").eq("id",1).maybeSingle()
 ]);
 await loadCategories();
 if(ordersRes.error||productsRes.error||customersRes.error){$("#admin-workspace").innerHTML=`<div class="admin-error">Impossible de charger les données : ${esc(ordersRes.error?.message||productsRes.error?.message||customersRes.error?.message||'Erreur Supabase')}. Vérifiez la migration professionnelle V6.</div>`;return}
 adminOrders=ordersRes.data||[];adminProducts=productsRes.data||[];adminCustomers=customersRes.data||[];adminPromo=promoRes.data||null;adminPromoError=promoRes.error?.message||null;
 adminSearches=[];adminSearchError="La table search_history n'existe pas dans le schéma actuel ; aucun historique n'est collecté.";
 if(adminPromo)promoConfig=adminPromo;
 renderAdminTab();
}
function isRevenueOrder(o){return o.status==='delivered'||o.payment_status==='paid'}
function orderDate(o){return new Date(o.created_at||Date.now())}
function customerRows(){return adminCustomers}
function filteredOrders(){const from=$("#report-from")?.value,to=$("#report-to")?.value;return adminOrders.filter(o=>{const d=orderDate(o);return (!from||d>=new Date(from+'T00:00:00'))&&(!to||d<=new Date(to+'T23:59:59'))})}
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
  const opts=categories.filter(c=>!c.parent_id&&c.is_active).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  host.innerHTML=`<div class="admin-section-head"><div><h4>Catalogue produits</h4><p>Nom, catégorie principale et prix sont obligatoires. Sous-catégorie facultative.</p></div><span class="admin-count">${adminProducts.length} produits</span></div>${categoryLoadError?`<div class="admin-error">Chargez la migration Catégories V8. ${esc(categoryLoadError)}</div>`:''}<div class="admin-product-form"><label>Nom du produit<input id="p-name" placeholder="Nom du produit" required></label><label>Catégorie principale<select id="p-category" required>${opts}</select></label><label>Sous-catégorie<select id="p-subcategory"><option value="">Aucune sous-catégorie</option></select></label><label>Prix de vente (MAD)<input id="p-price" type="number" min="0.01" step="0.01" placeholder="129" required></label><label>Marque (facultatif)<input id="p-brand" placeholder="Marque"></label><label>Référence SKU (facultatif)<input id="p-sku" placeholder="Référence"></label><label>Prix promotionnel (facultatif)<input id="p-promo" type="number" min="0.01" step="0.01" placeholder="Vide si aucune promotion"></label><label>URL photo (facultatif)<input id="p-image" type="url" placeholder="https://…"></label><label class="wide">Description (facultatif)<textarea id="p-desc"></textarea></label><input id="p-id" type="hidden"><button class="btn btn-dark" id="p-save">Ajouter le produit</button><button class="btn btn-light" id="p-cancel-edit" type="button" hidden>Annuler</button></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Produit</th><th>Catégorie</th><th>Sous-catégorie</th><th>Prix</th><th>Publication</th><th></th></tr></thead><tbody>${adminProducts.map(p=>`<tr><td><b>${esc(p.name)}</b><small>${esc(p.sku||'Sans référence')}</small></td><td>${esc(categories.find(c=>c.id===p.category_id)?.name||p.category)}</td><td>${esc(categories.find(c=>c.id===p.subcategory_id)?.name||'—')}</td><td><del style="display:block;color:#987985;font-size:11px">${money(priceInfo(p).base)}</del><b>${money(priceInfo(p).final)}</b><small>Prix catalogue : ${money(p.price)}</small></td><td>${p.published?'Publié':'Masqué'}</td><td><button class="admin-edit" data-edit-product="${esc(p.id)}">Modifier</button></td></tr>`).join('')||'<tr><td colspan="6">Aucun produit.</td></tr>'}</tbody></table></div>`;
  const syncSubs=()=>{const parent=$("#p-category").value,sel=$("#p-subcategory"),old=sel.value;sel.innerHTML='<option value="">Aucune sous-catégorie</option>'+categories.filter(c=>c.parent_id===parent&&c.is_active).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');if([...sel.options].some(o=>o.value===old))sel.value=old};
  $("#p-category").onchange=syncSubs;syncSubs();
  $("#p-save").onclick=saveAdminProduct;
  $("#p-cancel-edit").onclick=()=>{["p-id","p-name","p-brand","p-sku","p-price","p-promo","p-image","p-desc"].forEach(id=>$("#"+id).value="");$("#p-subcategory").value="";$("#p-save").textContent="Ajouter le produit";$("#p-cancel-edit").hidden=true};
 } else if(adminTab==='categories'){
  const parents=categories.filter(c=>!c.parent_id),children=categories.filter(c=>c.parent_id);
  host.innerHTML=`<div class="admin-section-head"><div><h4>Catégories du catalogue</h4><p>Structure synchronisée avec les tables existantes categories et subcategories. Consultation seule pour préserver les associations des 1 344 produits.</p></div><span class="admin-count">${parents.length} familles · ${children.length} sous-catégories</span></div>${categoryLoadError?`<div class="admin-error">Chargement impossible : ${esc(categoryLoadError)}</div>`:''}<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Famille</th><th>Sous-catégorie</th></tr></thead><tbody>${parents.map(parent=>{const kids=children.filter(c=>c.parent_id===parent.id);return `<tr><td><b>${esc(parent.name)}</b></td><td>${kids.length?kids.map(k=>esc(k.name)).join(' · '):'—'}</td></tr>`}).join('')||'<tr><td colspan="2">Aucune catégorie disponible.</td></tr>'}</tbody></table></div><p class="admin-note">Les catégories sont affichées depuis la structure réelle de Supabase. Leur modification sera activée après adaptation dédiée, sans déplacer ni supprimer les produits existants.</p>`;
 } else if(adminTab==='promotion'){
  host.innerHTML=`<div class="admin-card promotion-editor"><h4>Règle de prix appliquée à la boutique</h4><p>Prix barré = prix catalogue + 10 %, puis remise fixe de 15 %. Le prix final est utilisé dans la boutique, le panier et le calcul serveur des commandes. Le prix catalogue enregistré reste inchangé.</p></div>`;
 } else if(adminTab==='calculator'){
  host.innerHTML=`<section class="admin-card manual-price-calculator"><div class="admin-card-head"><h4>Calcul manuel appliqué aux produits</h4><span class="admin-count">Règle boutique : +10 % puis −15 %</span></div><p class="admin-note" style="margin:0 0 16px">Choisissez un produit pour charger automatiquement son prix initial du catalogue, ou saisissez un montant manuellement. La même formule est appliquée aux prix de vente de tous les produits dans la boutique, le panier et les commandes.</p><label class="manual-price-input" for="manual-product-select">Choisir un produit du catalogue<select id="manual-product-select"><option value="">Saisie manuelle / aucun produit sélectionné</option>${adminProducts.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} — ${money(p.price)}</option>`).join('')}</select></label><label class="manual-price-input" for="manual-catalog-price">Prix initial du catalogue (DH)<input id="manual-catalog-price" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="Ex. : 200" value="200"></label><div class="manual-price-results" aria-live="polite"><article><span>Prix initial</span><b id="manual-initial">200,00 DH</b></article><article><span>Prix barré (+10 %)</span><b id="manual-marked">220,00 DH</b></article><article><span>Remise (15 %)</span><b id="manual-discount">− 33,00 DH</b></article><article class="manual-final"><span>Prix de vente final</span><b id="manual-final">187,00 DH</b></article></div><p class="admin-note" id="manual-price-formula">200,00 × 1,10 = 220,00 DH ; 220,00 × 0,85 = 187,00 DH.</p><p class="admin-note">Le prix catalogue original reste conservé dans Supabase. Le prix barré et le prix final sont calculés automatiquement à l'affichage ; aucun prix source n'est écrasé.</p></section>`;
  const input=$("#manual-catalog-price"),productSelect=$("#manual-product-select");
  const updateManualPrice=()=>{const raw=input.value.trim(),initial=Number(raw),valid=raw!==''&&Number.isFinite(initial)&&initial>0;const initialEl=$("#manual-initial"),markedEl=$("#manual-marked"),discountEl=$("#manual-discount"),finalEl=$("#manual-final"),formulaEl=$("#manual-price-formula");if(!valid){initialEl.textContent=markedEl.textContent=discountEl.textContent=finalEl.textContent='—';formulaEl.textContent='Saisissez un prix initial supérieur à 0 DH pour afficher le calcul.';return}const round2=n=>Math.round((n+Number.EPSILON)*100)/100;const marked=round2(initial*1.10),discount=round2(marked*0.15),final=round2(marked-discount);initialEl.textContent=money(initial);markedEl.textContent=money(marked);discountEl.textContent='− '+money(discount);finalEl.textContent=money(final);formulaEl.textContent=`${money(initial)} × 1,10 = ${money(marked)} ; ${money(marked)} × 0,85 = ${money(final)}.`};
  productSelect.addEventListener('change',()=>{const product=adminProducts.find(p=>String(p.id)===productSelect.value);if(product)input.value=Number(product.price||0);updateManualPrice()});
  input.addEventListener('input',()=>{productSelect.value='';updateManualPrice()});updateManualPrice();
 } else if(adminTab==='searches'){
  const grouped=new Map();
  adminSearches.forEach(row=>{
   const key=String(row.search_term||'').trim();
   if(!key)return;
   const current=grouped.get(key)||{term:key,count:0,last:null,results:0};
   current.count+=1;current.results+=Number(row.result_count||0);
   if(!current.last||new Date(row.searched_at)>new Date(current.last))current.last=row.searched_at;
   grouped.set(key,current);
  });
  const ranked=[...grouped.values()].sort((a,b)=>b.count-a.count||new Date(b.last)-new Date(a.last));
  host.innerHTML=`${adminSearchError?`<div class="admin-error">Historique de recherche indisponible : ${esc(adminSearchError)}. Vérifiez que la migration V7 a été appliquée dans Supabase.</div>`:''}<div class="admin-section-head"><div><h4>Historique des recherches clients</h4><p>Termes saisis dans la recherche du catalogue, regroupés par expression.</p></div><span class="admin-count">${adminSearches.length} enregistrements récents</span></div><div class="admin-kpis"><article><span>Expressions différentes</span><b>${ranked.length}</b><small>Sur les enregistrements chargés</small></article><article><span>Recherches enregistrées</span><b>${adminSearches.length}</b><small>Jusqu’aux 1 000 plus récentes</small></article><article><span>Résultats associés</span><b>${adminSearches.reduce((sum,x)=>sum+Number(x.result_count||0),0)}</b><small>Total des résultats au moment des recherches</small></article></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Expression recherchée</th><th>Occurrences</th><th>Résultats cumulés</th><th>Dernière recherche</th></tr></thead><tbody>${ranked.map(x=>`<tr><td><b>${esc(x.term)}</b></td><td>${x.count}</td><td>${x.results}</td><td>${x.last?new Date(x.last).toLocaleString('fr-MA'):'—'}</td></tr>`).join('')||'<tr><td colspan="4">Aucune recherche enregistrée pour le moment.</td></tr>'}</tbody></table></div><p class="admin-note">Les données affichées correspondent aux 1 000 enregistrements les plus récents. Une recherche est enregistrée après une courte pause de saisie ; les recherches anonymes ne contiennent pas d’identité client.</p>`;
 } else if(adminTab==='reports'){
  host.innerHTML=`<div class="admin-section-head"><div><h4>Rapports commerciaux</h4><p>Choisissez une période pour analyser les commandes et les ventes.</p></div><button class="btn btn-light" id="report-print">Imprimer / Enregistrer en PDF</button></div><div class="report-filters"><label>Du<input id="report-from" type="date"></label><label>Au<input id="report-to" type="date"></label><button class="btn btn-dark" id="report-apply">Appliquer</button></div><div id="report-result">${renderReportHtml(adminOrders)}</div>`;
  $("#report-apply").onclick=()=>{$("#report-result").innerHTML=renderReportHtml(filteredOrders())};
  $("#report-print").onclick=()=>window.print();
 }
}
function toLocalInput(v){if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function monthlyRevenueSeries(){const now=new Date(),rows=[];for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),next=new Date(d.getFullYear(),d.getMonth()+1,1);const value=adminOrders.filter(o=>isRevenueOrder(o)&&orderDate(o)>=d&&orderDate(o)<next).reduce((s,o)=>s+Number(o.total||0),0);rows.push({label:d.toLocaleDateString('fr-MA',{month:'short'}),value})}const max=Math.max(1,...rows.map(x=>x.value));return rows.map(x=>({...x,height:Math.max(4,Math.round(x.value/max*100))}))}
function orderRow(o){return `<div class="admin-row"><span><b>${esc(o.customer_name||'Client')}</b><br><small>${esc(o.phone||'')} · ${esc(o.city||'')} · ${new Date(o.created_at).toLocaleDateString('fr-MA')}</small></span><strong>${money(o.total)}</strong><span class="status-pill">${esc(statusLabel(o.status))}</span></div>`}
function orderTableRow(o){return `<tr><td><b>${esc(orderReference(o))}</b><small>${esc(o.payment_reference||'')}</small></td><td>${esc(o.customer_name||'')}<small>${esc(o.phone||'')} · ${esc(o.city||'')}</small></td><td>${new Date(o.created_at).toLocaleDateString('fr-MA')}</td><td><b>${money(o.total)}</b><small>${Number(o.discount_amount||0)>0?`Remise ${money(o.discount_amount)}`:''}</small></td><td>${esc(o.payment_status||o.payment_method||'—')}</td><td><select data-order-status="${esc(o.id)}">${ORDER_STATUSES.map(s=>`<option value="${s}" ${o.status===s?'selected':''}>${statusLabel(s)}</option>`).join('')}</select></td><td class="order-actions"><button class="admin-edit" type="button" data-print-order="${esc(o.id)}">Imprimer</button><button class="admin-edit" type="button" data-email-order="${esc(o.id)}" ${o.email?'':'disabled title="Aucune adresse e-mail enregistrée"'}>Gmail</button><button class="admin-edit" type="button" data-whatsapp-order="${esc(o.id)}" ${o.phone?'':'disabled title="Aucun téléphone enregistré"'}>WhatsApp</button></td></tr>`}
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
 const name=$("#p-name").value.trim(),categoryId=$("#p-category").value,subcategoryId=$("#p-subcategory").value||null,categoryRow=categories.find(c=>c.id===categoryId),category=categoryRow?.name||'',price=Number($("#p-price").value),promoRaw=$("#p-promo").value.trim(),promo=promoRaw===''?null:Number(promoRaw);
 if(!name||!categoryRow||!Number.isFinite(price)||price<=0){toast('Nom, catégorie et prix valide sont obligatoires.');return}
 if(subcategoryId&&!categories.some(c=>c.id===subcategoryId&&c.parent_id===categoryId)){toast('La sous-catégorie ne correspond pas à la catégorie principale.');return}
 if(promo!==null&&(!Number.isFinite(promo)||promo<=0||promo>=price)){toast('Le prix promotionnel doit être supérieur à 0 et inférieur au prix normal.');return}
 const productId=$("#p-id").value;
 const existing=productId?adminProducts.find(x=>String(x.id)===productId):null;
 const payload={name,category,category_id:categoryId,subcategory_id:subcategoryId,price,brand:$("#p-brand").value.trim()||null,sku:$("#p-sku").value.trim()||null,promo_price:promo,image_url:$("#p-image").value.trim()||null,description:$("#p-desc").value.trim()||null,published:existing?existing.published:true};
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
 const status=e.target.closest('[data-order-status]');
 if(status&&db&&isAdmin){const {error}=await db.from('orders').update({status:status.value}).eq('id',status.dataset.orderStatus);if(error){toast('Statut non modifié : '+error.message);await loadAdminData()}else{const order=adminOrders.find(x=>String(x.id)===status.dataset.orderStatus);if(order)order.status=status.value;toast('Statut de commande mis à jour.');renderAdminTab()}}
});
document.addEventListener("keydown",e=>{const card=e.target.closest("[data-open-product]");if(card&&(e.key==="Enter"||e.key===" ")){if(e.target.closest("button"))return;e.preventDefault();openProductDetails(card.dataset.openProduct)}if(e.key==="Escape")closeProductDetails()});
document.addEventListener("click",async e=>{
 if(e.target.closest("#place-order")){await submitOrder();return}
 const printBtn=e.target.closest('[data-print-order]');
 if(printBtn){const order=adminOrders.find(o=>String(o.id)===printBtn.dataset.printOrder);if(order)printOrder(order);return}
 const emailBtn=e.target.closest('[data-email-order]');
 if(emailBtn){const order=adminOrders.find(o=>String(o.id)===emailBtn.dataset.emailOrder);if(order){if(!order.email){toast("Aucune adresse e-mail n'est enregistrée pour ce client.");return}const subject=encodeURIComponent(`Rmi-Dist — commande ${orderReference(order)}`);const body=encodeURIComponent(orderShareText(order));window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(order.email)}&su=${subject}&body=${body}`,'_blank','noopener')}return}
 const whatsappBtn=e.target.closest('[data-whatsapp-order]');
 if(whatsappBtn){const order=adminOrders.find(o=>String(o.id)===whatsappBtn.dataset.whatsappOrder);if(order){const phone=normalizedWhatsAppNumber(order.phone);if(!phone){toast("Aucun numéro de téléphone valide n'est enregistré.");return}window.open(`https://wa.me/${phone}?text=${encodeURIComponent(orderShareText(order))}`,'_blank','noopener')}return}
 const tab=e.target.closest('[data-admin-tab]');if(tab){adminTab=tab.dataset.adminTab;renderAdminTab();return}
 const jump=e.target.closest('[data-jump-tab]');if(jump){adminTab=jump.dataset.jumpTab;renderAdminTab();return}
 if(e.target.closest("#checkout-close")||e.target.id==="checkout-backdrop")checkoutModal(false);
 const add=e.target.closest("[data-add]");if(add){e.stopPropagation();addCart(add.dataset.add);return}
 const detailClose=e.target.closest("[data-product-detail-close]");if(detailClose){closeProductDetails();return}
 const variant=e.target.closest("[data-select-variant]");if(variant){openProductDetails(variant.dataset.selectVariant);return}
 const openProduct=e.target.closest("[data-open-product]");if(openProduct){openProductDetails(openProduct.dataset.openProduct);return}
 const qty=e.target.closest("[data-qty]");if(qty){const l=cart.find(x=>x.id===qty.dataset.qty);if(l){l.qty+=Number(qty.dataset.delta);if(l.qty<=0)cart=cart.filter(x=>x.id!==l.id);saveCart()}}
 const rem=e.target.closest("[data-remove]");if(rem){cart=cart.filter(x=>x.id!==rem.dataset.remove);saveCart()}
 const edit=e.target.closest('[data-edit-product]');if(edit&&db&&isAdmin){const product=adminProducts.find(x=>String(x.id)===edit.dataset.editProduct);if(product){adminTab='products';renderAdminTab();$("#p-id").value=product.id;$("#p-name").value=product.name||'';$("#p-category").value=product.category_id||categories.find(c=>!c.parent_id&&c.name===product.category)?.id||categories.find(c=>!c.parent_id)?.id||"";$("#p-category").dispatchEvent(new Event("change"));$("#p-subcategory").value=product.subcategory_id||"";$("#p-price").value=product.price??'';$("#p-brand").value=product.brand||'';$("#p-sku").value=product.sku||'';$("#p-promo").value=product.promo_price??'';$("#p-image").value=product.image_url||'';$("#p-desc").value=product.description||'';$("#p-save").textContent='Enregistrer les modifications';$("#p-cancel-edit").hidden=false;$("#p-name").focus()}return}
 const cat=e.target.closest("[data-category-name], [data-category]");if(cat){$("#category-filter").value=cat.dataset.category||"";$("#subcategory-filter").value="";renderCategoryControls();renderProducts();$("#boutique").scrollIntoView()}
});
document.querySelector('#brands-track')?.addEventListener('click',e=>{const tile=e.target.closest('[data-brand-name]');if(!tile)return;selectedBrand=tile.dataset.brandName||'';const search=document.querySelector('#search');if(search)search.value='';renderProducts();document.querySelector('#boutique')?.scrollIntoView({behavior:'smooth',block:'start'});});
document.addEventListener('click',e=>{if(e.target.closest('#clear-brand-filter')){selectedBrand='';renderProducts();}});
$("#search").addEventListener("input",()=>{renderProducts()});$("#category-filter").addEventListener("change",()=>{renderCategoryControls();renderProducts()});$("#subcategory-filter").addEventListener("change",renderProducts);$("#sort").addEventListener("change",renderProducts);
$("#cart-open").onclick=()=>drawer(true);$("#account-open").onclick=async()=>{await refreshAuth();$("#account-modal").classList.add("open");$("#account-backdrop").classList.add("open");accountPanel()};$("#account-backdrop").onclick=()=>{$("#account-modal").classList.remove("open");$("#account-backdrop").classList.remove("open")};$("#account-close").onclick=()=>{$("#account-modal").classList.remove("open");$("#account-backdrop").classList.remove("open")};$("#drawer-backdrop").onclick=()=>drawer(false);document.querySelectorAll("[data-close]").forEach(x=>x.onclick=()=>drawer(false));
$("#checkout").onclick=startWebsiteOrder;$("#admin-open").onclick=()=>{modal(true);adminLogin()};$("#modal-backdrop").onclick=()=>modal(false);document.querySelectorAll("[data-modal-close]").forEach(x=>x.onclick=()=>modal(false));
$("#menu-toggle").onclick=()=>$("#main-nav").classList.toggle("show");document.querySelectorAll("#main-nav a").forEach(a=>a.onclick=()=>$("#main-nav").classList.remove("show"));
$("#year").textContent=new Date().getFullYear();loadProducts().then(()=>setupWeeklyCarousel());renderCart();refreshAuth();if(db){loadCategories().then(()=>renderProducts());loadPromoConfig().then(()=>{renderProducts();renderCart()});db.auth.onAuthStateChange(()=>refreshAuth())}
if(!configured())console.info("Mode aperçu local actif. Consultez README.md pour connecter Supabase.");

// Affichage intermittent des annonces en bas de page : 12 s visibles, puis 35 s en pause.
(function setupPeriodicPromos(){
 const promos=document.querySelector("#promotions");
 if(!promos)return;
 const visibleFor=12000, hiddenFor=35000;
 let timer=null, showing=true;
 const schedule=()=>{
  clearTimeout(timer);
  if(document.hidden){timer=setTimeout(schedule,3000);return;}
  if(promos.matches(":hover")||promos.contains(document.activeElement)){timer=setTimeout(schedule,3000);return;}
  showing=!showing;
  promos.classList.toggle("promo-period-hidden",!showing);
  promos.setAttribute("aria-hidden",showing?"false":"true");
  timer=setTimeout(schedule,showing?visibleFor:hiddenFor);
 };
 promos.setAttribute("aria-hidden","false");
 timer=setTimeout(schedule,visibleFor);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)schedule();});
 promos.addEventListener("focusin",()=>{promos.classList.remove("promo-period-hidden");promos.setAttribute("aria-hidden","false");showing=true;clearTimeout(timer);});
 promos.addEventListener("focusout",()=>{timer=setTimeout(schedule,visibleFor);});
})();

// Newsletter demo: no external mailing list is contacted until a provider is configured.
document.addEventListener("DOMContentLoaded",()=>{const form=document.querySelector("#newsletter-form");if(form)form.addEventListener("submit",e=>{e.preventDefault();toast("Merci ! L'inscription sera activée après connexion du service newsletter.");form.reset()})});
