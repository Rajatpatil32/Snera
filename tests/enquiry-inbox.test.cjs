'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Exercise the real handlers against isolated storage and transport doubles.
// No live database, third-party communication or customer data is needed.
function load(file, deps) {
  const ctx = { module:{}, console:{ warn(){} }, require:key=>{
    assert.ok(Object.hasOwn(deps,key), 'unexpected dependency '+key);
    return deps[key];
  }};
  vm.runInNewContext(readFileSync(path.join(__dirname, '../backend', file+'.js'),'utf8'),ctx);
  return ctx.module.exports;
}

function harness({mail=true, write=true, admin=true}={}) {
  const sent=[], notifications=[], rows=[], indexes=[], calls=[];
  const storage = {
    async createIndex(fields,opts) { indexes.push({fields,opts}); },
    async insertOne(data) {
      if (!write) throw Error('database unavailable');
      const id = String(rows.length+1).padStart(24,'0');
      rows.unshift({...data,_id:id});
      return {acknowledged:true,insertedId:id};
    },
    async updateOne(filter,update) { Object.assign(rows.find(r=>r._id===filter._id), update.$set); },
    find(filter,options) {
      calls.push({filter,options});
      const all = rows.filter(row=>+row.createdAt>+filter.createdAt.$gt && (!filter._id || row._id<String(filter._id.$lt)));
      return {sort(){return this;}, limit(n){return {toArray:async()=>all.slice(0,n)};}};
    }
  };
  const mongoose={connection:{readyState:1,db:{collection(name){
    assert.equal(name,'websiteenquiries');
    return storage;
  }}},Types:{ObjectId:class {constructor(id){this.id=id;} toString(){return this.id;}}}};
  const inbox = load('services/enquiryInbox',{mongoose});
  let post, get;
  const auth = ()=>{};
  const router = {
    post(url,fn){assert.equal(url,'/'); post=fn;},
    get(url,guard,fn){assert.equal(url,'/admin');assert.equal(guard,auth);get=fn;}
  };
  load('routes/enquiries',{
    express:{Router:()=>router}, '../services/enquiryInbox':inbox,
    '../middleware/auth':auth, '../models/Admin':{exists:async q=>admin && q._id==='a'.repeat(24) && q.adminId==='store'},
    '../services/adminAlerts':{ notify:async (...args)=>notifications.push(args) },
    '../services/checkoutReminders':{ cancel:async()=>{}, warn(){} },
    '../services/growth/outreach':{capture:async()=>{}},
    '../services/email':{sendEnquiryNotification:async data=>{sent.push(data);return mail;}},
  });
  const request = async(fn,req) => {
    const res = {
      code:200, headers:{},
      set(k,v){Object.assign(this.headers, typeof k==='string'?{[k]:v}:k);return this;},
      status(n){this.code=n;return this;},sendStatus(n){this.code=n;},
      json(body){this.body=JSON.parse(JSON.stringify(body));}
    };
    await fn(req,res);
    return res;
  };
  return {rows,sent,notifications,indexes,calls,inbox,
    submit:body=>request(post,{headers:{},ip:'127.0.0.1',body}),
    read:query=>request(get,{admin:{id:'a'.repeat(24),adminId:'store'},query:query||{}})};
}

const contact={source:'contact',name:'Sample',email:'buyer@example.invalid',message:'Please confirm the nozzle.',
  page:'/stl-files/keychains?ref=private#more',cartItems:'private',arbitrary:'private'};

test('web enquiries persist and trigger a generic alert even when the notification fails',async()=>{
  const h=harness({mail:false});
  const response=await h.submit(contact);
  assert.deepEqual(response.body,{ok:true,saved:true});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.rows[0].notified,false);
  assert.equal(h.rows[0].page,'/stl-files/keychains');
  assert.equal(h.rows[0].email,contact.email);
  assert.doesNotMatch(JSON.stringify(h.rows),/private/);
  assert.deepEqual(h.notifications,[['enquiry']]);
  assert.equal(h.indexes[0].opts.expireAfterSeconds,30*86400);
  assert.equal((await h.submit({...contact,email:'invalid'})).code,400);
  await h.submit({...contact,website:'robot'});
  assert.equal(h.sent.length,1);
  assert.equal(h.rows.length,1);
});

test('kit enquiries retain the public landing page and discard private paths and parameters',async()=>{
  const h=harness();
  const kit='/stl-files/hanuman-chalisa-mini-book';
  await h.submit({...contact,page:kit+'/?order=private#private'});
  assert.equal(h.rows[0].page,kit);
  assert.equal(h.sent[0].page,kit);
  await h.submit({...contact,page:kit+'/private'});
  assert.equal(h.rows[0].page,'/contact');
  assert.doesNotMatch(JSON.stringify([h.rows,h.sent]),/private/);
});

test('SMTP can cover a database outage, and a double failure retains the draft',async()=>{
  const mail=harness({write:false});
  assert.deepEqual((await mail.submit(contact)).body,{ok:true,saved:false});
  assert.equal(mail.rows.length,0);
  const failed=harness({write:false,mail:false});
  assert.equal((await failed.submit(contact)).code,503);
  assert.equal((await failed.submit({message:'Looking for a gift'})).code,503);
  assert.equal(failed.notifications.length,0);
});

test('access requires an existing admin and valid cursor. Older messages expire even before TTL cleanup',async()=>{
  const removed=harness({admin:false});
  assert.equal((await removed.read()).code,403);
  assert.equal(removed.calls.length,0);
  const h=harness();
  assert.equal((await h.read({before:{$ne:'x'}})).code,400);
  assert.equal(h.calls.length,0);
  await h.submit({message:'What is the size?',page:'/track-order/secret?email=secret'});
  assert.equal(h.rows[0].source,'chat');
  assert.equal(h.rows[0].page,undefined);
  for(let i=0;i<20;i++) await h.inbox.save({message:'Question '+i,ignored:'private'},'chat');
  h.rows.push({_id:'0'.repeat(24),message:'Expired',createdAt:new Date(0)});
  const first=await h.read();
  assert.equal(first.headers['Cache-Control'],'private, no-store');
  assert.equal(first.body.items.length,20);
  const second=await h.read({before:first.body.next});
  assert.equal(second.body.items.length,1);
  assert.equal(second.body.items[0].message,'What is the size?');
  assert.equal(second.body.next,null);
  assert.doesNotMatch(JSON.stringify([first.body,second.body]),/secret|private|Expired/);
});
