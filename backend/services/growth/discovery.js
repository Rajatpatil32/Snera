'use strict';
const db = require('mongoose');
const { enabled } = require('./access');
const { add, paid } = require('./outreach');
const runs = db.connection.collection('growthdiscovery');
const contacts = db.connection.collection('growthleads');
const cities = [
 ['Indore','22.61,75.74,22.83,76.01'], ['Bhopal','23.12,77.29,23.35,77.56'],
 ['Ujjain','23.10,75.71,23.25,75.87'], ['Pune','18.43,73.72,18.64,73.99'],
 ['Jaipur','26.78,75.68,27.01,75.93'], ['Ahmedabad','22.94,72.45,23.14,72.71'],
 ['Nagpur','21.06,78.96,21.24,79.19'], ['Surat','21.10,72.72,21.30,72.95'],
 ['Bengaluru','12.88,77.51,13.05,77.71'], ['Mumbai','19.01,72.81,19.22,72.96']
];
const offers = new Map([
 ['cafe',['custom mugs','a small run of logo mugs for your café counter']],
 ['restaurant',['team T-shirts','matching printed shirts for your service team']],
 ['college',['college fest T-shirts','custom T-shirts for your next student event']],
 ['events_venue',['personalised gifts','personalised guest gifts for events at your venue']],
 ['fitness_centre',['gym T-shirts','branded T-shirts for trainers or member challenges']],
 ['sports_centre',['sports T-shirts','matching T-shirts for teams and coaches']],
 ['hotel',['custom mugs','branded mugs for guest rooms or welcome kits']],
 ['photographer',['photo gifts','personalised photo gifts as an add-on to your shoots']],
 ['event_management',['event T-shirts','branded crew T-shirts for your upcoming events']]
]);
function prospect(item,city){
 const t=item.tags||{};
 const category=[t.amenity,t.leisure,t.tourism,t.craft,t.office].find(k=>offers.has(k));
 const name=String(t.name||'').replace(/[\r\n]+/g,' ').trim();
 if(!category||!name||name.length>100||!['node','way','relation'].includes(item.type)||!Number.isSafeInteger(item.id))return;
 const [interest,pitch]=offers.get(category);
 const phone=String(t['contact:phone']||t.phone||'').split(';')[0].replace(/[^0-9]/g,'').replace(/^(91|0)(?=\d{10}$)/,'');
 const email=String(t['contact:email']||t.email||'').split(';')[0].trim().toLowerCase();
 const row={name,interest,city,category,source:'https://www.openstreetmap.org/'+item.type+'/'+item.id,
  proposal:'Hi '+name+' team, I’m Rajat from SNERA. Would you be interested in '+pitch+' in '+city+'? I can share a sample design and a quote based on quantity. Who would be the right person to ask?\nhttps://snera.in'};
 if(/^[6-9]\d{9}$/.test(phone))row.phone=phone;
 if(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email)&&email.length<=180)row.email=email;
 return (row.email||row.phone)?row:null;
}
async function search(box){
 const query='[out:json][timeout:20];nwr('+box+')[name][~"^(email|contact:email|phone|contact:phone)$"~"."][~"^(amenity|leisure|tourism|craft|office)$"~"^('+[...offers.keys()].join('|')+')$"];out tags 400;';
 for(const host of ['overpass-api.de','maps.mail.ru/osm/tools/overpass']){
  try{
   const limited='[out:json][timeout:20];nwr('+box+')[name][~"^(email|contact:email|phone|contact:phone)$"~"."]["amenity"~"^(cafe|restaurant|college|events_venue)$"];out tags 100;';
   const response=await fetch('https://'+host+'/api/interpreter?'+new URLSearchParams({data:host.startsWith("maps.")?limited:query}),{
    redirect:'error',signal:AbortSignal.timeout(35000),headers:{'User-Agent':'SneraOutreach/1.0 (contact@snera.in)'}});
   if(!response.ok)continue;
   const body=await response.json();
   if(!body.remark&&Array.isArray(body.elements))return body.elements;
  }catch{}
 }
 throw Error('Directory unavailable');
}
// Beta-binomial estimate of conversions per reviewed prospect. Unreviewed
// leads are not negative examples. New categories start with the prior.
async function rank(rows){
 const history=await contacts.find({category:{$exists:true},stage:{$nin:['New','Do not contact']}},
  {projection:{category:1,orderNumber:1}}).sort({updated:-1}).limit(1000).toArray();
 const sales=await paid(history.map(r=>r.orderNumber).filter(Boolean));
 const rates=new Map();
 for(const r of history){
  const a=rates.get(r.category)||[1,10];
  if(sales.has(r.orderNumber))a[0]++;
  a[1]++;
  rates.set(r.category,a);
 }
 const score=r=>{const [wins,n]=rates.get(r.category)||[1,10];return wins/n};
 return rows.sort((a,b)=>score(b)-score(a)||Number(!!b.email)-Number(!!a.email));
}
async function discover(now=new Date(),lookup=search){
 if(!enabled()||process.env.GROWTH_WORKER_DISABLED==='true'||process.env.GROWTH_DISCOVERY_DISABLED==='true')return;
 const local=new Date(+now+19800000);
 const day=local.toISOString().slice(0,10);
 const last=await runs.findOne({_id:'daily'});
 if(last?.day===day&&last.status==='complete'||last?.next>now||local.getUTCHours()<9&&last?.status==='complete')return;
 const cursor=last?.cursor||0;
 const [city,box]=cities[cursor%cities.length];
 const lease=require('node:crypto').randomUUID();
 try{
  const claim=await runs.updateOne({_id:'daily',...(last?{lease:last.lease}:{lease:{$exists:false}})},
   {$set:{day,lease,city,status:'searching',next:new Date(+now+600000),started:now}}, {upsert:!last});
  if(!claim.modifiedCount&&!claim.upsertedCount)return;
 }catch(e){if(e.code===11000)return;throw e}
 try{
  const rows=await rank((await lookup(box)).map(i=>prospect(i,city)).filter(Boolean));
  let count=0;
  for(const row of rows){
   if(await contacts.findOne({$or:[{source:row.source},{name:row.name,city}]},{projection:{_id:1}}))continue;
   try{await add(row,false,true);count++}catch(e){if(e.status!==409)throw e}
   if(count===10)break;
  }
  await runs.updateOne({_id:'daily',lease},{$set:{status:'complete',count,cursor:cursor+1,next:now}});
 }catch{
  await runs.updateOne({_id:'daily',lease},{$set:{status:'retry',next:new Date(+now+3600000)}});
 }
}
module.exports={discover,prospect};
