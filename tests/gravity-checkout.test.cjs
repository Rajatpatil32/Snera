'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');

const kitCode = fs.readFileSync(require.resolve('../backend/routes/stlKit.js'), 'utf8');
const paymentCode = fs.readFileSync(require.resolve('../backend/services/payment.js'), 'utf8');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
// An empty ZIP fixture exercises the real digest and length checks without any paid CAD.
const zip = Buffer.from('504b0506' + '00'.repeat(18), 'hex');
const digest = sha(zip);
const token = 'a'.repeat(64);
const purchase = {token, licence:'personal'};

function Router() {
  const handlers = {}, shared = [];
  return {
    handlers, shared,
    use(fn) { if (fn.length === 3) shared.push(fn); },
    post(path, ...f) { handlers['POST ' + path] = f; },
    get(path, ...f) { handlers['GET ' + path] = f; },
  };
}

// Run the actual route and payment service in isolation. Only the SDK, external
// reads, persistence and middleware are simulated. Nothing uses the host env.
function setup() {
  const env = {RAZORPAY_KEY_ID:'rzp_live_fixture', RAZORPAY_KEY_SECRET:crypto.randomBytes(32).toString('hex')};
  const s = {
    asset:Buffer.from(zip), created:0, attempts:[], reads:0, requests:[],
    payment:{id:'pay_example', order_id:'order_example', amount:30000, currency:'INR',
      amount_refunded:0, status:'captured', captured:true},
  };
  const matches = q => s.row && Object.entries(q).every(([key,v]) => s.row[key] === v);
  const orders = {
    async createIndexes() {},
    async insertOne(row) {
      if (s.row) throw Object.assign(Error(), {code:11000});
      s.row = structuredClone(row);
    },
    async findOne(q) { return matches(q) ? structuredClone(s.row) : null; },
    async updateOne(q,u) {
      if (!matches(q)) return {modifiedCount:0};
      Object.assign(s.row, u.$set);
      return {modifiedCount:1};
    },
  };
  const assets = {};
  const connection = {readyState:1, collection(name) {
    if (name === 'stlorders') return orders;
    assert.equal(name, 'stlassets');
    return assets;
  }};
  const fetch = async (url, opts) => {
    assert.equal(opts.method, 'GET');
    assert.equal(opts.redirect, 'error');
    const root = 'https://api.razorpay.com/v1/';
    assert.ok(url.startsWith(root));
    const path = url.slice(root.length);
    s.requests.push(path);
    if (s.offline) return {ok:false};
    if (/^orders\?count=1&receipt=STLCHECK[a-f0-9]{16}$/.test(path)) return {ok:true};
    if (path === 'orders/order_example/payments')
      return {ok:true, json:async () => ({items:s.attempts, count:s.attempts.length})};
    if (path === 'orders/order_example') return {ok:true, json:async () => ({
      id:'order_example', receipt:s.row.reference, amount:30000, currency:'INR', attempts:s.attempts.length,
      amount_paid:0, amount_due:30000, status:s.attempts.length ? 'attempted' : 'created', ...s.remote,
    })};
    assert.equal(path, 'payments/pay_example');
    return {ok:true, json:async () => structuredClone(s.payment)};
  };
  class Razorpay {
    constructor() {
      this.orders = {create:async ({amount,currency,receipt}) => {
        s.created++;
        assert.equal(amount, 30000);
        assert.equal(currency, 'INR');
        assert.match(receipt, /^STL-[A-F0-9]{24}$/);
        return {id:'order_example', currency, amount, amount_due:amount, amount_paid:0,
          status:'created', receipt, ...s.createdOverride};
      }};
    }
  }
  function load(code, modules) {
    const context = {Date, Buffer, AbortSignal, fetch, process:{env}, module:{exports:{}}, require(key) {
      assert.ok(Object.hasOwn(modules,key), key);
      return modules[key];
    }};
    vm.runInNewContext(code, context);
    return context.module.exports;
  }
  const payment = load(paymentCode, {crypto, razorpay:Razorpay});
  const pass = (_req,_res,next) => next();
  s.chalisa = load(kitCode, {
    'node:crypto':crypto, 'node:fs':{}, express:{Router, json:() => pass}, mongoose:{connection},
    '../models/StoreReview':{}, '../services/stlReviews':{}, '../middleware/requestLimit':() => pass,
    '../services/payment':payment,
  });
  s.gravity = s.chalisa.forGravity({price:require('../backend/data/gravityKit.json').price, digest, bytes:zip.length, async read(files) {
    assert.equal(files, assets);
    s.reads++;
    s.duringRead?.();
    return s.asset;
  }});
  // Use identical bytes for both mocked assets. Equal digests and prices must
  // still not allow an order for either product to unlock its sibling.
  s.pocket = s.chalisa.forPocket5({price:300, digest, bytes:zip.length, async read(files) {
    assert.equal(files, assets);
    s.reads++;
    s.duringRead?.();
    return s.asset;
  }});
  s.run = async (path, body, {router=s.gravity, origin='https://snera.in', query={}}={}) => {
    const req = {body, query, get:() => origin, is:() => true};
    const res = {code:200, headers:{}, status(n) { this.code=n; return this; },
      json(data) { this.body=structuredClone(data); },
      set(obj) { Object.assign(this.headers,obj); return this; }, end(buf) { this.zip=buf; }};
    const f = [...router.shared, ...router.handlers[(body ? 'POST ' : 'GET ') + path]];
    let pending;
    const next = () => {
      const result = f.shift()(req,res,next);
      if (result) pending = result;
      return result;
    };
    next();
    await pending;
    return res;
  };
  s.buy = () => s.run('/order', purchase);
  s.download = (extra={}) => s.run('/download', {token,...extra});
  s.proof = {razorpay_order_id:'order_example', razorpay_payment_id:'pay_example',
    razorpay_signature:crypto.createHmac('sha256',env.RAZORPAY_KEY_SECRET).update('order_example|pay_example').digest('hex')};
  s.seedPaid = () => {
    s.row = {_id:sha(token), kit:'gravity-v2', digest, amount:30000, licence:'personal',
      createdAt:new Date(), orderId:'order_example', paymentId:'pay_example', status:'paid'};
  };
  return s;
}

function denied(res, status, code) {
  assert.equal(res.code, status);
  assert.equal(res.body.code, code);
  assert.equal(res.zip, undefined);
  assert.equal(res.headers['Content-Disposition'], undefined);
}
test('V2 preserves verified legacy receipts without accepting a discounted capture on a new order', async () => {
  const old = setup();
  old.seedPaid();
  old.row.amount = old.payment.amount = 14900;
  delivered(await old.download());
  old.row.amount = 15000;
  denied(await old.download(),409,'REVIEW');
  const fresh = setup();
  await fresh.buy();
  fresh.payment.amount = 14900;
  denied(await fresh.download(fresh.proof),409,'REVIEW');
});

test('V2 capture and refund settlement use the matching order, amount and kit', async () => {
  const updates = [];
  const fake = {connection:{collection:name=>({updateOne:(query,op)=>updates.push({name,query,op})})}};
  const env = { module:{}, require:name=>{assert.equal(name,'mongoose');return fake;} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../backend/services/stlSettlement.js'),'utf8'),env);
  for (const amount of [14900,30000,29999,30001]) for(const refund of [0,amount]) {
    await env.module.exports({...setup().payment,amount,created_at:Math.floor(Date.now()/1000),amount_refunded:refund});
  }
  assert.equal(updates.length,4);
  assert.deepEqual(updates.map(x=>x.query.amount),[14900,14900,30000,30000]);
  assert.deepEqual(updates.map(x=>x.op.$set.status),['paid','refunded','paid','refunded']);
  for (const {name,query,op} of updates) {
    assert.equal(name, 'stlorders');
    assert.equal(query.orderId, 'order_example');
    if (query.amount === 14900) assert.equal(query.kit, 'gravity-v2');
    else assert.deepEqual(Array.from(query.kit.$in), ['gravity-v2','pocket5-snap']);
    assert.equal(Object.hasOwn(op.$set, 'kit'), false);
  }
});

function delivered(res, file='SNERA-Gravity-V2.zip') {
  assert.equal(res.code, 200);
  assert.deepEqual(res.zip, zip);
  assert.equal(res.headers['Content-Disposition'], 'attachment; filename="'+file+'"');
  assert.equal(res.headers['Content-Type'], 'application/zip');
  assert.equal(res.headers['Content-Length'], String(zip.length));
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.equal(res.headers['X-Robots-Tag'], 'noindex, nofollow');
}

test('Gravity offers a personal licence, stores a hashed key and releases the ZIP after verified capture', async () => {
  const s = setup();
  assert.deepEqual(require('../frontend/src/data/gravityKit.json'),require('../backend/data/gravityKit.json'));
  assert.deepEqual((await s.run('/status')).body, {available:true, licence:'personal', price:300});
  assert.deepEqual(Object.keys(s.gravity.handlers).sort(), ['GET /status','POST /download','POST /order']);
  assert.ok(s.chalisa.handlers['POST /reviews']);
  const order = await s.buy();
  assert.equal(order.code, 200);
  assert.equal(order.body.amount, 30000);
  assert.equal(order.body.paid, false);
  assert.equal(s.row._id, sha(token));
  assert.equal(s.row.kit, 'gravity-v2');
  assert.equal(s.row.digest, digest);
  assert.equal(s.row.status, 'pending');
  delivered(await s.download(s.proof));
  assert.equal(s.row.status, 'paid');
  assert.equal(s.row.paymentId, 'pay_example');
  delivered(await s.download());
  assert.equal((await s.buy()).body.paid, true);
  assert.equal(s.created, 1);
});

test('Unpaid retries reuse the order and a late capture can recover without a callback', async () => {
  const s = setup();
  await s.buy();
  denied(await s.download(), 402, 'PAYMENT_REQUIRED');
  assert.equal((await s.buy()).body.paid, false);
  assert.equal(s.created, 1);
  s.remote = {amount_paid:30000, amount_due:0, status:'paid'};
  denied(await s.download(), 409, 'PAYMENT_PENDING');
  s.attempts = [s.payment];
  delivered(await s.download());
  assert.equal(s.row.status, 'paid');
});

test('Invalid proof, unknown key and authorized-only payment never release the file', async () => {
  const s = setup();
  await s.buy();
  denied(await s.download({token:'b'.repeat(64)}), 404, 'NOT_FOUND');
  denied(await s.download({...s.proof,razorpay_signature:'0'.repeat(64)}), 400, 'INVALID');
  denied(await s.download({...s.proof,razorpay_order_id:'order_other'}), 400, 'INVALID');
  Object.assign(s.payment, {status:'authorized',captured:false});
  denied(await s.download(s.proof), 409, 'PAYMENT_PENDING');
  assert.equal(s.row.status, 'pending');
});

test('Client cannot change price, kit or licence, or pass a foreign origin or query', async () => {
  const s = setup();
  for (const fields of [{amount:1},{kit:'chalisa'},{licence:'commercial-print'}])
    denied(await s.run('/order',{...purchase,...fields}), 400, 'INVALID');
  denied(await s.run('/order',purchase,{origin:'https://example.org'}), 400, 'INVALID');
  denied(await s.run('/order',purchase,{query:{token}}), 400, 'INVALID');
  assert.equal(s.created, 0);
  assert.equal(s.reads, 0);
  assert.deepEqual(s.requests, []);
});

test('Kit boundaries, licence, release digest, price, refund and expiry are enforced before delivery', async () => {
  const s = setup();
  s.seedPaid();
  denied(await s.run('/download',{token},{router:s.chalisa}), 409, 'REVIEW');
  for (const patch of [{kit:'chalisa'}, {kit:undefined}, {amount:15000}, {licence:'commercial-print'},
    {digest:sha('other')}, {refunded:1}]) {
    s.seedPaid();
    Object.assign(s.row, patch);
    denied(await s.download(), 409, 'REVIEW');
  }
  s.seedPaid();
  s.row.createdAt = new Date(Date.now() - 7*86400000);
  denied(await s.download(), 410, 'EXPIRED');
  assert.equal(s.reads, 0);
  assert.deepEqual(s.requests, []);
});

test('Paid downloads recheck full/partial refunds, payment identity, amount, currency and mode', async () => {
  const s = setup();
  s.seedPaid();
  delivered(await s.download());
  const good = {...s.payment};
  for (const patch of [{amount_refunded:1}, {amount_refunded:30000,status:'refunded'}, {refund_status:'partial'},
    {order_id:'order_other'}, {id:'pay_other'}, {currency:'USD'}, {amount:149}, {test:true}, {captured:false}]) {
    s.payment = {...good,...patch};
    denied(await s.download(), 409, 'REVIEW');
  }
  s.offline = true;
  denied(await s.download(), 503, 'UNAVAILABLE');
});

test('A refund arriving while the private asset is read stops final delivery', async () => {
  const s = setup();
  s.seedPaid();
  s.duringRead = () => { s.row.refunded=30000; };
  denied(await s.download(), 409, 'REVIEW');
  assert.equal(s.reads, 1);
});

test('Missing, truncated and altered ZIPs block both checkout and already-paid downloads', async () => {
  for (const asset of [null,zip.subarray(1),Buffer.alloc(zip.length,1)]) {
    const s = setup();
    s.asset = asset;
    assert.deepEqual((await s.run('/status')).body, {available:false, licence:null, price:300});
    denied(await s.buy(), 503, 'UNAVAILABLE');
    assert.equal(s.created, 0);
    assert.equal(s.row, undefined);
    s.seedPaid();
    denied(await s.download(), 503, 'UNAVAILABLE');
    s.asset = Buffer.from(zip);
    delivered(await s.download());
  }
});

test('A mismatched gateway order cannot be reused or silently re-created', async () => {
  const s = setup();
  s.createdOverride = {amount:25000};
  denied(await s.buy(), 409, 'REVIEW');
  assert.equal(s.row.status, 'needs_review');
  denied(await s.buy(), 409, 'REVIEW');
  assert.equal(s.created, 1);
});

const pocketFile = 'SNERA-Pocket5-Snap-04mm.zip';
test('Pocket 5 opens at ₹300 for a personal licence, checks capture and reuses its order after payment', async () => {
  const s = setup();
  const run = (path, body) => s.run(path, body, {router:s.pocket});
  assert.deepEqual((await run('/status')).body, {available:true, licence:'personal', price:300});
  assert.deepEqual(Object.keys(s.pocket.handlers).sort(), ['GET /status','POST /download','POST /order']);
  for (const extra of [{amount:30000},{licence:'commercial-print'},{kit:'gravity-v2'}])
    denied(await run('/order', {...purchase,...extra}), 400, 'INVALID');
  const first = await run('/order', purchase);
  assert.equal(first.body.amount, 30000);
  assert.equal(first.body.paid, false);
  assert.equal(s.row._id, sha(token));
  assert.equal(s.row.kit, 'pocket5-snap');
  assert.equal(s.row.digest, digest);
  denied(await run('/download', {token}), 402, 'PAYMENT_REQUIRED');
  denied(await run('/download', {token,...s.proof,razorpay_signature:'0'.repeat(64)}), 400, 'INVALID');
  const good = {...s.payment};
  s.payment = {...good, status:'authorized', captured:false};
  denied(await run('/download', {token,...s.proof}), 409, 'PAYMENT_PENDING');
  for (const extra of [{amount:14900},{amount:29999},{order_id:'order_other'},{currency:'USD'},{test:true}]) {
    s.payment = {...good,...extra};
    denied(await run('/download', {token,...s.proof}), 409, 'REVIEW');
  }
  s.payment = good;
  delivered(await run('/download', {token,...s.proof}), pocketFile);
  assert.equal(s.row.status, 'paid');
  assert.equal(s.row.paymentId, s.payment.id);
  assert.equal((await run('/order', purchase)).body.paid, true);
  delivered(await run('/download', {token}), pocketFile);
  assert.equal(s.created, 1);
  for (const amount_refunded of [1,30000]) {
    s.payment = {...good, amount_refunded};
    denied(await run('/download', {token}), 409, 'REVIEW');
  }
});

test('Equal-priced kits never share a purchase, download or legacy recovery key', async () => {
  for (const kit of ['gravity-v2','pocket5-snap']) {
    const s = setup();
    s.seedPaid();
    s.row.kit = kit;
    const other = kit === 'gravity-v2' ? s.pocket : s.gravity;
    denied(await s.run('/download', {token}, {router:other}), 409, 'REVIEW');
    assert.equal(s.reads, 0);
    assert.deepEqual(s.requests, []);
    denied(await s.run('/order', purchase, {router:other}), 409, 'REVIEW');
    assert.equal(s.created, 0);
    assert.equal(s.row.kit, kit);
    s.row.kit = 'pocket5-snap';
    for (const amount of [14900,15000,25000,29999,30001]) {
      s.row.amount = s.payment.amount = amount;
      denied(await s.run('/download', {token}, {router:s.pocket}), 409, 'REVIEW');
    }
  }
});

test('Pocket 5 blocks an unavailable archive and can recover a delayed capture in the original session', async () => {
  const s = setup();
  const run = (path, body) => s.run(path, body, {router:s.pocket});
  s.asset = Buffer.alloc(zip.length, 1);
  assert.deepEqual((await run('/status')).body, {available:false, licence:null, price:300});
  denied(await run('/order', purchase), 503, 'UNAVAILABLE');
  assert.equal(s.created, 0);
  s.asset = Buffer.from(zip);
  await run('/order', purchase);
  s.attempts = [s.payment];
  delivered(await run('/download', {token}), pocketFile);
  assert.equal(s.created, 1);
  s.row.createdAt = new Date(Date.now() - 7*86400000);
  denied(await run('/download', {token}), 410, 'EXPIRED');
});
