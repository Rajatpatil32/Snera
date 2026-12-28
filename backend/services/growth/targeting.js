'use strict';
const Product=require('../../models/Product');
const Collection=require('../../models/Collection');
const groups=[
 [/phone|airpod|charger|mobile|tablet/i,'mobile_phone electronics computer department_store','your accessory range'],
 [/car frame|automotive/i,'car car_repair car_parts car_wash motorcycle','customer handover gifts'],
 [/anime|manga/i,'comics games books toys college clothes','your anime community'],
 [/invitation|wedding/i,'events_venue event_management photographer bridal hotel','upcoming celebrations'],
 [/gift|raksha|photo|mug/i,'gift stationery florist photographer events_venue hotel cafe restaurant event_management','gifts for your customers or guests'],
 [/outerwear|mind things|hoodie|shirt|apparel|clothing/i,'clothes boutique college fitness_centre sports_centre department_store sports cafe event_management','your next merchandise selection'],
 [/.*/,'gift department_store event_management college','your next merchandise selection']
];
const types=new Set(groups.flatMap(g=>g[1].split(' ')));
async function catalogue(){
 const [products,collections]=await Promise.all([
  Product.find({isActive:true,price:{$gt:0}}).select('name slug category price sizes soldSizes productType').sort({slug:1}).lean(),
  Collection.find({}).select('name isActive products').lean()
 ]);
 const hidden=new Set(collections.filter(c=>!c.isActive).map(c=>c.name));
 const extra=new Map();
 for(const c of collections.filter(c=>c.isActive)){
  for(const id of c.products||[]){
   const key=String(id);
   if(!extra.has(key))extra.set(key,[]);
   extra.get(key).push(c.name);
  }
 }
 return products.filter(p=>p.name&&p.slug&&!hidden.has(p.category)&&(!p.sizes?.length||p.sizes.some(s=>!p.soldSizes?.includes(s))))
  .map(({_id,name,slug,category,price,productType})=>({name,slug,price,category,productType,
    collections:[...new Set([category,...(extra.get(String(_id))||[])].filter(Boolean))]}));
}
function rotation(products,history){
 const batch=new Map();
 const counts=new Map();
 const uses=new Map();
 function record(r,current=true){
  if(!r.segment||!r.productSlug)return;
  if(current) batch.set(r.segment,(batch.get(r.segment)||0)+1);
  counts.set(r.segment,(counts.get(r.segment)||0)+1);
  uses.set(r.productSlug,(uses.get(r.productSlug)||0)+1);
 }
 history.forEach(r=>record(r,false));
 const pairs=products.flatMap(p=>p.collections.map(segment=>{
  const rule=groups.find(([pattern])=>pattern.test(p.productType==='digital-invitation'?'invitation':segment)) ;
  const [,audience,pitch]=rule===groups.at(-1)?groups.find(([pattern])=>pattern.test(p.name)):rule;
  return {p,segment,audience:audience.split(' '),pitch};
 }));
 function choose(rows){
  const available=new Set(rows.map(r=>r.category));
  const options=pairs.filter(o=>o.audience.some(a=>available.has(a)));
  options.sort((a,b)=>(batch.get(a.segment)||0)-(batch.get(b.segment)||0)||(uses.get(a.p.slug)||0)-(uses.get(b.p.slug)||0)||
   (counts.get(a.segment)||0)-(counts.get(b.segment)||0));
  if(!options.length)return;
  const {p,segment,audience,pitch}=options[0];
  const index=rows.findIndex(r=>audience.includes(r.category));
  const [row]=rows.splice(index,1);
  const url=p.productType==='digital-invitation'?'https://snera.in/invitations/index.html':'https://snera.in/product/'+encodeURIComponent(p.slug);
  return {...row,segment,productSlug:p.slug,interest:p.name,
   proposal:'Hi '+row.name+' team, I’m Rajat from SNERA. Would '+p.name+' be a fit for '+pitch+' in '+row.city+'? Here’s the product: '+url+'\nMay I share options and pricing based on your requirements?'};
 }
 return {record,choose,audiences:new Set(pairs.flatMap(p=>p.audience))};
}
module.exports={catalogue,rotation,types};
