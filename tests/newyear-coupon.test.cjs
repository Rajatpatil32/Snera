const {test}=require('node:test'),assert=require('node:assert/strict');
const {priceOrder}=require('../backend/services/orderPricing');
const {packs}=require('../backend/services/packPricing');
const code='NEWYEAR10';
function quote(prices,clientTotal,couponCode=code) {
 const products=prices.map(([price],n)=>({_id:String(n),name:'Phone case',category:'Phone Cases & Accessories',price,sizes:['M'],sizePricing:[{size:'M',extraPrice:prices[n][2]||0}]}));
 return priceOrder({products,items:products.map((p,i)=>({productId:p._id,qty:prices[i][1]||1,price:p.price,size:'M'})),clientTotal,couponCode});
}
test('New Year coupon, authoritative India time, unit threshold, no stacking', t=>{
 const now=t.mock.method(Date,'now',()=>Date.parse('2026-12-25T00:00:00+05:30'));
 for(const [p,total,discount] of [[[[1000]],900,100],[[[1299]],1169.1,129.9],[[[999],[1999,2]],4597.2,399.8],[[[799],[999,2],[2499]],5046.1,249.9],[[[999,1,1]],900,100],[[[1000.05]],900.04,100.01]]) {
  const x=quote(p,total,' newyear10 ');
  assert.equal(x.ok,true,JSON.stringify(x));assert.equal(x.total,total);assert.equal(x.discount,discount);assert.equal(x.couponCode,code);assert.equal(x.shippingFee,0);
 }
 for (const bad of ['INVALID','NEWYEAR10 NEWYEAR10',[code],{code}]) assert(!quote([[1000]],900,bad).ok)
 assert(!quote([[799,3]],2397).ok);assert(!quote([[999.99]],999.99).ok)
 assert(!quote([[1999]],1).ok);assert(!quote([[1999]],null).ok);
 assert.equal(quote([[299]],398,'').total,398);
 assert.equal(quote([[1299]],1299,'').total,1299);
 const pack=packs[0];const p=pack.prices[10];
 const x=priceOrder({couponCode:code,items:[{productId:pack._id,price:p,qty:1,pack:{count:10,finish:'Keychain',later:pack.tags.includes('nfc'),surprise:true,designs:[],links:[]}}],clientTotal:p*.9});
 assert(x.ok,JSON.stringify(x));assert.equal(x.discount,p/10);
 for (const [time,valid] of [['2026-12-24T18:29:59.999Z',false],['2027-01-05T18:29:59.999Z',true],['2027-01-05T18:30:00Z',false]]) {
 now.mock.mockImplementation(()=>Date.parse(time));assert.equal(quote([[1000]],900).ok,valid);
 }
});
