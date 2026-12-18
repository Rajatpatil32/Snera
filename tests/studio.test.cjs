const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {card, listingCard, collectionCard, publicProduct} = require('../backend/services/catalogueCards');
const covers = require('../backend/services/studio.json');
test('studio covers are present, scoped and reversible', () => {
  for (const [slug,[source,url]] of Object.entries(covers)) {
    const file = fs.readFileSync(path.join(__dirname,'../frontend/public',new URL(url).pathname));
    assert.equal(file.toString('ascii',8,12),'WEBP');
    assert.equal(url,'https://snera.in/studio/'+crypto.createHash('sha256').update(file).digest('hex').slice(0,16)+'.webp');
    const p = {slug, images:[source,'detail'], price:199, seo:{ogImage:source}};
    for (const project of [card, listingCard, collectionCard, publicProduct]) {
      assert.equal(project(p).images[0],url);
      assert.equal(project(p).price,199);
      assert.equal(project({...p,images:['new']}).images[0],'new');
      assert.equal(project({...p,slug:'other'}).images[0],source);
    }
    assert.deepEqual(publicProduct(p).images,[url,'detail']);
    assert.equal(publicProduct(p).seo.ogImage,url);
    assert.equal(listingCard({...p,homepageImage:'picked'}).images[0],'picked');
    assert.equal(card({...p,colorGroups:[{images:['variant']}]}).images[0],'variant');
    assert.equal(p.images[0],source);
  }
});
