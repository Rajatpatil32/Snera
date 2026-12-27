'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { designs, reviewed, revision } = require('../backend/services/reviewedGraphicTees');
const { buildSearchCollections } = require('../backend/services/searchCollections');
const { buildProductSeo } = require('../backend/services/seo');
const { buildManifest } = require('../backend/services/seoRender');
const product = (slug, extra = {}) => ({ _id: slug, slug, name: 'Design Oversized T-Shirt',
  category: 'Outerwear', isActive: true, price: 799, sizes: ['S','M','L'],
  images: ['https://snera.in/studio/mock.webp'], description: 'Verified graphic artwork.',
  fabric: '100% cotton', ...extra });
test('confirmed graphic tees are findable without an exact title keyword, excluding plain, archived and noindex tees', () => {
  const rows = [...reviewed].map(slug => product(slug));
  const plain = Array.from({length: 10}, (_, i) => product('plain-'+i, { name: 'Plain Oversized T-Shirt' }));
  rows[0].isActive = false;
  rows[1].seo = { noIndex: true };
  const wanted = rows.slice(2).map(x=>x.slug).sort();
  const all = [...rows, ...plain, product('other-graphic', {name:'Other Graphic Oversized Tee'})];
  const parent = {slug:'outerwear', name:'Outerwear', isActive:true};
  const topic = buildSearchCollections(all,[parent]).find(x=>x.slug==='browse-oversized-graphic-tshirts');
  assert.deepEqual(topic.products.map(x=>x.slug), [...wanted, 'other-graphic'].sort());
  assert.equal(topic.updatedAt.getTime(),Date.parse(revision));
  const manifest = buildManifest(all,[parent],[]);
  const collectionPage = manifest.pages.find(p=>p.path==='/collection/browse-oversized-graphic-tshirts');
  assert.ok(collectionPage.indexable);
  for (const slug of wanted) assert.ok(collectionPage.body.includes('/product/'+slug));
  for (const p of rows.slice(0,2)) assert.ok(!collectionPage.body.includes('/product/'+p.slug));
});
test('all eight reviewed pages carry distinct metadata and accurate answer content without changing price, stock or canonical', () => {
  const titles=new Set(), descriptions=new Set();
  for (const [slug,d] of Object.entries(designs)) {
    const p=product(slug);
    const s=buildProductSeo(p);
    assert.ok(s.title.includes(d.title.replace(/\s*\|\s*SNERA$/, '')), s.title);
    assert.ok(s.description.includes(d.description.split('. ')[0]), s.description);
    assert.equal(s.focusKeyword,d.focus);
    assert.ok(s.faq.some(q=>q.q===d.q && q.a===d.a));
    assert.equal(s.price,799);
    assert.equal(s.canonical,'https://snera.in/product/'+slug);
    assert.equal(s.indexable,true);
    assert.equal(s.editorialRevision,revision);
    assert.ok(s.title.length<=60);
    assert.ok(s.description.length<=160);
    titles.add(s.title); descriptions.add(s.description);
    const override=buildProductSeo({...p, seo:{metaTitle:'Admin product title',metaDescription:'Admin product description',focusKeyword:'admin focus'}});
    assert.equal(override.title,'Admin product title');
    assert.equal(override.description,'Admin product description');
    assert.equal(override.focusKeyword,'admin focus');
  }
  assert.equal(titles.size,8); assert.equal(descriptions.size,8);
});
