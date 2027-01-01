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
  assert.ok(page.head.includes('property="product:price:amount" content="250"'));
  assert.equal(page.body.match(/<h1>/g).length,1);
  assert.ok(page.body.includes('<h1>'+kit.h1+'</h1>'));
  assert.ok(page.body.includes('₹250 · Digital ZIP only'));
  assert.ok(page.body.includes('href="/stl-files"'));
  assert.ok(page.body.includes('href="/product/3d-printed-hanuman-chalisa-mini-book-keychain"'));
  assert.ok(page.body.includes(esc(kit.notice)));
  assert.doesNotMatch(page.body+page.head,/snera-downloads|stl-kit\/download|\.zip\b|noindex|free shipping|aggregateRating/i);
  assert.ok(read('../frontend/src/App.jsx').includes('path="'+kit.path+'" element={<ChalisaKitPage/>}'));
  assert.ok(read('../frontend/src/pages/admin/AdminGrowthPage.jsx').includes("'"+kit.path+"','chalisa_stl',''"));
  assert.ok(read('../backend/routes/sitemap.js').includes("require('../data/chalisaKit.json').path"));
});

test('one ₹250 INR offer, two preview images, an accurate video and matching visible answers',()=>{
  assert.equal(byType('Product').length,1);
  assert.equal(byType('Service').length,0);
  const product=byType('Product')[0];
  assert.equal(product.name,kit.h1);
  assert.equal(product['@id'],byType('WebPage')[0].mainEntity['@id']);
  assert.equal(product.offers.url,url);
  assert.equal(product.offers.price,250);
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
  assert.equal(view.match(/<StlKit onAvailability=\{setInStock\}\/>/g)?.length,1);
  assert.doesNotMatch(view,/\.post\(|window\.Razorpay/);
});

test('the rendered offer reports only the availability confirmed by the kit status endpoint',()=>{
  const vm=require('node:vm');
  const client=read('../frontend/src/pages/ChalisaKitPage.jsx');
  const body=client.slice(client.indexOf('const site ='), client.indexOf('function Preview()'));
  const ctl=read('../frontend/src/components/StlKit.jsx');
  const ready=ctl.slice(ctl.indexOf('const TERMS ='),ctl.indexOf('const requiresCheck'));
  const effect=ctl.match(/onAvailability\?\.\(([^;]+)\);/)[1];
  for (const [offer,expected] of [
    [null,undefined],[{},undefined],
    [{available:false,licence:null,price:250},'OutOfStock'],
    [{available:true,licence:'personal',price:151},'OutOfStock'],
    [{available:true,licence:'personal',price:250},'InStock']
  ]) {
    const result=vm.runInNewContext(ready+body+'\nschemas('+effect+')[0].offers',{kit,offer,price:kit.price,gravity:false,stl:{},printVideoSchemas:()=>[]});
    assert.equal(result.availability,expected && 'https://schema.org/'+expected);
    assert.equal(result.price,250);
    assert.equal(result.url,url);
  }
});

test('a separate in-page WhatsApp link is kept clear of mobile checkout without disabling other storefront pages',()=>{
  const vm=require('node:vm');
  const helper=read('../frontend/public/snera-help.js');
  const def=helper.slice(helper.indexOf('const inlineKitHelp ='),helper.indexOf('function sync()'));
  for(const [pathname,innerWidth,rendered,hidden] of [
    [kit.path,375,false,true],[kit.path+'/',915,true,true],
    ['/stl-files',375,true,true],['/stl-files',375,false,false],
    ['/stl-files/keychains',375,true,false],['/personalised-nfc',320,false,false],
    ['/shop',390,false,false]
  ]){
    assert.equal(vm.runInNewContext(def+'\ninlineKitHelp()',{
      location:{pathname},window:{innerWidth},document:{querySelector:q=>q==='main .stl-kit'&&rendered}
    }),hidden,pathname);
  }
  assert.ok(read('../frontend/src/pages/ChalisaKitPage.jsx').includes('whatsAppLink(kit.message)'));
});

test('India offer discloses direct ₹0 digital delivery and the specific return policy in both views',()=>{
  const {offers} = byType('Product')[0];
  assert.equal(offers.availableDeliveryMethod,'http://purl.org/goodrelations/v1#DeliveryModeDirectDownload');
  const {shippingRate,shippingDestination,deliveryTime}=offers.shippingDetails;
  assert.deepEqual(shippingRate,{'@type':'MonetaryAmount',value:0,currency:'INR'});
  assert.equal(shippingDestination.addressCountry,'IN');
  for(const part of ['handlingTime','transitTime']) {
    assert.deepEqual(deliveryTime[part],{'@type':'QuantitativeValue',minValue:0,maxValue:0,unitCode:'DAY'});
  }
  assert.deepEqual(offers.hasMerchantReturnPolicy,{
    '@type':'MerchantReturnPolicy', applicableCountry:'IN',
    returnPolicyCategory:'https://schema.org/MerchantReturnNotPermitted',
    merchantReturnLink:siteUrl+'/refund-policy#digital-kit'
  });
  assert.equal(offers.hasMerchantReturnPolicy.merchantReturnDays,undefined);
  const refund=pages.find(p=>p.path==='/refund-policy');
  const shipping=pages.find(p=>p.path==='/shipping-policy');
  assert.ok(refund.body.includes(esc(kit.returns)) && refund.body.includes(esc(kit.support)));
  assert.ok(shipping.body.includes(esc(kit.delivery)));
  for (const policy of [refund,shipping]){
    assert.ok(policy.body.includes('id="digital-kit"'));
    assert.ok(policy.body.includes('href="'+kit.path+'"'));
  }
  for (const key of ['delivery','returns','support']){
    assert.ok(page.body.includes(esc(kit[key])));
    assert.ok(read('../frontend/src/pages/ChalisaKitPage.jsx').includes('{kit.'+key+'}'));
  }
  assert.match(kit.returns,/change-of-mind/);
  assert.match(kit.returns,/duplicate charges/);
  const offer=read('../frontend/src/components/StlKit.jsx');
  assert.ok(offer.indexOf('No change-of-mind returns')>0);
  assert.ok(offer.indexOf('No change-of-mind returns')<offer.indexOf('I agree to the licence'));
});

test('the buyer’s individual rating belongs to the approved finished print and discloses no totals',()=>{
  assert.equal(kit.customerPrint.stars,5);
  assert.equal(kit.customerPrint.heading,'Printed by a SNERA Customer');
  assert.match(page.body,/href="#customer-print"[^>]*This buyer rated the STL kit 5 out of 5/);
  const section=page.body.split('<section id="customer-print"')[1].split('</section>')[0];
  assert.ok(section.includes(kit.customerPrint.heading));
  assert.match(section,/★★★★★.*Buyer’s rating for the STL kit · 5\/5/);
  assert.match(section,/Shared with permission.*cover and inserts/);
  assert.match(section,/href="#kit-previews"/);
  assert.match(section,/chalisa-in-hand-v1\.mp4/);
  assert.doesNotMatch(page.body+page.head,/stl-print-v1|aggregateRating|ratingCount|reviewCount|\d+ (?:verified )?(?:customers?|purchases?|reviews?)\b/i);
  const client=read('../frontend/src/pages/ChalisaKitPage.jsx');
  assert.match(client,/href="#customer-print"/);
  assert.match(client,/id="customer-print"[^]*kit.customerPrint.heading[^]*kit.customerPrint.stars[^]*kit.customerPrint.note[^]*<PrintDemos bookOnly\/>/);
  assert.doesNotMatch(client,/feedback\.count|feedback\.average|reviewCount|ratingCount|aggregateRating/);
});

test('only moderated written reviews feed product JSON-LD without aggregate counts',()=>{
  const vm=require('node:vm');
  const client=read('../frontend/src/pages/ChalisaKitPage.jsx');
  const body=client.slice(client.indexOf('const site ='),client.indexOf('function Preview()'));
  function model(data){
    return JSON.parse(JSON.stringify(vm.runInNewContext(body+'\nschemas(true,publicFeedback(data))[0]',
      {kit,stl:{},printVideoSchemas:()=>[],data})));
  }
  const row={author:'Test buyer',text:'Offline test feedback',stars:3};
  const approved={count:1,average:3,reviews:[row]};
  for (const data of [null,{},[],{count:0,average:0,reviews:[]},{...approved,reviews:[]},
    {...approved,count:2},{...approved,average:6},{...approved,reviews:[{...row,stars:0}]},
    {...approved,reviews:[{...row,author:''}]}]){
    const product=model(data);
    assert.equal(product.review,undefined);
    assert.equal(product.aggregateRating,undefined);
  }
  const product=model(approved);
  assert.equal(product.review.length,1);
  assert.equal(product.review[0].author.name,row.author);
  assert.equal(product.review[0].reviewBody,row.text);
  assert.equal(product.review[0].reviewRating.ratingValue,row.stars);
  assert.equal(product.aggregateRating,undefined);
  const recent=model({count:12,average:2.75,reviews:Array(10).fill(row)});
  assert.equal(recent.aggregateRating,undefined);
  assert.equal(recent.review.length,10);
  assert.equal(byType('Product')[0].review,undefined);
  assert.equal(byType('Product')[0].aggregateRating,undefined);
  assert.deepEqual(product.offers,{...byType('Product')[0].offers,availability:'https://schema.org/InStock'});
  assert.ok(client.includes("API.get('/stl-kit/reviews'"));
  assert.ok(client.includes('feedback.reviews.map('));
  const component=read('../frontend/src/components/StlKit.jsx');
  assert.match(component,/session\?\.delivered && !expired && <KitReview/);
  assert.match(component,/name="consent" required/);
  assert.ok(component.includes("API.post('/stl-kit/reviews'"));
});
