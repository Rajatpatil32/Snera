'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildProductSeo } = require('../backend/services/seo');
const apply = require('../backend/services/apparelSearchCopy');
const revision = '2026-12-28T04:30:00Z';

// The exact import fields and relevant excerpts of the public catalogue copy.
const cotton = '100% Premium Cotton 240 GSM Bio-Washed Fabric Oversized Fit';
const examples = [
  ['My Bodyguard Since 2001 Cartoon Raksha Bandhan', 'My Bodyguard Since 2001 Cartoon Raksha',
    'Cute cartoon artwork Premium oversized fit Soft 100% cotton fabric', 'White', '1784719123833_517975',
    'Featuring a playful cartoon illustration of a protective brother and cheerful sister, this design perfectly captures the joyful spirit of sibling relationships.', /cartoon/],
  ['Still Stuck With You Raksha Bandhan', 'Still Stuck With You Raksha Bandhan', cotton, 'White', '1784719566041_614373',
    'Featuring a nostalgic childhood-inspired design, this Raksha Bandhan special reminds us that no matter how much life changes, brothers and sisters are always stuck with each other.', /childhood/],
  ['My Bodyguard Since 2001 Raksha Bandhan', 'My Bodyguard Since 2001 Raksha Bandhan', cotton, 'Black', '1784718187439_929445',
    'Featuring a clean line-art illustration of a sister tying a rakhi to her brother, this premium design captures love, protection, and lifelong memories.', /line drawing/],
];
function example([stem, old, fabric, colour, image, intro]) {
  const name = stem + ' Oversized T-Shirt';
  const images = ['https://cdn.snera.in/images/snera_' + image + '.webp'];
  const stuck = stem.startsWith('Still Stuck');
  const material = '. Explore Outerwear at SNERA. Material: ' + fabric + '.';
  const metaTitle = old + ' | SNERA';
  const metaDescription = old + material + (stuck ? ' Colours' : '');
  return {
    name, slug:name.toLowerCase().replaceAll(' ', '-'), category:'Outerwear', isActive:true, price:799, fabric,
    sizes:['S', 'M', 'L', 'XL', 'XXL', 'XS'], images, colorGroups:[{name:colour, images}],
    description:intro + (stuck ? '' : '\n\n' + name + material + ' Colours: ' + colour + '. Options: S, M, L.'),
    seo:{metaTitle, metaDescription, ogTitle:metaTitle, ogDescription:metaDescription,
      imageAlt:name, focusKeyword:old, keywords:[old.toLowerCase(), old.toLowerCase() + ' india']},
  };
}

test('the three imported Raksha Bandhan listings show their garment and distinguish the designs', () => {
  for (const row of examples) {
    const p = example(row);
    const original = structuredClone(p);
    const s = buildProductSeo(p);
    assert.equal(s.title, p.name.includes('Cartoon') ? 'My Bodyguard Since 2001 Cartoon Raksha Bandhan T-Shirt' : p.name);
    assert.ok(s.title.length <= 60 && s.description.length <= 160);
    assert.match(s.description, row[6]);
    assert.equal(s.focusKeyword, p.name);
    assert.equal(s.og.title, s.title);
    assert.equal(s.og.description, s.description);
    assert.equal(s.editorialRevision, revision);
    assert.ok(s.longDescription.includes(row[5]));
    assert.doesNotMatch(JSON.stringify(s.jsonLd.product), /Explore Outerwear|Options: S, M, L\./);
    assert.equal(s.jsonLd.product.hasVariant.length, 6);
    assert.deepEqual(p, original);
  }
});

test('manual and social metadata are guarded individually, including edits to one field', () => {
  const p = example(examples[1]);
  p.seo.metaTitle = 'Rakhi gift tee | SNERA';
  p.seo.ogDescription = 'A new description for sharing.';
  const s = buildProductSeo(p);
  assert.equal(s.title, p.seo.metaTitle);
  assert.equal(s.og.description, p.seo.ogDescription);
  assert.equal(s.og.title, p.name);
  assert.match(s.description, /childhood/);
  const edited = {title:'Updated title', description:'Updated text', og:{title:'Social', description:'Social text'},
    image:p.images[0], longDescription:p.description, focusKeyword:'Rakhi', keywords:['sibling tee'], editorialRevision:'2026-12-25T10:30:00Z'};
  const before = structuredClone(edited);
  apply(p, edited);
  assert.deepEqual(edited, before);
});

test('changed source material, other listings and later editorial work stay intact', () => {
  const p = example(examples[1]);
  const old = { title:p.seo.metaTitle, description:p.seo.metaDescription, image:p.images[0], longDescription:p.description };
  for (const [product, fields] of [
    [{...p, description:'A replacement design.'}, {}],
    [{...p, category:'Gifts'}, {}],
    [{...p, slug:'another-shirt'}, {}],
    [p, {image:'https://cdn.snera.in/images/changed.webp'}],
    [p, {editorialRevision:'2026-12-29T00:00:00Z'}],
  ]) {
    const before = {...old, ...fields};
    const result = {...before};
    apply(product, result);
    assert.deepEqual(result, before);
  }
});

test('only the known standalone summary is dropped from the feed and the rendered description', () => {
  const name = 'Out of Time Oversized T-Shirt';
  const caption = 'Surreal melting clock artwork representing the value of time.';
  const tail = name + '. Explore Outerwear at SNERA. Material: 100% Cotton | 240 GSM | Bio-Washed | Pre-Shrunk | Soft Finish. Colours: Default. Options: XS, S, M, L, XL, XXL.';
  const p = {name, category:'Outerwear', slug:'out-of-time-oversized-t-shirt', description:caption + '\n\n' + tail};
  assert.equal(apply.cleanDescription(p, p.description), caption);
  const s = {longDescription:p.description + '\n\nFit guide.', title:'Out of Time Melting Clock Oversized T-Shirt'};
  apply(p, s);
  assert.equal(s.longDescription, caption + '\n\nFit guide.');
  assert.equal(s.title, 'Out of Time Melting Clock Oversized T-Shirt');
  assert.equal(s.editorialRevision, revision);
  const edit = p.description.replace('Default', 'Black');
  assert.equal(apply.cleanDescription({...p, description:edit}, edit), edit);
  assert.equal(apply.cleanDescription({...p, slug:'another-shirt'}, p.description), p.description);
  assert.equal(apply.cleanDescription(p, s.longDescription), s.longDescription);
});
