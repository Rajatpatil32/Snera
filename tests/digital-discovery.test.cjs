'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const renderer = require('../backend/services/seoRender');
const {items} = require('../frontend/public/snera-digital');
const {regions,prepareRegions} = require('../frontend/scripts/digital-market.cjs');

test('region links never invent a missing or inactive Indian product',()=>{
  const pages = [{path:'/digital/invitations'},{path:regions.invitations,indexable:false}];
  prepareRegions(pages,'https://snera.in');
  assert.equal(pages.length,2);
  assert.ok(!pages.some(p=>p.regionalLinks));
});

test('strict store build publishes regional URLs, consistent answer links and localised offer data',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'snera-regions-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const write=(name,value)=>{
    const file=path.join(root,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,value);
  };
  const read=name=>fs.readFileSync(path.join(root,'frontend/build',name),'utf8');
  const copy=(name,to=name)=>write(to,fs.readFileSync(path.join(__dirname,'..','frontend',name)));
  for(const f of ['scripts/digital-market.cjs','scripts/prerender.js','src/data/printDemos.json',
    'src/data/digitalRegions.json','src/utils/shopAnalytics.js','public/snera-digital.js']) copy(f,'frontend/'+f);
  for(const f of ['snera-digital.js','snera-digital.css','snera-market.js','snera-help.js','snera-digital-traffic.js',
    'custom-greetings.html','llms.txt']) copy('public/'+f,'frontend/build/'+f);
  write('backend/services/seoRender.js','module.exports=require('+JSON.stringify(require.resolve('../backend/services/seoRender'))+');');
  write('frontend/src/data/seoPages.js','export const SEO_PAGES=[]; export const SEO_GROUPS=[];');
  write('frontend/build/index.html','<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"><div id="boot-loader"></div></div></body></html>');
  write('frontend/build/.htaccess','# @@PRERENDER_RULES@@');
  const inv={_id:'a',slug:'personalized-video-invitation',productType:'digital-invitation',price:199,
    name:'Personalized Video Invitation',category:'Digital Video Invitations',images:['/invitations/assets/product-cover.webp'],isActive:true};
  const manifest=renderer.buildManifest([inv],[]);
  const site=manifest.siteUrl.replace(/\/$/,'');
  // Exercise the release path while the running API still has the preceding snapshot.
  write('fixture.json',JSON.stringify({manifest:{...manifest,snapshotVersion:0},inv}));
  write('mock.cjs',`
    const {manifest,inv}=require('./fixture.json');
    global.fetch=async url=>({ok:true,json:async()=>{
      if(url.endsWith('/seo/manifest'))return manifest;
      if(url.endsWith('/collections'))return {collections:[]};
      if(url.endsWith('/products?limit=100&page=1'))return {products:[inv],page:1,total:1};
      if(url.includes('homepage?view=card'))return {shelves:[]};
      if(url.includes('/products?view=card'))return {products:[]};
      return {};
    }});
  `);
  const run=()=>spawnSync(process.execPath,['--require','./mock.cjs','frontend/scripts/prerender.js'],{
    cwd:root,encoding:'utf8',timeout:25000,env:{...process.env,PRERENDER_STRICT:'true',PRERENDER_SKIP:'false',PRERENDER_API_URL:'https://example.org/api'}});
  const built=run();
  assert.equal(built.status,0,built.stderr);
  const map=read('sitemap.xml');
  assert.match(map,/xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
  const entries=new Map(Array.from(map.matchAll(/<url><loc>([^<]*)<\/loc>(.*?)<\/url>/g),m=>[m[1],m[2]]));
  assert.equal(entries.size,(map.match(/<url>/g)||[]).length);
  const india=JSON.parse(read('product-sources.json')),outside=JSON.parse(read('digital-sources.json'));
  assert.deepEqual(outside,india.internationalDigital);
  assert.equal(outside.products.length,5);
  assert.equal(india.currency,'INR');
  assert.doesNotMatch(JSON.stringify(outside),/₹|\bINR\b|customerCount|ratingCount|phone cases|checkout|\?market=/i);
  assert.equal(india.stlDesign.guides.length,3);
  assert.equal(india.stlDesign.quoteUrl,site+"/stl-files#quote");
  assert.equal(india.stlDesign.examples.length,3);
  assert.ok(india.stlDesign.summary.includes("WhatsApp"));
  assert.equal(india.digitalKit.url,site+regions['stl-kit']);
  const allIndia=[india.digitalKit,india.stlDesign,...india.stlDesign.guides];
  for(const row of allIndia) {
    assert.deepEqual(row.questions,row.linkedQuestions.map(x=>x.question));
    const html=read(new URL(row.url).pathname+'.html');
    for(const link of row.linkedQuestions) assert.ok(html.includes('id="'+new URL(link.url).hash.slice(1)+'"'));
  }
  const kit=read(regions['stl-kit']+'.html');
  assert.match(kit,/₹250/);
  assert.equal(india.gravityKit.url,site+'/stl-files/gravity-phone-holder-v2');
  assert.equal(india.gravityKit.price,300);
  assert.match(read('/stl-files/gravity-phone-holder-v2.html'),/₹300/);
  assert.match(kit,/product:price:currency" content="INR"/);
  assert.doesNotMatch(kit,/hreflang="x-default"/);
  const titles=new Set();
  for(const item of items) {
    const international=site+'/digital/'+item.slug, domestic=site+regions[item.slug];
    const html=read('/digital/'+item.slug+'.html');
    const page=outside.products.find(p=>p.url===international);
    assert.ok(page);
    for(const url of [domestic,international]) {
      const entry=entries.get(url);
      assert.ok(entry,url);
      for(const [lang,href] of Object.entries({'en-IN':domestic,en:international,'x-default':international})) {
        assert.ok(entry.includes('hreflang="'+lang+'" href="'+href+'"'),url);
      }
      assert.equal((entry.match(/<xhtml:link /g)||[]).length,3);
    }
    const schema=JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(schema.url,international);
    assert.equal(schema.mainEntity.name,item.title);
    assert.equal(schema.hasPart.length,item.questions.length);
    assert.ok(html.includes('rel="canonical" href="'+international+'"'));
    assert.ok(html.includes('property="og:url" content="'+international+'"'));
    assert.ok(html.includes('name="twitter:image:alt"'));
    assert.equal((html.match(/<h1>/g)||[]).length,1);
    assert.equal((html.match(/fetchpriority="high"/g)||[]).length,1);
    titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
    assert.doesNotMatch(html,/₹|\bINR\b|add to cart|phone case|aggregateRating|ratingCount|priceCurrency/i);
    assert.equal(page.questions.length,item.questions.length);
    for(const [i,[q,a,id]] of item.questions.entries()) {
      assert.equal(page.questions[i].url,international+'#'+id);
      assert.equal(schema.hasPart[i].url,page.questions[i].url);
      assert.equal(schema.hasPart[i].name,q);
      assert.equal(schema.hasPart[i].acceptedAnswer.text,a);
      assert.ok(html.includes('<details id="'+id+'">'));
    }
    if (item.slug==='stl-kit') {
      assert.equal(new URL(schema.video.contentUrl).pathname,'/demos/chalisa-in-hand-v1.mp4');
      assert.ok(html.includes('src="'+new URL(schema.video.contentUrl).pathname+'"'));
      assert.match(html,/5\/5/);
    } else assert.equal(schema.video,undefined);
  }
  assert.equal(titles.size,5);
});
