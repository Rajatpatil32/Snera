'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Product = require('../backend/models/Product');
const { priceOrder } = require('../backend/services/orderPricing');
const { enrichOrderImages } = require('../backend/services/orderImages');

const CDN = 'https://cdn.snera.in/images/';
const id = '123456789012345678901234';
const shirt = {
  _id: id, name: 'Shirt', category: 'T-Shirts', price: 500, images: [CDN + 'cover.webp'],
  colorGroups: [
    { name: 'Black', isDefault: true, images: ['black.webp'] },
    { name: 'Red', images: [CDN + 'red.webp', CDN + 'red-back.webp'] },
  ],
};
const phone = {
  _id: id, name: 'Silicone Grip Cover', category: 'Phone Cases & Accessories', price: 400,
  slug: 'new-slug', slugHistory: ['casesafe-silicone-grip-cover-for-iphone-15-pro-max-1-7886628978826'],
  sizes: ['black', 'green'],
  images: [
    CDN + 'snera_import_a5f52d67ff922916576fe0472e3d881d.webp',
    CDN + 'snera_import_191edbdd95b127a5cbad0e9d525f1c08.webp',
  ],
};

function checkout(product, selection) {
  const items = [{ productId: id, qty: 2, price: 1, image: CDN + 'unrelated.webp', ...selection }];
  const result = priceOrder({ products: [product], items });
  assert.equal(result.ok, true, result.errors.join(', '));
  assert.equal(result.subtotal, product.price * 2);
  return result.items[0].image;
}

test('checkout takes the selected colour, default or design photo only from the product', () => {
  assert.equal(checkout(shirt, { colour: 'Red' }), CDN + 'red.webp');
  assert.equal(checkout(shirt, { image: 'https://external.example/pixel.jpg' }), 'black.webp');
  const design = { ...shirt, colorGroups: [], designMode: true, designColors: [
    { name: 'Red', image: '/uploads/design-red.png' },
  ] };
  assert.equal(checkout(design, { colour: 'Red' }), CDN + 'design-red.png');
  assert.equal(checkout({ ...shirt, colorGroups: [], images: ['data:image/png,123'] }), undefined);
});

test('imported selections require an exact size, matching slug and current product gallery', async t => {
  assert.equal(checkout(phone, { size: 'green' }), phone.images[1]);
  assert.equal(checkout({ ...phone, slugHistory: [] }, { size: 'green' }), phone.images[0]);
  assert.equal(checkout({ ...phone, images: [phone.images[0]] }, { size: 'green' }), phone.images[0]);
  const item = { productId: id, size: 'green', image: phone.images[0] };
  t.mock.method(Product.collection, 'find', () => ({ toArray: async () => [phone] }));
  await enrichOrderImages([{ items: [item] }]);
  assert.equal(item.image, phone.images[1]);
  assert.equal(item.imageSource, 'catalogue');
  assert.equal(item.imageFallback, undefined);
});

test('legacy photos are rewritten to the CDN even after product deletion and never fetch untrusted URLs', async () => {
  const good = [
    'https://suvidhasetu.netraa.co.in/snera/images/a.webp?version=5',
    'https://snera-1.onrender.com/uploads/a.webp', '/uploads/a.webp', '/images/a.webp', 'a.webp',
  ];
  const bad = [
    'blob:https://snera.in/fake', 'https://cdn.snera.in.evil.example/images/a.webp',
    'https://cdn.snera.in@evil.example/images/a.webp', '//evil.example/a.jpg',
    'data:image/png;base64,x', 'javascript:void(0)', '/uploads/../x.png', '/uploads/%2Fsecret.webp',
    '/uploads/%252Fsecret.webp', '/images/a.svg', '/images/%ZZ.png', null,
  ];
  const items = [...good, ...bad].map(image => ({ image }));
  await enrichOrderImages([{ items }]);
  assert.deepEqual(items.map(i => i.image), [...good.map(() => CDN + 'a.webp'), ...bad.map(() => null)]);
});

test('one bounded, projected query repairs missing images and preserves saved snapshots', async t => {
  const deleted = 'fedcba987654321001234567';
  const read = t.mock.method(Product.collection, 'find', () => ({ toArray: async () => [shirt] }));
  const items = [
    { productId: id, colour: 'Red', image: 'https://external.example/track.gif' },
    { productId: id, colour: 'Red', image: CDN + 'saved.webp' },
    { productId: id, colour: 'Retired', image: null },
    { productId: deleted, image: '/uploads/still-good.webp' },
    { productId: 'not-an-id', image: null },
  ];
  await enrichOrderImages([{ items: items.slice(0, 1) }, { items: items.slice(1) }]);
  assert.equal(read.mock.callCount(), 1);
  const [query, options] = read.mock.calls[0].arguments;
  assert.deepEqual(query._id.$in.map(String), [id, deleted]);
  assert.equal(options.limit, 2);
  assert.ok(options.maxTimeMS > 0);
  assert.equal(options.projection['colorGroups.images'], 1);
  assert.equal(options.projection.description, undefined);
  assert.equal(items[0].image, CDN + 'red.webp');
  assert.equal(items[0].imageSource, 'catalogue');
  assert.equal(items[0].imageFallback, CDN + 'red-back.webp');
  assert.equal(items[1].image, CDN + 'saved.webp');
  assert.equal(items[1].imageFallback, CDN + 'red.webp');
  assert.equal(items[1].imageSource, undefined);
  assert.equal(items[2].image, null);
  assert.equal(items[3].image, CDN + 'still-good.webp');
  assert.equal(items[4].image, null);
});

test('current snapshots skip list lookups, detail can add a backup, and timeouts keep orders readable', async t => {
  const items = [{ productId: id, image: CDN + 'saved.webp' }];
  const read = t.mock.method(Product.collection, 'find', () => ({ toArray: async () => [shirt] }));
  await enrichOrderImages([{ items }]);
  assert.equal(read.mock.callCount(), 0);
  await enrichOrderImages([{ items }], { includeFallbacks: true });
  assert.equal(items[0].imageFallback, CDN + 'black.webp');
  read.mock.mockImplementation(() => { throw Error('timeout'); });
  items.push({ productId: id, image: 'https://external.example/track.gif' });
  await enrichOrderImages([{ items }]);
  assert.deepEqual(items.map(i => i.image), [CDN + 'saved.webp', null]);
});
