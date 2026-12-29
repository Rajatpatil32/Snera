const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {card, listingCard, collectionCard, publicProduct} = require('../backend/services/catalogueCards');
const { photo } = require('../backend/services/catalogueMedia');
const covers = require('../backend/services/studio.json');
test('studio covers are present, scoped and reversible', () => {
  for (const [slug,[source,url]] of Object.entries(covers)) {
    const file = fs.readFileSync(path.join(__dirname,'../frontend/public',new URL(url).pathname));
    assert.equal(file.toString('ascii',8,12),'WEBP');
    // Re-encoded artwork kept its public URL. Pin those existing files by
    // full content digest, and require content-addressed URLs for new files.
    const digest = crypto.createHash('sha256').update(file).digest('hex');
    const expected = require('./studio-original-urls.json')[path.basename(url)];
    if (expected) {
      assert.equal(digest,expected);
      assert.equal(url,'https://snera.in/studio/'+path.basename(url));
    } else assert.equal(url,'https://snera.in/studio/'+digest.slice(0,16)+'.webp');
    const p = {slug, images:[source,'detail'], price:199, seo:{ogImage:source}};
    for (const project of [card, listingCard, collectionCard, publicProduct]) {
      assert.equal(project(p).images[0],photo(slug,url));
      assert.equal(project(p).price,199);
      assert.equal(project({...p,images:['new']}).images[0],'new');
      assert.equal(project({...p,slug:'other'}).images[0],source);
    }
    assert.deepEqual(publicProduct(p).images,[photo(slug,url),'detail']);
    assert.equal(publicProduct(p).seo.ogImage,photo(slug,url));
    assert.equal(listingCard({...p,homepageImage:'picked'}).images[0],'picked');
    assert.equal(card({...p,colorGroups:[{images:['variant']}]}).images[0],'variant');
    assert.equal(p.images[0],source);
  }
});
