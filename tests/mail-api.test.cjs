'use strict';
// Only a loopback HTTP listener. JWT verification, Express and the router are real.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const deps = createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const express = deps('express');
const jwt = deps('jsonwebtoken');
const { createRouter } = require('../backend/routes/adminMail');
const { MailError } = require('../backend/services/adminMailbox');

const secret = randomBytes(32).toString('hex');
const admin = { id: '0123456789abcdef01234567', adminId: 'shop-admin' };
const bearer = (claims = admin, key = secret) => 'Bearer ' + jwt.sign(claims, key);
const draft = () => ({ requestId: randomUUID(), to: 'test@example.com', subject: 'Order', text: 'Received' });
const success = { ok: true, saved: true };

async function setup(t, mailbox, exists = async () => true) {
  const original = { JWT_SECRET: process.env.JWT_SECRET, MAILBOX_ADMIN_ID: process.env.MAILBOX_ADMIN_ID };
  process.env.JWT_SECRET = secret;
  process.env.MAILBOX_ADMIN_ID = admin.adminId;
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const app = express();
  app.use(express.json());
  app.use('/api/admin/mail', createRouter({ mailbox, adminModel: { exists } }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/admin/mail';
  return async (path, status, body, auth = bearer(), type = 'application/json') => {
    const headers = auth ? { Authorization: auth } : {};
    const opts = { headers, signal: AbortSignal.timeout(5000) };
    if (body !== undefined) {
      opts.method = 'POST';
      headers['Content-Type'] = type;
      opts.body = JSON.stringify(body);
    }
    const response = await fetch(url + path, opts);
    const result = await response.json();
    assert.equal(response.status, status, path + ' returned ' + response.status + ' ' + JSON.stringify(result));
    assert.match(response.headers.get('cache-control'), /no-store/);
    if (status >= 400) assert.equal(typeof result.error, 'string');
    return result;
  };
}

test('requires a valid JWT, an enabled administrator, and a current database record', async t => {
  const lookups = [];
  let exists = false;
  const call = await setup(t, { status: () => ({ configured: true }) }, async query => {
    lookups.push(query);
    return exists;
  });
  for (const auth of [null, 'Basic abc', 'Bearer invalid', bearer(admin, 'wrong'), bearer({ ...admin, exp: 1 })]) {
    await call('/status', 401, undefined, auth);
  }
  for (const claims of [{ ...admin, adminId: 'other' }, { ...admin, id: 'invalid' }, { id: admin.id }]) {
    await call('/send', 403, draft(), bearer(claims));
  }
  delete process.env.MAILBOX_ADMIN_ID;
  await call('/status', 403);
  process.env.MAILBOX_ADMIN_ID = admin.adminId;
  for (const key of ['', 'snera_secret']) {
    process.env.JWT_SECRET = key;
    await call('/status', 503);
  }
  process.env.JWT_SECRET = secret;
  assert.deepEqual(lookups, []);
  await call('/status', 403);
  assert.deepEqual(lookups, [{ _id: admin.id, adminId: admin.adminId }]);
  exists = true;
  assert.deepEqual(await call('/status', 200), { configured: true });
});

test('lists, searches, opens, marks and replies using only expected fields', async t => {
  const message = { id: '25-7', subject: 'Order', unread: true };
  const page = { items: [message], total: 1, page: 1, pageSize: 20 };
  const sent = [];
  const call = await setup(t, {
    list: async data => { sent.push(data); return page; },
    get: async data => { sent.push(data); return message; },
    read: async data => { sent.push(data); return { ok: true }; },
    send: async data => { sent.push(data); return success; }
  });
  assert.deepEqual(await call('/messages?folder=inbox', 200), page);
  await call('/search', 200, { folder: 'sent', q: 'Order', page: '2' });
  assert.deepEqual(await call('/messages/25-7?folder=inbox', 200), message);
  await call('/read', 200, { folder: 'inbox', id: '25-7', unread: false });
  const reply = { ...draft(), replyId: '25-7', subject: ' Re: Order ', from: 'ignored@example.com', html: 'ignored' };
  assert.deepEqual(await call('/send', 200, reply), success);
  assert.deepEqual(sent, [
    { folder: 'inbox', page: 1, q: '' },
    { folder: 'sent', page: 2, q: 'Order' },
    { folder: 'inbox', id: '25-7' },
    { folder: 'inbox', id: '25-7', unread: false },
    { to: reply.to, subject: 'Re: Order', text: reply.text, replyId: '25-7' }
  ]);
});

test('rejects bad folder, message, query, content type and send input before connecting', async t => {
  const call = await setup(t, {});
  for (const path of ['/messages', '/messages?folder=trash', '/messages?folder=inbox&page=0',
    '/messages?folder=inbox&q=term', '/messages/4294967296-2?folder=inbox']) {
    await call(path, 400);
  }
  await call('/read', 400, { folder: 'inbox', id: '1-1', unread: 'false' });
  await call('/search', 400, { folder: 'sent', q: 'x'.repeat(101) });
  await call('/send', 415, draft(), bearer(), 'text/plain');
  for (const invalid of [{ requestId: '123' }, { replyId: '0-1' }, { to: 'a@example.com,b@example.com' },
    { to: 'bad' }, { subject: 'Order\r\nBcc: x@example.com' }, { text: ' ' }, { text: 'x'.repeat(10001) }]) {
    await call('/send', 400, { ...draft(), ...invalid });
  }
});

test('redacts unexpected provider and database errors while returning safe mail errors', async t => {
  const fail = async () => { throw Error('private-detail'); };
  const db = await setup(t, {}, fail);
  assert.doesNotMatch(JSON.stringify(await db('/status', 503)), /private-detail/);
  const call = await setup(t, {
    list: fail,
    get: async () => { throw new MailError(404, 'Message unavailable.'); }
  });
  assert.doesNotMatch(JSON.stringify(await call('/messages?folder=inbox', 502)), /private-detail/);
  assert.deepEqual(await call('/messages/1-1?folder=sent', 404), { error: 'Message unavailable.' });
});

test('concurrent sends and retries with the same ID share one result, changed content conflicts', async t => {
  const pending = Promise.withResolvers();
  const bothAuthorized = Promise.withResolvers();
  let checks = 0;
  let sends = 0;
  const call = await setup(t, { send: async () => { sends++; return pending.promise; } }, async () => {
    if (++checks === 2) bothAuthorized.resolve();
    return true;
  });
  const body = draft();
  const requests = Promise.all([call('/send', 200, body), call('/send', 200, body)]);
  await Promise.race([bothAuthorized.promise, requests]);
  pending.resolve(success);
  assert.deepEqual(await requests, [success, success]);
  assert.deepEqual(await call('/send', 200, body), success);
  await call('/send', 409, { ...body, text: 'Edited' });
  assert.equal(sends, 1);
});

test('a failed submission can retry, an uncertain SMTP result cannot double-send', async t => {
  let sends = 0;
  const call = await setup(t, { send: async () => {
    sends++;
    if (sends === 1) throw new MailError(502, 'Rejected.');
    if (sends === 3) throw Object.assign(new MailError(502, 'Check Webmail.'), { uncertain: true });
    return success;
  } });
  const rejected = draft();
  await call('/send', 502, rejected);
  assert.deepEqual(await call('/send', 200, rejected), success);
  const uncertain = draft();
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await call('/send', 502, uncertain), { error: 'Check Webmail.' });
  }
  assert.equal(sends, 3);
});
