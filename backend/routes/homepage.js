const router = require('express').Router();
const Collection = require('../models/Collection');
const Product = require('../models/Product');
const Settings = require('../models/HomepageSettings');
const auth = require('../middleware/auth');
const { resolveSections, validateSections } = require('../services/homepageConfig');
const { LISTING_FIELDS, listingCard, PUBLIC_FIELDS, publicProduct } = require('../services/catalogueCards');
const { triggerRebuild } = require('../services/rebuildHook');

const IMAGE_FIELDS = 'images colorGroups.images designColors.image';
const images = p => [
  ...(p.images || []),
  ...(p.colorGroups || []).flatMap(g => g.images || []),
  ...(p.designColors || []).map(g => g.image),
].filter(Boolean);
const scope = c => ({ isActive: true, $or: [{ category: c.name }, { _id: { $in: c.products || [] } }] });
const byId = rows => new Map(rows.map(row => [String(row._id), row]));

async function config(compact = false) {
  const [collections, saved] = await Promise.all([
    Collection.find({ isActive: true })
      .select(compact ? 'name slug description image displayOrder products' : undefined).lean(),
    Settings.findOne({ key: 'homepage' }).lean(),
  ]);
  return {
    collections,
    sections: resolveSections(collections, saved?.sections),
    banner: saved?.banner || '/snera-banner.webp',
    bannerAlt: saved?.bannerAlt || 'Make it yours with SNERA',
  };
}

// A product may be picked in several shelves. Read it once, then recheck
// collection membership and the selected image separately for each shelf.
async function loadPicks(sections, fields) {
  const ids = [...new Set(sections.flatMap(s => s.featuredProducts.map(x => x.productId)))];
  if (!ids.length) return new Map();
  const rows = await Product.find({ isActive: true, _id: { $in: ids } })
    .select(fields ? fields + ' category' : undefined).lean();
  return byId(rows);
}

function selectedProducts(c, picks, rows) {
  if (!picks.length) return [];
  const curated = new Set((c.products || []).map(String));
  return picks.flatMap(({ productId, image }) => {
    const p = rows.get(productId);
    if (!p || (p.category !== c.name && !curated.has(productId))) return [];
    return [{ ...p, homepageImage: image && images(p).includes(image) ? image : undefined }];
  });
}

router.get('/', async (req, res) => {
  try {
    const compact = req.query.view === 'card';
    const fields = compact ? LISTING_FIELDS : PUBLIC_FIELDS;
    const { collections, sections, banner, bannerAlt } = await config(compact);
    const map = byId(collections);
    const enabled = sections.filter(s => s.enabled);
    const picks = await loadPicks(enabled, fields);
    const shelves = await Promise.all(enabled.map(async s => {
      const c = map.get(s.collectionId);
      const products = selectedProducts(c, s.featuredProducts, picks);
      const remaining = s.count - products.length;
      if (remaining > 0) {
        const filter = scope(c);
        if (products.length) filter._id = { $nin: products.map(p => p._id) };
        products.push(...await Product.find(filter).select(fields)
          .sort({ isFeatured: -1, createdAt: -1, _id: 1 }).limit(remaining).lean());
      }
      return {
        c: compact ? { _id: c._id, name: c.name, slug: c.slug, description: c.description, image: c.image } : c,
        products: products.map(compact ? listingCard : publicProduct),
        count: s.count,
        featureImage: s.featureImage,
      };
    }));
    res.json({ shelves, banner, bannerAlt });
  } catch (e) {
    res.status(503).json({ error: 'Homepage unavailable' });
  }
});

router.get('/admin', auth, async (req, res) => {
  try {
    res.json(await config());
  } catch (e) {
    res.status(503).json({ error: 'Settings unavailable' });
  }
});

router.get('/admin/images/:id', auth, async (req, res) => {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Invalid collection' });
    const c = await Collection.findOne({ _id: req.params.id, isActive: true }).select('name products').lean();
    if (!c) return res.sendStatus(404);
    const page = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1));
    const q = scope(c);
    const [products, total] = await Promise.all([
      Product.find(q).select('name ' + IMAGE_FIELDS).sort({ _id: 1 }).skip((page - 1) * 24).limit(24).lean(),
      Product.countDocuments(q),
    ]);
    res.json({ products, total, page });
  } catch (e) {
    res.status(503).json({ error: 'Images unavailable' });
  }
});

router.put('/admin', auth, async (req, res) => {
  try {
    const sections = validateSections(req.body.sections);
    const { banner, bannerAlt } = req.body;
    if (typeof banner !== 'string' || banner.length > 2048 ||
        !(/^\/(?!\/)[\w./%\-]+$/.test(banner) || /^https:\/\/[^\s<>]+$/i.test(banner)) ||
        typeof bannerAlt !== 'string' || !bannerAlt.trim() || bannerAlt.length > 200) {
      return res.status(400).json({ error: 'Invalid banner' });
    }
    const cols = byId(await Collection.find({ isActive: true }).select('name products').lean());
    if (sections.some(s => !cols.has(s.collectionId))) {
      return res.status(409).json({ error: 'Collections changed; reload settings' });
    }
    const picks = await loadPicks(sections, IMAGE_FIELDS);
    for (const s of sections) {
      const selected = selectedProducts(cols.get(s.collectionId), s.featuredProducts, picks);
      if (selected.length !== s.featuredProducts.length ||
          s.featuredProducts.some((x, i) => x.image && x.image !== selected[i].homepageImage)) {
        return res.status(400).json({ error: 'Featured product or image no longer belongs to this collection' });
      }
    }
    await Settings.findOneAndUpdate({ key: 'homepage' }, { $set: { sections, banner, bannerAlt } },
      { upsert: true, new: true, runValidators: true });
    triggerRebuild('homepage-change');
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: 'Could not save homepage settings' });
  }
});

module.exports = router;
