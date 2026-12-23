const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { buildProductSeo } = require('../backend/services/seo');
const { buildLandingPage } = require('../backend/services/seoRender');
const { shoppingGuide } = require('../frontend/src/data/shoppingGuide');

test('search suggestions require published catalogue links and distinguish gift recipients', () => {
  const topics = [{slug:'browse-bmw-car-frames'}, {slug:'browse-iphone-converter-kits'}];
  assert.equal(shoppingGuide('bmw photo frame 3d', topics)[0], '/collection/browse-bmw-car-frames');
  assert.equal(shoppingGuide('BMW bike frame', topics), null);
  assert.equal(shoppingGuide('iphone 13 to 18 pro converter', topics)[0], '/collection/browse-iphone-converter-kits');
  assert.equal(shoppingGuide('iphone 13 to 18 pro converter'), null);
  assert.equal(shoppingGuide('silicon suction sticker'), null);
  assert.equal(shoppingGuide('silicon suction sticker', [], [{slug:'multi-color-silicone-suction-pads',name:'Pads'}])[0], '/product/multi-color-silicone-suction-pads');
  assert.equal(shoppingGuide('customized gifts for her')[0], '/custom/personalised-gifts-for-women');
  assert.equal(shoppingGuide('personalized gifts for him')[0], '/custom/personalised-gifts-for-men');
  assert.equal(shoppingGuide('bulk custom t shirts')[0], '/custom/bulk-tshirt-printing');
  assert.equal(shoppingGuide('unrelated'), null);
});

test('gift suggestions omit products absent from the public build',async()=>{
  const src=readFileSync(require.resolve('../frontend/src/data/seoPages.js'),'base64');
  const {SEO_PAGES:pages}=await import('data:text/javascript;base64,'+src);
  const guide=pages.find(p=>p.slug==='personalised-gifts-for-men');
  const slug='personalised-vehicle-number-plate-keychain';
  const page=buildLandingPage(guide,pages,new Set([slug]));
  assert.deepEqual(page.giftSlugs,[slug]);
  assert.ok(page.body.includes('/product/'+slug));
  assert.ok(!buildLandingPage(guide,pages,new Set()).body.includes('/product/'+slug));
});

test('converter price questions respect model, sold options and variant charges',()=>{
  const item={name:'iPhone 13–17 Pro Series to iPhone 18 Pro Converter with Side Bumper',
    slug:'iphone-13-17-pro-series-to-iphone-18-pro-converter-with-side-bumper-camera-frame-upgrade-kit',
    price:500,category:'Phone Cases & Accessories',sizes:['Blue / iPhone 13 Pro','Red / iPhone 13 Pro','iPhone 17 Pro'],
    sizePricing:[{size:'Red / iPhone 13 Pro',extraPrice:120}]};
  const answer=p=>buildProductSeo(p).faq.find(f=>f.q.includes('price of the iPhone'));
  assert.match(answer(item).a,/₹500–₹620/);
  assert.match(answer({...item,soldSizes:item.sizes.slice(0,2)}).q,/iPhone 17 Pro to iPhone 18 Pro/);
  assert.equal(answer({...item,soldSizes:item.sizes}),undefined);
});
