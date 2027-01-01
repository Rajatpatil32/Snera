/**
 * seo.js — SEO data endpoints.
 *
 *   GET /api/seo/manifest   Everything frontend/scripts/prerender.js needs to generate static,
 *                           crawlable HTML for every public page (head tags, JSON-LD, body
 *                           snapshot). Build requests include historical server redirect rules.
 */
const router     = require('express').Router();
const Product    = require('../models/Product');
const Collection = require('../models/Collection');
const Blog       = require('../models/Blog');
const { buildManifest } = require('../services/seoRender');
const { shareBuild } = require('../services/seoGeneration');
const { auditCatalogue } = require('../services/seoAudit');
const auth       = require('../middleware/auth');

const PRODUCT_FIELDS = 'name slug slugHistory productType category gender price comparePrice description fabric careInstructions sizes sizePricing soldSizes colorGroups images designMode designColors isActive isFeatured tags seo createdAt updatedAt';

const manifest = shareBuild(async () => {
  const [products, collections, blogs] = await Promise.all([
    Product.find({}).select(PRODUCT_FIELDS).sort({ createdAt: -1 }).lean(),
    Collection.find({}).select('isActive name slug description image seo products displayOrder group updatedAt').sort({ displayOrder: 1, name: 1 }).lean(),
    Blog.find({ isPublished: true }).select('title slug excerpt content featuredImage category author readTime seo publishedAt createdAt updatedAt isPublished').sort({ publishedAt: -1 }).lean(),
  ]);
  return buildManifest(products, collections, blogs);
});

router.get('/manifest', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').vary('X-Snera-Prerender');
    const data = await manifest();
    // Content negotiation, not authentication. These are public old paths.
    // Keep the storefront representation free of import identifiers while
    // allowing the static build to preserve existing inbound links.
    const full = req.get('X-Snera-Prerender') === '1';
    const visible = path => !/^\/product\/(?:casesafe|carframe)-/i.test(path);
    res.json(full ? data : { ...data, redirects: data.redirects.filter(r => visible(r.from)),
      gone: data.gone.filter(visible) });
  } catch (err) {
    console.error('[seo/manifest]', err.message);
    res.status(500).json({ error: 'Catalogue manifest unavailable.' });
  }
});

// GET /api/seo/audit — admin only: on-page score of every active product, weakest first, with what to fix
router.get('/audit', auth, async (req, res) => {
  try {
    const [products, collections] = await Promise.all([Product.find({}).lean(), Collection.find({ isActive: true }).lean()]);
    res.json(auditCatalogue(products, collections));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/health', auth, async (req,res)=>{
  try {
    const [products,collections]=await Promise.all([Product.find({}).lean(),Collection.find({}).lean()]);
    res.set('Cache-Control','no-store');
    res.json(require('../services/seoHealth').auditHealth(products,collections));
  } catch(err){console.error('[seo/health]',err.message);res.status(500).json({error:'SEO audit failed'});}
});
module.exports = router;
