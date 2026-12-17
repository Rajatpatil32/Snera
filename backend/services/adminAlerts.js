'use strict';
const mongoose = require('mongoose');
const push = require('web-push');
const { createHash, ECDH } = require('node:crypto');

const devices = mongoose.model('AdminPushDevice', new mongoose.Schema({
  _id: String, admin: String, owner: mongoose.Schema.Types.ObjectId, subscription: Object,
  expires: { type: Date, expires: 0 },
}));
const keys = mongoose.model('PushSigningKey', new mongoose.Schema({
  _id: String, publicKey: String, privateKey: String,
}));
const topics = new Set(['order', 'paid', 'enquiry', 'cancelled', 'refunded']);
const deviceId = endpoint => createHash('sha256').update(endpoint).digest('hex');
let active;
async function signingKey() {
  if (!active) {
    const pair = await keys.findOneAndUpdate({ _id: 'admin-v1' },
      { $setOnInsert: push.generateVAPIDKeys() }, { upsert: true, returnDocument: 'after' }).lean();
    active = { subject: 'mailto:contact@snera.in', publicKey: pair.publicKey, privateKey: pair.privateKey };
  }
  return active;
}

function subscription(input) {
  const { endpoint, keys: { p256dh, auth } = {} } = input || {};
  // Only Chrome FCM delivery endpoints, never arbitrary callback URLs.
  if (typeof endpoint !== 'string' || !/^https:\/\/fcm\.googleapis\.com\/(?:fcm\/send|wp)\/[A-Za-z0-9_:-]{16,1024}$/.test(endpoint) ||
      typeof auth !== 'string' || !/^[\w-]{22}$/.test(auth) ||
      typeof p256dh !== 'string' || !/^[\w-]{87}$/.test(p256dh)) throw Error('Invalid subscription');
  const point = Buffer.from(p256dh,'base64url');
  if (point[0] !== 4) throw Error('Invalid point');
  ECDH.convertKey(point, 'prime256v1');
  return { endpoint, keys: { p256dh, auth } };
}

async function deliver(device, topic) {
  try {
    await push.sendNotification(device.subscription, JSON.stringify({ topic }), {
      vapidDetails: await signingKey(), TTL: 300, timeout: 7000, urgency: 'high',
    });
  } catch (e) {
    if ([404,410].includes(e.statusCode)) await devices.deleteOne({ _id: device._id, 'subscription.keys.auth': device.subscription.keys.auth });
    throw e;
  }
}

async function broadcast(topic) {
  if (!topics.has(topic) || mongoose.connection.readyState !== 1) return;
  const candidates = await devices.find({ $or: [
    { expires: { $gt: new Date() } },
    { expires: { $exists: false }, owner: { $exists: true } },
  ] }).limit(100).lean();
  if (!candidates.length) return;
  const admins = await require('../models/Admin').find({ _id: { $in: candidates.map(d => d.owner).filter(Boolean) } }).select('adminId').lean();
  const rows = candidates.filter(d => d.owner
    ? admins.some(a => String(a._id) === String(d.owner) && a.adminId === d.admin)
    : d.expires > new Date());
  for (let i=0; i<rows.length; i+=5) {
    const results = await Promise.allSettled(rows.slice(i,i+5).map(row => deliver(row,topic)));
    if (results.some(r => r.status === 'rejected')) console.warn('Some admin alerts could not be delivered');
  }
}
function notify(topic) {
  broadcast(topic).catch(() => console.warn('Admin alerts unavailable'));
}
module.exports = { devices, signingKey, deviceId, subscription, notify, deliver, broadcast };
