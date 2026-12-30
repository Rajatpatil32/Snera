const {test}=require('node:test');
const assert=require('node:assert/strict');
const render=require('../backend/services/seoRender');
const data=require('../backend/data/stl.json');
const pages=render.buildManifest([],[]).pages;
const page=pages.find(p=>p.path===data.path);

test('STL content is shared and the homepage links to the indexable service',()=>{
  assert.deepEqual(data,require('../frontend/src/data/stl.json'));
  assert.equal(page.indexable,true);
  assert.ok(page.head.includes('<title>'+render.esc(data.title)+'</title>'));
  assert.ok(page.head.includes('https://snera.in/stl-files#service'));
  assert.equal(page.body.match(/<h1>/g).length,1);
  assert.match(pages.find(p=>p.path==='/').body,/href="\/stl-files"/);
  for(const [q] of data.questions) assert.ok(page.body.includes(render.esc(q)));
});
test('STL requests link to the SNERA chat with distinct editable drafts',()=>{
  const links=Array.from(page.body.matchAll(/href="(https:\/\/wa.me\/[^"]+)"/g),m=>new URL(m[1]));
  const expected=[data.message,"Hi SNERA! I am interested in the Hanuman Chalisa mini book digital STL file. Please confirm the available nozzle versions, price and licence.",...data.examples.map(example=>data.message+'\n'+example[2]),"Hi SNERA! I run a 3D printing or design business. Please discuss STL modelling, commercial print permissions and repeat orders."];
  assert.deepEqual(links.map(u=>u.searchParams.get('text')),expected);
  for(const u of links) assert.equal(u.pathname,'/919407104122');
  assert.ok(page.body.includes('href="/downloads/snera-5mm-fit-test.stl" download'));
});
