const {test}=require('node:test');
const assert=require('node:assert/strict');
const render=require('../backend/services/seoRender');
const data=require('../backend/data/stl.json');
const pages=render.buildManifest([],[]).pages;
const page=pages.find(p=>p.path===data.path);

test('STL content is shared and the homepage links to the indexable service',()=>{
  assert.deepEqual(data,require('../frontend/src/data/stl.json'));
  assert.equal(page.indexable,true);
  assert.ok(page.head.includes('<title>'+data.title+'</title>'));
  assert.ok(page.head.includes('https://snera.in/stl-files#service'));
  assert.equal(page.body.match(/<h1>/g).length,1);
  assert.match(pages.find(p=>p.path==='/').body,/href="\/stl-files"/);
  for(const [q] of data.questions) assert.ok(page.body.includes(render.esc(q)));
});
test('STL requests link to the SNERA chat with distinct editable drafts',()=>{
  const links=Array.from(page.body.matchAll(/href="(https:\/\/wa.me\/[^"]+)"/g),m=>new URL(m[1]));
  assert.equal(links.length,data.examples.length+1);
  for(const [i,u] of links.entries()){
    assert.equal(u.pathname,'/919009651839');
    assert.equal(u.searchParams.get('text'),i ? data.message+'\n'+data.examples[i-1][2] : data.message);
  }
});
