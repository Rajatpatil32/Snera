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

test('the service, visual examples and quote instructions are available before JavaScript',()=>{
  const blocks=Array.from(page.head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),m=>JSON.parse(m[1]));
  const list=blocks.find(block=>block['@type']==='ItemList' && block.name==='STL design examples');
  assert.ok(page.head.includes('rel="preload" as="image" href="'+data.projects[0].src+'"'));
  assert.ok(page.body.indexOf('Get an STL quote on WhatsApp') < page.body.indexOf('id="catalogue"'));
  assert.ok(page.body.includes('id="quote"') && page.body.includes(data.tagline));
  assert.equal(page.stlService.quoteUrl,'https://snera.in/stl-files#quote');
  assert.equal(page.stlService.summary,data.intro);
  for(const [name,tip] of data.steps) {
    assert.ok(page.body.includes(render.esc(name)) && page.body.includes(render.esc(tip)));
  }
  for(const [i,project] of data.projects.entries()) {
    const url='https://snera.in'+project.path;
    assert.equal(list.itemListElement[i].url,url);
    assert.equal(page.stlService.examples[i].url,url);
    assert.ok(page.images.includes('https://snera.in'+project.src));
    assert.ok(page.body.includes('href="'+project.path+'"'));
    assert.ok(page.body.includes(render.esc(project.idea)));
  }
});

test('shopping searches can request a printable design without knowing the file extension',()=>{
  const {shoppingGuide}=require('../frontend/src/data/shoppingGuide');
  for(const query of ['Custom 3D modelling','3d printable models','3d printing files','3D model for 3D printing','3डी प्रिंटिंग के लिए मॉडल']) {
    assert.equal(shoppingGuide(query)[0],data.path);
  }
  assert.equal(shoppingGuide('replacement knob 3d model for printing')[0],data.path+'/replacement-parts');
  assert.equal(shoppingGuide('3d printable model from a photo')[0],data.path+'/image-to-stl');
  assert.equal(shoppingGuide('3d model for printing keychain')[0],data.path+'/keychains');
});
