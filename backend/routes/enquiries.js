const reminders = require('../services/checkoutReminders');
const { notify } = require('../services/adminAlerts');
/**
 * enquiries.js — homepage "Tell us what you need" form.
 *
 *   POST /api/enquiries   public
 *
 * The storefront's chat box opens WhatsApp itself; this endpoint only makes sure the lead reaches the SNERA
 * inbox as well (a wa.me link merely pre-fills a chat — the customer still has to press Send).
 * The alert log contains no enquiry content. Basic abuse protection: honeypot field + per-IP rate limit.
 */
const router = require('express').Router();
const { sendEnquiryNotification } = require('../services/email');
const inbox = require('../services/enquiryInbox');
const auth = require('../middleware/auth');
const Admin = require('../models/Admin');

router.get('/admin', auth, async (req, res) => {
  res.set({ 'Cache-Control': 'private, no-store', 'Pragma':'no-cache' });
  const { id, adminId } = req.admin || {};
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id) || typeof adminId !== 'string' || !adminId.trim()) {
    return res.sendStatus(403);
  }
  const { before } = req.query;
  if (before !== undefined && (typeof before !== 'string' || !/^[a-f0-9]{24}$/i.test(before))) return res.sendStatus(400);
  try {
    if (!await Admin.exists({ _id:id, adminId })) return res.sendStatus(403);
    res.json(await inbox.list(before));
  } catch { res.sendStatus(503); }
});

// Preserve the public route, never its query string, fragment or private order path.
function publicPage(value) {
  const path = typeof value === 'string' ? value.split(/[?#]/,1)[0].replace(/\/$/,'').toLowerCase() : '';
  if (!path && value === '/') return '/';
  return /^\/(?:product\/[a-z0-9_-]{1,180}|collection\/[a-z0-9_-]{1,180}|stl-files(?:\/(?:image-to-stl|keychains|replacement-parts|hanuman-chalisa-mini-book))?|personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?|shop|contact|checkout|custom-greetings|custom|build-your-nfc-pack|build-your-bag-charm-pack)$/.test(path) ? path : '';
}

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
    page: publicPage(b.page),
  };
  // The site-wide chat sends just a message (+ the page it was sent from); a contact is optional.
  if (!/^[6-9]\d{9}$/.test(enquiry.phone)) enquiry.phone = '';
  if (enquiry.message.length < 2 && !(enquiry.name.length >= 2 && enquiry.phone)) {
    return res.status(400).json({ error: 'Please type your message' });
  }

  let reminderToken;
  const contact = b.source === 'contact';
  const checkout = b.source === 'checkout' && enquiry.page === '/checkout' && enquiry.phone && enquiry.name;
  if (contact) {
    // This form has no WhatsApp copy. Keep the draft on screen if delivery fails.
    const email = typeof b.email === 'string' ? b.email.trim() : '';
    if (email.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email) ||
        typeof b.name !== 'string' || b.name.length > 80 || enquiry.name.length < 2 ||
        typeof b.message !== 'string' || b.message.length > 1000 || enquiry.message.length < 2) {
      return res.status(400).json({ error: 'Please check your contact details and message.' });
    }
    enquiry.email = email;
    if (!/^\/(?:product\/|stl-files(?:\/|$)|personalised-nfc(?:\/|$)|custom-greetings$)/.test(enquiry.page)) enquiry.page = '/contact';
  } else if (checkout) {
    const email = typeof b.email === 'string' ? b.email.trim() : '';
    if (email && !reminders.validRecipient(email)) return res.status(400).json({error:'Check your email address.'});
    enquiry.email = email;
    enquiry.interest = 'WhatsApp cart enquiry';
  }

  // Only explicit website submissions reach this route. A WhatsApp draft or
  // click alone is neither an inbox entry nor evidence of a delivered chat.
  const id = await inbox.save(enquiry, contact ? 'contact' : checkout ? 'checkout' : 'chat')
    .catch(() => { console.warn('Enquiry inbox write unavailable'); return null; });
  const mail = sendEnquiryNotification(enquiry).catch(() => false);
  if (id) {
    // A slow mail server should never block a customer whose message was saved.
    mail.then(ok => inbox.recordNotification(id, ok)).catch(() => console.warn('Enquiry notification status unavailable'));
  } else if (!await mail) {
    return res.status(503).json({ error: 'Could not confirm receipt. Keep your draft and try again.' });
  }

  if (contact) {
    await reminders.cancel({email:enquiry.email}).catch(reminders.warn);
  } else {
    const captured = require('../services/growth/outreach').capture(enquiry)
      .then(() => true).catch(() => { console.warn('Growth enquiry capture unavailable'); return false; });
    if (checkout) {
      const recorded = await captured;
      reminderToken = await reminders.schedule({
        kind:'whatsapp', customer:enquiry, cartItems:b.cartItems, requested:recorded && reminders.requested(req),
      }).catch(reminders.warn);
    } else if (enquiry.phone) {
      await reminders.cancel(enquiry).catch(reminders.warn);
    }
  }
  await notify('enquiry');
  res.set('Cache-Control','no-store').json({ ok:true, saved:!!id, reminderToken });
});

module.exports = router;
