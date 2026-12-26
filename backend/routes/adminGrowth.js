'use strict';
const router = require('express').Router();
const auth = require('../middleware/auth');
const requestLimit = require('../middleware/requestLimit');
const { enabled, permissions, prepare, problem } = require('../services/growth/access');
const { Report, Job, Task } = require('../models/Growth');
const { paymentReadiness, inspectRecentPayments } = require('../services/growth/payments');
const connectors = require('../services/growth/connectors');
const ai = require('../services/growth/ai');
const publishing = require('../services/growth/publish');
const runner = require('../services/growth/runner');
const { decide, proposeReceipt } = require('../services/growth/workflow');

router.use(auth, requestLimit({ limit: 90 }));
router.use(async (req, res, next) => {
  try {
    if (!enabled()) throw problem(503, 'Growth is not enabled.');
    req.growth = await permissions(req.admin);
    if (!req.growth || (req.method === 'POST' && !req.growth.canApprove)) {
      throw problem(403, 'Growth access is restricted.');
    }
    if (req.method === 'POST' && !req.is('application/json')) throw problem(415, 'JSON required.');
    await prepare();
    next();
  } catch (e) { next(e); }
});
function handle(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
}

const outreach = require('../services/growth/outreach');
router.get('/outreach', handle(async (req,res)=>{
  if (!req.growth.canApprove) throw problem(403,'Operator only.');
  res.set('Cache-Control','no-store').json(await outreach.list());
}));
router.post('/outreach', handle(async (req,res)=>{await outreach.add(req.body); res.sendStatus(201);}));
router.post('/outreach/discover', handle(async (req,res)=>{
  if(typeof req.body?.segment!=='string')throw problem(400,'Choose a collection.');
  await require('../services/growth/discovery').discover(new Date(),undefined,req.body.segment);
  res.sendStatus(202);
}));
router.post('/outreach/:id', handle(async (req,res)=>res.json(await outreach.change(req.params.id,req.body,req.admin.adminId))));
const taskFields = 'agent kind title reason priority payload scheduledFor mode target metric status createdAt updatedAt expiresAt approvedAt completedAt result.message outcome';
router.get('/', handle(async (req, res) => {
  const restricted = req.growth.canApprove ? {} : { kind: { $ne: 'receipt' } };
  const [report, job, current, history, dailyBuyers] = await Promise.all([
    Report.findOne().sort({ generatedAt: -1 }).select('-actor -__v').lean(),
    Job.findById('audit').lean(),
    Task.find({ ...restricted, status: { $in: ['pending','approved','running','uncertain'] } })
      .select(taskFields).sort({ priority: -1, scheduledFor: 1 }).limit(250).lean(),
    Task.find({ ...restricted, status: { $in: ['completed','expired','rejected','failed'] } })
      .select(taskFields).sort({ updatedAt: -1 }).limit(60).lean(),
    require('../services/growth/analytics').dailyBuyers().catch(() => null),
  ]);
  const disabled = process.env.GROWTH_WORKER_DISABLED === 'true';
  const running = !disabled && (!job || job.leaseUntil > new Date() || job.nextAt <= new Date());
  res.json({
    enabled: true, ...req.growth, canRun: req.growth.canRun && !disabled,
    running, nextAt: job?.nextAt || null, lastSuccess: job?.lastSuccess || null,
    lastError: disabled ? 'The scheduled worker is paused.' : job?.lastError || null,
    report, dailyBuyers, tasks: current.concat(history),
    readiness: {
      ...paymentReadiness(), ...connectors.readiness(), ...publishing.readiness(),
      openai: ai.readiness(), site: process.env.GROWTH_SITE_CHECKS === 'true', tracking: process.env.GROWTH_TRACKING_ENABLED === 'true',
    },
  });
}));

// Keep incidents separate from the full growth worker, which may execute
// separately approved actions. At most one bounded provider scan per minute.
let paymentDiagnostic, diagnosticUntil = 0;
router.get('/payment-diagnostic', handle(async (req, res) => {
  if (!req.growth.canApprove) throw problem(403, 'Operator only.');
  if (!paymentDiagnostic || Date.now() >= diagnosticUntil) {
    diagnosticUntil = Infinity;
    paymentDiagnostic = inspectRecentPayments().then(result => {
      diagnosticUntil = Date.now() + 60000;
      return result;
    }).catch(error => {
      paymentDiagnostic = undefined;
      diagnosticUntil = 0;
      throw error;
    });
  }
  res.set('Cache-Control','no-store').json(await paymentDiagnostic);
}));

router.post('/run', handle(async (req, res) => {
  if (process.env.GROWTH_WORKER_DISABLED === 'true') throw problem(503, 'Growth worker paused.');
  await runner.requestRun(req.admin.adminId);
  res.status(202).json({ queued: true });
  setImmediate(runner.tick);
}));

router.post('/receipts', handle(async (req, res) => {
  const task = await proposeReceipt(req.body, req.admin.adminId);
  res.status(201).json({ id: task._id, status: 'pending' });
}));

router.post('/tasks/:id/:decision', handle(async (req, res) => {
  const { id, decision } = req.params;
  if (decision === 'approve' && process.env.GROWTH_WORKER_DISABLED === 'true') {
    throw problem(503, 'Growth worker paused.');
  }
  const status = await decide(id, decision, req.body?.version, req.admin);
  res.json({ status });
  if (decision === 'approve') setImmediate(runner.tick);
}));

router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 11000) return res.status(409).json({ error: 'This task already exists.' });
  if (err.publicMessage && Number.isInteger(err.status)) return res.status(err.status).json({ error: err.publicMessage });
  res.status(503).json({ error: 'Growth service temporarily unavailable.' });
});

module.exports = router;

