const seo = require('./seo');
const { collectionProducts } = require('./searchCollections');
function auditHealth(products, collections) {
  const active = products.filter(p => p.isActive !== false && p.slug && Number(p.price)>0);
  const activeSlugs = new Set(active.map(p=>p.slug));
  const byName = new Map(collections.map(c=>[seo.clean(c.name).toLowerCase(),c]));
  const rows=[];
  function add(item,type,s,image,extra=[]) {
    const checks=[]; const check=(label,ok,hint)=>checks.push({label,ok:!!ok,hint});
    check('Search title',s.title && s.title.length<=70,'Missing or unusually long title');
    check('Meta description',s.description && s.description.length>=50 && s.description.length<=170,'Missing, short or unusually long description');
    check('Canonical URL',s.canonical===s.url,'Canonical points elsewhere; review intentional duplicates');
    check('Index eligibility',s.indexable,'Not eligible for indexing; review status, price or collection contents');
    check('Product / collection image',image,'No usable image URL in catalogue');
    check('Social sharing',s.og?.title && s.og?.description && s.og?.image,'Missing effective sharing metadata');
    check('Structured data',s.jsonLd?.breadcrumb && (s.jsonLd.product || s.jsonLd.collection),'Missing structured data');
    for(const c of extra) check(...c);
    rows.push({id:String(item._id),type,name:item.name,category:item.category||'Collection',image:image||null,slug:item.slug,title:s.title,description:s.description,canonical:s.canonical,manual:s.manualMetadata??!!(item.seo?.metaTitle&&item.seo?.metaDescription),checks});
  }
  for(const p of products.filter(p=>p.isActive!==false && !p.seo?.noIndex)) {
    const s=seo.buildProductSeo(p,{collection:byName.get(seo.clean(p.category).toLowerCase()),activeSlugs});
    add(p,'product',s,s.image,[['Product description',seo.clean(p.description).length>=40,'Add meaningful product details'],['Image alt text',s.images.length && s.images.every(i=>i.alt),'Missing image alt text'],['Price',Number.isFinite(Number(p.price))&&Number(p.price)>0,'Invalid selling price'],['URL slug',!!p.slug,'Missing slug']]);
  }
  for(const c of collections.filter(c=>c.isActive!==false && !c.seo?.noIndex)) {
    const prods=collectionProducts(c,active); const s=seo.buildCollectionSeo(c,prods);
    const image=seo.absMedia(c.seo?.ogImage||c.image)||prods.map(p=>seo.getImages(p)[0]?.url).find(Boolean);
    add(c,'collection',s,image,[['Collection products',prods.length>0,'Empty collection'],['URL slug',!!c.slug,'Missing slug']]);
  }
  for(const key of ['title','description']) {
    const counts=new Map(); for(const r of rows){const v=seo.clean(r[key]).toLowerCase();if(v)counts.set(v,(counts.get(v)||0)+1);}
    for(const r of rows){const v=seo.clean(r[key]).toLowerCase();r.checks.push({label:`Unique ${key}`,ok:!!v&&counts.get(v)===1,hint:`Duplicate or missing ${key}; review actual product differences`});}
  }
  for(const r of rows){r.score=Math.round(100*r.checks.filter(c=>c.ok).length/r.checks.length);r.issues=r.checks.filter(c=>!c.ok);}
  rows.sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name));
  return {rows,total:rows.length,complete:rows.filter(r=>r.score===100).length,average:rows.length?Math.round(rows.reduce((a,r)=>a+r.score,0)/rows.length):0,excluded:products.length+collections.length-rows.length};
}
module.exports={auditHealth};
