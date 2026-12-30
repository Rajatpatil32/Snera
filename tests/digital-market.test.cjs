const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const vm = require('node:vm');
const {render} = require('../frontend/scripts/digital-market.cjs');
const base = path.resolve(__dirname,'../frontend/public');
const js = fs.readFileSync(path.join(base,'snera-market.js'),'utf8');
function visit(page, zone, values={}, digital=null, blocked=false) {
  const routes=[], renders=[], handlers={}, children=[];
  const location=new URL(page,'https://snera.in');
  location.replace=location.assign=url=>routes.push(url);
  const area={
    getItem:key=>values[key]||null,
    setItem:(key,value)=>{if(blocked)throw Error('Storage disabled'); values[key]=value;}
  };
  const window={localStorage:area,sessionStorage:area,location,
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
