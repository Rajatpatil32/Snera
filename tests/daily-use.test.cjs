'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {items,hub,matches,draft,related,details} = require('../frontend/src/data/dailyUse');
const previews = require('../frontend/scripts/daily-use.cjs');
const root = path.resolve(__dirname,'../frontend/public');
test('45 quote-only concepts have complete, distinct galleries, individual messages and canonical pages',()=>{
  const paths=require('../backend/data/dailyPaths.json');
  assert.deepEqual(paths,require('../frontend/src/data/dailyPaths.json'));
  assert.deepEqual(paths,[hub,...items.map(p=>p.path)]);
  assert.equal(new Set(paths).size,46);
  const set={siteUrl:'https://snera.in',pages:[]};
  previews.add(set,root);
  const media = new Set();
  for(const item of items) {
    const m=details(item),p=set.pages[item.id];
    assert.equal(p.path,item.path);
    assert.ok(set.pages[0].body.includes('href="'+item.path+'"'));
    assert.equal(m.video.durationSeconds,5);
    assert.equal(p.images.length,3);
    assert.equal(related(item).length,3);
    assert.ok(p.head.includes('rel="canonical" href="'+item.url+'"'));
    assert.ok(p.head.includes('"@type":"VideoObject"'));
    assert.ok(!/noindex|InStock|Buy now|checkout|Add to cart|schema.org\/Offer/.test(p.head+p.body));
    assert.ok(p.body.includes('Concept preview'));
    for(const file of [...item.images,item.video]){
      const bytes=fs.readFileSync(path.join(root,file));
      assert.equal(bytes.subarray(file.endsWith('.mp4')?4:8,file.endsWith('.mp4')?8:12).toString(),file.endsWith('.mp4')?'ftyp':'WEBP');
      media.add(require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
    }
    for (const print of [true,false]) {
      const msg=draft(item,print);
      assert.ok(msg.includes(item.name)&&msg.includes(item.url));
      assert.ok(msg.includes(print?'printed':'STL'));
      assert.ok(!msg.includes(print?'STL':'printed'));
    }
    assert.ok(matches(item,item.name));
  }
  assert.equal(media.size,180);
});
test('daily use searches accept common buying phrases',()=>{
  assert.ok(!items.some(item=>matches(item,'लग्न')));
  assert.ok(matches(items[10],'मोबाइल स्टैंड'));
  for(const [id,q] of [[3,'milk packet holder STL'],[9,'USB cable winder'],[10,'phone wall charging holder'],[17,'toothpaste roller'],[18,'soap dish'],[23,'desk organizer'],[33,'jewelry box'],[35,'shopping bag grip']])
    assert.ok(matches(items[id-1],q),q);
});
