'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildManifest, relatedProducts } = require('../backend/services/seoRender');
const { buildProductSeo } = require('../backend/services/seo');
const phone = 'Phone Cases & Accessories';
const topic = 'browse-iphone-converter-kits';
const path = '/collection/' + topic;
const product = (slug, name, category = phone) => ({
  _id: slug, category, name, slug, isActive: true, price: 650, images: ['/example.webp'],
});

test('converter kits stay separate from chargers, ordinary cases and archived products', () => {
  const kits = ['Side Bumper', 'Camera Ring', 'Case', 'Kit'].map((kind, i) =>
    product('kit-' + i, 'iPhone 18 Pro Style Converter ' + kind));
  const suction = product('multi-color-silicone-suction-pads', 'Multi-Color Silicone Suction Pads');
  const others = [product('wire', 'iPhone charger cable converter kit'), product('case', 'iPhone Clear Case'),
    {...kits[0], slug:'retired', isActive:false}, {...kits[0], slug:'private', seo:{noIndex:true}}];
  const active = buildManifest([...kits, ...others, suction], [{ name: phone, slug:'phone-cases-accessories' }]);
  const page = route => active.pages.find(x => x.path === route);
  const group = page(path);
  assert.ok(group.indexable);
  assert.ok(group.head.includes('https://snera.in' + path));
  assert.match(group.body, /standard iPhone 13/);
  assert.doesNotMatch(group.body, /\/product\/(wire|case|retired|private)/);
  for (const kit of kits) {
    assert.ok(group.body.includes('href="/product/' + kit.slug + '"'));
    assert.ok(page('/product/' + kit.slug).body.includes('href="' + path + '"'));
  }
  assert.ok(page('/').body.includes('href="' + path + '"'));
  assert.ok(page('/').body.includes('/product/' + suction.slug));
  const reduced = buildManifest([...kits.slice(1), ...others, {...suction, isActive:false}], []);
  assert.ok(reduced.pages.every(p => p.path !== path && !p.body.includes('href="' + path + '"')));
  assert.deepEqual(reduced.discovery.spotlight, []);
  assert.ok(!buildManifest(kits, []).discovery.topics.some(x => x.slug === topic));
});

test('related products prioritise exact device, artwork and intent while retaining inbound links', () => {
  for (const [category, names] of [
    [phone, ['iPhone 13 Pro Max Clear Case', 'iPhone 13 Pro Clear Case', 'iPhone 13 Pro Max Leather Case']],
    [phone, ['iPhone 18 Pro Converter Case', 'iPhone 18 Pro Clear Case', 'iPhone 17 Pro Converter Kit']],
    ['Anime', ['SNERA Oversized Goku Graphic Tee', 'SNERA Oversized Graphic Tee', 'Goku T-Shirt']],
    ['Gifts', ['BMW M4 Keychain', 'BMW Keychain', 'M4 Model']],
  ]) {
    const rows = names.concat(Array.from({length:8}, (_,i) => 'Other design ' + i)).map((name, i) => product('item-' + i, name, category));
    const pick = relatedProducts(rows);
    assert.equal(pick(rows[0])[0].slug, 'item-2');
    const inbound = new Set();
    for (const row of rows) {
      const links = pick(row);
      assert.deepEqual(links, relatedProducts(rows.filter(p => p !== row))(row));
      assert.equal(new Set(links).size, 6);
      assert.ok(!links.includes(row));
      for (const peer of links) inbound.add(peer.slug);
    }
    assert.equal(inbound.size, rows.length);
  }
});

test('enquiry drafts identify the item and include its clean URL without any tracking string', () => {
  const rows = [product('test-case','Blue & Green Case'), product('test-tee','Graphic Tee','Anime'),
    product('test-frame','Red Frame','3D Car Frames'), product('test-keychain','Desk Keychain','Gifts')];
  const {pages} = buildManifest(rows, []);
  for (const row of rows) {
    const {enquiry, url} = buildProductSeo(row);
    const page = pages.find(p => p.path === '/product/' + row.slug);
    const draft = page.body.match(/href="https:\/\/wa.me\/919009651839\?text=([^"]+)"/);
    assert.equal(decodeURIComponent(draft[1]), enquiry.message);
    assert.ok(enquiry.message.includes(row.name));
    assert.ok(enquiry.message.endsWith(url));
  }
});

test('the three accessory answers are visible in HTML and specific to the correct item', () => {
  const cases = [
    ['airpods-pro-pro-2-cartoon-cover', 'AirPods Pro Cartoon Cover', 'existing charging case'],
    ['spigen-rugged-armor-airpods-pro-cover', 'Spigen Rugged Armor AirPods Pro Cover', 'cable housing'],
    ['premium-silicone-iphone-case-77-colors', 'Premium Silicone iPhone Case', 'full colour range'],
  ];
  for (const [slug, name, words] of cases) {
    const p = product(slug, name);
    const data = buildProductSeo(p);
    const page = buildManifest([p], []).pages.find(x => x.path === data.path);
    assert.ok(data.faq.some(answer => answer.a.includes(words)));
    assert.ok(page.body.includes(words));
    assert.ok(Date.parse(page.lastmod) >= Date.parse('2026-12-24T10:30:00Z'));
    assert.ok(!buildProductSeo({...p, slug:slug + '-different'}).faq.some(answer => answer.a.includes(words)));
  }
});
