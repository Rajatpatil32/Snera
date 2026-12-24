/**
 * feed.js — public Google Merchant Center product feed.
 *
 *   GET /api/feed/google.xml               public — register this URL in Merchant Center as a
 *                                          "scheduled fetch" data source
 *   GET /api/feed/google/diagnostics       admin  — products/variants skipped from the feed, and why
 */
const router  = require('express').Router();
const Product = require('../models/Product');
const auth    = require('../middleware/auth');
const { buildGoogleFeed } = require('../services/googleFeed');
const { shareBuild } = require('../services/seoGeneration');

const FIELDS = 'name slug category productType gender price comparePrice description fabric tags sizes sizePricing soldSizes colorGroups images designMode designColors seo';

const loadProducts = () => Product.find({ isActive: true, 'seo.noIndex': { $ne: true } }).select(FIELDS).sort({ createdAt: 1 }).lean();
const feed = shareBuild(async () => buildGoogleFeed(await loadProducts()));

router.get('/google.xml', async (req, res) => {
  try {
    const { xml } = await feed();
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=900');
    res.send(xml);
  } catch (err) {
    console.error('[feed]', err.message);
    res.status(503).type('text/plain').send('Feed temporarily unavailable');
  }
});

router.get('/google/diagnostics', auth, async (req, res) => {
  try {
    const { count, skipped } = await feed();
    res.json({ items: count, skippedCount: skipped.length, skipped });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
