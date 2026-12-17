'use strict';
const mongoose = require('mongoose');
const { randomBytes } = require('node:crypto');
const HOUR = 3600000;
const WEEK = 168 * HOUR;
const active = ['queued', 'retry', 'accepted'];
const validId = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const events = () => mongoose.connection.collection('adminalertevents');
const lifetime = topic => topic === 'test' ? 120000 : HOUR;
const warn = () => console.warn('Admin alert queue unavailable');

// No customer fields, order identifiers or subscription secrets in the queue.
// One random acknowledgement per device. The browser can confirm while signed out.
module.exports = function alertQueue({ topics, eligible, deliver }) {
  async function record(topic, devices) {
    const at = new Date();
    const event = {
      _id: new mongoose.Types.ObjectId(), topic, at, expires: new Date(+at + WEEK),
      targets: devices.map(device => ({
        device: device._id, owner: String(device.owner || ''), admin: device.admin,
        receipt: randomBytes(32).toString('hex'), attempts: 0, status: 'queued', next: at,
      })),
    };
    await events().insertOne(event);
    return event;
  }

  async function attempt(event, target, device) {
    const { receipt, attempts } = target;
    const due = { receipt, attempts, status: { $in: active }, next: { $lte: new Date() } };
    // Another process may be draining the same records during a deployment.
    const lock = await events().updateOne({ _id: event._id, targets: { $elemMatch: due } }, {
      $inc: { 'targets.$.attempts': 1 }, $set: { 'targets.$.next': new Date(Date.now() + 60000) },
    });
    if (!lock.modifiedCount) return;
    let status, delay;
    const remaining = +event.at + lifetime(event.topic) - Date.now();
    if (remaining <= 0 || attempts >= 4) status = 'expired';
    else if (!device || String(device.owner || '') !== target.owner || device.admin !== target.admin) status = 'inactive';
    else {
      try {
        await deliver(device, event.topic, receipt, Math.ceil(remaining / 1000));
        status = 'accepted';
        // One resend for updated workers that have not acknowledged a real alert.
        if (device.receipts && event.topic !== 'test' && attempts === 0) delay = 45000;
      } catch (err) {
        const code = err.statusCode;
        if (code === 404 || code === 410) status = 'expired';
        else if ((!code || code === 408 || code === 429 || code >= 500) && attempts < 3) {
          status = 'retry';
          delay = [15000, 60000, 300000][attempts];
          const seconds = Number(err.headers?.['retry-after']);
          if (seconds > 0) delay = Math.max(delay, seconds * 1000);
        } else status = 'failed';
      }
    }
    if (delay && delay >= remaining) { delay = null; if (status === 'retry') status = 'expired'; }
    const update = { $set: { 'targets.$.status': status } };
    if (delay) update.$set['targets.$.next'] = new Date(Date.now() + delay);
    else update.$unset = { 'targets.$.next': '' };
    // A very fast browser can acknowledge before the push service responds.
    await events().updateOne({ _id: event._id, targets: { $elemMatch: {
      receipt, attempts: attempts + 1, status: { $in: active },
    } } }, update);
    return status;
  }

  async function dispatch(event) {
    const due = event.targets.filter(t => t.next && t.next <= new Date());
    if (!due.length) return;
    const devices = await eligible(due.map(t => t.device));
    for (let i = 0; i < due.length; i += 5) {
      await Promise.all(due.slice(i, i+5).map(t => attempt(event, t, devices.find(d => d._id === t.device))));
    }
  }

  async function broadcast(topic, background = false) {
    if (!topics.has(topic) || mongoose.connection.readyState !== 1) return;
    const devices = await eligible();
    let event;
    try { event = await record(topic, devices); }
    catch {
      // If only the new collection is unavailable, preserve existing delivery.
      warn();
      const fallback = Promise.allSettled(devices.map(device => deliver(device, topic)));
      if (!background) await fallback;
      return;
    }
    if (background) dispatch(event).catch(warn);
    else await dispatch(event);
  }

  function notify(topic) { return broadcast(topic, true).catch(warn); }

  async function testDevice(device) {
    const event = await record('test', [device]);
    return attempt(event, event.targets[0], device);
  }

  async function acknowledge(receipt, via) {
    if (!validId(receipt) || !['push', 'fallback'].includes(via)) return;
    const target = { receipt, status: { $in: [...active, 'failed'] } };
    if (via === 'push') target.attempts = { $gt: 0 };
    await events().updateOne({
      'targets.receipt': receipt, targets: { $elemMatch: target },
      ...(via === 'fallback' ? { topic: { $ne: 'test' } } : {}),
    }, {
      $set: { 'targets.$.status': via === 'push' ? 'confirmed' : 'fallback' },
      $unset: { 'targets.$.next': '' },
    });
  }

  async function history(admin, id) {
    const device = validId(id) ? id : null;
    const match = { device, admin: admin.adminId, owner: { $in: [String(admin.id || ''), ''] } };
    const [current] = device ? await eligible([device]) : [];
    const enabled = current && current.admin === admin.adminId && String(current.owner || '') === String(admin.id);
    const now = Date.now();
    const rows = await events().find({
      at: { $gt: new Date(now - WEEK) },
      $or: [{ topic: { $ne: 'test' } }, { targets: { $elemMatch: match } }],
    }).sort({ at: -1, _id: -1 }).limit(30).toArray();
    return rows.map(row => {
      const target = row.targets.find(t => t.device === device && t.admin === admin.adminId && match.owner.$in.includes(t.owner));
      const age = now - row.at;
      let status = target?.status || (row.targets.length ? 'unregistered' : 'no_devices');
      if (active.includes(status) && age >= lifetime(row.topic)) status = 'expired';
      const item = { id: String(row._id), topic: row.topic, at: row.at, status };
      if (enabled && target?.owner === String(admin.id) && row.topic !== 'test' && age < 900000 &&
          [...active, 'failed'].includes(status)) item.receipt = target.receipt;
      return item;
    });
  }

  async function drain() {
    const rows = await events().find({ 'targets.next': { $lte: new Date() } }).limit(20).toArray();
    for (const row of rows) await dispatch(row);
  }

  let running = false, timer;
  function start() {
    if (timer) return;
    events().createIndexes([
      { key: { expires: 1 }, expireAfterSeconds: 0 }, { key: { 'targets.next': 1 } },
      { key: { 'targets.receipt': 1 } }, { key: { at: -1, _id: -1 } },
    ]).catch(warn);
    async function tick() {
      if (running || mongoose.connection.readyState !== 1) return;
      running = true;
      try { await drain(); } catch { warn(); } finally { running = false; }
    }
    timer = setInterval(tick, 10000);
    timer.unref();
    tick();
  }

  return { start, history, acknowledge, notify, testDevice, broadcast, drain };
};
