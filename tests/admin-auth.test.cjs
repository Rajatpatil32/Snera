'use strict';
// Exercise the real router, bcrypt and JWT with a local fixture instead of MongoDB.
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const express = deps('express');
const jwt = deps('jsonwebtoken');
const Admin = deps('./models/Admin');
const secret = randomBytes(32).toString('hex');
const admin = { _id: '0123456789abcdef01234567', adminId: 'test-admin', password: deps('bcryptjs').hashSync(' test ', 4) };
const login = { adminId: ' test-admin ', password: ' test ' };

async function setup(t) {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  const lookup = t.mock.method(Admin, 'findOne', async query => query.adminId === admin.adminId ? admin : null);
  const app = express();
  app.use(express.json());
  app.use('/auth', deps('./routes/auth'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  async function call(status, body, authorization) {
    const options = { headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000) };
    if (body) Object.assign(options, { method: 'POST', body: JSON.stringify(body) });
    if (authorization) options.headers.Authorization = authorization;
    const path = body ? '/auth/login' : '/auth/verify';
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, options);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return response.json();
  }
  return { lookup, call, base: "http://127.0.0.1:" + server.address().port };
}

test('admin sign-in issues the existing 24-hour token and verifies it with no caching', async t => {
  const { call } = await setup(t);
  const { adminId, token } = await call(200, login);
  assert.equal(adminId, admin.adminId);
  const claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
  assert.equal(claims.id, admin._id);
  assert.equal(claims.exp - claims.iat, 86400);
  assert.deepEqual(await call(200, null, 'Bearer ' + token), { valid: true, adminId });
});

test('non-string and empty credentials are rejected before lookup, failures do not reveal details', async t => {
  const { call, lookup } = await setup(t);
  for (const input of [{ adminId: {} }, { adminId: ['test'] }, { adminId: ' ' }, { password: [] }, { password: '' }]) {
    await call(400, { ...login, ...input });
  }
  assert.equal(lookup.mock.callCount(), 0);
  const wrongId = await call(401, { ...login, adminId: 'missing' });
  const wrongPassword = await call(401, { ...login, password: 'test' });
  assert.deepEqual(wrongId, wrongPassword);
  lookup.mock.mockImplementation(() => { throw Error('private-detail'); });
  assert.doesNotMatch(JSON.stringify(await call(503, login)), /private-detail/);
});

test('missing or default server key disables both login and verification', async t => {
  const { call, lookup } = await setup(t);
  const bearer = 'Bearer ' + jwt.sign({ adminId: admin.adminId }, secret);
  for (const key of [undefined, '', '  ', 'snera_secret']) {
    if (key === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = key;
    await call(503, login);
    await call(503, null, bearer);
  }
  assert.equal(lookup.mock.callCount(), 0);
});

test('verification requires a Bearer token with the expected algorithm and admin identity', async t => {
  const { call } = await setup(t);
  const payload = { adminId: admin.adminId };
  const token = jwt.sign(payload, secret);
  for (const header of [undefined, 'Basic ' + token, 'Bearer ' + token + ' extra',
    'Bearer ' + jwt.sign(payload, secret, { algorithm: 'HS512' }),
    'Bearer ' + jwt.sign(payload, secret, { expiresIn: -1 })]) {
    await call(401, null, header);
  }
  for (const adminId of [undefined, ' ', []]) {
    await call(403, null, 'Bearer ' + jwt.sign({ adminId }, secret));
  }
});

test('trusted device requires both browser marker and secure session cookie for 30 days', async t => {
  const {base}=await setup(t);
  const result=await fetch(base+'/auth/login',{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...login,remember:true}) });
  const {token}=await result.json();
  assert.match(token,/^device\.[a-f0-9]{64}$/);
  const set=result.headers.get('set-cookie');
  for (const part of ['__Host-snera-admin=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=2592000']) assert.ok(set.includes(part));
  const cookie=set.split(';')[0];
  const signed=cookie.split('=')[1];
  const claims=jwt.verify(signed,secret);
  assert.equal(claims.exp-claims.iat,30*86400);
  const headers={Cookie:cookie,Authorization:'Bearer '+token};
  for (const h of [{Cookie:cookie},{Authorization:headers.Authorization},{Authorization:'Bearer '+signed},{...headers,Authorization:headers.Authorization+'x'}]) {
    assert.equal((await fetch(base+'/auth/verify',{headers:h})).status,401);
  }
  assert.equal((await fetch(base+'/auth/verify',{headers})).status,200);
  const logout=await fetch(base+'/auth/logout',{method:'POST',headers});
  assert.equal(logout.status,204);
  assert.match(logout.headers.get('set-cookie'),/1970/);
});
