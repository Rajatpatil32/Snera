'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const mongoose = deps('mongoose');
const { Job, Task, Report } = deps('./models/Growth');
const Receipt = deps('./models/GrowthReceipt');
const { prepare } = deps('./services/growth/access');
const runner = deps('./services/growth/runner');
const workflow = deps('./services/growth/workflow');
const publishing = deps('./services/growth/publish');

test('cash cost is unknown without full period evidence, including zero-cost campaigns', () => {
  const from = new Date('2026-01-01Z'), to = new Date('2026-02-01Z');
  delete process.env.GROWTH_COSTS_JSON;
  assert.equal(runner.spendFor(from, to), null);
  const log = { since: from, through: to, costs: [] };
  process.env.GROWTH_COSTS_JSON = JSON.stringify(log);
  assert.equal(runner.spendFor(from, to), 0);
  log.costs = [{ at: from, paise: 200 }, { at: to, paise: 500 }];
  process.env.GROWTH_COSTS_JSON = JSON.stringify(log);
  assert.equal(runner.spendFor(from, to), 200);
  assert.equal(runner.spendFor(from, new Date(+to + 1)), null);
});

test('approval covers the exact payload, target, mode and schedule', () => {
  const task = { _id: '1', target: 'a', payload: { caption: 'approved' }, mode: 'instagram', scheduledFor: new Date() };
  for (const delta of [{ target: 'b' }, { payload: { caption: 'changed' } }, { mode: 'manual' }, { scheduledFor: null }]) {
    assert.notEqual(workflow.approval(task), workflow.approval({ ...task, ...delta }));
  }
});

test('local Growth API, scheduler, signed-in roles, approval races, receipts and crash recovery', {
  skip: process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const database = 'growth_test_' + randomBytes(10).toString('hex');
  for (const key in process.env) if (/^(GROWTH_|RAZORPAY_|OPENAI_)/.test(key)) delete process.env[key];
  Object.assign(process.env, { JWT_SECRET: randomBytes(32).toString('hex'),
    GROWTH_ADMIN_IDS: 'operator', GROWTH_VIEWER_IDS: 'viewer' });
  const app = deps('express')();
  app.use(deps('express').json());
  app.use('/growth', deps('./routes/adminGrowth'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/growth';
  // Reject all outbound calls, including any accidental call to an AI provider.
  const local = fetch;
  t.mock.method(global, 'fetch', () => { throw new Error('External fetch is forbidden'); });
  t.after(async () => {
    server.close();
    try { if (mongoose.connection.name === database) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await mongoose.connect('mongodb://127.0.0.1:28947/' + database, {
    directConnection: true, serverSelectionTimeoutMS: 3000, autoIndex: false, autoCreate: false,
  });
  const Admin = deps('./models/Admin');
  const [admin, viewer] = await Admin.create([{ adminId: 'operator', password: 'fixture' }, { adminId: 'viewer', password: 'fixture' }]);
  const token = row => deps('jsonwebtoken').sign({ id: String(row._id), adminId: row.adminId }, process.env.JWT_SECRET);
  async function request(path, status, body, actor = admin) {
    const result = await local(base + path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
      headers: { 'content-type': 'application/json', ...(actor && { authorization: 'Bearer ' + token(actor) }) } });
    const data = await result.json();
    assert.equal(result.status, status, JSON.stringify(data).slice(0, 200));
    return data;
  }
  await request('', 401, null, null);
  await request('', 503);
  process.env.GROWTH_ENABLED = 'true';
  await request('', 403, null, { ...viewer.toObject(), _id: new mongoose.Types.ObjectId() });
  await request('/run', 403, {}, viewer);
  await prepare();
  assert.equal((await request('', 200, null, viewer)).report, null);
  assert.equal((await Task.collection.indexes()).some(index => index.key.fingerprint && index.unique), true);

  await deps('./models/Product').collection.insertOne({ name: 'Sample Name Holder', category: 'Gifts', slug: 'sample-name-holder',
    price: 450, description: 'Personalised gift for a desk with a printed name', isActive: true,
    images: ['https://cdn.snera.in/images/sample.webp'], updatedAt: new Date() });
  await runner.ensureJob();
  const results = await Promise.all([runner.auditIfDue(), runner.auditIfDue()]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await Report.countDocuments(), 1);
  const view = await request('', 200);
  assert.equal(view.report.agents.length, 8);
  assert.equal(view.report.week.visitors, null);
  assert.equal(view.report.lifetime.paidOrders, 0);
  assert.equal(view.readiness.openai, false);
  assert.ok(view.tasks.some(task => task.kind === 'social'));
  assert.ok(view.tasks.every(task => task.status === 'pending' && task.mode === 'manual'));
  const slot = view.tasks.find(task => task.kind === 'social');
  const changedPick = { ...slot, title: 'Another pick', payload: { channel: 'instagram', caption: 'New pick' } };
  assert.equal(await workflow.propose([changedPick], new mongoose.Types.ObjectId(), new Date()), 0);
  assert.equal(await Task.countDocuments({kind: 'social', scheduledFor: new Date(slot.scheduledFor)}), 1);
  await request('/run', 429, {});
  const manual = view.tasks.find(task => task.kind === 'action');
  const path = '/tasks/' + manual._id;
  await request(path + '/approve', 403, { version: manual.updatedAt }, viewer);
  await request(path + '/complete', 409, { version: manual.updatedAt });
  await request(path + '/approve', 200, { version: manual.updatedAt });
  await request(path + '/approve', 409, { version: manual.updatedAt });
  const selected = await Task.findById(manual._id).lean();
  await request(path + '/complete', 200, { version: selected.updatedAt });

  const oid = new mongoose.Types.ObjectId();
  await deps('./models/Order').collection.insertOne({ _id: oid, status: 'delivered', orderNumber: 'SAMPLE',
    customer: { name: 'Private fixture', email: 'private@example.invalid' }, total: 450,
    payment: { method: 'cod', status: 'pending' }, createdAt: new Date(Date.now() - 60000), items: [] });
  const evidence = { orderId: String(oid), reference: 'TEST-CASH-001', amountPaise: 45000, paidAt: new Date().toISOString() };
  await request('/receipts', 409, { ...evidence, amountPaise: 2 });
  const { id } = await request('/receipts', 201, evidence);
  await request('/receipts', 409, evidence);
  assert.equal(await Receipt.countDocuments(), 0);
  const pending = await Task.findById(id).lean();
  const review = () => workflow.decide(id, 'approve', pending.updatedAt.toISOString(), { id: String(admin._id), adminId: 'operator' });
  const votes = await Promise.allSettled([review(), review()]);
  assert.equal(votes.filter(v => v.status === 'fulfilled').length, 1);
  const workers = await Promise.all([workflow.executeOne(), workflow.executeOne()]);
  assert.equal(workers.filter(Boolean).length, 1);
  assert.equal(await Receipt.countDocuments(), 1);
  assert.equal((await Task.findById(id)).status, 'completed');
  const metrics = await runner.windows(new Date());
  assert.equal(metrics.week.revenuePaise, 45000);
  assert.equal(metrics.lifetime.paidOrders, 1);
  assert.doesNotMatch(JSON.stringify(metrics), /private@example|TEST-CASH/);
  assert.doesNotMatch(JSON.stringify(await request('', 200, null, viewer)), /TEST-CASH|approvalHash|private@example/);

  t.mock.method(publishing, 'mode', () => 'instagram');
  process.env.GROWTH_INSTAGRAM_ID = '1234';
  const execute = t.mock.method(publishing, 'execute', async () => ({ message: 'Fixture only' }));
  await workflow.propose([{ agent: 'content', kind: 'social', title: 'Review test', payload: { caption: 'Original' } }],
    new mongoose.Types.ObjectId(), new Date());
  const social = await Task.findOne({ title: 'Review test' }).lean();
  await workflow.decide(String(social._id), 'approve', social.updatedAt.toISOString(), { id: String(admin._id), adminId: 'operator' });
  await Task.updateOne({ _id: social._id }, { $set: { 'payload.caption': 'Altered' } });
  await workflow.executeOne();
  assert.equal((await Task.findById(social._id)).status, 'failed');
  assert.equal(execute.mock.callCount(), 0);
  await Task.updateOne({ _id: social._id }, { $set: { status: 'running', startedAt: new Date(0) } });
  await workflow.maintain(new Date());
  assert.equal((await Task.findById(social._id)).status, 'uncertain');
  assert.equal((await Job.findById('audit')).attempts, 0);
  assert.equal(global.fetch.mock.callCount(), 0);
});
