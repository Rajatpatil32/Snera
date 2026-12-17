'use strict';
const { randomBytes } = require('node:crypto');
const cookie = { httpOnly: true, secure: true, sameSite: 'strict', path: '/' };
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const auth = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const key = auth.requireSigningKey(res);
  if (!key) return;
  const { adminId, password } = req.body || {};
  if (typeof adminId !== 'string' || !adminId.trim() || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Admin ID and password required.' });
  }

  try {
    const admin = await Admin.findOne({ adminId: adminId.trim() });
    if (!admin || !(await bcrypt.compare(password, admin.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const device = req.body.remember === true ? 'device.' + randomBytes(32).toString('hex') : null;
    const token = jwt.sign(
      { id: admin._id, adminId: admin.adminId, ...(device ? { device } : {}) },
      key,
      { algorithm: 'HS256', expiresIn: device ? '30d' : '24h' }
    );
    if (device) res.cookie('__Host-snera-admin', token, { ...cookie, maxAge: 30 * 86400000 });
    else res.clearCookie('__Host-snera-admin', cookie);
    res.json({ token: device || token, adminId: admin.adminId });
  } catch {
    res.status(503).json({ error: 'Admin authentication is unavailable.' });
  }
});

router.post('/logout', auth, (req,res) => {
  res.clearCookie('__Host-snera-admin', cookie);
  res.sendStatus(204);
});

// GET /api/auth/verify
router.get('/verify', auth, (req, res) => {
  res.json({ valid: true, adminId: req.admin.adminId });
});

module.exports = router;
