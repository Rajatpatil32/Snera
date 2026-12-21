'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const deps = createRequire(require.resolve('../backend/package.json'));
const express = deps('express');
const { ObjectId } = deps('mongoose').Types;
const Product = deps('./models/Product');
const Collection = deps('./models/Collection');
const { buildSearchCollections, collectionProducts } = deps('./services/searchCollections');
const { buildCollectionSeo } = deps('./services/seo');

const phone = 'Phone Cases & Accessories';
const target = 'browse-iphone-cases';
const product = (slug, extra = {}) => ({
  _id: new ObjectId(), name: 'iPhone Case ' + slug, slug, category: phone, price: 299, isActive: true,
  images: [`https://cdn.snera.in/images/${slug}.webp`, 'second.webp'], sizes: ['iPhone 14'], ...extra,
});
const cases = () => ['d', 'b', 'c', 'a'].map(slug => product(slug));
const slugs = rows => rows.map(r => r.slug);

test('requires four distinct active, canonical and relevant products in a predictable order', () => {
  const [a, b, c, d] = cases();
  const pool = [a, a, b, c, product('archived', { isActive: false }), product('draft', { seo: { noIndex: true } }),
    product('free', { price: 0 }), product('bad/path'), product('unrelated', { category: 'Gifts' }),
    product('alias', { seo: { canonicalUrl: 'https://snera.in/product/d' } }),
    product('charger', { name: 'iPhone Charger Cover' }), product('earbuds', { name: 'AirPods case for iPhone' })];
  assert.deepEqual(buildSearchCollections(pool), []);
  d.name = 'Phone Cover';
  d.sizes = ['Blue / iPhone 13'];
  const topics = buildSearchCollections([...pool, d]);
  assert.deepEqual(slugs(topics), [target]);
  assert.deepEqual(slugs(topics[0].products), ['a', 'b', 'c', 'd']);
  assert.deepEqual(buildSearchCollections([d, ...pool].reverse()), topics);
  assert.equal(topics[0].seo.ogImage, d.images[0]);
});

test('avoids duplicate drafts, near-identical manual memberships and equivalent generated topics', () => {
  const pool = cases().map(p => ({ ...p, name: 'Clear iPhone Case ' + p.slug }));
  pool.push(product('e'));
  assert.deepEqual(slugs(buildSearchCollections(pool)), [target]);
  const reserved = [{ slug: target, isActive: false }, { slug: 'browse-clear-phone-cases', isActive: false }];
  assert.deepEqual(buildSearchCollections(pool, reserved), []);
  assert.deepEqual(buildSearchCollections(pool, [{ slug: 'shop-cases', name: phone }]), []);
  const picks = pool.slice(0, 4).map(p => p._id);
  assert.deepEqual(buildSearchCollections(pool, [{ slug: 'edit', name: 'Edit', products: picks }]), []);
});

test('matching is specific to each intent, including model numbers and art', () => {
  const pool = cases().map(p => ({ ...p, name: 'Anime Phone Cover', sizes: ['Galaxy Bond'] }));
  assert.deepEqual(slugs(buildSearchCollections(pool)), ['browse-anime-phone-cases']);
  pool.forEach(p => { p.name = 'Phone Case'; p.sizes = ['Black / Galaxy S25 Ultra']; });
  assert.deepEqual(slugs(buildSearchCollections(pool)), ['browse-samsung-cases']);
  pool.forEach(p => { p.name = 'Phone Case without MagSafe'; p.sizes = []; });
  assert.deepEqual(buildSearchCollections(pool), []);
  pool.forEach(p => { p.name = 'BMW M4 Frame'; p.category = '3D Car Frames'; });
  assert.deepEqual(slugs(buildSearchCollections(pool)), ['browse-bmw-car-frames']);
});

async function fixture(t, existing, rows) {
  const cursor = items => ({ toArray: async () => items });
  t.mock.method(Collection.collection, 'findOne', async ({ slug }) =>
    existing.find(c => c.slug === slug && c.isActive) || null);
  const collections = t.mock.method(Collection.collection, 'find', () => cursor(existing));
  const products = t.mock.method(Product.collection, 'find', filter => {
    if (filter._id) return cursor(rows.filter(p => filter._id.$in.some(id => id.equals(p._id))));
    if (filter.$or) return cursor(rows.filter(p => p.category === filter.$or[0].category));
    return cursor(rows);
  });
  const app = express();
  app.use('/collections', deps('./routes/collection'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const get = slug => fetch(`http://127.0.0.1:${server.address().port}/collections/slug/${slug}`);
  return { get, collections, products };
}

test('BMW car links, cover and API exclude bikes while the motor department keeps them', async t => {
  const category = '3D Car Frames';
  const cars = ['m4-red', 'm4-blue', 'm8', 'm8-led'].map(slug =>
    product(slug, { name: 'BMW ' + slug + ' Frame', category }));
  const bikes = ['M1000RR 3D Bike', 'S1000RR 3D Bike', 'Motorcycle', 'Superbike'].map((name, i) =>
    product('bike-' + i, { name: 'BMW ' + name + ' Frame', category }));
  const rows = [...bikes, ...cars];
  const department = { name: category, slug: '3d-car-frames', isActive: true };
  const topic = 'browse-bmw-car-frames';
  const [bmw] = buildSearchCollections(rows, [department]);
  assert.equal(bmw.slug, topic);
  assert.deepEqual(slugs(bmw.products), slugs(cars).sort());
  assert.equal(bmw.seo.ogImage, bmw.products[0].images[0]);
  assert.match(bmw.seo.metaTitle, /BMW M4 & M8/);
  assert.match(bmw.description, /BMW M4 and M8/);
  const [onlyM4] = buildSearchCollections(cars.map(p => ({ ...p, name: 'BMW M4 Frame' })));
  assert.doesNotMatch(onlyM4.seo.metaTitle + onlyM4.description, /M8/i);
  assert.deepEqual(slugs(collectionProducts(department, rows)), slugs(rows));
  assert.deepEqual(buildSearchCollections([...bikes, ...cars.slice(0, 3)]), []);
  const { get } = await fixture(t, [department], rows);
  for (const suffix of ['', '?view=card']) {
    const response = await get(topic + suffix);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(slugs(result.products), slugs(bmw.products));
    assert.equal(result.seo.ogImage, bmw.seo.ogImage);
  }
});

test('unknown URLs and archived slugs never query the product catalogue, active manual pages win', async t => {
  const owner = { slug: target, name: 'Handpicked', isActive: false, products: [] };
  const { get, collections, products } = await fixture(t, [owner], cases());
  assert.equal((await get('browse-arbitrary')).status, 404);
  assert.equal(collections.mock.callCount(), 0);
  assert.equal((await get(target)).status, 404);
  assert.equal(products.mock.callCount(), 0);
  owner.isActive = true;
  const manual = await (await get(target)).json();
  assert.equal(manual.name, 'Handpicked');
  assert.equal(manual.searchLanding, undefined);
  assert.equal(collections.mock.callCount(), 1);
});

test('card and full topic visits match the static membership, SEO, order and projected fields', async t => {
  const rows = [...cases(), product('unrelated', { name: 'Other Item', sizes: [] })];
  const { get, products } = await fixture(t, [], rows);
  const [topic] = buildSearchCollections(rows);
  const card = await (await get(target + '?view=card')).json();
  const full = await (await get(target)).json();
  assert.deepEqual(slugs(card.products), slugs(topic.products));
  assert.deepEqual(slugs(full.products), slugs(topic.products));
  assert.deepEqual(card.seoMeta, JSON.parse(JSON.stringify(buildCollectionSeo(topic, topic.products))));
  assert.deepEqual(full.seoMeta, card.seoMeta);
  assert.equal(card.products[0].images.length, 1);
  assert.equal(full.products[0].images.length, 2);
  const [filter, options] = products.mock.calls[0].arguments;
  assert.equal(filter.isActive, true);
  assert.deepEqual(filter['seo.noIndex'], { $ne: true });
  assert.equal(options.projection.images, undefined);
  assert.equal(options.projection['seo.canonicalUrl'], 1);
  const [hydration] = products.mock.calls[1].arguments;
  assert.deepEqual(hydration._id.$in, topic.products.map(p => p._id));
  assert.equal(hydration.isActive, true);
  assert.equal(hydration.$or, undefined);
});

test('the original phone department is available for a varied catalogue without republishing retired content',async t=>{
  const pool=Array.from({length:16},(_,i)=>product('phone-'+i,i<8?{}:{name:'Samsung Cover '+i,sizes:['Samsung Galaxy S24']}));
  const slug='phone-cases-accessories';
  const department=buildSearchCollections(pool).find(c=>c.slug===slug);
  assert.equal(department.products.length,16);
  const old = {slug, name:'Withdrawn campaign', isActive:false, products:[]};
  const {get} = await fixture(t,[old],pool);
  const result = await get(slug);
  assert.equal(result.status,200);
  const data=await result.json();
  assert.equal(data.name,phone);
  assert.equal(data.products.length,16);
  assert.equal(data.seoMeta.indexable,true);
  assert.equal(buildSearchCollections(pool,[{...old,isActive:true}]).some(c=>c.slug===slug),false);
});
