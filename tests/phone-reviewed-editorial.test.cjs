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

// Current reviewed listing; retain its raw options, images, description and seller metadata.
const ferrari={
  "slug": "ferrari-silicone-iphone-18-pro-18-pro-max-case",
  "name": "Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case",
  "category": "Phone Cases & Accessories",
  "isActive": true,
  "price": 999,
  "description": "Explore Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case at SNERA. Choose the available options that suit your device or accessory needs.\n\nAvailable catalogue options: iPhone 18 Pro / Red, iPhone 18 Pro / Neon Green, iPhone 18 Pro / Blue, iPhone 18 Pro / Levender, iPhone 18 Pro / Yellow, iPhone 18 Pro Max / Red, iPhone 18 Pro Max / Neon Green, iPhone 18 Pro Max / Blue, iPhone 18 Pro Max / Levender, iPhone 18 Pro Max / Yellow. Check the selected option before ordering.\n\nFerrari Silicone iPhone 18 Pro & 18 Pro Max Case Bring a bold racing-inspired look to your iPhone with this premium Ferrari silicone case . Designed for both style and everyday protection, it features a smooth silicone finish, iconic Ferrari-inspired detailing, and a comfortable non-slip grip. The lightweight design keeps your iPhone easy to handle while raised edges help protect the screen and camera from everyday scratches, bumps and minor impacts. Precise cutouts provide easy access to all buttons, speakers and charging ports makes everyday use convenient. Features Premium Ferrari-branded racing design Soft and durable silicone material Shockproof protection for everyday use Raised edges for enhanced screen and camera protection Smooth finish with a comfortable non-slip grip Precise cutouts for buttons, speakers and charging port Slim and lightweight profile Designed for iPhone 18 Pro and iPhone 18 Pro Max Specs MATERIAL Premium silicone with a smooth Ferrari finish PRODUCT WEIGHT Approx. 30g COMPATIBILITY iPhone 18 Pro iPhone 18 Pro Max PROTECTION Shockproof design with raised screen and camera edges Style Meets Protection Whether you're a Ferrari fan, motorsport enthusiast, or simply looking for a stylish premium phone case, this case adds a distinctive racing-inspired finish while keeping your iPhone protected for everyday use.",
  "images": [
    "https://cdn.snera.in/images/snera_import_c3704f70d27d5dd5e2d4b6991550af5a.webp",
    "https://cdn.snera.in/images/snera_import_2ceaf69e95e3c7625cdeddbdd8ce26b9.webp"
  ],
  "sizes": [
    "iPhone 18 Pro / Red",
    "iPhone 18 Pro / Neon Green",
    "iPhone 18 Pro / Blue",
    "iPhone 18 Pro / Levender",
    "iPhone 18 Pro / Yellow",
    "iPhone 18 Pro Max / Red",
    "iPhone 18 Pro Max / Neon Green",
    "iPhone 18 Pro Max / Blue",
    "iPhone 18 Pro Max / Levender",
    "iPhone 18 Pro Max / Yellow"
  ],
  "seo": {
    "keywords": [
      "ferrari silicone iphone 18 pro & 18 pro",
      "phone cases & accessories",
      "ferrari silicone iphone 18 pro & 18 pro india",
      "phone accessories"
    ],
    "noIndex": false,
    "metaTitle": "Ferrari Silicone iPhone 18 Pro & 18 Pro | SNERA",
    "metaDescription": "Ferrari Silicone iPhone 18 Pro & 18 Pro. Explore the listed device and accessory options. Options: iPhone 18 Pro / Red, iPhone 18 Pro / Neon Green, iPhone 18",
    "focusKeyword": "Ferrari Silicone iPhone 18 Pro & 18 Pro",
    "ogTitle": "Ferrari Silicone iPhone 18 Pro & 18 Pro | SNERA",
    "ogDescription": "Ferrari Silicone iPhone 18 Pro & 18 Pro. Explore the listed device and accessory options. Options: iPhone 18 Pro / Red, iPhone 18 Pro / Neon Green, iPhone 18",
    "canonicalUrl": "",
    "imageAlt": "Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case"
  },
  "designMode": false,
  "colorGroups": []
};

test('shared phone colour comparison is truthful and does not stand in for exact merchant photos',()=>{
 const s=buildProductSeo(ferrari);
 assert.equal(s.title,'Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case · ₹999');
 assert.match(s.description,/red, neon green, blue, lavender and yellow/);
 assert.ok(s.description.length<=160);
 assert.match(s.imageNotice,/not individual photos/);
 assert.match(s.buyerTip.a,/Individual model-and-colour photos are not available/);
 assert.deepEqual(s.images.map(i=>i.url),ferrari.images);
 assert.match(s.images[0].alt,/Red racing-inspired/);
 assert.match(s.images[1].alt,/neon green, blue, lavender and yellow/);
 for (const opt of ferrari.sizes) {
   assert.equal(s.optionPreviewImages[opt],ferrari.images[opt.endsWith(' / Red')?0:1]);
 }
 assert.equal(s.jsonLd.product.hasVariant.length,10);
 assert.ok(s.jsonLd.product.hasVariant.every(v=>v.offers.price===999 && v.description.includes(s.imageNotice)));
 assert.equal(s.optionImages,undefined);
 assert.equal(buildProductSeo({...ferrari,images:[ferrari.images[0],'https://cdn.snera.in/images/changed.webp']}).optionPreviewImages,undefined);
 assert.equal(buildProductSeo({...ferrari,description:ferrari.description+' Seller update.'}).optionPreviewImages,undefined);
 assert.equal(buildProductSeo({...ferrari,sizes:ferrari.sizes.slice(0,-1)}).optionPreviewImages,undefined);
 const revised=buildProductSeo({...ferrari,seo:{...ferrari.seo,metaDescription:'Seller updated copy.',ogDescription:'Seller updated social copy.',imageAlt:'Seller updated photo.'}});
 assert.equal(revised.description,'Seller updated copy.');
 assert.equal(revised.og.description,'Seller updated social copy.');
 assert.equal(revised.images[0].alt,'Seller updated photo.');
 assert.equal(buildProductSeo({...ferrari,isActive:false}).optionPreviewImages,undefined);
 const m=buildManifest([ferrari],[]);
 const product=m.pages.find(p=>p.path==='/product/'+ferrari.slug);
 assert.ok(product.body.includes('not individual photos of each phone model and colour'));
 assert.ok(product.body.includes('Four case examples in neon green, blue, lavender and yellow'));
});
