'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {landing, links, discover, sitemap}=require('../server/landing');
const templates=require('../server/catalog.json');
const hub=fs.readFileSync(path.join(__dirname,'../public/weddings.html'),'utf8');
const base='https://snera.in/invitations/';
const messageLink='href="/wedding-invitation-message"';
const graph=page=>JSON.parse(page.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
const render=(key, rows=templates, enabled=true)=>key==='weddings'?hub:
  (links.includes(key)?landing:discover)(key,rows,19900,enabled);

test('wedding website collection links every design and preserves preview and checkout',()=>{
  const [page,list,service,crumbs]=graph(hub);
  assert.equal(page['@type'],'CollectionPage');
  assert.equal(page.mainEntity['@id'],list['@id']);
  assert.equal(page.about['@id'],service['@id']);
  assert.equal(page.breadcrumb['@id'],crumbs['@id']);
  assert.equal(list['@type'],'ItemList');
  assert.deepEqual(service.offers,{'@type':'Offer',url:page.url,price:1599,priceCurrency:'INR'});
  assert.equal(list.numberOfItems,5);
  assert.equal(list.itemListElement.length,5);
  const ids=['royal','desert-rose','lotus-morning','noor','salt-and-silk'];
  for(const [i,id] of ids.entries()){
    const row=list.itemListElement[i];
    const href='/wedding-websites/'+(id==='royal'?'royal-udaipur':id);
    assert.equal(row.position,i+1);
    assert.equal(row.url,'https://snera.in'+href);
    assert.ok(hub.includes('href="'+href+'">'+row.name.replaceAll('&','&amp;')+'</a>'));
    assert.ok(hub.includes('data-do=demo data-id="'+id+'"'));
    assert.ok(hub.includes('data-do=choose data-id="'+id+'"'));
  }
  assert.ok(hub.includes('<dialog id=checkout') && hub.includes('wedding/studio.js'));
  assert.ok(hub.includes(messageLink) && hub.includes('href="wedding-invitations.html"'));
  assert.doesNotMatch(hub,/invite=|\?token=|personalized-video-invitation/);
});

test('public pages have one canonical, help widget and matching graph with unique metadata',()=>{
  const urls=[...sitemap(templates).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const canonicalSet=new Set(urls),titles=new Set(),descs=new Set();
  for(const url of urls){
    const key=url.slice(base.length,-5);
    const html=render(key);
    assert.equal(html.split('rel="canonical"').length,2,key);
    assert.ok(html.includes('rel="canonical" href="'+url+'"'),key);
    assert.equal(html.split('src="/snera-help.js"').length,2,key);
    const [page,entity]=graph(html);
    assert.equal(page.mainEntity['@id'],entity['@id'],key);
    assert.equal(page.url,url,key);
    titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
    descs.add(html.match(/name="description" content="([^"]+)"/)[1]);
    for(const [,target] of html.matchAll(/href="([a-z0-9-]+\.html)(?:#[^"]*)?"/g))
      assert.ok(canonicalSet.has(base+target),key+' -> '+target);
  }
  assert.equal(titles.size,urls.length);
  assert.equal(descs.size,urls.length);
});

test('wedding discovery only references active video designs and their current starting languages',()=>{
  const disabled=new Set(['reception','marathi-mangal','tamil-temple','royal-vows']);
  const rows=templates.map(t=>disabled.has(t.id)?{...t,active:false}:t);
  const video=render('wedding-invitations',rows);
  const [page,service]=graph(video);
  assert.equal(service.offers.price,199);
  assert.equal(page.mentions.numberOfItems,rows.filter(t=>t.active!==false && t.category.includes('Wedding')).length);
  for(const id of disabled)assert.ok(!video.includes('create-'+id+'.html'));
  for(const row of page.mentions.itemListElement)assert.ok(video.includes('href="'+row.url.slice(base.length)+'"'));
  assert.ok(video.includes('href="create-reception-luxe.html"'));
  assert.ok(video.includes('Event schedule') && video.includes('sangeet'));
  assert.doesNotMatch(video,/create-sangeet|sangeet-invitations/);
  const off=render('wedding-invitations',rows,false);
  assert.equal(graph(off)[1].offers,undefined);
  assert.doesNotMatch(off,/Buy the HD MP4|₹/);
  for(const key of ['wedding-invitations','save-the-date','haldi-mehndi-invitations','engagement-invitations',
    'wedding-invitation-wording','hindi-invitation-maker','whatsapp-invitation-message','create-reception-luxe'])
    assert.equal(render(key).split(messageLink).length,2,key);
});

test('language-specific video wording follows live labels and remains safe when edited',()=>{
  for(const [id,lang] of [['marathi-mangal','mr-IN'],['gujarati-ganesh','gu-IN'],['tamil-temple','ta-IN'],['nikah-noor','ur-IN']]){
    const key='create-'+id;
    const tag='<blockquote lang="'+lang+'" dir="auto">';
    assert.ok(render(key).includes(tag),id);
    const rows=templates.map(t=>t.id===id?{...t,language:'English',name:'</script><b>invalid</b>'}:t);
    assert.ok(!render(key,rows).includes(tag));
    assert.ok(!render('wedding-invitations',rows).includes('<b>invalid</b>'));
    assert.ok(graph(render('wedding-invitations',rows))[0].mentions.itemListElement.length);
  }
});
