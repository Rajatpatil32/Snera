'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {buildManifest,esc}=require('../backend/services/seoRender');
const stl=require('../backend/data/stl.json');
const {shoppingGuide}=require('../frontend/src/data/shoppingGuide');
const entries=[stl,...stl.guides];
test('every STL guide has distinct copy, a working route, visible FAQs, matching schema and a draft for every example',()=>{
  const {pages,siteUrl}=buildManifest([],[]);
  const routes=fs.readFileSync(require.resolve('../frontend/src/App.jsx'),'utf8');
  for(const key of ['path','title','h1','description','message']){
    assert.equal(new Set(entries.map(entry=>entry[key])).size,entries.length);
  }
  for(const entry of entries){
    const matches=pages.filter(p=>p.path===entry.path);
    assert.equal(matches.length,1);
    const [page]=matches;
    assert.ok(page.indexable && routes.includes('path="'+entry.path+'"'));
    assert.ok(page.head.includes('rel="canonical" href="'+siteUrl+entry.path+'"'));
    assert.ok(page.head.includes(siteUrl+entry.path+'#service'));
    assert.equal(page.body.match(/<h1>/g)?.length,1);
    for(const [q,a] of entry.questions){
      assert.ok(page.body.includes(esc(q))&&page.body.includes(esc(a)));
      assert.ok(page.head.includes(q)&&page.head.includes(a));
    }
    for(const alt of entries.filter(t=>t!==entry))assert.ok(page.body.includes('href="'+alt.path+'"'));
    for(const [name,tip,draft] of entry.examples){
      assert.ok(page.body.includes(esc(name))&&page.body.includes(esc(tip)));
      assert.ok(page.body.includes('https://wa.me/919407104122?text='+encodeURIComponent(entry.message+'\n'+draft)));
    }
  }
});
test('specific STL searches find the relevant guide, while a generic or scale search stays on the parent',()=>{
  const destinations={
    'png to stl':'image-to-stl','jpg to stl':'image-to-stl','photo to stl':'image-to-stl',
    'replacement part stl files':'replacement-parts','custom keychain stl':'keychains',
    'फोटो से एसटीएल':'image-to-stl'
  };
  for(const [query,slug] of Object.entries(destinations)) assert.equal(shoppingGuide(query)[0],stl.path+'/'+slug);
  assert.equal(shoppingGuide('stl files')[0],stl.path);
  assert.equal(shoppingGuide('scale photo stl')[0],stl.path+'#scale');
});
test('incoming renderer adds guides when the staged API only knows the parent',async()=>{
  const src=fs.readFileSync(require.resolve('../frontend/scripts/prerender.js'),'utf8');
  const product={_id:'123456789012345678901234',slug:'shirt',name:'T-shirt',isActive:true,price:700,images:['/tee.webp']};
  const old=buildManifest([product],[]);
  old.pages=old.pages.filter(p=>!p.path.startsWith(stl.path+'/'));
  const refresh=vm.runInNewContext(src.slice(src.indexOf('async function refreshCatalogue('),src.indexOf('// Supply the same topic links'))+'\nrefreshCatalogue',{
    AbortSignal,log:()=>{},fetch:async path=>({ok:true,json:()=>path.includes('/products?') ? {products:[product],page:1,total:1} : {collections:[]}})
  });
  const result=await refresh('',old,{buildManifest});
  for(const entry of entries) assert.equal(result.pages.filter(p=>p.path===entry.path&&p.indexable).length,1);
});

test('priced files and finished keychain are distinct in search, the home page and the catalogue',()=>{
  const {pages}=buildManifest([],[]);
  const body=pages.find(p=>p.path==='/stl-files').body;
  assert.match(body,/id="chalisa">Hanuman Chalisa mini book STL · ₹250/);
  assert.match(body,/href="\/product\/3d-printed-hanuman-chalisa-mini-book-keychain"/);
  assert.match(body,/id="sample"/);
  assert.match(body,/Check the fit on your printer before printing the whole book/);
  const kit='/stl-files/hanuman-chalisa-mini-book';
  for(const path of ['/','/stl-files','/stl-files/keychains']){
    assert.ok(pages.find(p=>p.path===path).body.includes('href="'+kit+'"'),path);
  }
  for(const component of ['HomePage','StlPage']){
    assert.ok(fs.readFileSync(require.resolve('../frontend/src/pages/'+component+'.jsx'),'utf8').includes('to="'+kit+'"'));
  }
  assert.ok(fs.readFileSync(require.resolve('../frontend/public/llms.txt'),'utf8').includes('https://snera.in'+kit+')'));
});

test('English and Hindi Chalisa print-file searches lead to the digital kit only when appropriate',()=>{
  const kit='/stl-files/hanuman-chalisa-mini-book';
  for(const query of ['Hanuman Chalisa keychain STL','STL Hanuman Chalisa','हनुमान चालीसा एसटीएल',
    'Chalisa 3MF','3MF Hanuman Chalisa keychain','हनुमान चालीसा ३एमएफ','हनुमान चालीसा 3MF',
    'Hanuman Chaleesa mini book ZIP','हनुमान चालीसा मिनी बुक डाउनलोड']){
    const [path,label]=shoppingGuide(query);
    assert.equal(path,kit,query);
    assert.match(label,/STL .*3MF .*₹250/);
  }
  for(const query of ['Hanuman Chalisa mini book keychain','हनुमान चालीसा कीचेन','Hanuman Chalisa PDF download','3D printed Chalisa keyring']){
    assert.equal(shoppingGuide(query),null,query);
  }
  assert.equal(shoppingGuide('3MF files')[0],'/stl-files');
  assert.equal(shoppingGuide('keychain 3mf')[0],'/stl-files/keychains');
  assert.equal(shoppingGuide('scale Hanuman Chalisa 3MF')[0],'/stl-files#scale');
});
