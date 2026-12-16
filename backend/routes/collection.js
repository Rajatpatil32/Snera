const router     = require('express').Router();
const Collection = require('../models/Collection');
const Product    = require('../models/Product');
const slugify    = require('slugify');
const auth       = require('../middleware/auth');
const { buildCollectionSeo } = require('../services/seo');
const { buildSearchCollections, isSearchCollectionSlug, topicImage, MIN_PRODUCTS } = require('../services/searchCollections');
const { LISTING_FIELDS, collectionCard } = require('../services/catalogueCards');

const FULL_FIELDS = 'name slug price comparePrice images colorGroups designMode designColors category sizes soldSizes';
// Keep the inputs consumed by the collection's client-side colour and phone filters.
const FILTER_FIELDS = 'category sizes tags colorGroups.name sourceOptions.values ' +
  'sourceVariants.option1 sourceVariants.option2 sourceVariants.option3 sourceVariants.title';

// GET /api/collections — public: active collections only, for Navbar/Shop/Homepage.
// Sorted by displayOrder (lower = shown first), so the Admin "Display Order"
// field actually controls priority/ordering everywhere it's used.
router.get('/', async (req, res) => {
  try {
    const query = Collection.find({ isActive: true }).sort({ displayOrder: 1, name: 1 });
    // Checkout uses group to decide which items need customisation instructions.
    const collections = req.query.view === 'nav'
      ? await query.select('name slug group').lean()
      : await query;
    res.json({ collections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/collections/featured/list — public: featured collections only (e.g. homepage highlights)
router.get('/featured/list', async (req, res) => {
  try {
    const collections = await Collection.find({ isActive: true, isFeatured: true })
      .populate({ path: 'products', match: { isActive: true }, select: 'name slug price images' })
      .sort({ displayOrder: 1, name: 1 })
      .limit(6);
    res.json({ collections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PUBLIC_TOPICS = { isActive: true, 'seo.noIndex': { $ne: true }, price: { $gt: 0 } };

async function findSearchCollection(slug) {
  // Don't scan the catalogue for unknown URLs. Even archived collections
  // reserve their slugs, so a withdrawn page cannot silently become a topic.
  if (!isSearchCollectionSlug(slug)) return null;
  const existing = await Collection.find({}).select('slug name products isActive').lean();
  if (existing.some(c => c.slug === slug)) return null;
  const candidates = await Product.find(PUBLIC_TOPICS)
    .select('name slug category price sizes seo.canonicalUrl').lean();
  // The same overlap checks and slug ordering as in the prerendered HTML.
  // Only hydrate galleries and variant data for products on this page.
  return buildSearchCollections(candidates, existing).find(topic => topic.slug === slug);
}

// GET /api/collections/slug/:slug — public: single collection with its curated products.
// Archived products are filtered out (they would otherwise be linked but return 404).
// `seoMeta` (title, description, canonical, JSON-LD …) is additive — existing consumers ignore it.
router.get('/slug/:slug', async (req, res) => {
  try {
    const collection = await Collection.findOne({ slug: req.params.slug, isActive: true });
    const obj = collection ? collection.toObject() : await findSearchCollection(req.params.slug);
    if (!obj) return res.status(404).json({ error: 'Not found' });
    const compact = req.query.view === 'card';
    const curated = obj.searchLanding ? obj.products.map(p => p._id) : obj.products || [];
    const filter = obj.searchLanding
      ? { ...PUBLIC_TOPICS, _id: { $in: curated } }
      : { isActive: true, $or: [{ category: obj.name }, { _id: { $in: curated } }] };
    const products = await Product.find(filter)
      .select(compact ? LISTING_FIELDS + ' ' + FILTER_FIELDS : FULL_FIELDS).lean();
    // Preserve the admin's order, followed by the remaining category matches.
    // Both sources now have the same projection, including sizes for filtering.
    const remaining = new Map(products.map(p => [String(p._id), p]));
    obj.products = [];
    for (const id of curated) {
      const key = String(id);
      if (remaining.has(key)) {
        obj.products.push(remaining.get(key));
        remaining.delete(key);
      }
    }
    if (obj.searchLanding) {
      if (obj.products.length < MIN_PRODUCTS) return res.status(404).json({ error: 'Not found' });
      obj.seo.ogImage = topicImage(obj.products);
    } else {
      obj.products = obj.products.concat([...remaining.values()]);
    }
    if (compact) obj.products = obj.products.map(collectionCard);
    obj.seoMeta = buildCollectionSeo(obj, obj.products);
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/collections/admin/all — admin: every collection (active + inactive), with products populated
// for the "Selected products" preview in the collection form. Sorted by displayOrder.
router.get('/admin/all', auth, async (req, res) => {
  try {
    const query = Collection.find().sort({ displayOrder: 1, name: 1 });
    // The list only shows the count. Populate product previews for the editor.
    const collections = req.query.view === 'summary'
      ? await query.select('name icon description isActive isFeatured displayOrder products').lean()
      : await query.populate('products', 'name slug price images');
    res.json({ collections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/collections/admin — admin: create
router.post('/admin', auth, async (req, res) => {
  try {
    const collection = await Collection.create(req.body);
    const populated  = await collection.populate('products', 'name slug price images');
    res.status(201).json({ collection: populated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/collections/admin/:id — admin: update
router.put('/admin/:id', auth, async (req, res) => {
  try {
    if (req.body.name) req.body.slug = slugify(req.body.name, { lower: true, strict: true });
    const collection = await Collection.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })
      .populate('products', 'name slug price images');
    if (!collection) return res.status(404).json({ error: 'Collection not found' });
    res.json({ collection });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/collections/admin/:id — admin: delete (blocked if products still use this category,
// so you never end up with orphaned products silently invisible from Shop/homepage again)
router.delete('/admin/:id', auth, async (req, res) => {
  try {
    const collection = await Collection.findById(req.params.id);
    if (!collection) return res.status(404).json({ error: 'Collection not found' });

    const inUse = await Product.countDocuments({ category: collection.name });
    if (inUse > 0)
      return res.status(400).json({ error: `${inUse} product(s) still use this category. Reassign them first.` });

    await collection.deleteOne();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/collections/admin/:id/add-products — admin: add products to a collection's curated list
router.post('/admin/:id/add-products', auth, async (req, res) => {
  try {
    const { productIds } = req.body;
    const collection = await Collection.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { products: { $each: productIds } } },
      { new: true }
    ).populate('products', 'name slug price images');
    if (!collection) return res.status(404).json({ error: 'Not found' });
    res.json({ collection });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/collections/admin/:id/products/:productId — admin: remove one product from a collection
router.delete('/admin/:id/products/:productId', auth, async (req, res) => {
  try {
    const collection = await Collection.findByIdAndUpdate(
      req.params.id,
      { $pull: { products: req.params.productId } },
      { new: true }
    ).populate('products', 'name slug price images');
    if (!collection) return res.status(404).json({ error: 'Not found' });
    res.json({ collection });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
