const { notify } = require('../services/adminAlerts');
/**
 * enquiries.js — homepage "Tell us what you need" form.
 *
 *   POST /api/enquiries   public
 *
 * The storefront's chat box opens WhatsApp itself; this endpoint only makes sure the lead reaches the SNERA
 * inbox as well (a wa.me link merely pre-fills a chat — the customer still has to press Send).
 * No database model is involved. Basic abuse protection: honeypot field + per-IP rate limit.
 */
const router = require('express').Router();
const { sendEnquiryNotification } = require('../services/email');

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map(); // ip → [timestamps]

function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return recent.length > MAX_PER_WINDOW;
}

const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

router.post('/', async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });                    // honeypot: bots fill hidden fields
  // Behind Render's proxy req.ip is the proxy for everyone, so use the forwarded client address.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip;
  if (limited(ip)) return res.status(429).json({ error: 'Too many enquiries. Please message us on WhatsApp directly.' });

  const enquiry = {
    name: text(b.name, 80),
    phone: String(b.phone || '').replace(/\D/g, '').slice(-10),
    interest: text(b.interest, 100),
    quantity: text(b.quantity, 20),
    message: text(b.message, 1000),
    page: text(b.page, 200),
  };
  // The site-wide chat sends just a message (+ the page it was sent from); a contact is optional.
  if (!/^[6-9]\d{9}$/.test(enquiry.phone)) enquiry.phone = '';
  if (enquiry.message.length < 2 && !(enquiry.name.length >= 2 && enquiry.phone)) {
    return res.status(400).json({ error: 'Please type your message' });
  }

  notify('enquiry');
  require('../services/growth/outreach').capture(enquiry).catch(() => console.warn('Growth enquiry capture unavailable'));
  sendEnquiryNotification(enquiry).catch(() => {});                 // never block or fail the customer
  res.json({ ok: true });
});

module.exports = router;