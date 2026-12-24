'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {landing,links,sitemap,discover}=require('../server/landing');
const rows=require('../server/catalog.json');
test('every active video design has a second path beyond the directory',()=>{
 const pages=new Map(), base='https://snera.in/invitations/';
 for(const [,url] of sitemap(rows).matchAll(/<loc>([^<]+)<\/loc>/g)){
  const key=url.slice(base.length,-5);
  if(key==='weddings') continue;
  const html=(links.includes(key)?landing:discover)(key,rows,19900,true);
  assert.equal(html.match(/rel="canonical"/g)?.length,1);
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));
  assert.equal(html.match(/<h1>/g)?.length,1);
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
  assert.equal(graph[0].url,url);
  if(key.startsWith('create-')){
    assert.equal(graph[0].hasPart.length,2);
    for(const q of graph[0].hasPart) {
      assert.equal(q['@type'],'Question');
      assert.ok(html.includes(q.acceptedAnswer.text.replaceAll('&','&amp;').replaceAll("'",'&#39;')));
    }
    assert.ok(html.includes('mailto:contact@snera.in'));
  }
  pages.set(key,html);
 }
 for(const t of rows){
  const key='create-'+t.id;
  const incoming=[...pages].filter(([k,h])=>k!==key && h.includes('href="'+key+'.html"'));
  assert.ok(incoming.length>=2,key);
 }
 assert.ok(pages.get('create-emerald-elegance').includes('Explore wedding websites with online RSVP'));
 for (const [key,page] of pages) for(const [,target] of page.matchAll(/href="([a-z0-9-]+)\.html"/g))
  assert.ok(target==='weddings'||pages.has(target),key+' -> '+target);
});

test('sitemap deduplicates active rows and drops inactive designs',()=>{
 const xml=sitemap([rows[0],rows[0],{...rows[1],active:false}]);
 assert.equal(xml.split('/create-'+rows[0].id+'.html').length,2);
 assert.ok(!xml.includes('/create-'+rows[1].id+'.html'));
 assert.equal(xml.match(/<image:loc>/g).length,1);
});
