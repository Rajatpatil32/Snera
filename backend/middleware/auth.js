'use strict';
const jwt = require('jsonwebtoken');

// Use the same configuration check when issuing and verifying admin sessions.
function requireSigningKey(res) {
  res.set('Cache-Control', 'private, no-store');
  const key = process.env.JWT_SECRET;
  if (!key?.trim() || key.trim() === 'snera_secret') {
    res.status(503).json({ error: 'Admin authentication is unavailable.' });
    return null;
  }
  return key;
}

function authMiddleware(req, res, next) {
  const key = requireSigningKey(res);
  if (!key) return;
  const bearer = /^Bearer (\S+)$/i.exec(req.get('authorization') || '');
  if (!bearer) return res.status(401).json({ error: 'Sign in to continue.' });

  let claims;
  try {
    // A remembered session requires both the HttpOnly cookie and this browser's marker.
    const remembered = bearer[1].startsWith('device.');
    const signed = remembered
      ? /(?:^|;\s*)__Host-snera-admin=([^;]+)/.exec(req.get('cookie') || '')?.[1]
      : bearer[1];
    claims = jwt.verify(signed, key, { algorithms: ['HS256'] });
    if (remembered ? claims.device !== bearer[1] : claims.device !== undefined) {
      return res.status(401).json({ error: 'Sign in to continue.' });
    }
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  if (typeof claims?.adminId !== 'string' || !claims.adminId.trim()) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  req.admin = claims;
  next();
}

module.exports = authMiddleware;
module.exports.requireSigningKey = requireSigningKey;
