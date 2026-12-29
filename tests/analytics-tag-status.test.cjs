'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const deps=require('node:module').createRequire(require('node:path').resolve(__dirname,'../backend/package.json'));
const express=deps('express'), mongoose=deps('mongoose'), request=deps('supertest');
const crypto=require('node:crypto');
const endpoint='/api/store-traffic/tag-status';
const app=express();
app.use('/api',deps('./routes/storeTraffic').router);
const accepted={consent:true,status:'loaded'};
const post=(data=accepted,headers={})=>request(app).post(endpoint).set({Origin:'https://snera.in',...headers}).send(data);

test('tag diagnostics refuse arbitrary fields, identifiers, paths, unconsented and invalid results',async()=>{
  for (const data of [{},[],{...accepted,consent:false},{...accepted,consent:1},
      {...accepted,session:'user'},{...accepted,slug:'some-page'},{...accepted,status:'page_view'},
      {...accepted,status:['loaded']},{...accepted,status:'$set'}]) await post(data).expect(400);
  for(const headers of [{Origin:'https://unrelated.example'},{DNT:'1'},{'Sec-GPC':'1'},
      {'User-Agent':'Googlebot'},{Authorization:'Bearer invalid'}]) await post({},headers).expect(204);
  process.env.STORE_TRAFFIC_ENABLED='false';
  try {await post({}).expect(204);} finally {delete process.env.STORE_TRAFFIC_ENABLED;}
});
test('only anonymous daily results are retained and the admin shows them separately from visits',
  {skip:process.env.SNERA_LOCAL_MONGO_TESTS!=='true'},async t=>{
  const database='snera_test_tag_'+crypto.randomBytes(10).toString('hex');
  await mongoose.connect('mongodb://127.0.0.1:28947/'+database,{directConnection:true,
    serverSelectionTimeoutMS:3000,autoIndex:false,autoCreate:false});
  t.after(async()=>{try{if(mongoose.connection.name===database) await mongoose.connection.dropDatabase();}
    finally{await mongoose.disconnect();delete process.env.JWT_SECRET;}});
  const admin=deps('./models/Admin');
  process.env.JWT_SECRET=crypto.randomBytes(40).toString('hex');
  const identity={_id:new mongoose.Types.ObjectId(),adminId:'local-fixture'};
  await admin.collection.insertOne(identity);
  const token=deps('jsonwebtoken').sign({id:String(identity._id),adminId:identity.adminId},process.env.JWT_SECRET);
  const url='/api/admin/store-traffic';
  const report=()=>request(app).get(url).set('Authorization','Bearer '+token);
  await request(app).get(url).expect(401);
  const before=(await report().expect(200)).body;
  assert.deepEqual(before.tagLoads,[]);
  await Promise.all([post().expect(204),post().expect(204),post({...accepted,status:'failed'}).expect(204)]);
  await post(accepted,{DNT:'1'}).expect(204);
  const model=mongoose.model('AnalyticsTagDay');
  const rows=await model.find({}).lean();
  assert.equal(rows.length,1);
  assert.deepEqual(Object.keys(rows[0]).sort(),['_id','expiresAt','failed','loaded']);
  const day=new Date(Date.now()+19800000).toISOString().slice(0,10);
  assert.equal(+rows[0].expiresAt,Date.parse(day+'T00:00:00+05:30')+90*86400000);
  assert.ok((await model.collection.indexes()).some(i=>i.key.expiresAt&&i.expireAfterSeconds===0));
  await model.create({_id:'2000-01-01',loaded:10,failed:3});
  const after=(await report().expect(200)).body;
  assert.deepEqual(after.tagLoads,[{day,loaded:2,failed:1}]);
  assert.deepEqual({...after,tagLoads:[]},before);
  assert.equal(await mongoose.model('StoreTraffic').countDocuments(),0);
});
