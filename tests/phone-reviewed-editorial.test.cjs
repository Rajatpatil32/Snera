'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildProductSeo,buildCollectionSeo}=require('../backend/services/seo');
const {buildManifest}=require('../backend/services/seoRender');
const review=require('../backend/services/phoneReviewedEditorial');
const slug='pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover';
const item={slug,name:'Pitaka MagSafe Case for iPhone – Ultra Slim Aramid Fiber Cover',category:'Phone Cases & Accessories',isActive:true,price:1199,description:'Seller revised this page.',sizes:['iPhone 15 / 1','iPhone 15 / 2'],images:['https://cdn.snera.in/images/alternate.webp'],seo:{metaDescription:'Seller summary.',imageAlt:'Seller photo.'}};
test('review must not replace updated descriptions, images or option lists',()=>{
 const seo=buildProductSeo(item);
 assert.equal(seo.longDescription,item.description);
 assert.equal(seo.description,item.seo.metaDescription);
 assert.equal(seo.images[0].alt,item.seo.imageAlt);
 assert.equal(seo.imageNotice,undefined);
 assert.equal(review({...item,isActive:false},seo),false);
});
test('home links only public canonical phone items',()=>{
 const other={...item,slug:'multi-color-silicone-suction-pads',name:'Silicone suction pads',isActive:false};
 const forbidden={...item,slug:'xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max',name:'Xmart tempered glass',seo:{noIndex:true}};
 const m=buildManifest([item,other,forbidden],[]);
 const home=m.pages.find(p=>p.path==='/');
 assert.ok(home.body.includes('/product/'+slug));
 assert.ok(!home.body.includes('/product/'+other.slug));
 assert.ok(!home.body.includes('/product/'+forbidden.slug));
 assert.ok(m.discovery.spotlight.some(p=>p.slug===slug));
});
test('existing converter collection guides the buyer to compare their actual model and price',()=>{
 const coll={slug:'browse-iphone-converter-kits',name:'iPhone converter cases',isActive:true};
 const seo=buildCollectionSeo(coll,[item]);
 assert.match(seo.guide,/same current iPhone model on each product page to compare its price/);
 assert.match(seo.guide,/standard iPhone 13/);
 assert.match(seo.guide,/appearance/);
});
