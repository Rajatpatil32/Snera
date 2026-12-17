const test=require('node:test');
const assert=require('node:assert/strict');
const deps=require('node:module').createRequire(require.resolve('../backend/package.json'));
const db=deps('mongoose');
const crm=deps('./services/growth/outreach');
test('outreach deduplication, permission, suppression and verified net receipts',{skip:process.env.SNERA_LOCAL_MONGO_TESTS!=='true'},async t=>{
 await db.connect('mongodb://127.0.0.1:28947/snera_outreach_test');
 t.after(async()=>{await db.disconnect()});
 process.env.GROWTH_ENABLED='true';
 const phone='9000000001';
 await crm.add({phone:'+91 '+phone,name:'Fixture'});
 await assert.rejects(crm.add({phone,name:'Repeat'}),{status:409});
 await crm.capture({phone,message:'Need shirts'});
 const [r]=(await crm.list()).rows;
 assert.equal(r.latest,'Need shirts');
 const approve={action:'approve',channel:'phone',draft:'Hello',version:r.version};
 const id=String(r._id);
 await assert.rejects(crm.change(id,approve,'tester'),{status:400});
 await crm.change(id,{...approve,permission:true},'tester');
 await assert.rejects(crm.change(id,{...approve,permission:true},'tester'),{status:409});
 const link={stage:'Closed',orderNumber:'SNR12345',version:r.version+1};
 await assert.rejects(crm.change(id,link,'tester'),{status:400});
 const order=await deps('./models/Order').collection.insertOne({orderNumber:link.orderNumber,total:100,payment:{method:'cod',status:'paid'}});
 const receipts=deps('./models/GrowthReceipt').collection;
 await receipts.insertOne({orderId:order.insertedId,method:'cod',reference:'fixture',netPaise:9000,amountPaise:10000,refundedPaise:1000,paidAt:new Date()});
 await crm.change(id,link,'tester');
 assert.equal((await crm.list()).rows[0].net,9000);
 await receipts.updateOne({orderId:order.insertedId},{$set:{netPaise:0,refundedPaise:10000}});
 assert.equal((await crm.list()).rows[0].net,0);
 await crm.change(id,{stage:'Do not contact',version:r.version+2},'tester');
 await assert.rejects(crm.change(id,{...approve,version:r.version+3,permission:true},'tester'),{status:409});
});

test('one daily discovery batch, duplicate suppression, failure retry and approval boundaries',{skip:process.env.SNERA_LOCAL_MONGO_TESTS!=='true'},async t=>{
 await db.connect('mongodb://127.0.0.1:28947/discovery_fixture');
 t.after(async()=>db.disconnect());
 process.env.GROWTH_ENABLED='true';
 const {discover}=deps('./services/growth/discovery');
 await deps('./models/Product').collection.insertOne({name:'Photo mug',slug:'photo-mug',price:200,category:'Gifts',isActive:true});
 const day=new Date('2026-12-17T05:00Z');
 const items=Array.from({length:14},(_,i)=>({type:'node',id:i+1,tags:{name:'Fixture '+i,amenity:'cafe',email:'cafe'+i+'@example.org'}}));
 let calls=0;
 const lookup=async()=>{calls++;return items};
 await Promise.all([discover(day,lookup),discover(day,lookup)]);
 await discover(day,lookup);
 assert.equal(calls,1);
 const result=await crm.list();
 assert.equal(result.rows.length,10);
 assert.ok(result.rows.every(x=>x.proposal.includes(x.name)&&x.proposal.includes('Indore')&&!x.approvedAt));
 await discover(new Date(+day+86400000),async()=>{throw Error()});
 assert.equal((await crm.list()).discovery.status,'retry');
 await discover(new Date(+day+86400000+3700000),lookup);
 assert.equal((await crm.list()).rows.length,14);
});

test('catalogue rotation across collections, individual items and specialised audiences',()=>{
 const {rotation}=deps('./services/growth/targeting');
 const plan=rotation(['Phone Cases & Accessories','Phone Cases & Accessories','Anime','3D Car Frames','New range'].map((name,i)=>({collections:[name],name,slug:'product-'+i})),[]);
 const rows=['mobile_phone','electronics','books','car','department_store'].map(category=>({category,name:'Test',city:'Indore'}));
 const results=[];
 while(rows.length){
  const lead=plan.choose(rows);
  assert.ok(lead.proposal.includes('/product/'+lead.productSlug));
  plan.record(lead);
  results.push(lead);
 }
 assert.equal(new Set(results.slice(0,4).map(x=>x.segment)).size,4);
 assert.equal(new Set(results.map(x=>x.productSlug)).size,5);
 assert.equal(results.find(r=>r.category==='car').segment,'3D Car Frames');
});

test('operator can search another collection on the same day without reusing contacts',{skip:process.env.SNERA_LOCAL_MONGO_TESTS!=='true'},async t=>{
 await db.connect('mongodb://127.0.0.1:28947/manual_fixture');
 t.after(async()=>db.disconnect());
 process.env.GROWTH_ENABLED='true';
 const {discover}=deps('./services/growth/discovery');
 await deps('./models/Product').collection.insertMany(['Gifts','3D Car Frames'].map((category,i)=>({category,name:'Sample '+i,slug:'sample-'+i,price:500,isActive:true})));
 const day=new Date('2026-12-17T05:00Z');
 const sample=(id,shop)=>({type:'node',id,tags:{name:'Company '+id,shop,email:'group'+id+'@example.org'}});
 await discover(day,async()=>[sample(1,'gift')]);
 await discover(day,async()=>[sample(2,'gift'),sample(3,'car')],'3D Car Frames');
 for(let i=0;i<80&&(await crm.list()).discovery.status==='searching';i++)await new Promise(r=>setTimeout(r,20));
 const {rows,discovery}=await crm.list();
 assert.equal(rows.length,2);
 assert.deepEqual(discovery.groups,['3D Car Frames']);
 assert.equal(discovery.scheduledDay,'2026-12-17');
 await assert.rejects(discover(day,async()=>[],''),{status:429});
});
