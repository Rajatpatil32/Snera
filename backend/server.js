const { isVps } = require('./services/runtime');
if (!isVps) require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');

const app = express();

// ─── Security + SEO Headers ───────────────────────────────────────────────────
// These headers improve security (Googlebot trusts HTTPS sites more) and
// signal to crawlers that the site is well-maintained.
app.use((req, res, next) => {
  // HTTPS enforcement signal
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  // Prevent MIME sniffing (affects crawl quality signals)
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // XSS protection
  res.setHeader('X-XSS-Protection', '1; mode=block');
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  // Referrer policy (privacy-friendly, preserves analytics on same-origin)
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Allow Google to read structured data from images
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ─── Cache headers for static assets ─────────────────────────────────────────
// Uploads (product images): cache aggressively — improves LCP scores
app.use('/uploads', (req, res, next) => {
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Vary', 'Accept-Encoding');
  next();
}, express.static(path.join(__dirname, 'uploads')));

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({
  origin: isVps
    ? ['https://snera.in', 'https://www.snera.in']
    : [process.env.FRONTEND_URL, 'http://localhost:3000', 'https://suvidhasetu.netraa.co.in'],
  credentials: true,
}));
// A signature must be checked against the exact bytes sent by Razorpay.
const growth = require('./services/growth/access');
const payments = require('./services/growth/payments');
const requestLimit = require('./middleware/requestLimit');
// A signed order update is transactional, independent of optional visitor analytics.
if (growth.enabled() || payments.paymentReadiness().webhook) {
  app.post('/api/growth/razorpay', requestLimit({ limit: 180 }),
    express.raw({ type: 'application/json', limit: '128kb', inflate: false }), payments.webhook);
}
if (growth.enabled()) {
  app.post('/api/growth/research-import',requestLimit({limit:8}),
    express.raw({type:'application/json',limit:'96kb',inflate:false}),
    require('./services/growth/researchImport').handler);
  if (process.env.GROWTH_TRACKING_ENABLED === 'true') {
    app.use('/api/growth/events', express.json({ limit: '1kb' }), require('./routes/growthEvents'));
  }
}
const storeTraffic = require('./routes/storeTraffic');
app.use('/api', storeTraffic.router);
// Expose only the public packaging key while staging the Pocket 5 file.
app.get('/api/stl-kit/pocket5-snap/status', requestLimit({limit:60}), async (_req,res) => {
  res.set('Cache-Control','no-store');
  try {
    if (isVps && mongoose.connection.readyState === 1) {
      const publicKey = await require('./services/pocket5Asset').publicKey(mongoose.connection.collection('stlassets'));
      if (publicKey) return res.json({available:false,publicKey});
    }
  } catch { /* No download until the package has been verified. */ }
  return res.status(503).json({available:false});
});
const stlKit = require('./routes/stlKit');
app.use('/api/stl-kit/gravity-v2', stlKit.forGravity(require('./services/gravityAsset')));
app.use('/api/stl-kit', stlKit);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure trusted proxy hops only for your known deployment topology.
if (/^[1-9]\d*$/.test(process.env.TRUST_PROXY_HOPS || '')) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
app.use('/api/auth', requestLimit({limit:30}));
app.use('/api/orders', requestLimit({limit:90}));
app.use('/api/enquiries', requestLimit({limit:20}));
// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/homepage', require('./routes/homepage'));
app.use('/api/admin/alerts', require('./routes/adminAlerts'));
app.use('/api/admin/growth', require('./routes/adminGrowth'));
app.use('/api/admin/mail', require('./routes/adminMail'));
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/orders',   require('./routes/orders'));
app.use('/api/upload',   require('./routes/upload'));
app.use('/api/mockups',  require('./routes/mockups'));
app.use('/api/design',   require('./routes/design'));

// Sitemap — mounted at /api/sitemap
// Accessible at:
//   /api/sitemap/          → sitemap index
//   /api/sitemap.xml       → sitemap index (for robots.txt reference — no redirect)
//   /api/sitemap/pages.xml
//   /api/sitemap/products.xml
// robots.txt points to: /api/sitemap.xml (serves index directly)
const sitemapRoutes = require('./routes/sitemap');
// The index must be reachable at /sitemap.xml and /api/sitemap.xml — a router mounted at
// /api/sitemap does NOT match '/api/sitemap.xml', so these are mounted explicitly.
app.get(['/sitemap.xml', '/api/sitemap.xml'], sitemapRoutes.sitemapIndex);
app.use('/api/sitemap',  sitemapRoutes);

// SEO: prerender manifest (used at frontend build time) + Google Shopping product feed
app.use('/api/seo',  require('./routes/seo'));
app.use('/api/feed', require('./routes/feed'));
app.use('/api/enquiries', require('./routes/enquiries'));  // homepage enquiry form → email (WhatsApp redirect is client-side)

app.use('/api/blog',        require('./routes/blog'));
app.use('/api/collections', require('./routes/collection'));
app.use('/api/google-merchant',  require('./routes/googleMerchant'));

// Health check. The pinned VPS release controller writes this public Git SHA
// into the staged backend. Do not expose paths, configuration or credentials.
let release;
try {
  const sha = require('node:fs').readFileSync(path.join(__dirname, 'DEPLOYED_COMMIT'), 'utf8').trim();
  if (/^[a-f0-9]{40}$/.test(sha)) release = sha.slice(0,12);
} catch { /* local and pre-release environments may not have a marker */ }
app.get('/api/health', (req, res) => {
  const ready = !isVps || mongoose.connection.readyState === 1;
  res.set('Cache-Control','no-store').status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'starting', brand: 'SNERA', ...(release ? {release} : {}) });
});

// Public runtime config — lets the frontend know which checkout options
// are turned on without a rebuild. Toggle via backend/.env → COD_ENABLED=true|false
app.get('/api/config', (req, res) => {
  res.json({
    codEnabled: String(process.env.COD_ENABLED).toLowerCase() === 'true',
    storeTraffic: storeTraffic.enabled(),
    growthTracking: growth.enabled() && process.env.GROWTH_TRACKING_ENABLED === 'true',
  });
});

// ─── Keep-Alive (Render free tier) ───────────────────────────────────────────
// Render spins down free services after ~15 min of inactivity.
// This self-ping every 14 minutes keeps the server awake.
// RENDER_EXTERNAL_URL is automatically set by Render in production.
const SELF_URL = process.env.RENDER_EXTERNAL_URL;
if (SELF_URL) {
  const https = require('https');
  const PING_INTERVAL_MS = 14 * 60 * 1000; // 14 minutes

  setInterval(() => {
    const url = `${SELF_URL}/api/health`;
    https.get(url, (res) => {
      console.log(`[keep-alive] ping → ${url} | status: ${res.statusCode}`);
    }).on('error', (err) => {
      console.warn(`[keep-alive] ping failed: ${err.message}`);
    });
  }, PING_INTERVAL_MS);

  console.log(`✓ Keep-alive enabled — pinging ${SELF_URL}/api/health every 14 min`);
}

// ─── Database ─────────────────────────────────────────────────────────────────
const mongoUri = process.env.MONGODB_URI || (isVps ? undefined : 'mongodb://localhost:27017/snera');
const mongoOptions = isVps ? { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 12000 } : {};
mongoose.connect(mongoUri, mongoOptions)
  .then(() => {
    console.log('✓ MongoDB connected');
    if (isVps) require('./services/pocket5Asset').prepare(mongoose.connection.collection('stlassets'))
      .catch(() => console.error('Pocket 5 asset preparation paused'));
    require('./services/adminAlerts').start();
    if (isVps) require('./services/gravityHolder').publish(
      require('./models/Product'), require('./models/Collection'), mongoose.connection.collection('catalogue_migrations')
    ).catch(err => console.error('Gravity holder import paused', err.code || err.name));
    const reminders = require('./services/checkoutReminders');
    reminders.start().catch(reminders.warn);
    if (growth.enabled()) require('./services/growth/runner').start();
    if (!isVps) seedAdmin();
    if (isVps) require('./services/photoGifts').publish(
      require('./models/Product'), require('./models/Collection'), mongoose.connection.collection('catalogue_migrations')
    ).catch(err => console.error('Photo gift import paused', err.code || err.name));
    if (isVps) require('./services/devotionalFrames').publish(
      require('./models/Product'), require('./models/Collection'), mongoose.connection.collection('catalogue_migrations')
    ).catch(err => console.error('Devotional frame import paused', err.code || err.name));
    if (isVps) require('./services/keychainDrafts').publish(
      require('./models/Product'), require('./models/Collection'), mongoose.connection.collection('catalogue_migrations')
    ).catch(err => console.error('Keychain draft import paused', err.code || err.name));
    require('./services/designModel').retrain(require('./models/DesignQuery')).catch(console.error);
  })
  .catch(err => {
    if (isVps) {
      console.error('MongoDB unavailable. Check Atlas access and credentials.');
      process.exit(1);
    }
    console.error('✗ MongoDB connection error:', err);
  });

// Seed default admin if not exists
async function seedAdmin() {
  const Admin = require('./models/Admin');
  const bcrypt = require('bcryptjs');
  const exists = await Admin.findOne({ adminId: process.env.ADMIN_ID || 'admin' });
  if (!exists) {
    if (!process.env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD is required to create the initial admin');
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
    await Admin.create({ adminId: process.env.ADMIN_ID || 'admin', password: hash });
    console.log('✓ Default admin seeded');
  }
}

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5100;
app.listen(PORT, isVps ? '127.0.0.1' : undefined, () => console.log(`✓ SNERA backend running on port ${PORT}`));
