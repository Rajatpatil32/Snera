const test = require('node:test');
const assert = require('node:assert/strict');
const seo = require('../backend/services/seo');
const render = require('../backend/services/seoRender');
const item = {name:'Example Tee',slug:'example-tee',category:'Outerwear',price:500,sizes:['S','M'],soldSizes:['S'],sizePricing:[{size:'M',extraPrice:100}]};
test('availability answer separates colours and omits sold sizes',()=>{
 const p = seo.buildProductSeo({...item,colorGroups:[{name:'Blue',soldSizes:['S']},{name:'Red',soldSizes:['M']}]});
 const answer = p.faq.find(row=>row.q.startsWith('Which sizes')).a;
 assert.match(answer,/Blue: M\. Red: S\./);
 assert.doesNotMatch(answer,/Blue: S|Red: M/);
});
test('collection links use available prices and mark sold out products',()=>{
 const collection = {slug:'outerwear',name:'Outerwear'};
 const html = p=>render.renderCollectionBody(seo.buildCollectionSeo(collection,[p]),[p]);
 assert.match(html(item),/₹600/);
 assert.doesNotMatch(html(item),/₹500/);
 assert.match(html({...item,soldSizes:['S','M']}),/Out of stock/);
});
test('converter explains cosmetic change and preserves model limits',()=>{
 const kit = {...item,slug:'iphone-13-17-pro-series-to-iphone-18-pro-converter-with-side-bumper-camera-frame-upgrade-kit',name:'iPhone 13–17 Pro Series to iPhone 18 Pro Converter',category:'Phone Cases & Accessories',sizes:['iPhone 13 Pro']};
 const answers = seo.buildProductSeo(kit).faq.map(x=>x.a).join(' ');
 assert.match(answers,/processor and software stay the same/);
 assert.match(answers,/no option for the standard iPhone 13/);
});
