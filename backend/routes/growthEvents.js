'use strict';
const router = require('express').Router();
const GrowthEvent = require('../models/GrowthEvent');
const requestLimit = require('../middleware/requestLimit');
const access = require('../services/growth/access');
const { trackingAllowed, parseEvent } = require('../services/growthTracking');

router.post('/', requestLimit({ limit: 120 }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!trackingAllowed(req)) return res.sendStatus(204);
  if (!req.is('application/json')) return res.sendStatus(415);
  if (Number(req.get('Content-Length')) > 1024) return res.sendStatus(413);
  const row = parseEvent(req.body);
  if (!row) return res.sendStatus(400);
  try {
    // Fail closed during startup or index creation failures. The event TTL
    // and uniqueness guarantees must exist even if the worker is paused.
    await access.prepare();
    await GrowthEvent.create(row);
  } catch (error) {
    // Retrying the same browser observation never adds a second occurrence.
    if (error.code !== 11000) return res.sendStatus(503);
  }
  res.sendStatus(204);
});

module.exports = router;
