'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const seo = require('../backend/services/seo');
const discovery = require('../invitations/server/discovery');
const catalogue = require('../invitations/server/catalog.json');

test('reviewed product titles are concise and do not override future editorial edits', () => {
  const item = {slug:'snera-balance-0-tee-1',name:'Balance 0 Tee',price:549,isActive:true,category:'Outerwear',images:['https://snera.in/example.webp'],seo:{metaTitle:'Balance 0 Tee | SNERA'}};
  assert.equal(seo.buildProductSeo(item).title,'Balance 0 Graphic T-Shirt | SNERA');
  item.seo.metaTitle = 'An independent editorial title';
  assert.equal(seo.buildProductSeo(item).title,item.seo.metaTitle);
});

test('compatible device models are not described as separate purchasable offers', () => {
  const item = {slug:'fixture-case',name:'Fixture Case',price:500,isActive:true,images:['https://snera.in/example.webp'],category:'Phone Cases & Accessories',sizes:['iPhone 15','iPhone 16']};
  const data = seo.buildProductSeo(item);
  const groups = data.jsonLd || data;
  const json = JSON.stringify(groups);
  assert.match(json,/"isAccessoryOrSparePartFor":\{"@type":"ProductModel","name":"iPhone 15"\}/);
  assert.match(json,/"priceCurrency":"INR"/);
  assert.match(json,/"price":500/);
});

test('invitation metadata preserves the actual design and language', () => {
  const page = discovery.discover('create-rajput-saga',catalogue,159900,true);
  assert.match(typeof page === 'string' ? page : JSON.stringify(page), /Rajasthani Wedding Video – Palace of Promises \| SNERA/);
  const hindi = discovery.discover('hindi-invitation-maker',catalogue,159900,true);
  assert.match(typeof hindi === 'string' ? hindi : JSON.stringify(hindi), /हिंदी में शादी और जन्मदिन का वीडियो निमंत्रण \| SNERA/);
});
