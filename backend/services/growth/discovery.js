'use strict';
const db = require('mongoose');
const { enabled,problem } = require('./access');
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
const {types,catalogue,rotation}=require('./targeting');
function prospect(item,city){
 const t=item.tags||{};
 const category=[t.amenity,t.leisure,t.tourism,t.craft,t.office,t.shop].find(k=>types.has(k));
 const name=String(t.name||'').replace(/[\r\n]+/g,' ').trim();
 if(!category||!name||name.length>100||!['node','way','relation'].includes(item.type)||!Number.isSafeInteger(item.id))return;
 const phone=String(t['contact:phone']||t.phone||'').split(';')[0].replace(/[^0-9]/g,'').replace(/^(91|0)(?=\d{10}$)/,'');
 const email=String(t['contact:email']||t.email||'').split(';')[0].trim().toLowerCase();
 const row={name,city,category,source:'https://www.openstreetmap.org/'+item.type+'/'+item.id};
 if(/^[6-9]\d{9}$/.test(phone))row.phone=phone;
 if(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email)&&email.length<=180)row.email=email;
 return (row.email||row.phone)?row:null;
}
async function search(box, audiences){
 const fields={shop:'mobile_phone electronics computer department_store car car_repair car_parts motorcycle comics games books toys clothes gift stationery florist boutique sports bridal',amenity:'car_wash college cafe restaurant events_venue',leisure:'fitness_centre sports_centre',tourism:'hotel',craft:'photographer',office:'event_management'};
 const clauses=Object.entries(fields).map(([key,list])=>{
  const allowed=list.split(' ').filter(type=>audiences.has(type));
  return allowed.length?'nwr('+box+')["'+key+'"~"^('+allowed.join('|')+')$"][name][~"^(email|contact:email|phone|contact:phone)$"~"."];':'';
 }).join('');
 if(!clauses)return [];
 const query='[out:json][timeout:22];('+clauses+');out tags 800;';
 const fallback=['shop','amenity','leisure','tourism','craft','office'].filter(key=>fields[key].split(' ').some(t=>audiences.has(t))).slice(0,2);
 const queries=[query,...fallback.map(key=>'[out:json][timeout:20];nwr('+box+')[name][~"^(email|contact:email|phone|contact:phone)$"~"."]["'+key+'"~"^('+fields[key].split(' ').filter(t=>audiences.has(t)).join('|')+')$"];out tags 150;')];
 const found=new Map();let responded=false;
 for(const [index,data] of queries.entries()){
  const host=index?'maps.mail.ru/osm/tools/overpass':'overpass-api.de';
  try{
   const response=await fetch('https://'+host+'/api/interpreter?'+new URLSearchParams({data}),{
    redirect:'error',signal:AbortSignal.timeout(30000),headers:{'User-Agent':'SneraOutreach/1.0 (contact@snera.in)'}});
   if(!response.ok)continue;
   const body=await response.json();
   if(!body.remark&&Array.isArray(body.elements)){
    responded=true;
    if(index===0&&body.elements.length)return body.elements;
    for(const item of body.elements)found.set(item.type+':'+item.id,item);
   }
  }catch{}
 }
 if(responded)return [...found.values()];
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
async function discover(now=new Date(),lookup=search,manual=null){
 const requested=manual!==null;
 if(!enabled()||process.env.GROWTH_WORKER_DISABLED==='true'||process.env.GROWTH_DISCOVERY_DISABLED==='true'){
  if(requested)throw problem(503,'Discovery is disabled on the server.');
  return;
 }
 const local=new Date(+now+19800000);
 const day=local.toISOString().slice(0,10);
 const last=await runs.findOne({_id:'daily'});
 if(last?.status==='searching'&&last.next>now){
  if(requested)throw problem(409,'Search already running. Refresh to see progress.');
  return;
 }
 if(requested && last?.manualAfter>now)throw problem(429,'Please wait two minutes between searches.');
 if(!requested&&(last?.scheduledDay===day||last?.next>now||local.getUTCHours()<9&&last))return;
 const segment=requested?manual:'';
 const products=(await catalogue()).map(p=>({...p,collections:p.collections.filter(c=>!segment||segment===c)})).filter(p=>p.collections.length);
 if(!products.length&&requested)throw problem(400,'No eligible products in this group.');
 const cursor=last?.cursor||0;
 const lease=require('node:crypto').randomUUID();
 const state={day,lease,status:'searching',next:new Date(+now+600000),started:now,segment,count:0,duplicates:0,checked:0,groups:[],city:cities[cursor%cities.length][0]};
 if(requested)state.manualAfter=new Date(+now+120000);
 let claim;
 try{
  claim=await runs.updateOne({_id:'daily',...(last?{lease:last.lease}:{lease:{$exists:false}})},{$set:state},{upsert:!last});
 }catch(e){if(e.code!==11000)throw e}
 if(!claim?.modifiedCount&&!claim?.upsertedCount){
  if(requested)throw problem(409,'Another search just started.');
  return;
 }
 const execute=async()=>{
  const stats={count:0,duplicates:0,checked:0,groups:[],cursor};
  const searched=[];
  try{
   const plan=rotation(products,await contacts.find({segment:{$exists:true}},{projection:{segment:1,productSlug:1}}).toArray());
   const limit=requested?2:1;
   for(let n=0;n<limit;n++){
    const [city,box]=cities[stats.cursor++%cities.length];
    searched.push(city);
    stats.city=searched.join(', ');
    const rows=await rank((await lookup(box,plan.audiences)).map(i=>prospect(i,city)).filter(r=>r&&plan.audiences.has(r.category)));
    stats.checked+=rows.length;
    while(rows.length){
     const row=plan.choose(rows);
     if(!row)break;
     if(await contacts.findOne({$or:[{source:row.source},{name:row.name,city}]},{projection:{_id:1}})){stats.duplicates++;continue}
     try{await add(row,false,true)}catch(e){if(e.status!==409)throw e;stats.duplicates++;continue}
     plan.record(row);
     stats.count++;
     if(!stats.groups.includes(row.segment))stats.groups.push(row.segment);
     if(stats.count===10)break;
    }
    if(stats.count)break;
   }
   await runs.updateOne({_id:'daily',lease},{$set:{...stats,status:'complete',next:now,...(!requested?{scheduledDay:day}:{})}});
  }catch{
   await runs.updateOne({_id:'daily',lease},{$set:{...stats,status:requested?'failed':'retry',next:requested?now:new Date(+now+3600000)}});
  }
 };
 if(requested){setImmediate(()=>execute().catch(()=>console.warn('Discovery result unavailable')));return}
 await execute();
}
module.exports={discover,prospect};
