'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {landing,links,sitemap}=require('../server/landing');
const templates=require('../server/catalog.json');
test('each invitation landing page is readable without JS and references actual samples',()=>{
 const titles=new Set();
 for(const key of links){
  const href='https://snera.in/invitations/'+key+'.html';
  assert.ok(sitemap.includes('<loc>'+href+'</loc>'));
  const html=landing(key,templates,19900,true);
  assert.equal(html.match(/<h1>/g).length,1);
  assert.ok(html.includes('rel="canonical" href="'+href+'"'));
  assert.ok(html.includes('From ₹199'));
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
