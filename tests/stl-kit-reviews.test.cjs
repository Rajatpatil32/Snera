'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {setup,token}=require('./stl-kit-fixture.cjs');
const {path:product,h1}=require('../backend/data/chalisaKit.json');
const fields={author:'आर्या',stars:4,text:'पाँच पन्ने आसानी से खुल जाते हैं।',consent:true};
const json=value=>JSON.parse(JSON.stringify(value));

function fixture(){
  const rows=[];
  const Review={
    async create(item){
      if(rows.some(r=>r._id===item._id))throw Object.assign(Error('duplicate'),{code:11000});
      rows.push({...item,createdAt:new Date()});
    },
    async aggregate(pipeline){
      const [filter,sort,facet]=json(pipeline);
      assert.deepEqual(filter,{$match:{product,state:'approved',consentAt:{$type:'date'},author:{$type:'string'}}});
      assert.deepEqual(sort,{$sort:{createdAt:-1}});
      assert.deepEqual(facet,{$facet:{
        totals:[{$group:{_id:null,count:{$sum:1},sum:{$sum:'$stars'}}}],
        reviews:[{$limit:10},{$project:{_id:0,author:1,stars:1,text:1}}]
      }});
      const visible=rows.filter(r=>r.product===product&&r.state==='approved'&&r.consentAt instanceof Date&&typeof r.author==='string')
        .sort((a,b)=>b.createdAt-a.createdAt);
      return [{totals:visible.length?[{count:visible.length,sum:visible.reduce((n,r)=>n+r.stars,0)}]:[],
        reviews:visible.slice(0,10).map(({author,stars,text})=>({author,stars,text}))}];
    },
    find({state}){
      return {select(columns){
        assert.equal(columns,'name author stars text');
        return this;
      },sort(){return this;},skip(){return this;},limit(){return this;},
      lean:async()=>rows.filter(r=>r.state===state).map(({_id,name,author,stars,text})=>({_id,name,author,stars,text}))};
    },
    async updateOne(filter,change){
      const allowed=filter.state.$in||[filter.state];
      const row=rows.find(item=>item._id===filter._id&&allowed.includes(item.state));
      if(row)row.state=change.$set.state;
      return {matchedCount:row?1:0};
    }
  };
  const s=setup({Review});
  s.rows=rows;
  s.submit=(changes={},origin)=>s.run('/reviews',{token,...fields,...changes},origin);
  s.public=()=>s.run('/reviews');
  s.capture=async()=>{await s.buy();s.attempts=[s.payment];};
  s.Review=Review;
  return s;
}

// Use the real admin handlers while keeping auth and MongoDB offline.
function moderator(Review){
  const src=fs.readFileSync(require.resolve('../backend/routes/orders'),'utf8');
  const targets={};
  const auth=()=>{};
  const router={get:(route,...fns)=>targets[route]=fns,patch:(route,...fns)=>targets[route]=fns};
  const body=src.slice(src.indexOf("router.get('/reviews/admin'"),src.indexOf('// POST /api/orders/track'));
  vm.runInNewContext(body,{Review,auth,router});
  return async(id,state)=>{
    const [middleware,handler]=targets[id?'/reviews/admin/:id':'/reviews/admin'];
    assert.equal(middleware,auth);
    const res={set(){return this;},json(data){this.result=json(data);},sendStatus(code){this.result=code;}};
    await handler({query:{state},body:{state},params:{id}},res);
    return res.result;
  };
}

test('only an unrefunded capture can submit, without an extra checkout or ZIP transfer',async()=>{
  const s=fixture();
  assert.deepEqual(json((await s.public()).body),{count:0,average:0,reviews:[]});
  assert.equal((await s.submit()).code,404);
  await s.buy();
  assert.equal((await s.submit()).code,402);
  s.attempts=[s.payment];
  Object.assign(s.payment,{status:'authorized',captured:false});
  assert.equal((await s.submit()).body.code,'PAYMENT_PENDING');
  Object.assign(s.payment,{status:'captured',captured:true});
  s.access=false;
  assert.equal((await s.submit()).code,503);
  s.access=true;
  for(const change of [{mode:'test'},{amount:14999},{amount_refunded:100},{refund_status:'full'}]){
    const original={...s.payment};
    Object.assign(s.payment,change);
    assert.equal((await s.submit()).body.code,'REVIEW');
    for(const field in change)delete s.payment[field];
    Object.assign(s.payment,original);
  }
  assert.equal((await s.submit({token:'a'.repeat(63)+'b'})).code,404);
  s.row.createdAt=new Date(Date.now()-8*86400000);
  assert.equal((await s.submit()).code,410);
  assert.equal(s.rows.length,0);
  assert.equal(s.created,1);
});

test('validation rejects private details, identifiers, extra fields, invalid consent and invalid content',async()=>{
  const s=fixture();
  await s.capture();
  const invalid=[{consent:false},{consent:'true'},{consent:undefined},{stars:0},{stars:6},{stars:4.1},{stars:'5'},
    {state:'approved'},{product:'other'},{text:'short'},{text:'a'.repeat(201)},{text:{}},{author:'A'},
    {author:'A'.repeat(41)},{author:'Name 11'},{author:'abc@example.org'},{author:'example.com'},
    {author:'<script>'},{author:null},{text:'Test: a＠example.org'},{text:'Test www.example.org'},
    {text:'Read https://example.invalid'}, {text:'Reach me on +91-98765-43210'},
    {text:'Ph: ९८७६५ ४३२१०'},{text:'Test: <img src=x>'},{text:'Test '+s.row.reference},
    {text:'Ref '+s.row.reference.split('').join(' ')},{text:'Payment '+s.payment.id},
    {text:'Order '+s.row.orderId},{text:'Here is my key '+token},{text:'Here is my id '+s.row._id}];
  for(const body of invalid){
    const result=await s.submit(body);
    assert.equal(result.code,400,JSON.stringify(Object.keys(body)));
    assert.equal(result.body.code,'INVALID');
  }
  assert.equal((await s.submit({},'https://example.invalid')).code,400);
  assert.equal(s.rows.length,0);
  const good=await s.submit({author:"  J. O’Neil-Smith  ",text:'The guide was clear for the 0.4 mm nozzle.'});
  assert.equal(good.code,201);
  assert.equal(s.rows[0].author,'J. O’Neil-Smith');
});

test('one pending submission per verified order, visible only after the existing admin approves it',async()=>{
  const s=fixture(),admin=moderator(s.Review);
  await s.capture();
  const responses=await Promise.all([s.submit(),s.submit()]);
  assert.deepEqual(responses.map(r=>r.code).sort(),[201,409]);
  assert.deepEqual(json(responses.find(r=>r.code===201).body),{submitted:true});
  assert.equal(responses.find(r=>r.code===409).body.code,'ALREADY_REVIEWED');
  assert.equal(s.rows.length,1);
  const row=s.rows[0];
  assert.match(row._id,/^stl:[a-f0-9]{64}$/);
  assert.equal(row.state,'pending');
  assert.ok(row.consentAt instanceof Date);
  for(const value of [token,s.row._id,s.row.reference,s.row.orderId,s.row.paymentId])assert.ok(!JSON.stringify(row).includes(value));
  assert.equal((await s.public()).body.count,0);
  const physical={_id:'existing',name:'Printed keychain',stars:3,text:'A separate product.'};
  s.rows.push({...physical,product:'physical',state:'pending'});
  const queue=await admin();
  assert.equal(queue[0].name,h1+' · '+fields.author);
  assert.deepEqual(queue[1],physical);
  assert.equal(await admin(row._id,'approved'),204);
  assert.deepEqual(json((await s.public()).body),{count:1,average:4,reviews:[{author:fields.author,stars:4,text:fields.text}]});
  assert.equal(await admin(row._id,'rejected'),204);
  assert.equal((await s.public()).body.count,0);
  assert.equal((await s.submit()).body.code,'ALREADY_REVIEWED');
  assert.equal(s.created,1);
});

test('public results publish only the newest ten, with a rounded rating across all approved kit reviews',async()=>{
  const s=fixture();
  const draft={product,author:'Buyer',stars:5,text:'A sample comment.',consentAt:new Date(),createdAt:new Date(),state:'approved'};
  for(let i=0;i<11;i++)s.rows.push({...draft,_id:String(i),createdAt:new Date(i),stars:i?5:1,author:'Buyer '+i});
  for(const change of [{product:'physical'},{state:'pending'},{state:'rejected'},{consentAt:null},{author:undefined}])s.rows.push({...draft,...change});
  const result=await s.public();
  assert.equal(result.code,200);
  assert.match(result.headers['Cache-Control'],/no-store/);
  assert.equal(result.body.count,11);
  assert.equal(result.body.average,4.64);
  assert.equal(result.body.reviews.length,10);
  assert.equal(result.body.reviews[0].author,'Buyer 10');
  assert.equal(result.body.reviews.at(-1).author,'Buyer 1');
  assert.deepEqual(Object.keys(result.body.reviews[0]).sort(),['author','stars','text']);
});
