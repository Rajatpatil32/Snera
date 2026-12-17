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
  const token = deps('jsonwebtoken').sign({adminId:'test'},process.env.JWT_SECRET,{expiresIn:'1h'});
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
    assert.deepEqual(JSON.parse(body),{topic:'test'});
    assert.ok(push.generateRequestDetails(device,body,opts).body.length);
    if (expired) throw Object.assign(Error(),{statusCode:410});
  });
  assert.equal((await call('/device/'+id+'/test','POST')).status,204);
  assert.equal((await call('/device/'+id,'DELETE')).status,204);
  assert.equal(await devices.countDocuments(),0);
  await call('/device','POST',sub);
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
