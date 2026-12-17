'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createECDH, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));

test('storefront enquiry reaches a registered admin and records push acknowledgement privately', {
  skip: process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const db = deps('mongoose');
  const name = 'snera_test_enquiry_' + randomBytes(8).toString('hex');
  await db.connect('mongodb://127.0.0.1:28947/' + name, { directConnection: true });
  t.after(async () => {
    try { await db.connection.dropDatabase(); } finally { await db.disconnect(); }
  });
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  // Install these before loading the routes, which import some functions by value.
  const push = t.mock.method(deps('web-push'), 'sendNotification', async () => ({ statusCode: 201 }));
  const orderMail = t.mock.method(deps('./services/email'), 'sendOrderConfirmation', async () => {});
  const email = t.mock.method(deps('./services/email'), 'sendEnquiryNotification', async () => true);
  const capture = t.mock.method(deps('./services/growth/outreach'), 'capture', async () => {});
  const express = deps('express');
  const app = express();
  app.use(express.json(), express.urlencoded({ extended: true }));
  app.use('/api/enquiries', deps('./routes/enquiries'));
  app.use('/api/admin/alerts', deps('./routes/adminAlerts'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const alerts = origin + '/api/admin/alerts';
  const owner = new db.Types.ObjectId();
  await db.connection.collection('admins').insertOne({ _id: owner, adminId: 'test' });
  const token = deps('jsonwebtoken').sign({ adminId: 'test', id: String(owner) },
    process.env.JWT_SECRET, { expiresIn: '1h' });
  const Authorization = 'Bearer ' + token;
  const sub = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/' + randomBytes(32).toString('hex'),
    keys: {
      auth: randomBytes(16).toString('base64url'),
      p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
    },
  };
  const registration = await fetch(alerts + '/device', {
    method: 'POST', headers: { Authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...sub, persistent: true }),
  });
  assert.equal(registration.status, 200);
  const { id } = await registration.json();
  assert.ok(id);
  assert.equal((await fetch(alerts + '/history', { headers: { 'X-Snera-Device': id } })).status, 401);

  const message = 'Sample enquiry for customer@example.invalid';
  const page = '/product/private-sample';
  const response = await fetch(origin + '/api/enquiries', {
    method: 'POST', body: new URLSearchParams({ message, page, website: '' }),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(email.mock.callCount(), 1);
  assert.equal(email.mock.calls[0].arguments[0].message, message);
  assert.equal(capture.mock.callCount(), 1);

  function assertPrivate(payload) {
    const encoded = JSON.stringify(payload);
    for (const value of ['customer@example.invalid', page, sub.endpoint, sub.keys.auth, sub.keys.p256dh]) {
      assert.equal(encoded.includes(value), false, 'alert exposed customer or subscription data');
    }
    assert.doesNotMatch(encoded, /"subscription":/);
  }
  async function history() {
    const result = await fetch(alerts + '/history', { headers: { Authorization, 'X-Snera-Device': id } });
    assert.equal(result.status, 200);
    const body = await result.json();
    assertPrivate(body);
    return body.events;
  }

  // Dispatch and the provider response are recorded asynchronously after the form returns.
  let items;
  for (let attempt = 0; attempt < 80; attempt++) {
    await delay(25);
    if (push.mock.callCount() === 0) continue;
    items = await history();
    if (items[0]?.status === 'accepted') break;
  }
  assert.equal(push.mock.callCount(), 1);
  const [device, body] = push.mock.calls[0].arguments;
  assert.equal(device.endpoint, sub.endpoint);
  const payload = JSON.parse(body);
  assertPrivate(payload);
  assert.equal(payload.topic, 'enquiry');
  assert.match(payload.receipt, /^[a-f0-9]{64}$/);
  assert.equal(items.length, 1);
  assert.equal(items[0].topic, 'enquiry');
  assert.equal(items[0].status, 'accepted');

  // A background worker has no admin session and can acknowledge only with the push receipt.
  const receipt = await fetch(alerts + '/receipt', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ receipt: payload.receipt, via: 'push' }),
  });
  assert.equal(receipt.status, 204);
  const confirmed = await history();
  assert.equal(confirmed.length, 1);
  assert.equal(confirmed[0].id, items[0].id);
  assert.equal(confirmed[0].status, 'confirmed');
  assert.equal(confirmed[0].receipt, undefined);
  assert.equal(JSON.stringify(confirmed).includes(payload.receipt), false);

  const contact = { source:'contact', name:'Contact test', email:'customer@example.invalid', message, interest:'Product Question' };
  const submit = data => fetch(origin + '/api/enquiries', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  assert.equal((await submit({ ...contact, email:'not-an-address' })).status, 400);
  email.mock.mockImplementationOnce(async () => false);
  assert.equal((await submit(contact)).status, 503);
  assert.equal((await history()).length, 1);
  assert.equal((await submit(contact)).status, 200);
  assert.equal(email.mock.calls.at(-1).arguments[0].email, contact.email);
  const rows = await history();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].topic, 'enquiry');
  assertPrivate(rows);
  for (let attempt = 0; attempt < 80 && (await history())[0].status !== 'accepted'; attempt++) await delay(25);
  assert.equal(push.mock.callCount(), 2);
  assertPrivate(JSON.parse(push.mock.calls[1].arguments[1]));

  const enquiry = { source:'checkout', email:'sample@example.invalid', checkoutReminder:true, name:'Test person', phone:'9876543210', page:'/checkout', interest:'WhatsApp cart enquiry',
    message:'Is a custom frame available?', website:'' };
  const chat = await fetch(origin + '/api/enquiries', {method:'POST', headers:{ Origin:'https://snera.in' }, body:new URLSearchParams(enquiry)});
  assert.equal(chat.status, 200);
  const { reminderToken } = await chat.json();
  assert.match(reminderToken, /^[a-f0-9]{64}$/);
  const job = await db.connection.collection('checkoutreminders').findOne({});
  assert.equal(job.state, 'pending');
  assert.equal(job.email, enquiry.email);
  assert.equal(+job.due - +job.started, 1800000);
  assert.equal(job.kind, 'whatsapp');
  assert.equal(email.mock.calls.at(-1).arguments[0].interest, enquiry.interest);
  const alertsAfterChat = await history();
  assert.deepEqual(alertsAfterChat.map(row => row.topic), ['enquiry','enquiry','enquiry']);
  assert.equal(orderMail.mock.callCount(), 0);
  assert.equal(await db.connection.collection('orders').countDocuments(), 0);
  for (let attempt = 0; attempt < 80 && (await history())[0].status !== 'accepted'; attempt++) await delay(25);
  assert.equal(push.mock.callCount(), 3);
  assert.equal(JSON.parse(push.mock.calls[2].arguments[1]).topic, 'enquiry');
  assert.equal(push.mock.calls[2].arguments[1].includes(enquiry.phone), false);
});
