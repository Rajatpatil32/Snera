'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildProductSeo, getVariants } = require('../backend/services/seo');
const { buildGoogleFeed } = require('../backend/services/googleFeed');

const product = (changes = {}) => ({
  _id: '123456789012345678901234', slug: 'case', name: 'Blue phone case', price: 799,
  category: 'Phone Cases & Accessories', images: ['https://example.org/photo.webp'], ...changes,
});

test('every selectable offer has the same link, SKU, price and stock in the feed and JSON-LD', () => {
  const p = product({
    name: 'Ocean T-Shirt', category: 'Clothing', fabric: 'Cotton', sizes: ['S', 'XL'],
    price: '899', comparePrice: '1149', sizePricing: [{ size: 'XL', extraPrice: '100' }],
    soldSizes: ['S'], colorGroups: [
      { name: 'Blue', soldSizes: ['XL'], images: ['https://example.org/blue.webp'] },
      { name: 'Red', isDefault: true, images: ['https://example.org/red.webp'] },
    ],
  });
  const seo = buildProductSeo(p);
  const group = seo.jsonLd.product;
  const xml = buildGoogleFeed([p]).xml.split('<item>').slice(1);
  assert.equal(seo.price, 999);
  assert.equal(seo.comparePrice, 1249);
  assert.equal(seo.inStock, true);
  assert.equal(group['@type'], 'ProductGroup');
  assert.equal(group.productGroupID, p._id);
  assert.deepEqual(group.variesBy, ['https://schema.org/color', 'https://schema.org/size']);
  assert.equal(group.url, seo.canonical);
  assert.equal(group.hasVariant.length, 4);
  assert.equal(xml.length, 4);
  assert.match(seo.faq[0].a, /Red \/ XL.*₹999/);
  assert.match(seo.faq.find(row=>row.q.includes('standard shipping in India')).a,
    /Blue \/ S · ₹899 \+ ₹99 shipping = ₹998.*Red \/ XL · ₹999 with free standard shipping/);
  assert.ok(seo.faq.some(row=>/Cotton/.test(row.a)));
  for (const [i, v] of group.hasVariant.entries()) {
    const link = group.url + '?colour=' + Math.floor(i / 2) + '&size=' + p.sizes[i % 2];
    const offer = v.offers;
    assert.equal(offer.url, link);
    assert.equal(offer['@type'], 'Offer');
    assert.equal(offer.price, i % 2 ? 999 : 899);
    assert.equal(offer.priceSpecification.price, offer.price + 250);
    assert.equal(offer.priceSpecification.priceType, 'https://schema.org/StrikethroughPrice');
    assert.equal(offer.availability, 'https://schema.org/' + (i === 0 || i === 3 ? 'InStock' : 'OutOfStock'));
    assert.equal(v.image, p.colorGroups[Math.floor(i / 2)].images[0]);
    assert.ok(v.description.includes(seo.description));
    assert.ok(v.description.includes('Colour: ' + v.color + '.'));
    assert.ok(v.description.includes('Size: ' + v.size + '.'));
    assert.ok(xml[i].includes('<link>' + link.replace('&', '&amp;') + '</link>'));
    assert.ok(xml[i].includes('<g:id>' + v.sku + '</g:id>'));
    assert.ok(xml[i].includes('<g:sale_price>' + offer.price.toFixed(2) + ' INR</g:sale_price>'));
  }
  assert.equal(group.hasVariant[0].offers.shippingDetails.shippingRate.value, 99);
  assert.equal(group.hasVariant[1].offers.shippingDetails.shippingRate.value, 0);
});

test('custom options select exact labels without inventing apparel attributes or duplicate listings', () => {
  const label = 'iPhone 15 Pro / Black & Blue';
  const p = product({
    sizes: [label, label, 'iPhone 15 Pro / Red'], soldSizes: [label],
    sizePricing: [{ size: label, extraPrice: 300 }],
  });
  const seo = buildProductSeo(p);
  const { xml, count } = buildGoogleFeed([p]);
  const group = seo.jsonLd.product;
  const [black, red] = group.hasVariant;
  assert.equal(count, 2);
  assert.equal(group.hasVariant.length, 2);
  assert.equal(black.offers.price, 1099);
  assert.equal(red.offers.price, 799);
  assert.equal(seo.price, 799);
  assert.equal(black.additionalProperty.value, label);
  assert.ok(black.description.includes('Option: ' + label + '.'));
  assert.ok(black.offers.url.endsWith('?size=iPhone%2015%20Pro%20%2F%20Black%20%26%20Blue'));
  assert.ok(xml.includes('<link>' + black.offers.url + '</link>'));
  assert.match(xml, /<g:item_group_id>123456789012345678901234<\/g:item_group_id>/);
  assert.match(xml, /<g:variant_option><g:name>Option<\/g:name><g:value>iPhone 15 Pro \/ Black &amp; Blue/);
  assert.doesNotMatch(xml, /<g:(size|gender|age_group)>/);
  assert.equal(group.variesBy, undefined);
  assert.equal(group.audience, undefined);
  assert.equal(black.size, undefined);
  assert.equal(black.offers.priceSpecification, undefined);
});

test('a single Standard entry keeps the canonical link without a synthetic variant', () => {
  const p = product({ sizes: ['Standard', 'Standard'], soldSizes: ['Standard'] });
  const { xml, count } = buildGoogleFeed([p]);
  const seo = buildProductSeo(p);
  const data = seo.jsonLd.product;
  assert.equal(count, 1);
  assert.equal(data['@type'], 'Product');
  assert.equal(data.offers.url, seo.url);
  assert.equal(data.offers.availability, 'https://schema.org/OutOfStock');
  assert.equal(seo.inStock, false);
  assert.match(seo.faq[0].a, /out of stock/);
  assert.ok(xml.includes('<g:id>' + data.sku + '</g:id>'));
  assert.doesNotMatch(xml, /<g:item_group|<g:variant_option>|[?&]size=/);
  assert.equal(seo.facts.some(f => f.label === 'Options'), false);
});

test('large catalogues use bounded visible facts and stable unique Merchant IDs', () => {
  const p = product({ sizes: Array.from({ length: 120 }, (_, i) => 'Very long combined option label / Model ' + i) });
  const seo = buildProductSeo(p);
  const fact = seo.facts.find(f => f.label === 'Options');
  assert.match(fact.value, /^120 choices/);
  assert.ok(fact.value.length < 150);
  const ids = seo.jsonLd.product.hasVariant.map(v => v.sku);
  assert.equal(new Set(ids).size, 120);
  assert.ok(ids.every(id => id.length <= 50));
  assert.deepEqual(getVariants({ ...p, sizes: p.sizes.slice().reverse() }).map(v => v.sku).reverse(), ids);
  assert.ok(seo.description.length <= 160);
});

test('bad prices and missing photos do not turn into fictitious offers or product photos', () => {
  for (const price of [0, -1, 'invalid', Infinity]) {
    const p = product({ price });
    const seo = buildProductSeo(p);
    assert.equal(seo.indexable, false);
    assert.equal(seo.jsonLd.product.offers, undefined);
    assert.equal(buildGoogleFeed([p]).count, 0);
  }
  const p = product({ images: ['data:image/png;base64,foo', 'javascript:void(0)'] });
  assert.equal(buildProductSeo(p).jsonLd.product.image, undefined);
  assert.equal(buildGoogleFeed([p]).count, 0);
});
