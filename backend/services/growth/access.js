'use strict';
const Admin = require('../../models/Admin');
const { Task, Report, Job } = require('../../models/Growth');
const Receipt = require('../../models/GrowthReceipt');
const Event = require('../../models/GrowthEvent');
const Order = require('../../models/Order');

const enabled = () => process.env.GROWTH_ENABLED === 'true';
const listed = (list, actor) => !!actor && (list || '').split(',').map(s => s.trim()).includes(actor);

async function permissions({ id, adminId }) {
  const canApprove = listed(process.env.GROWTH_ADMIN_IDS, adminId);
  if (!(canApprove || listed(process.env.GROWTH_VIEWER_IDS, adminId))) return null;
  if (!/^[a-f\d]{24}$/i.test(String(id)) || !await Admin.exists({ _id: id, adminId })) return null;
  return { canApprove, canRun: canApprove };
}

// Explicitly create only additive indexes. Production Mongoose disables
// autoIndex and autoCreate. Never sync/drop existing catalogue indexes.
let pending;
async function prepare() {
  if (!pending) {
    pending = (async () => {
      for (const Model of [Job, Event, Receipt, Task, Report]) {
        await Model.createCollection();
        await Model.createIndexes();
      }
      await Order.collection.createIndex({ 'payment.status': 1, createdAt: 1 });
      await Order.collection.createIndex({ growthSession: 1 }, { sparse: true });
    })().catch(e => { pending = null; throw e; });
  }
  return pending;
}

function problem(status, message) {
  return Object.assign(new Error(message), { status, publicMessage: message });
}
module.exports = { enabled, permissions, prepare, problem };
