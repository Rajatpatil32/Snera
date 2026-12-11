const assert = require('node:assert/strict');
const {buildProductSeo, productSearchName} = require('../services/seo');
const products = require('../data/imported-catalogue.json');
const duplicates = new Map();
for (const p of products) {
 const s = buildProductSeo(p);
 assert(s.title && s.description && s.canonical.endsWith('/product/'+p.slug));
 assert(s.title.length <= 65); assert(s.description.length <= 160);
 assert(s.jsonLd.product); assert(s.focusKeyword);
 duplicates.set(s.title,(duplicates.get(s.title)||0)+1);
}
const base={name:'BMW M4 3D Car Frame',category:'3D Car Frames',slug:'bmw-m4',price:1999,description:'Diecast model',sizes:['Standard']};
assert.match(buildProductSeo(base).title,/^BMW M4/);
assert.equal(buildProductSeo({...base,seo:{metaTitle:'Custom title'}}).title,'Custom title');
assert.equal(productSearchName({name:'SNERA Essential Tee',category:'Tops'}),'Essential Tee');
console.log(JSON.stringify({products:products.length,duplicateTitleGroups:[...duplicates].filter(x=>x[1]>1),status:'passed'},null,2));
