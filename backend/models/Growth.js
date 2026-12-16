'use strict';
const { Schema, model } = require('mongoose');
const { Mixed } = Schema.Types;

// A single scheduled audit has a renewable database lease. Approval and
// execution transitions live on the work item, not in process memory.
const job = new Schema({
  _id: String, nextAt: Date, lease: String, leaseUntil: Date, lastStarted: Date,
  lastSuccess: Date, lastError: String, attempts: { type: Number, default: 0 },
  requestedBy: String, requestedAt: Date, completedBy: String,
}, { versionKey: false });

const report = new Schema({
  generatedAt: { type: Date, required: true }, strategy: String,
  agents: [Mixed], ai: String, audit: Mixed, sources: Mixed,
  week: Mixed, month: Mixed, previous: Mixed, lifetime: Mixed, reconciliation: Mixed,
  actor: String, taskCount: Number,
});
report.index({ generatedAt: -1 }, { expireAfterSeconds: 400 * 86400 });

const task = new Schema({
  fingerprint: { type: String, required: true }, approvalHash: String,
  reportId: Schema.Types.ObjectId, agent: String, title: String, reason: String,
  priority: Number, metric: String, payload: { type: Mixed, required: true },
  kind: { type: String, enum: ['seo','social','action','receipt'], required: true },
  mode: { type: String, enum: ['manual','seo','instagram','receipt'], required: true },
  target: String, status: { type: String, default: 'pending',
    enum: ['pending','approved','running','completed','failed','uncertain','expired','rejected'] },
  scheduledFor: Date, expiresAt: Date, approvedBy: String, approvedUser: Schema.Types.ObjectId,
  approvedAt: Date, startedAt: Date, completedAt: Date, result: Mixed, outcome: Mixed, rollback: Mixed,
  log: [{ _id: false, action: String, actor: String, at: Date }],
}, { timestamps: true, minimize: false });
task.index({ fingerprint: 1 }, { unique: true });
task.index({ status: 1, scheduledFor: 1 });
task.index({ createdAt: -1 });
task.index({ kind: 1, 'payload.orderId': 1 }, { unique: true,
  partialFilterExpression: { kind: 'receipt', status: { $in: ['pending','approved','running','completed','uncertain'] } } });

module.exports = {
  Job: model('GrowthJob', job), Report: model('GrowthReport', report), Task: model('GrowthTask', task),
};
