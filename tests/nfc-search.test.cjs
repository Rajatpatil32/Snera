const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { shoppingGuide } = require('../frontend/src/data/shoppingGuide');
const studio = require('../frontend/src/data/personalisedNfc.json');

test('NFC search links select published Studio products without carrying search text', () => {
  const examples = [
    ['N F C visiting-card', 'business'], ['NFC business cards', 'business'],
    ['Google review stand', 'review'], ['google reviews QR plaque', 'review'],
    ['NFC Instagram card', 'social'], ['social media NFC', 'social'],
    ['Wedding NFC tags', 'wedding'], ['शादी एनएफसी', 'wedding'],
    ['NFC photo frame', 'memory'], ['NFC key fob', 'keychain'],
  ];
  for (const [query, id] of examples) {
    assert.ok(studio.products.some(product => product.id === id));
    const [path, label] = shoppingGuide(query + ' private@example.com');
    const dedicated = {business:'/business-card', review:'/google-review-stand'};
    assert.equal(path, studio.path + (dedicated[id] || '#nfc-' + id), query);
    assert.doesNotMatch(label, /private@example/);
  }
  assert.equal(shoppingGuide('personalised NFC')[0], studio.path);
});

test('existing NFC packs and unrelated catalogue searches keep their destinations', () => {
  for (const query of ['nfc keychain', 'N F C key rings', 'NFC pack', 'Instagram NFC keychains']) {
    assert.equal(shoppingGuide(query)[0], '/build-your-nfc-pack', query);
  }
  for (const query of ['google reviews', 'wedding tags', 'keychain', 'photo frame', 'anfc card', 'phone stand']) {
    assert.equal(shoppingGuide(query), null, query);
  }
  assert.equal(shoppingGuide('NFC card holder STL file')[0], '/stl-files');
});

test('empty NFC search offers a fixed WhatsApp draft addressed to the tech team', async () => {
  const source = fs.readFileSync(require.resolve('../frontend/src/pages/ShopPage.jsx'), 'utf8');
  const helper = fs.readFileSync(require.resolve('../frontend/src/utils/whatsapp.js'), 'base64');
  const { nfcWhatsAppLink } = await import('data:text/javascript;base64,' + helper);
  const draft = source.match(/products\.length === 0 && nfcSearch \? \([\s\S]*?href=\{nfcWhatsAppLink\('([^']+)'\)\}/);
  assert.ok(draft, 'use a fixed draft rather than a customer search term');
  const url = new URL(nfcWhatsAppLink(draft[1]));
  assert.equal(url.origin + url.pathname, 'https://wa.me/918602086006');
  assert.match(url.searchParams.get('text'), /NFC/);
});
