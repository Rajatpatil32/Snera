'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {buildManifest,esc} = require('../backend/services/seoRender');
const kit = require('../backend/data/chalisaKit.json');
const {pages,siteUrl} = buildManifest([],[]);
const url = siteUrl+kit.path;
const page = pages.find(item=>item.path===kit.path);
const read = name=>fs.readFileSync(require.resolve(name),'utf8');
const schemas = [...page.head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
const byType = name=>schemas.filter(v=>v['@type']===name);

test('one crawlable kit URL links the catalogue and the physical listing without advertising a physical shipment',()=>{
  assert.deepEqual(kit,require('../frontend/src/data/chalisaKit.json'));
  assert.equal(kit.path,'/stl-files/hanuman-chalisa-mini-book');
  assert.equal(pages.filter(p=>p.path===kit.path).length,1);
  assert.equal(page.indexable,true);
  assert.ok(page.head.includes('rel="canonical" href="'+url+'"'));
  assert.ok(page.head.includes('property="og:url" content="'+url+'"'));
  assert.ok(page.head.includes('property="og:type" content="product"'));
  assert.ok(page.head.includes('property="product:price:amount" content="150"'));
  assert.equal(page.body.match(/<h1>/g).length,1);
  assert.ok(page.body.includes('<h1>'+kit.h1+'</h1>'));
  assert.ok(page.body.includes('₹150 · Digital ZIP only'));
  assert.ok(page.body.includes('href="/stl-files"'));
  assert.ok(page.body.includes('href="/product/3d-printed-hanuman-chalisa-mini-book-keychain"'));
  assert.ok(page.body.includes(esc(kit.notice)));
  assert.doesNotMatch(page.body+page.head,/snera-downloads|stl-kit\/download|\.zip\b|noindex|free shipping|aggregateRating/i);
  assert.ok(read('../frontend/src/App.jsx').includes('path="'+kit.path+'" element={<ChalisaKitPage/>}'));
  assert.ok(read('../frontend/src/pages/admin/AdminGrowthPage.jsx').includes("'"+kit.path+"','chalisa_stl',''"));
  assert.ok(read('../backend/routes/sitemap.js').includes("require('../data/chalisaKit.json').path"));
});

test('one ₹150 INR offer, two preview images, an accurate video and matching visible answers',()=>{
  assert.equal(byType('Product').length,1);
  assert.equal(byType('Service').length,0);
  const product=byType('Product')[0];
  assert.equal(product.name,kit.h1);
  assert.equal(product['@id'],byType('WebPage')[0].mainEntity['@id']);
  assert.equal(product.offers.url,url);
  assert.equal(product.offers.price,150);
  assert.equal(product.offers.priceCurrency,'INR');
  assert.deepEqual(product.image,page.images);
  assert.equal(product.image.length,2);
  assert.equal(byType('VideoObject').length,1);
  assert.ok(byType('VideoObject')[0].contentUrl.endsWith('/chalisa-in-hand-v1.mp4'));
  for(const item of kit.gallery){
    assert.ok(product.image.includes(siteUrl+item.src));
    assert.ok(page.body.includes(esc(item.alt)));
    assert.ok(fs.statSync(require.resolve('../frontend/public'+item.src)).size>1024);
  }
  const answers=byType('FAQPage')[0].mainEntity;
  assert.deepEqual(answers.map(a=>[a.name,a.acceptedAnswer.text]),kit.questions);
  assert.deepEqual(page.stlQuestions,kit.questions.map(([q])=>q));
  for(const field of [...kit.questions,...kit.contents,...kit.editions].flat())assert.ok(page.body.includes(esc(field)));
  assert.match(page.body,/lang="hi"/);
  assert.ok(page.body.includes(esc(kit.test)));
  assert.equal(byType('BreadcrumbList')[0].itemListElement.length,3);
  const view=read('../frontend/src/pages/ChalisaKitPage.jsx');
  assert.equal(view.match(/<StlKit\/>/g)?.length,1);
  assert.doesNotMatch(view,/\.post\(|window\.Razorpay/);
});
