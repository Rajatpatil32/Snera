const test = require('node:test');
const assert = require('node:assert/strict');
const { catalogue, guide, publish } = require('../backend/services/gravityHolder');
const { buildProductSeo } = require('../backend/services/seo');
const { buildManifest } = require('../backend/services/seoRender');
const { priceOrder } = require('../backend/services/orderPricing');
const { safeImage } = require('../backend/services/orderImages');

const fixturePrice = 1199;
const gifts = {slug: 'gifts', name: 'Gifts', isActive: true};
const fixture = () => ({...catalogue()[0], _id: '68eab21e08dea44af18cdf52'});
const slug = 'self-centring-gravity-phone-holder-v2';

test('a missing price disables the physical import without touching the database', async () => {
  assert.deepEqual(catalogue(null), []);
  await publish(null, null, null, null);
  for (const price of [0, -1, NaN, 25.5, '1200']) assert.throws(() => catalogue(price), /positive/);
});

test('one physical desk product has three CAD previews and its own made-to-order offer', () => {
  const p = fixture();
  assert.equal(p.slug, slug);
  assert.equal(p.name, 'Self-Centring Gravity Phone Holder V2');
  assert.equal(p.productType, 'physical');
  assert.deepEqual(p.sizes, ['One Size']);
  assert.deepEqual(p.images, ['holder','phone','mechanism'].map(x => 'https://snera.in/gravity-v2/' + x + '.webp'));
  const s = buildProductSeo(p);
  assert.ok(s.indexable && s.inStock && s.madeToOrder);
  assert.equal(s.canonical, 'https://snera.in/product/' + slug);
  assert.equal(s.price, fixturePrice);
  assert.equal(s.currency, 'INR');
  assert.equal(s.preOrder, true);
  assert.equal(s.jsonLd.product.offers.availability, 'https://schema.org/PreOrder');
  assert.equal(s.jsonLd.product.offers.shippingDetails.deliveryTime, undefined);
  assert.equal(s.jsonLd.product.offers.shippingDetails.shippingRate.value, 0);
  assert.equal(s.jsonLd.product.offers.availabilityStarts, undefined);
  assert.match(s.images[1].alt, /phone standing upright/);
  assert.match(s.images[2].alt, /weighted arms/);
  assert.equal(Number(s.jsonLd.product.offers.price), fixturePrice);
  assert.deepEqual(s.images.map(i => i.url), p.images);
  assert.equal(s.og.image, p.images[0]);
  assert.ok(s.title.length <= 60 && s.description.length >= 140 && s.description.length <= 160);
  assert.match(s.longDescription, /Physical fit, load capacity and wear still need testing/);
  assert.match(s.longDescription, /can tilt/);
  assert.match(s.longDescription, /phone model, width, height and thickness/);
});

test('sold-out, ordinary and made-to-order availability are unchanged', () => {
  const sold = buildProductSeo({...fixture(), soldSizes: ['One Size']});
  assert.equal(sold.inStock, false);
  assert.equal(sold.jsonLd.product.offers.availability, 'https://schema.org/OutOfStock');
  const other = {...fixture(), slug: 'other-product'};
  const made = buildProductSeo(other).jsonLd.product.offers;
  assert.equal(made.availability, 'https://schema.org/OnlineOnly');
  assert.ok(made.shippingDetails.deliveryTime.handlingTime);
  const ordinary = buildProductSeo({...other, tags: []}).jsonLd.product.offers;
  assert.equal(ordinary.availability, 'https://schema.org/InStock');
  assert.ok(ordinary.shippingDetails.deliveryTime.handlingTime);
});

test('only the gravity holder receives its fit instructions and paid files link', () => {
  const p = fixture();
  const s = {faq: [{q: 'How do I personalise this?'}], url: 'https://snera.in/product/' + slug};
  const original = structuredClone(s);
  guide({...p, slug: 'panda-spectacle-holder-tray'}, s);
  guide({...p, category: 'Other'}, s);
  assert.deepEqual(s, original);
  guide(p, s);
  assert.match(s.faq[0].a, /case on/);
  assert.equal(s.buyerTip.href, '/stl-files/gravity-phone-holder-v2');
  assert.match(s.preOrderAdvice, /Prototype pre-order/);
  assert.ok(s.enquiry.message.endsWith(s.url));
});

test('native collection, product and paid files links render together without generic frame advice', () => {
  const {pages} = buildManifest([fixture()], [gifts]);
  const page = pages.find(p => p.path === '/product/' + slug);
  const listing = pages.find(p => p.path === '/collection/gifts');
  assert.ok(page.indexable && listing.body.includes(page.path));
  assert.match(page.head, /schema.org\/PreOrder/);
  assert.match(page.body, /₹1,199/);
  assert.match(page.body, /₹149/);
  assert.match(page.body, /Prototype pre-order/);
  assert.match(page.body, /href="\/stl-files\/gravity-phone-holder-v2"/);
  assert.doesNotMatch(page.body, /this frame ready|exact spelling/i);
});

test('checkout requires the phone details or WhatsApp option and uses the stored price and gallery', () => {
  const p = fixture();
  const line = {productId: p._id, qty: 1, size: 'One Size', price: 1, image: 'https://example.org/phone.webp'};
  const order = extra => priceOrder({items: [{...line, ...extra}], products: [p], collections: [gifts]});
  assert.equal(order({}).ok, false);
  assert.equal(order({customisationLater: true}).ok, true);
  assert.equal(order({customisationLater: true, size: 'XL'}).ok, false);
  const customisation = 'Test model 71 × 150 × 10 mm';
  const priced = order({customisation});
  assert.ok(priced.ok && priced.priceAdjusted);
  assert.equal(priced.subtotal, fixturePrice);
  assert.equal(priced.shippingFee, 0);
  assert.equal(priced.items[0].customisation, customisation);
  assert.equal(priced.items[0].image, p.images[0]);
  for (const url of p.images) assert.equal(safeImage(url), url);
  assert.equal(safeImage('https://snera.in/gravity-v2/other.webp'), null);
});

test('the importer preserves edits, removals, existing products, old slugs and names', async () => {
  for (const existing of [false, true]) {
    let marker;
    const created = [];
    const products = {
      exists(query) {
        assert.deepEqual(query.$or, [{slug}, {slugHistory: slug}, {name: fixture().name}]);
        return existing ? {_id: 'archived'} : null;
      },
      create(row) { created.push(row); return {_id: 'new'}; }
    };
    const migrations = {
      findOne: ({_id}) => marker?._id === _id,
      updateOne: ({_id}, op, opts) => {
        assert.ok(opts.upsert);
        marker = {_id, ...op.$setOnInsert};
      }
    };
    const collection = {exists(query) { assert.deepEqual(query, gifts); return true; }};
    await publish(products, collection, migrations);
    assert.equal(marker.skipped, existing);
    assert.equal(marker.product, existing ? 'archived' : 'new');
    assert.deepEqual(created, existing ? [] : catalogue(fixturePrice));
    await publish(null, null, migrations, fixturePrice);
  }
});

test('inactive collection or failed insert leaves no completed migration', async () => {
  const migrations = {findOne: () => null, updateOne: () => assert.fail('premature marker')};
  await assert.rejects(publish(null, {exists: () => false}, migrations, fixturePrice), /Active Gifts/);
  const products = {exists: () => null, create: () => {throw Error('database error');}};
  await assert.rejects(publish(products, {exists: () => true}, migrations, fixturePrice), /database error/);
});
