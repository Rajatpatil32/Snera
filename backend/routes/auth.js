'use strict';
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
    const token = jwt.sign(
      { id: admin._id, adminId: admin.adminId },
      key,
      { algorithm: 'HS256', expiresIn: '24h' }
    );
    res.json({ token, adminId: admin.adminId });
  } catch {
    res.status(503).json({ error: 'Admin authentication is unavailable.' });
  }
});

// GET /api/auth/verify
router.get('/verify', auth, (req, res) => {
  res.json({ valid: true, adminId: req.admin.adminId });
});

module.exports = router;
