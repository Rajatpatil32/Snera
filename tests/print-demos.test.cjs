'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {buildManifest}=require('../backend/services/seoRender');
const demos=require('../backend/data/printDemos.json');
const item={_id:'4'.repeat(24),slug:demos.slug,name:'3D Printed Hanuman Chalisa Mini Book Keychain',category:'Gifts',price:250,isActive:true,images:['/test.jpg']};
const other={...item,_id:'5'.repeat(24),slug:'plain-keychain',name:'Plain keychain'};
const {pages}=buildManifest([item,other],[]);
const page=slug=>pages.find(p=>p.path===slug);
const clips=p=>Array.from(p.head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),m=>JSON.parse(m[1])).filter(s=>s['@type']==='VideoObject');

test('the physical mini book links to the separate digital kit and the STL catalogue distinguishes both demos',()=>{
  assert.deepEqual(demos,require('../frontend/src/data/printDemos.json'));
  const stl=page('/stl-files');
  const book=page('/product/'+demos.slug);
  assert.match(stl.body,/separate print in progress/);
  assert.match(stl.body,/₹250 ZIP contains digital files only/);
  assert.match(stl.body,/first video shows a customer’s finished mini book/);
  assert.doesNotMatch(stl.body+book.body,/★★★★★|Buyer’s rating for the STL kit/);
  assert.match(stl.body,/id="print-videos"/);
  assert.match(book.body,/href="\/stl-files\/hanuman-chalisa-mini-book"/);
  const productPage=fs.readFileSync(require.resolve('../frontend/src/pages/ProductDetailPage.jsx'),'utf8');
  assert.match(productPage,/to="\/stl-files\/hanuman-chalisa-mini-book"/);
  const tags=p=>p.body.match(/<video .*?>/g)||[];
  assert.equal(tags(stl).length,2);
  assert.equal(tags(book).length,1);
  assert.ok(!book.body.includes(demos.printer.file));
  for(const p of [page('/product/'+other.slug),page('/stl-files/keychains')]){
    assert.ok(!p.body.includes('/demos/'));
    assert.equal(clips(p).length,0);
  }
  for(const tag of [...tags(stl),...tags(book)]){
    assert.match(tag,/controls muted playsinline preload="none"/);
    assert.doesNotMatch(tag,/autoplay/);
  }
  assert.deepEqual(clips(stl).map(s=>s.name),[demos.book.name,demos.printer.name]);
  assert.deepEqual(clips(book),clips(stl).slice(0,1));
});
test('movie metadata matches the visible clips, poster images and fast-start MP4 files',()=>{
  for(const clip of clips(page('/stl-files'))){
    const src=new URL(clip.contentUrl), poster=new URL(clip.thumbnailUrl);
    assert.equal(clip.uploadDate,'2026-12-30T05:10:09Z');
    assert.equal(src.origin,'https://snera.in');
    assert.equal(src.origin,poster.origin);
    assert.equal(src.pathname.replace(/\.mp4$/,'.jpg'),poster.pathname);
    const body=page('/stl-files').body;
    assert.ok(body.includes('src="'+src.pathname+'"')&&body.includes('poster="'+poster.pathname+'"'));
    assert.ok(body.includes(clip.description));
    const media=url=>fs.readFileSync(path.join(__dirname,'../frontend/public',url.pathname));
    const bytes=media(src);
    assert.ok(bytes.length<1000000);
    assert.equal(bytes.toString('ascii',4,8),'ftyp');
    assert.ok(bytes.indexOf('moov')>0 && bytes.indexOf('moov')<bytes.indexOf('mdat'));
    assert.ok(bytes.includes(Buffer.from('avc1')) && !bytes.includes(Buffer.from('soun')));
    assert.equal(media(poster).readUInt16BE(0),0xffd8);
  }
});
