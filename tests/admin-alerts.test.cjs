'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const { randomBytes, createECDH } = require('node:crypto');
const { subscription, deliver, devices } = deps('./services/adminAlerts');
const client = createECDH('prime256v1');
const sub = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/' + randomBytes(32).toString('hex'),
  keys: { auth: randomBytes(16).toString('base64url'), p256dh: client.generateKeys().toString('base64url') },
};
test('restrict push to valid Chrome endpoints with real P-256 keys', () => {
  assert.deepEqual(subscription(sub), sub);
  for (const endpoint of ['https://example.com', sub.endpoint+'?next=other', sub.endpoint.replace('.com/', '.com.example/'), 'http://localhost/']) {
    assert.throws(() => subscription({ ...sub, endpoint }));
  }
  assert.throws(() => subscription({ ...sub, keys: {} }));
});
test('admin-only push registration, encrypted test, removal and expired device cleanup', {
  skip: process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const db = deps('mongoose');
  const name = 'snera_test_push_' + randomBytes(8).toString('hex');
  await db.connect('mongodb://127.0.0.1:28947/'+name, { directConnection: true });
  t.after(async () => { await db.connection.dropDatabase(); await db.disconnect(); });
  const express = deps('express');
  const app = express();
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  app.use(express.json(), deps('./routes/adminAlerts'));
  const server = app.listen(0,'127.0.0.1');
  await require('node:events').once(server,'listening');
  t.after(() => server.close());
  const owner = new db.Types.ObjectId();
  await db.connection.collection('admins').insertOne({_id:owner,adminId:'test'});
  const token = deps('jsonwebtoken').sign({adminId:'test',id:String(owner)},process.env.JWT_SECRET,{expiresIn:'1h'});
  const url = 'http://127.0.0.1:'+server.address().port;
  const call = (path,method='GET',body) => fetch(url+path,{method, headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await fetch(url+'/key')).status,401);
  const pair = await (await call('/key')).json();
  assert.deepEqual(Object.keys(pair),['publicKey']);
  const {id} = await (await call('/device','POST',sub)).json();
  assert.ok(id);
  await call('/device','POST',sub);
  assert.equal(await devices.countDocuments(),1);
  const push = deps('web-push');
  let expired = false;
  t.mock.method(push,'sendNotification',async (device,body,opts) => {
    assert.ok(['test','order'].includes(JSON.parse(body).topic));
    assert.ok(push.generateRequestDetails(device,body,opts).body.length);
    if (expired) throw Object.assign(Error(),{statusCode:410});
  });
  assert.equal((await call('/device/'+id+'/test','POST')).status,204);
  assert.equal((await call('/device/'+id,'DELETE')).status,204);
  assert.equal(await devices.countDocuments(),0);
  await call('/device','POST',sub);
  assert.ok((await devices.findById(id)).expires);
  assert.equal((await call('/device','POST',{...sub,persistent:true})).status,200);
  const record=await devices.findById(id).lean();
  assert.equal(record.expires,undefined);
  assert.equal(String(record.owner),String(owner));
  const send = deps('./services/adminAlerts').broadcast;
  const sent = push.sendNotification.mock.calls.length;
  await send('order');
  assert.equal(push.sendNotification.mock.calls.length,sent+1);
  await db.connection.collection('admins').deleteOne({_id:owner});
  await send('order');
  assert.equal(push.sendNotification.mock.calls.length,sent+1);
  expired=true;
  await assert.rejects(deliver(await devices.findById(id).lean(),'test'));
  assert.equal(await devices.countDocuments(),0);
});

test('worker displays only known categories and directs clicks to the protected admin area', async () => {
  const events = {};
  let shown, opened, pending;
  const self = {
    addEventListener: (k, callback) => { events[k] = callback; },
    registration: { showNotification: (_, data) => { shown=data; } },
    location: { origin: 'https://snera.in' },
    clients: { matchAll: async () => [], openWindow: url => { opened=url; } },
  };
  const source = require('fs').readFileSync(require.resolve('../frontend/public/snera-worker.js'),'utf8');
  require('vm').runInNewContext(source, {self,URL});
  for (const topic of ['order','paid','enquiry','cancelled','refunded','test']) {
    const waitUntil = p => { pending=p; };
    events.push({data:{json:()=>({topic,body:'sensitive',url:'https://example.org'})},waitUntil});
    await pending;
    assert.equal(shown.data,topic);
    assert.doesNotMatch(JSON.stringify(shown),/sensitive|example.org/);
    events.notificationclick({notification:{...shown,close(){}},waitUntil});
    await pending;
    const route = topic==='enquiry'?'mail':topic==='test'?'dashboard':'orders';
    assert.equal(opened,'https://snera.in/admin/'+route);
  }
});

test('durable retries, per-device receipts, opt-out and missed alerts', {
  skip: process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const db = deps('mongoose');
  await db.connect('mongodb://127.0.0.1:28947/snera_test_retry_' + randomBytes(8).toString('hex'), { directConnection: true });
  t.after(async () => { await db.connection.dropDatabase(); await db.disconnect(); });
  const events = db.connection.collection('adminalertevents');
  const owner = new db.Types.ObjectId();
  const admin = { adminId: 'staff', id: String(owner) };
  const id = 'a'.repeat(64);
  const { broadcast, history, drain, acknowledge, testDevice } = deps('./services/adminAlerts');
  await broadcast('enquiry');
  assert.equal((await history(admin, id))[0].status, 'no_devices');
  await db.connection.collection('admins').insertOne({ _id: owner, adminId: admin.adminId });
  await devices.create({ _id: id, admin: admin.adminId, owner, subscription: sub, receipts: true });
  const sent = [];
  let errorCode = 503;
  t.mock.method(deps('web-push'), 'sendNotification', async (_, payload) => {
    sent.push(JSON.parse(payload));
    if (errorCode) throw Object.assign(Error(), { statusCode: errorCode });
  });
  const now = async () => events.updateMany({ 'targets.next': { $exists: true } }, { $set: { 'targets.$[].next': new Date(0) } });
  await broadcast('enquiry');
  const [event] = await history(admin, id);
  assert.equal(event.status, 'retry');
  assert.equal(event.receipt, sent[0].receipt);
  for (const [who, device] of [[admin, null], [admin,'b'.repeat(64)], [{ ...admin, id: 'bad' },id]]) {
    assert.equal((await history(who, device))[0].receipt, undefined);
  }
  errorCode = 0;
  await now();
  await Promise.all([drain(), drain()]);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  await acknowledge('f'.repeat(64), 'push');
  assert.equal((await history(admin, id))[0].status, 'accepted');
  await acknowledge(sent[0].receipt, 'fallback');
  await acknowledge(sent[0].receipt, 'push');
  assert.equal((await history(admin, id))[0].status, 'fallback');
  assert.equal((await history(admin, id))[0].receipt, undefined);
  await broadcast('paid');
  await now();
  await drain();
  assert.equal(sent.length, 4);
  assert.deepEqual(sent[2], sent[3]);
  await now();
  await drain();
  assert.equal(sent.length, 4);
  await testDevice(await devices.findById(id).lean());
  const [testRow] = await history(admin, id);
  assert.equal(testRow.topic, 'test');
  assert.equal(testRow.receipt, undefined);
  assert.equal((await history(admin, 'c'.repeat(64))).some(row => row.topic === 'test'), false);
  await acknowledge(sent[4].receipt, 'fallback');
  assert.equal((await history(admin, id))[0].status, 'accepted');
  await acknowledge(sent[4].receipt, 'push');
  assert.equal((await history(admin, id))[0].status, 'confirmed');
  await broadcast('order');
  await devices.deleteOne({ _id:id });
  await now();
  await drain();
  assert.equal((await history(admin, id))[0].status, 'inactive');
  assert.equal(sent.length, 6);
  await devices.create({ _id: id, admin: admin.adminId, owner, subscription: sub, receipts: true });
  errorCode = 410;
  await broadcast('enquiry');
  assert.equal((await history(admin, id))[0].status, 'expired');
  assert.equal(await devices.countDocuments(), 0);
});

test('worker acknowledges successful display only and restricts catch-up to admin windows', async () => {
  const listeners = {}, shown = [], calls = [];
  const self = {
    addEventListener: (key, handler) => { listeners[key] = handler; },
    registration: { showNotification: async (_, options) => shown.push(options) },
    location: { origin: 'https://snera.in' },
    clients: { matchAll: async () => [] },
  };
  const source = require('fs').readFileSync(require.resolve('../frontend/public/snera-worker.js'), 'utf8');
  require('vm').runInNewContext(source, { self, URL, URLSearchParams, fetch: async (url, options) => {
    calls.push({ url, options });
  } });
  const receipt = '7'.repeat(64);
  const payload = { topic: 'enquiry', receipt };
  let pending;
  const waitUntil = p => { pending = p; };
  const message = (url, topic = 'enquiry') => listeners.message({
    source: { url }, data: { type: 'snera-catchup', receipt, topic }, waitUntil,
  });
  message('https://snera.in/');
  message('https://example.org/admin/orders');
  message('https://snera.in/admin/orders','test');
  assert.equal(shown.length, 0);
  message('https://snera.in/admin/dashboard');
  await pending;
  assert.equal(shown[0].body, 'New website enquiry');
  assert.equal(calls[0].url, 'https://api.snera.in/api/admin/alerts/receipt');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.body.get('via'), 'fallback');
  listeners.push({ data: { json: () => payload }, waitUntil });
  await pending;
  assert.equal(calls[1].options.body.get('via'), 'push');
  assert.equal(calls[1].options.body.get('receipt'), receipt);
  assert.equal(shown[0].tag, shown[1].tag);
  assert.equal(JSON.stringify(shown).includes(receipt), false);
  self.registration.showNotification = async () => { throw Error('blocked'); };
  listeners.push({ data: { json: () => payload }, waitUntil });
  await assert.rejects(pending);
  assert.equal(calls.length, 2);
});
