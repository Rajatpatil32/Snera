// Run from backend: node scripts/test-seo-regression.js [iterations]
const assert = require('node:assert/strict');
const seo = require('../services/seo');
const render = require('../services/seoRender');
const feed = require('../services/googleFeed');
const imported = require('../data/imported-catalogue.json');
const n = Number(process.argv[2] || 1000000);
let checks = 0;
for(let i=0;i<n;i++) {
  const input = `Product ${i} <b> & 😀\u0000\ud800 ${'x'.repeat(i%80)}`;
  const t = seo.truncate(input,60);
  assert(t.length<=60 && !/[\u0000]/.test(t) && !t.includes('<b>'));
  assert(!/[\uD800-\uDBFF]$/.test(t));
  checks++;
}
const products = imported.map((p,i)=>({...p,_id:String(i+1)}));
if(process.env.SNERA_EXISTING_EXPORT) products.push(...require(process.env.SNERA_EXISTING_EXPORT).products.map((p,i)=>({...p,_id:String(p._id||`existing-${i}`)})));
for(const p of products){
 const s=seo.buildProductSeo(p); const v=seo.getVariants(p);
 assert(s.title && s.description && s.canonical===s.url);
 assert(v.every(x=>Number.isFinite(x.price)&&x.price>=0));
 assert.equal(new Set(v.map(x=>x.sku)).size,v.length);
 assert.equal(s.inStock,v.some(x=>x.inStock));
 if(/Phone Cases|3D Car Frames/.test(p.category)) assert(!seo.isApparel(p));
 assert(!render.jsonLdScript(s.jsonLd.product).includes('</script></script>'));
 checks++;
}
const manifest=render.buildManifest(products,[]);
assert.equal(new Set(manifest.pages.map(p=>p.path)).size,manifest.pages.length);
const result=feed.buildGoogleFeed(products);
assert(result.xml.includes('<rss'));
console.log(JSON.stringify({generatedCases:n,catalogueProducts:products.length,manifestPages:manifest.pages.length,checks},null,2));
