const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const vm = require('node:vm');
const {render} = require('../frontend/scripts/digital-market.cjs');
const base = path.resolve(__dirname,'../frontend/public');
const js = fs.readFileSync(path.join(base,'snera-market.js'),'utf8');
function visit(page, zone, values={}, digital=null, blocked=false, session=values) {
  const routes=[], renders=[], handlers={}, children=[];
  const location=new URL(page,'https://snera.in');
  location.replace=location.assign=url=>routes.push(url);
  const area=(store, name)=>({
    getItem:key=>store[key]||null,
    setItem:(key,value)=>{if(blocked===true || blocked===name)throw Error('Storage disabled'); store[key]=value;}
  });
  const window={localStorage:area(values,'local'),sessionStorage:area(session,'session'),location,
    history:{replaceState:(_,__,href)=>{location.href=new URL(href,location).href;}},
    Intl:{DateTimeFormat:()=>({resolvedOptions:()=>({timeZone:zone})})},
    addEventListener:(name,fn)=>{handlers[name]=fn;},setTimeout(){},
    SneraDigital:{render:data=>renders.push(data)}};
  const document={documentElement:{style:{},getAttribute:()=>digital},readyState:'complete',
    getElementById:id=>children.find(child=>child.id===id),
    createElement:()=>({style:{},children:[],setAttribute(){},appendChild(c){this.children.push(c);},
      addEventListener(){},remove(){children.pop();},showModal(){this.open=true;}}),
    body:{appendChild:child=>children.push(child)}};
  vm.runInNewContext(js,{window,document,URLSearchParams});
  return {routes,renders,handlers,children,location,api:window.SneraMarket};
}
const paths = {
  '/':'stl-kit','/product/phone-case':'stl-kit','/shop?q=phone':'stl-kit',
  '/collection/phone-cases-accessories':'stl-kit','/checkout':'stl-kit',
  '/stl-files/hanuman-chalisa-mini-book':'stl-kit','/stl-files/image-to-stl':'custom-stl',
  '/stl-files':'custom-stl','/invitations/create-wedding.html':'invitations',
  '/wedding-invitation-message':'invitations','/invitation-guides/birthday-invitation-wording':'invitations',
  '/product/personalized-video-invitation':'invitations',
  '/wedding-websites/rose':'wedding-websites','/invitations/weddings.html':'wedding-websites',
  '/custom-greetings':'greetings','/invitation-samples/newyear':'greetings'
};
test('keep domestic navigation and send international deep links to digital products only',()=>{
  for (const [url,slug] of Object.entries(paths)) {
    for(const zone of ['Asia/Kolkata','Asia/Calcutta']) assert.deepEqual(visit(url,zone).routes,[]);
    for(const zone of ['America/Los_Angeles','America/Vancouver','Asia/Dubai','Europe/London','Australia/Sydney'])
      assert.deepEqual(visit(url,zone).routes,['/digital/'+slug]);
    assert.deepEqual(visit(url,'America/New_York',{snera_market_v1:'IN'}).routes,[]);
    assert.deepEqual(visit(url,'Asia/Kolkata',{snera_market_v1:'CA'}).routes,['/digital/'+slug]);
  }
});
test('a country change in a second tab cannot replace an open quote or interrupt checkout',()=>{
  const shared={}, ca={}, india={};
  const quote=visit('/digital/invitations?market=CA','Asia/Kolkata',shared,'invitations',false,ca);
  assert.equal(quote.renders[0].market,'CA');
  const pay=visit('/checkout?market=IN','Asia/Kolkata',shared,null,false,india);
  assert.equal(shared.snera_market_v1,'IN');
  const changeElsewhere=v=>{
    v.handlers.storage?.({key:'snera_market_v1',newValue:shared.snera_market_v1});
    v.handlers.hashchange();
    v.api.check();
    v.handlers.pageshow({persisted:true});
  };
  changeElsewhere(quote);
  assert.deepEqual(quote.routes,[]);
  assert.equal(quote.renders.length,1);
  const kit=visit('/digital/stl-kit','Asia/Kolkata',shared,'stl-kit',false,ca);
  assert.equal(kit.renders[0].market,'CA');
  assert.equal(shared.snera_market_v1,'IN');
  kit.api.setMarket('US');
  changeElsewhere(pay);
  assert.deepEqual(pay.routes,[]);
  assert.equal(pay.api.isInternational(),false);
  assert.deepEqual(visit('/checkout','Asia/Kolkata',shared,null,false,india).routes,[]);
  quote.handlers.pageshow({persisted:true});
  assert.equal(quote.renders.at(-1).market,'US');
  assert.equal(quote.renders.length,2);
  assert.equal(shared.snera_market_v1,'US');
  // A new tab starts with the most recently chosen country. It keeps this
  // country on further page loads, even after the shared preference changes.
  const fresh={};
  assert.deepEqual(visit('/shop','Asia/Kolkata',shared,null,false,fresh).routes,['/digital/stl-kit']);
  kit.api.setMarket('IN');
  assert.equal(visit('/digital/greetings','Asia/Kolkata',shared,'greetings',false,fresh).renders[0].market,'US');
  assert.equal(shared.snera_market_v1,'IN');
});
test('deliberate URL and picker selections override saved values and repeated checks redirect only once',()=>{
  const shared={snera_market_v1:'WORLD'}, session={snera_market_v1:'US'};
  const kit=visit('/digital/stl-kit?mode=show%20gallery&market=CA#kit-previews','Asia/Kolkata',shared,'stl-kit',false,session);
  assert.equal(kit.renders[0].market,'CA');
  assert.equal(kit.location.search,'?mode=show%20gallery');
  assert.equal(kit.location.hash,'#kit-previews');
  kit.api.setMarket('WORLD');
  kit.api.check();
  assert.equal(kit.renders.at(-1).market,'WORLD');
  assert.equal(session.snera_market_v1,'WORLD');
  kit.location.search='?market=US';
  kit.api.check();
  assert.equal(kit.renders.at(-1).market,'US');
  kit.location.search='?market=unknown';
  kit.api.check();
  assert.equal(session.snera_market_v1,'US');
  const shop=visit('/shop','Asia/Kolkata',shared,null,false,session);
  shop.api.check();
  shop.handlers.hashchange();
  assert.deepEqual(shop.routes,['/digital/stl-kit']);
  const fallback=visit('/stl-files?market=CA&email=secret','Asia/Kolkata',shared,null,'session', {snera_market_v1:'IN'});
  assert.deepEqual(fallback.routes,['/digital/custom-stl?market=CA']);
  const localOnly=visit('/digital/stl-kit?market=CA&email=secret','Asia/Kolkata',shared,'stl-kit','session', {});
  shared.snera_market_v1='IN';
  localOnly.api.check();
  assert.deepEqual(localOnly.routes,[]);
  assert.equal(localOnly.renders[0].url('invitations'),'/digital/invitations?market=CA');
  const privateTab={};
  const onlyTab=visit('/digital/stl-kit?market=US','Asia/Kolkata',shared,'stl-kit','local',privateTab);
  assert.equal(onlyTab.renders[0].market,'US');
  assert.equal(privateTab.snera_market_v1,'US');
  assert.equal(shared.snera_market_v1,'IN');
});
test('country choice, device defaults, switching back, private navigation and blocked storage',()=>{
  const values={};
  const first=visit('/shop','UTC',values);
  assert.equal(first.children[0].open,true);
  first.children[0].children[2].onclick();
  assert.deepEqual(first.routes,['/digital/stl-kit']);
  assert.equal(values.snera_market_v1,'CA');
  const second=visit('/digital/stl-kit','Asia/Calcutta',values,'stl-kit');
  assert.equal(second.renders[0].market,'CA');
  second.api.setMarket('US');
  assert.equal(second.renders[1].market,'US');
  second.api.setMarket('IN');
  assert.deepEqual(second.routes,['/stl-files/hanuman-chalisa-mini-book']);
  assert.equal(values.snera_market_v1,'IN');
  assert.deepEqual(visit('/digital/invitations','America/Toronto',values,'invitations').routes,['/invitations/']);
  assert.deepEqual(visit('/digital/greetings','Asia/Kolkata',{},'greetings').routes,['/custom-greetings']);
  for(const [zone,market] of Object.entries({'America/Toronto':'CA','America/New_York':'US','Europe/Paris':'WORLD'})) {
    assert.equal(visit('/digital/invitations',zone,{},'invitations').renders[0].market,market);
  }
  const incognito=visit('/stl-files?market=US&email=secret#order','Asia/Calcutta',{},null,true);
  assert.deepEqual(incognito.routes,['/digital/custom-stl?market=US']);
  const session=visit('/invitations/#orders','Europe/London');
  session.location.hash='#templates';
  session.handlers.hashchange();
  assert.deepEqual(session.routes,['/digital/invitations']);
  assert.deepEqual(visit('/product/x?utm_campaign=private#details','America/Chicago').routes,['/digital/stl-kit']);
});
test('protect account routes, guest links, active payment and ZIP recovery',()=>{
  for (const url of ['/track-order','/order-success','/admin/mail','/invitations/#orders','/invitations/#project/abc',
    '/invitations/weddings.html?invite=abc','/invitations/wedding/guest.html','/invitations/wedding/celebrate.html',
    '/invitations/#reset/private','/invitations/weddings.html#orders']) {
    const v=visit(url,'America/New_York');
    assert.deepEqual(v.routes,[]);
    assert.deepEqual(v.children,[]);
  }
  for (const [key,route,row] of [
    ['snera_pending_store_order_v1','/checkout',{number:'SNR12345',at:Date.now()}],
    ['snera_chalisa_stl_v1','/stl-files/hanuman-chalisa-mini-book',{token:'a'.repeat(64),licence:'personal',created:Date.now()}]
  ]) {
    assert.deepEqual(visit(route,'America/Toronto',{[key]:JSON.stringify(row)}).routes,[]);
    assert.deepEqual(visit(route,'America/Toronto',{[key]:JSON.stringify({...row,created:1,at:1})}).routes,['/digital/stl-kit']);
  }
});
test('five independent canonical pages, no domestic offer markup, static fallback, idempotent Studio entry',t=>{
  const build=fs.mkdtempSync(path.join(tmpdir(),'digital-'));
  t.after(()=>fs.rmSync(build,{recursive:true,force:true}));
  for(const file of ['snera-help.js','snera-market.js']) fs.copyFileSync(path.join(base,file),path.join(build,file));
  for(const file of ['index.html','_shell.html','custom-greetings.html','guest.html']) fs.writeFileSync(path.join(build,file),'<head><meta charset="utf-8"></head>');
  const site='https://snera.in';
  const read=file=>fs.readFileSync(path.join(build,file),'utf8');
  render(build,site);
  const result=render(build,site);
  assert.equal(result.length,5);
  for(const entry of result) {
    const html=read(entry.path+'.html');
    assert.equal((html.match(/<h1>/g)||[]).length,1);
    assert.ok(html.includes('rel="canonical" href="'+site+entry.path+'"'));
    assert.match(html,/https:\/\/wa.me\/919407104122\?text=/);
    assert.doesNotMatch(html,/₹|\bINR\b|phone case|razorpay|add to cart|priceCurrency|aggregateRating|ratingCount/i);
    const data=JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(data.url,site+entry.path);
    assert.equal(data.primaryImageOfPage.contentUrl,entry.images[0]);
    for (const other of result) assert.ok(html.includes('href="'+other.path+'"'));
  }
  assert.ok(!read('guest.html').includes('snera-market'));
  for(const file of ['index.html','_shell.html','custom-greetings.html']) assert.equal(read(file).split('snera-market.js').length,2);
  assert.equal(read('snera-help.js').split(js).length,2);
  new vm.Script(read('snera-help.js'));
});
test('All daily designs remain readable in an unknown region and survive market changes',()=>{
  for (const page of require('../frontend/src/data/dailyPaths.json')){
    const unknown=visit(page,'UTC');
    assert.deepEqual(unknown.routes,[]);
    assert.equal(unknown.api.isIndia(),false);
    assert.equal(unknown.children.length,0);
    unknown.api.setMarket('IN');
    assert.deepEqual(unknown.routes,[page]);
    const domestic=visit(page+'?q=desk#details','Asia/Kolkata');
    domestic.api.setMarket('US');
    assert.deepEqual(domestic.routes,[page]);
    const blocked=visit(page+'?q=desk','America/New_York',{},null,true);
    blocked.api.setMarket('IN');
    assert.deepEqual(blocked.routes,[page+'?market=IN']);
  }
});
test('A restored daily page refreshes its print options only after a change to or from India',()=>{
  const page=require('../frontend/src/data/dailyPaths.json')[1];
  for (const [initial,next,refresh] of [['IN','US',true],['US','IN',true],['IN','IN',false],['CA','US',false]]){
    const tab={snera_market_v1:initial};
    const v=visit(page,'UTC',{},null,false,tab);
    v.api.setMarket(next);
    v.handlers.pageshow({persisted:true});
    assert.deepEqual(v.routes,refresh?[page,page]:[page]);
  }
});
