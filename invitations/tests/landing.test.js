'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {landing,links,sitemap}=require('../server/landing');
const templates=require('../server/catalog.json');
test('each invitation landing page is readable without JS and references actual samples',()=>{
 const titles=new Set();
 for(const key of links){
  const href='https://snera.in/invitations/'+key+'.html';
  assert.ok(sitemap(templates).includes('<loc>'+href+'</loc>'));
  const html=landing(key,templates,19900,true);
  assert.equal(html.match(/<h1>/g).length,1);
  assert.ok(html.includes('rel="canonical" href="'+href+'"'));
  assert.ok(html.includes('From ₹199'));
  assert.match(html, /class="snera-assisted-quote" href="https:\/\/wa\.me\/919407104122\?text=/);
  assert.ok(html.includes('No account needed to enquire.'));
  titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.equal(schema['@graph'][1].offers.price,199);
  assert.equal(schema['@graph'][0].url,href);
  for(const [,file] of html.matchAll(/src="(covers\/[^"]+)"/g))assert.ok(fs.existsSync(path.resolve(__dirname,'../public',file)));
 }
 assert.equal(titles.size,links.length);
 const disabled=landing('index',templates.slice(0,1),29900,false);
 assert.ok(!disabled.includes('"offers"')&&!disabled.includes('rajput-saga.webp'));
});

const {guides}=require('../server/guide-copy');
const {designCopy}=require('../server/design-copy');
const {createApp}=require('../server/app');
const {initialize,collection}=require('../server/db');
const {MemoryDB}=require('./memory-db');
const {duration}=require('../server/scenes');

test('every active template has an accurate scene plan, original guidance and a distinct poster',()=>{
 const seen=new Set(),posters=new Set();
 for(const t of templates){
  const copy=designCopy(t);
  assert.equal(copy.checklist.length,3);
  for(const value of [copy.intro,copy.tip]){
   assert.ok(value.length>40&&!seen.has(value),t.id);
   seen.add(value);
  }
  const file=fs.readFileSync(path.join(__dirname,'../public/covers',t.id+'.webp'));
  assert.equal(file.toString('ascii',8,12),'WEBP');
  posters.add(require('node:crypto').createHash('sha256').update(file).digest('hex'));
 }
 assert.equal(posters.size,templates.length);
});

test('crawl from the studio without scripts and verify URLs, metadata, links, prices, guides and withdrawals',async context=>{
 const db=new MemoryDB();
 await initialize(db);
 const app=createApp(db,require('../server/config'),{available:true});
 const server=app.listen(0,'127.0.0.1');
 await require('node:events').once(server,'listening');
 context.after(()=>server.close());
 const host='http://127.0.0.1:'+server.address().port+'/';
 const base='https://snera.in/invitations/';
 const read=async file=>{
  const res=await fetch(host+file);
  assert.equal(res.status,200,file);
  return res.text();
 };
 const xml=await read('sitemap.xml');
 const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
 assert.equal(urls.length,links.length+templates.length+2+Object.keys(guides).length);
 assert.equal(new Set(urls).size,urls.length);
 assert.equal(xml.match(/<image:loc>/g).length,templates.length);
 const queue=new Set(['index.html']),titles=new Set(),descriptions=new Set();
 for(const file of queue){
  const page=await read(file);
  assert.ok(urls.includes(base+file),file);
  assert.equal(page.match(/<h1>/g)?.length,1,file);
  assert.equal(page.match(/rel="canonical"/g)?.length,1);
  assert.ok(page.includes('rel="canonical" href="'+base+file+'"'),file);
  assert.ok(page.includes('property="og:url" content="'+base+file+'"'));
  const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
  assert.equal(schema[0].url,base+file);
  assert.equal(schema[0].mainEntity['@id'],schema[1]['@id']);
  titles.add(page.match(/<title>(.+?)<\/title>/)[1]);
  descriptions.add(page.match(/name="description" content="([^"]+)"/)[1]);
  for(const [,href] of page.matchAll(/href="([a-z0-9-]+\.html)"/g))queue.add(href);
  for(const [,img] of page.matchAll(/src="(covers\/[^"]+)"/g))assert.ok(fs.existsSync(path.join(__dirname,'../public',img)));
  if(file.startsWith('create-')){
   const id=file.slice(7,-5);
   assert.equal(schema[1]["@type"],"Product");
   assert.equal(schema[1].sku,"invite-"+id);
   assert.equal(schema[1].offers.url,base+file);
   assert.equal(schema[1].offers.priceCurrency,"INR");
   assert.equal(schema[1].additionalProperty.find(x=>x.name==="Scenes").value,page.match(/<li><small>/g).length);
   assert.ok(page.includes('href="index.html#editor/'+id+'"'),file);
   assert.equal(schema[1].offers.price,199);
   assert.equal(page.match(/<li><small>/g).length*6,duration(templates.find(t=>t.id===id)));
  }
 }
 assert.equal(queue.size,urls.length);
 assert.equal(titles.size,queue.size);
 assert.equal(descriptions.size,queue.size);
 assert.ok((await read('hindi-invitation-maker.html')).includes('<html lang="hi-IN">'));
 const docs=collection(db,'templates');
 const file='create-royal-vows.html';
 await docs.updateOne({id:'royal-vows'},{$set:{pricePaise:32150,name:'</script><b>unsafe</b>'}});
 const changed=await read(file);
 assert.ok(changed.includes('₹321.5') && changed.includes('"price":321.5') && !changed.includes('<b>unsafe</b>'));
 await docs.updateOne({id:'royal-vows'},{$set:{active:false}});
 for(const f of [file,'create-not-real.html','create-house.html/'])assert.equal((await fetch(host+f)).status,404,f);
 for(const f of ['sitemap.xml','invitation-templates.html','wedding-invitations.html','wedding-invitation-wording.html'])assert.ok(!(await read(f)).includes(file),f);
 const disabled=require('../server/landing').discover('create-house',templates,19900,false);
 assert.ok(!disabled.includes('"offers"') && disabled.includes('Checkout unavailable'));
});

test('every individual video design has an assisted quote independent of checkout',()=>{
 const {discover}=require('../server/landing');
 for(const enabled of [true,false]) for(const template of templates){
  const html=discover('create-'+template.id,templates,19900,enabled);
  assert.match(html,/class="snera-assisted-quote" href="https:\/\/wa\.me\/919407104122\?text=/);
  assert.ok(!html.includes('919009651839'),template.id);
 }
});
