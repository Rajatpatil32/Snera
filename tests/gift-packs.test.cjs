const {test}=require('node:test');
const assert=require('node:assert/strict');
const {priceOrder}=require('../backend/services/orderPricing');
const {packs}=require('../backend/services/packPricing');
const {buildManifest}=require('../backend/services/seoRender');
const [nfc,bag]=packs;
function line(p,count,finish='Keychain'){
  return {productId:p._id,qty:2,price:1,pack:{count,finish,designs:Array(count).fill(0),later:false,surprise:false,
    links:p===nfc?Array.from({length:count},(_,i)=>'https://example.org/'+'a'.repeat(320)+i):[]}};
}
test('verify all server prices, band quantities and long link assignments',()=>{
  for(const p of packs) for(const count of [1,3,5,10,20]) for(const finish of p===nfc?['Keychain']:['Keychain','Pink band','Black band']){
    const r=priceOrder({items:[line(p,count,finish)]});
    assert.ok(r.ok,r.errors.join(' '));
    assert.equal(r.subtotal,2*(p.prices[count]+(finish==='Keychain'?0:89*count)));
    assert.ok(r.priceAdjusted);
    if(p===nfc) assert.ok(r.items[0].customisation.endsWith('a'+(count-1)));
  }
});
test('incomplete or forged options are rejected',()=>{
  for(const change of [{count:2},{finish:'Pink band'},{links:[]},{designs:[999]},{designs:[]},{links:['<html>']}]) {
    const l=line(nfc,1);Object.assign(l.pack,change);
    assert.equal(priceOrder({items:[l]}).ok,false);
  }
});
test('mixed pack orders preserve configuration and match search offers',()=>{
  const a=line(nfc,3);Object.assign(a.pack,{surprise:true,designs:[],links:[],later:true});
  const order=priceOrder({items:[a,line(bag,5,'Black band')]});
  assert.equal(order.subtotal,2*(589+959+445));
  assert.equal(order.items[0].customisationLater,true);
  assert.equal(order.items[1].colour,'Black band');
  for(const p of packs){
    const {head}=buildManifest([],[]).pages.find(x=>x.path===p.path);
    assert.match(head,/"@type":"Product"/);
    for(const price of Object.values(p.prices))assert.ok(head.includes('"price":'+price));
  }
});
