'use strict';
const router = require('express').Router();
const { devices, signingKey, deviceId, subscription, deliver } = require('../services/adminAlerts');
router.use(require('../middleware/auth'));

router.get('/key', async (req,res) => {
  try { res.json({ publicKey: (await signingKey()).publicKey }); }
  catch { res.sendStatus(503); }
});
router.post('/device', async (req,res) => {
  let sub;
  try { sub = subscription(req.body); } catch { return res.sendStatus(400); }
  const id = deviceId(sub.endpoint);
  const admin = req.admin.adminId;
  if (!Number.isFinite(req.admin.exp)) return res.sendStatus(401);
  try {
    const persistent = req.body.persistent === true;
    if (persistent && !/^[a-f0-9]{24}$/i.test(req.admin.id || '')) return res.sendStatus(403);
    const update = persistent
      ? { $set: { admin, owner: req.admin.id, subscription: sub }, $unset: { expires: 1 } }
      : { $set: { admin, subscription: sub, expires: new Date(req.admin.exp * 1000) }, $unset: { owner: 1 } };
    await devices.updateOne({ _id: id }, update, { upsert: true });
    res.json({ id });
  } catch { res.sendStatus(503); }
});
router.post('/device/:id/test', async (req,res) => {
  try {
    const device = await devices.findOne({ _id: req.params.id, admin: req.admin.adminId, $or: [{ expires: { $gt: new Date() } }, { owner: req.admin.id, expires: { $exists: false } }] }).lean();
    if (!device) return res.sendStatus(404);
    await deliver(device,'test');
    res.sendStatus(204);
  } catch { res.sendStatus(503); }
});
router.delete('/device/:id', async (req,res) => {
  try {
    await devices.deleteOne({ _id: req.params.id, admin: req.admin.adminId });
    res.sendStatus(204);
  } catch { res.sendStatus(503); }
});
module.exports = router;
