'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {buildManifest,esc} = require('../backend/services/seoRender');
const kit = require('../backend/data/chalisaKit.json');
const stl = require('../backend/data/stl.json');
const all = [kit,stl,...stl.guides];
const {pages,siteUrl} = buildManifest([],[]);
const pageFor = entry => pages.find(p=>p.path===entry.path);
const view = name => fs.readFileSync(require.resolve('../frontend/src/pages/'+name+'.jsx'),'utf8');

test('all India STL questions have an unambiguous link, a visible answer and a matching schema URL',()=>{
  assert.deepEqual(kit,require('../frontend/src/data/chalisaKit.json'));
  assert.deepEqual(stl,require('../frontend/src/data/stl.json'));
  for (const entry of all) {
    const page = pageFor(entry);
    const base = siteUrl+entry.path;
    const faq = [...page.head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
      .map(m=>JSON.parse(m[1])).find(row=>row['@type']==='FAQPage');
    const ids = Object.values(entry.answerIds);
    assert.equal(new Set(ids).size,entry.questions.length);
    assert.equal(ids.length,entry.questions.length);
    assert.deepEqual(page.stlQuestions,entry.questions.map(([q])=>q));
    assert.deepEqual(page.stlAnswerLinks,entry.questions.map(([q])=>[q,entry.answerIds[q]]));
    for (const [q,a] of entry.questions) {
      const id = entry.answerIds[q];
      assert.match(id,/^answer-[a-z][a-z0-9-]+$/);
      const sections = page.body.split('id="'+id+'"');
      assert.equal(sections.length,2);
      const fragment = sections[1].split('</div>')[0];
      assert.ok(fragment.includes('<h3>'+esc(q)+'</h3><p>'+esc(a)+'</p>'));
      assert.ok(fragment.includes('href="#'+id+'"'));
      if (/[\u0900-\u097f]/.test(q)) assert.ok(fragment.includes('lang="hi"'));
      const linked = faq.mainEntity.find(row=>row.url===base+'#'+id);
      assert.equal(linked.name,q);
      assert.equal(linked.acceptedAnswer.text,a);
    }
  }
});

test('kit fragments open answers on first load and navigation, without reopening checkout',()=>{
  const code = view('ChalisaKitPage');
  const effect = code.slice(code.indexOf('function revealAnswer()'),code.indexOf('},[]);',code.indexOf('function revealAnswer()')));
  for (const id of Object.values(kit.answerIds)) {
    let jumps = 0;
    const answer = {open:false, scrollIntoView(){jumps++;}};
    const handlers = {};
    const window = {
      location:{hash:'#'+id},scrollTo(){assert.fail('unexpected jump to top');},
      addEventListener(type,listener){handlers[type]=listener;},
      removeEventListener(type,listener){assert.equal(handlers[type],listener);delete handlers[type];}
    };
    const document = {getElementById(key){assert.equal(key,id);return answer;}};
    const cleanup = vm.runInNewContext('(()=>{'+effect+'})()', {window,document,kit});
    assert.ok(answer.open);
    answer.open = false;
    window.location.hash='#buy';
    handlers.hashchange();
    assert.equal(answer.open,false);
    window.location.hash='#'+id;
    handlers.hashchange();
    assert.ok(answer.open);
    assert.equal(jumps,2);
    cleanup();
    assert.equal(handlers.hashchange,undefined);
  }
});

test('guide links open the selected answer and preserve sample, calculator and enquiry anchors',()=>{
  const code = view('StlPage');
  const effect = code.slice(code.indexOf('const id = hash.slice(1);'),code.indexOf('},[hash,page]);'));
  for (const page of [stl,...stl.guides]) {
    for (const id of [...Object.values(page.answerIds),'scale','sample','quote','unknown']) {
      let jumps = 0;
      const el = {open:false,scrollIntoView(){jumps++;}};
      const document = {getElementById(key){assert.equal(key,id);return el;}};
      vm.runInNewContext(effect,{page,document,hash:'#'+id});
      assert.equal(el.open,id.startsWith('answer-'));
      assert.equal(jumps,id==='unknown'?0:1);
    }
  }
});

test('only the kit cover is preloaded and requested at high priority',()=>{
  const page=pageFor(kit);
  const images=[...page.body.matchAll(/<img [^>]+>/g)].map(m=>m[0]);
  assert.equal((page.head.match(/rel="preload" as="image"/g)||[]).length,1);
  assert.ok(page.head.includes('href="'+siteUrl+kit.gallery[0].src+'" fetchpriority="high"'));
  assert.ok(images[0].includes(kit.gallery[0].src));
  assert.match(images[0],/fetchpriority="high"/);
  assert.match(images[1],/loading="lazy"/);
  assert.doesNotMatch(images[1],/fetchpriority="high"/);
});
