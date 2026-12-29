const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { buildProductSeo, POLICY } = require('../backend/services/seo');
const { shoppingSearch } = require('../backend/services/shoppingSearch');

test('related matches require model numbers and tolerate word order and synonyms',()=>{
  const match=(query,name)=>shoppingSearch(query).$and.every(term=>
    new RegExp(term.$or[0].name.$regex,'i').test(name));
  assert.ok(match('Where can I buy BMW photo frame 3D in India?', 'BMW M4 3D Car Frame'));
  assert.ok(match('silicon suction sticker','Multi Color Silicone Suction Pads'));
  assert.ok(match('iphone17 cover','Magnetic Case iPhone 17'));
  assert.ok(!match('iphone17 cover','iPhone 16 Case'));
  assert.ok(!match('iphone17 cover','iPhone 170 Case'));
  assert.equal(shoppingSearch('.*'),null);
  assert.equal(shoppingSearch('buy online'),null);
});
test('shipping answer uses checkout threshold, sold variants and digital exclusions',()=>{
  const p={name:'Personalised Keychain',category:'Gifts',slug:'personalised-keychain',price:POLICY.freeShippingThreshold-1,sizes:['Small','Large'],sizePricing:[{size:'Large',extraPrice:1}]};
  const shipping=x=>buildProductSeo(x).faq.find(f=>f.q.includes('standard shipping in India'))?.a;
  assert.ok(shipping(p).includes('₹'+POLICY.freeShippingThreshold.toLocaleString('en-IN')+' to ₹'+(p.price+POLICY.standardShippingFee).toLocaleString('en-IN')));
  assert.ok(!shipping({...p,soldSizes:['Small']}).includes('depending on'));
  assert.equal(shipping({...p,soldSizes:p.sizes}),undefined);
  assert.equal(shipping({...p,productType:'digital-invitation'}),undefined);
});
test('IST days count distinct guests, omit refunded and duplicate receipts, never expose identifiers',async()=>{
  const code=fs.readFileSync(require.resolve('../backend/services/growth/analytics'),'utf8');
  const receipt=(id,time,email='a@example.com')=>({orderId:id,method:'online',reference:id,paidAt:new Date(time),amountPaise:10000,netPaise:10000,refundedPaise:0,
    order:{total:100,payment:{method:'online'},customer:{email}}});
  const a=receipt('1','2026-12-22T18:29:59Z');
  const b=receipt('2','2026-12-22T18:30:00Z');
  const rows=[a,b,b,receipt('3',b.paidAt,' A@example.com '),receipt('4',b.paidAt,''),{...receipt('5',b.paidAt),netPaise:0}];
  const model={collection:{aggregate:()=>rows},schema:{path:()=>({enumValues:[]})}};
  const api={};
  new Function('require','module',code)(n=>n.startsWith('node:')?require(n):model,api);
  const result=await api.exports.dailyBuyers(new Date('2026-12-23T06:00:00Z'));
  assert.equal(result.days.length,8);
  assert.deepEqual(result.days[0],{date:'2026-12-23',orders:3,customers:1,unknown:1});
  assert.equal(result.days[1].customers,1);
  assert.equal(result.excluded,1);
  assert.ok(!JSON.stringify(result).includes('example.com'));
});

test('voice answers identify the folding keychain and distinguish physical purchases from files',()=>{
  const s=buildProductSeo({slug:'3d-printed-hanuman-chalisa-mini-book-keychain',name:'3D Printed Hanuman Chalisa Mini Book Keychain',category:'Gifts',price:250});
  assert.ok(s.faq.some(f=>f.q.includes('open?')&&f.a.includes('folds open')));
  assert.ok(s.faq.some(f=>f.q.includes('STL file')&&f.a.includes('physical')));
  assert.equal(s.description,s.og.description);
});

test('Regional queries preserve the handset model and devotional subject',()=>{
  assert.deepEqual(shoppingSearch('मुझे आईफोन १३ कवर चाहिए'),shoppingSearch('iphone 13 cover'));
  assert.deepEqual(shoppingSearch('हनुमान चालीसा कीचेन'),shoppingSearch('hanuman chalisa keychain'));
  assert.deepEqual(shoppingSearch('shaadi video ki keemat'),shoppingSearch('wedding video'));
});
test('Only orderable prices appear in generated titles and manual SEO remains intact',()=>{
  const p={name:'Paper Plane Keychain',slug:'paper-plane-keychain',category:'Gifts',price:299,sizes:['Small','Large']};
  const s=buildProductSeo(p);
  assert.match(s.title,/₹299/);
  assert.equal(s.og.title,s.title);
  assert.doesNotMatch(buildProductSeo({...p,soldSizes:p.sizes}).title,/₹/);
  assert.equal(buildProductSeo({...p,seo:{metaTitle:'Original Paper Plane Keychain by SNERA'}}).title,'Original Paper Plane Keychain by SNERA');
});
test('Merchant primary photos follow every mapped frame variant',()=>{
  const {buildGoogleFeed}=require('../backend/services/googleFeed');
  let count=0;
  for(const [slug,row] of Object.entries(require('../backend/data/frameDetails.json'))){
    if(!row.options)continue;
    const sizes=Object.keys(row.options);
    const feed=buildGoogleFeed([{slug,name:'Custom Car Frame',category:'3D Car Frames',price:1999,images:[row.cover],sizes}]);
    const photos=[...feed.xml.matchAll(/<g:image_link>(.*?)<\/g:image_link>/g)].map(m=>m[1]);
    const expected=sizes.length?sizes.map(size=>row.options[size].image):[row.cover];
    assert.deepEqual(photos,expected.map(url=>require('../backend/services/catalogueMedia').photo(slug,url)),slug);
    count+=photos.length;
  }
  assert.ok(count>0);
});

test('short handset titles retain the brand and the exact model price',()=>{
  for (const model of [6,7,8]) {
    const p={slug:'iphone-'+model+'-silicone-case',name:'iPhone '+model+' Silicone case',category:'Phone Cases & Accessories',price:399};
    const result=buildProductSeo(p);
    assert.equal(result.title,'iPhone '+model+' Silicone Case · ₹399 | SNERA');
    assert.equal(result.og.title,result.title);
  }
});

test('car-specific results exclude bikes without hiding them from broad searches',()=>{
  const {carFrameFilter}=require('../backend/services/shoppingSearch');
  for(const q of ['BMW 3D car frame','3D car frames','कार फ्रेम']) {
    const excluded=carFrameFilter(q).$nor;
    assert.ok(excluded[0].name.test('BMW S1000RR 3D Bike Frame'));
    assert.ok(!excluded[0].name.test('BMW M4 3D Car Frame'));
    assert.equal(excluded[1].tags,'devotional');
  }
  for(const q of ['BMW frames','3D bike frame','car and bike frames','car cover']) assert.deepEqual(carFrameFilter(q),{});
});

test('Google descriptions identify the selected option and avoid unverified materials',()=>{
  const {buildGoogleFeed}=require('../backend/services/googleFeed');
  const product={slug:'test-cover',name:'Ultra Slim Aramid Fiber Cover',category:'Phone Cases & Accessories',
    images:['https://snera.in/test.webp'],price:499,sizes:['iPhone 16','iPhone 17'],
    description:'Explore Ultra Slim Aramid Fiber Cover at SNERA. Choose the available options that suit your device or accessory needs. Available catalogue options: OLD. Check the selected option before ordering. Keep this detail.'};
  const {xml,count}=buildGoogleFeed([product]);
  assert.equal(count,2);
  assert.match(xml,/Material: Aramid Fiber\. Option: iPhone 16\./);
  assert.match(xml,/Option: iPhone 17\. Keep this detail/);
  assert.doesNotMatch(xml,/OLD/);
  for (const name of ['Carbon Fiber Pattern Case','Premium Cover','Leather Look Case']) {
    assert.doesNotMatch(buildGoogleFeed([{...product,name}]).xml,/<g:material>/);
  }
  for (const slug of ['miniature-cigarette-keychain','cigarette-storage-tube-keychain']) {
    assert.equal(buildGoogleFeed([{...product,slug}]).count,0);
  }
  const slug='iphone-leather-wallet';
  const [original,photo]=require('../backend/services/studio.json')[slug];
  assert.ok(buildGoogleFeed([{...product,slug,images:[original]}]).xml.includes('<g:image_link>'+require('../backend/services/catalogueMedia').photo(slug,photo)+'</g:image_link>'));
  assert.ok(!buildGoogleFeed([{...product,slug}]).xml.includes(photo));
});
