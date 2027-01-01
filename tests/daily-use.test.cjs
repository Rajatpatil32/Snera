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
    const stem='/daily-use/'+String(item.id).padStart(2,'0');
    assert.deepEqual(item.images,['-life','','-side','-back'].map(s=>stem+s+'.webp'));
    assert.equal(item.demo,stem+'-demo.gif');
    assert.ok(item.action?.length>15);
    assert.equal(p.demo,set.siteUrl+item.demo);
    assert.ok(p.body.includes('href="'+item.demo+'"')&&p.body.includes(item.action));
    assert.deepEqual(p.images,[...item.images,item.demo].map(src=>set.siteUrl+src));
    assert.equal(m.image,p.images[0]);
    assert.ok(p.head.includes('property="og:image" content="'+m.image+'"'));
    assert.equal(m.video.thumbnailUrl,p.images[1]);
    assert.ok(p.body.includes('AI concept preview'));
    assert.ok(p.body.includes('poster="'+item.images[1]+'"'));
    assert.ok(set.pages[0].body.includes('src="'+item.images[0]+'"'));
    assert.equal(related(item).length,3);
    assert.ok(p.head.includes('rel="canonical" href="'+item.url+'"'));
    assert.ok(p.head.includes('"@type":"VideoObject"'));
    assert.ok(!/noindex|InStock|Buy now|checkout|Add to cart|schema.org\/Offer/.test(p.head+p.body));
    assert.ok(p.body.includes('Concept preview'));
    for(const file of [...item.images,item.video,item.demo]){
      const bytes=fs.readFileSync(path.join(root,file));
      if(file.endsWith('.gif')){
        assert.equal(bytes.subarray(0,6).toString(),'GIF89a');
        assert.ok(bytes.includes(Buffer.from('NETSCAPE2.0')));
        assert.ok(bytes.length<1000000);
      }else assert.equal(bytes.subarray(file.endsWith('.mp4')?4:8,file.endsWith('.mp4')?8:12).toString(),file.endsWith('.mp4')?'ftyp':'WEBP');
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
  assert.equal(media.size,270);
});
test('daily use searches accept common buying phrases',()=>{
  assert.ok(!items.some(item=>matches(item,'लग्न')));
  assert.ok(matches(items[10],'मोबाइल स्टैंड'));
  for(const [id,q] of [[3,'milk packet holder STL'],[9,'USB cable winder'],[10,'phone wall charging holder'],[17,'toothpaste roller'],[18,'soap dish'],[23,'desk organizer'],[33,'jewelry box'],[35,'shopping bag grip']])
    assert.ok(matches(items[id-1],q),q);
});
test('Everyday designs expose their own search answer, preview and next choices without client scripts',()=>{
  const {questions,findDesigns,examples,hubHeading}=require('../frontend/src/data/dailyUse');
  const manifest={siteUrl:'https://snera.in',pages:[{path:'/stl-files',body:'<main></main>'}]};
  previews.add(manifest,root);
  const [entry,catalogue,...pages]=manifest.pages;
  assert.ok(catalogue.body.includes(hubHeading));
  for(const x of items)assert.ok(entry.body.includes('href="'+x.path+'"'));
  assert.equal(new Set(items.map(i=>i.question)).size,items.length);
  const titles=new Set(),descs=new Set();
  for (const i of items){
    const p=pages[i.id-1],meta=details(i);
    titles.add(meta.title);descs.add(meta.description);
    assert.ok(meta.title.startsWith(i.phrase+' STL')&&meta.title.length<=60,meta.title);
    assert.ok(meta.description.length<=160&&meta.description.includes('STL'));
    for(const q of [i.name,i.phrase,i.phrase+' STL file India']){
      assert.equal(findDesigns(q)[0]?.id,i.id,q);
    }
    const schema=meta.schemas.find(x=>x['@type']==='WebPage');
    assert.equal(schema.mainEntity.associatedMedia.contentUrl,p.demo);
    assert.equal(schema.mainEntity.creativeWorkStatus,'Concept');
    assert.equal(schema.mainEntity.name,i.name);
    assert.equal(schema.hasPart.length,3);
    for(const [j,[q,a]] of questions(i).entries()){
      assert.equal(schema.hasPart[j].name,q);
      assert.equal(schema.hasPart[j].acceptedAnswer.text,a);
      const esc = v => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
      assert.ok(p.body.includes(esc(q))&&p.body.includes(esc(a)),i.name);
      assert.deepEqual(p.daily.questions[j],{question:q,answer:a});
    }
    assert.deepEqual(p.daily.related,schema.relatedLink);
    assert.equal(new Set(schema.relatedLink).size,3);
    for(const row of related(i))assert.ok(row.id!==i.id&&p.body.includes('href="'+row.path+'"'));
  }
  assert.equal(titles.size,45);assert.equal(descs.size,45);
  for (const [q,id] of [['doodh ki thaili',3],['fridge drawer',5],['केबल रील',9],['buy soap dish in India',18],['chashma holder',30],['coin sorter',36],['travel clothes hanger',43]])
    assert.ok(findDesigns(q).some(x=>x.id===id),q);
});
test('Each everyday product leads for its buyer phrase and is reachable from another design',()=>{
  const {findDesigns}=require('../frontend/src/data/dailyUse');
  const inbound=new Set(items.flatMap(i=>related(i).map(r=>r.id)));
  assert.equal(new Set(items.map(i=>i.primary)).size,items.length);
  for (const item of items) {
    assert.ok(inbound.has(item.id),item.name);
    for (const term of [item.primary,item.primary.replace('organiser','organizer')+' STL price India']) {
      assert.equal(findDesigns(term)[0]?.id,item.id,term);
      assert.equal(findDesigns(term,item.category)[0]?.id,item.id,term);
    }
  }
  assert.deepEqual(findDesigns('pen dispenser').map(i=>i.id),[25]);
  assert.deepEqual(findDesigns('phone holder').map(i=>i.id),[10,11,14]);
  assert.equal(findDesigns('cable winders')[0]?.id,9);
  assert.equal(findDesigns('मोबाइल स्टैंड')[0]?.id,11);
});
test('Daily search accepts unfinished words and split accessory names',()=>{
  const {findDesigns}=require('../frontend/src/data/dailyUse');
  for(const [term,id] of [['lapt',12],['laptop sta',12],['fridge draw',5],['cable win',9],['ear buds',13],['ear phones',13],['head phone holder',15],['glass holder',30]])
    assert.equal(findDesigns(term)[0]?.id,id,term);
});
