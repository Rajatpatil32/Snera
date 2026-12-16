'use strict';
const GrowthEvent = require('../models/GrowthEvent');
const validId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const allowed = (key, value) => GrowthEvent.schema.path(key).enumValues.includes(value);
const KEYS = new Set(['consent', 'session', 'eventId', 'kind', 'channel', 'campaign', 'productId', 'path']);

function trackingAllowed(req) {
  if (process.env.GROWTH_ENABLED !== 'true' || process.env.GROWTH_TRACKING_ENABLED !== 'true' || req.get('DNT') === '1' ||
      req.get('Sec-GPC') === '1' || req.get('Authorization')) return false;
  const origin = req.get('Origin');
  if (!['https://snera.in', 'https://www.snera.in', process.env.FRONTEND_URL].filter(Boolean).includes(origin) &&
      !(process.env.NODE_ENV !== 'production' && origin === 'http://localhost:3000')) return false;
  return !/bot\b|spider|crawler|facebookexternalhit|lighthouse|pagespeed/i.test(req.get('User-Agent') || '');
}

function parseEvent(body) {
  if (!body || body.consent !== true || Object.keys(body).some(key => !KEYS.has(key))) return null;
  const { eventId, session, kind, channel, path, productId, campaign = '' } = body;
  if (!validId(eventId) || !validId(session) || !allowed('kind', kind) ||
      !allowed('channel', channel) || !allowed('path', path)) return null;
  if (typeof campaign !== 'string' || (campaign && (!/^[a-z][a-z0-9_-]{1,39}$/.test(campaign) || /\d{7}/.test(campaign) ||
      campaign.replace(/\D/g, '').length >= 10))) return null;
  const row = { eventId, session, kind, channel, path, campaign };
  if (kind === 'product' || kind === 'cart') {
    if (typeof productId !== 'string' || !/^[a-f0-9]{24}$/i.test(productId)) return null;
    row.productId = productId;
  } else if (productId !== undefined) return null;
  return row;
}

// Checkout must remain usable if tracking is disabled, rejected or unavailable.
// Never link an order from a self-asserted channel or an expired, unseen token.
async function checkoutAttribution(req) {
  const { growthSession, growthConsent } = req.body || {};
  if (growthConsent !== true || !validId(growthSession) || !trackingAllowed(req)) return {};
  let timer;
  try {
    const recent = GrowthEvent.exists({
      session: growthSession, createdAt: { $gte: new Date(Date.now() - 30 * 60 * 1000) },
    }).maxTimeMS(150).exec();
    const found = await Promise.race([
      recent, new Promise(resolve => { timer = setTimeout(() => resolve(null), 200); }),
    ]);
    return found ? { growthSession } : {};
  } catch { return {}; }
  finally { clearTimeout(timer); }
}

module.exports = { trackingAllowed, parseEvent, checkoutAttribution };
