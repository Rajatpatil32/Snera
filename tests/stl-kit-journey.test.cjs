'use strict';
// Offline, no HTTP listener. SNERA_TEST_KIT is optional for denial tests and
// required for positive delivery. Never commit the private archive or live keys.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const vm=require('node:vm');
const {setup,digest}=require('./stl-kit-fixture.cjs');

const file=require.resolve('../frontend/src/components/StlKit.jsx');
const src=fs.readFileSync(file,'utf8');
const start=src.indexOf('const STORAGE =');
const end=src.indexOf('  return <div className="stl-kit">');
assert.ok(start>0 && end>start);
// Keep the actual hooks, offer check, consent conditions and handlers. Swap
// only the React imports and JSX view for a small, inspectable test surface.
const client=new vm.Script(src.slice(start,end).replace('export default function StlKit','function StlKit')+
  'return {offer,session,busy,message,saveUrl,accepted,setAccepted,canPay,pay,recheck,guardSave};\n}',{filename:file});
const realZip={skip:process.env.SNERA_TEST_KIT ? false : 'Set SNERA_TEST_KIT to verify the private archive'};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function journey(){
  const server=setup();
  server.payment.method='upi';
  const storage=new Map(), links=new Map(), attempts=[], events=[], calls=[], saved=[];
  const sim={server,storage,links,attempts,events,calls,saved};
  const tab={crypto:crypto.webcrypto,sessionStorage:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),
  },Razorpay:class{
    constructor(options){this.options=options;}
    on(event,fn){this.options[event]=fn;}
    open(){attempts.push(this.options);}
  }};
  let id=0;
  const document={body:{appendChild(){}},createElement:tag=>{
    if(tag!=='a') throw Error('Only local download links are supported');
    return {remove(){},click(){
      if(sim.blockAutomatic)throw Error('Direct user gesture required');
      saved.push({name:this.download,blob:links.get(this.href)});
    }};
  }};
  const URL={createObjectURL:blob=>{
    const link='blob:offline/'+(++id);
    links.set(link,blob);
    return link;
  },revokeObjectURL:url=>links.delete(url)};
  async function request(path,body,options={}){
    if(!['/stl-kit/status','/stl-kit/order','/stl-kit/download'].includes(path))throw Error('Unexpected route');
    const result=await server.run(path.slice('/stl-kit'.length),body && JSON.parse(JSON.stringify(body)));
    calls.push({path,status:result.code,reason:result.body?.code,fields:Object.keys(body||{}).sort(),zip:!!result.zip});
    const headers=Object.fromEntries(Object.entries(result.headers).map(([k,v])=>[k.toLowerCase(),v]));
    let data=result.body;
    if(options.responseType==='arraybuffer'){
      if(result.zip){
        options.onDownloadProgress?.({loaded:Math.floor(result.zip.length/2),total:result.zip.length});
        if(sim.dropTransfer)throw Error('Lost mobile connection after capture');
        data=Uint8Array.from(result.zip).buffer;
      }else data=new TextEncoder().encode(JSON.stringify(data)).buffer;
    }
    const response={data,headers,status:result.code};
    if(result.code>=400)throw {response};
    return response;
  }
  // Remounting resets pending UI state and SDK handlers. Only the original
  // tab's sessionStorage survives. No manually assigned canPay or busy flags.
  sim.reload=async()=>{
    sim.unmount?.();
    let cursor=0;
    const slots=[],cleanups=[];
    function useState(init){
      const i=cursor++;
      if(!(i in slots))slots[i]=typeof init==='function'?init():init;
      return [slots[i],value=>{slots[i]=value;}];
    }
    const scope=vm.createContext({
      window:tab,document,URL,Blob,ArrayBuffer,AbortController,TextDecoder,
      API:{get:(path,opts)=>request(path,undefined,opts),post:request},
      trackGrowth:name=>events.push(name),setTimeout:()=>++id,clearTimeout(){},
      useState,useRef:value=>useState({current:value})[0],
      useEffect(fn,deps){
        const i=cursor++,old=slots[i];
        if(!old||deps.some((d,k)=>!Object.is(old[k],d))){
          cleanups[i]?.();slots[i]=deps;cleanups[i]=fn();
        }
      },
    });
    client.runInContext(scope);
    sim.render=()=>{cursor=0;return scope.StlKit();};
    sim.unmount=()=>cleanups.forEach(fn=>fn?.());
    sim.render();
    await tick();
    const page=sim.render();
    assert.equal(page.offer?.available,true);
    assert.equal(page.offer.price,150);
    assert.equal(page.offer.licence,'personal');
  };
  sim.open=async()=>{
    await sim.reload();
    const first=sim.render();
    assert.equal(first.accepted,false);
    await first.pay();
    assert.equal(server.created,0);
    first.setAccepted(true);
    const accepted=sim.render();
    await Promise.all([accepted.pay(),accepted.pay()]);
    assert.equal(server.created,1);
    assert.equal(attempts.length,1);
    assert.equal(attempts[0].amount,15000);
    assert.equal(attempts[0].currency,'INR');
    assert.equal(attempts[0].order_id,server.row.orderId);
    assert.equal(sim.render().canPay,false);
  };
  sim.proof=()=>({
    razorpay_order_id:server.row.orderId,razorpay_payment_id:server.payment.id,
    razorpay_signature:crypto.createHmac('sha256',server.env.RAZORPAY_KEY_SECRET)
      .update(server.row.orderId+'|'+server.payment.id).digest('hex'),
  });
  return sim;
}

async function verifyBytes(blob){
  assert.equal(blob.type,'application/zip');
  assert.equal(blob.size,16755579);
  assert.equal(crypto.createHash('sha256').update(Buffer.from(await blob.arrayBuffer())).digest('hex'),digest);
}

test('UPI rejection then timeout retry the same order only after a consistent payment check',async()=>{
  const sim=journey();
  await sim.open();
  const {server,attempts,calls}=sim;
  for(const [reason,hint] of [['bank_account_invalid',/different linked account/],['payment_timed_out',/timed out/]]){
    const attempt=attempts.at(-1);
    server.attempts.push({...server.payment,id:'pay_failed'+attempts.length,status:'failed',captured:false,error_reason:reason});
    attempt['payment.failed']({error:{reason}});
    attempt.modal.ondismiss();
    assert.match(sim.render().message,hint);
    assert.equal(sim.render().canPay,false);
    server.remote={attempts:server.attempts.length+1};
    await sim.render().recheck();
    assert.equal(calls.at(-1).reason,'PAYMENT_PENDING');
    assert.equal(sim.render().canPay,false);
    server.remote={};
    await sim.render().recheck();
    assert.equal(calls.at(-1).reason,'PAYMENT_REQUIRED');
    assert.equal(sim.render().canPay,true);
    await sim.render().pay();
    assert.equal(attempts.at(-1).order_id,attempts[0].order_id);
  }
  assert.equal(attempts.length,3);
  assert.equal(server.row.status,'pending');
  assert.equal(server.created,1);
  assert.equal(calls.some(c=>c.zip),false);
  assert.equal(sim.links.size,0);
  assert.equal(sim.saved.length,0);
  assert.deepEqual(sim.events,['stl_order','stl_payment_failed','stl_payment_failed']);
  sim.unmount();
});

test('a late UPI callback takes the delivery lock before a simultaneous recheck even before capture',async()=>{
  const sim=journey();
  await sim.open();
  const {server,attempts,calls}=sim;
  Object.assign(server.payment,{status:'authorized',captured:false});
  server.attempts=[server.payment];
  attempts[0].modal.ondismiss();
  const dismissed=sim.render();
  const proof=sim.proof();
  await Promise.all([attempts[0].handler(proof),dismissed.recheck(),attempts[0].handler(proof)]);
  assert.equal(calls.filter(c=>c.path==='/stl-kit/download').length,1);
  assert.equal(calls.at(-1).reason,'PAYMENT_PENDING');
  assert.equal(calls.at(-1).zip,false);
  assert.equal(sim.render().busy,'');
  assert.equal(sim.render().canPay,false);
  assert.equal(sim.saved.length,0);
  sim.unmount();
});

test('UPI slow capture, lost transfer and same-tab recovery provide only the paid ZIP and revoke it after a refund',realZip,async()=>{
  const sim=journey();
  await sim.open();
  const {server,calls,attempts,links}=sim;
  Object.assign(server.payment,{status:'authorized',captured:false});
  server.attempts=[server.payment];
  await attempts[0].handler(sim.proof());
  assert.equal(calls.at(-1).reason,'PAYMENT_PENDING');
  assert.equal(calls.at(-1).zip,false);
  assert.equal(links.size,0);
  assert.equal(server.row.status,'pending');
  Object.assign(server.payment,{status:'captured',captured:true});
  sim.dropTransfer=true;
  await sim.render().recheck();
  assert.equal(server.row.status,'paid');
  assert.equal(links.size,0);
  assert.equal(sim.render().canPay,false);
  assert.deepEqual(sim.events,['stl_order']);
  sim.dropTransfer=false;
  sim.blockAutomatic=true;
  await sim.reload();
  const resumed=sim.render();
  assert.equal(resumed.canPay,false);
  assert.equal(resumed.session.reference,server.row.reference);
  await Promise.all([resumed.recheck(),resumed.recheck()]);
  assert.deepEqual(calls.at(-1).fields,['token']);
  assert.equal(sim.saved.length,0);
  const paid=sim.render();
  const tap={currentTarget:{href:paid.saveUrl},preventDefault(){this.blocked=true;}};
  paid.guardSave(tap);
  assert.ok(!tap.blocked);
  await verifyBytes(links.get(paid.saveUrl));
  server.payment.amount_refunded=15000;
  server.payment.refund_status='full';
  await paid.recheck();
  assert.equal(calls.at(-1).reason,'REVIEW');
  assert.equal(calls.at(-1).zip,false);
  assert.equal(links.size,0);
  paid.guardSave(tap);
  assert.equal(tap.blocked,true);
  assert.equal(server.created,1);
  assert.equal(attempts.length,1);
  assert.deepEqual(sim.events,['stl_order','stl_delivered']);
  sim.unmount();
});

test('late UPI success and a simultaneous recheck launch one verified ZIP download',realZip,async()=>{
  const sim=journey();
  await sim.open();
  const {server,attempts,calls,saved}=sim;
  server.attempts=[server.payment];
  attempts[0].modal.ondismiss();
  const dismissed=sim.render();
  assert.equal(dismissed.busy,'');
  const proof=sim.proof();
  await Promise.all([attempts[0].handler(proof),dismissed.recheck(),attempts[0].handler(proof)]);
  assert.equal(server.created,1);
  assert.equal(calls.filter(c=>c.zip).length,1);
  assert.equal(saved.length,1);
  assert.equal(saved[0].name,'SNERA-Hanuman-Chalisa-STL-Kit.zip');
  await verifyBytes(saved[0].blob);
  assert.deepEqual(sim.events,['stl_order','stl_delivered']);
  assert.ok(!JSON.stringify([...sim.storage]).includes(proof.razorpay_signature));
  sim.unmount();
  assert.equal(sim.links.size,0);
});
