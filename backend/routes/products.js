const { CARD_FIELDS, card, listingCard, PUBLIC_FIELDS, publicProduct, projectProduct, withBuyerDescription } = require('../services/catalogueCards');
const { validateProductUrl, validateProductFields } = require('../services/productUrls');
const { previousProductSlugs } = require('../services/establishedUrls');
const router  = require('express').Router();
const slugify = require('slugify');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const TshirtMockup = require('../models/TshirtMockup');
const auth    = require('../middleware/auth');
const { onProductCreated, onProductUpdated, onProductDeleted } = require('../services/productHooks');
const { composeDesign } = require('../services/compose');
const { smartUpload } = require('../services/ftp');
const { buildProductSeo, toSlug } = require('../services/seo');
const { relatedProducts } = require('../services/seoRender');
const { triggerRebuild } = require('../services/rebuildHook');

// ─── Bake each designColors[] entry (design + global mockup) into a flat image ──
// Runs on create/update whenever the product is in designMode, so the admin
// never re-uploads photos per colour — the server composes them.
async function bakeDesignColors(product) {
  if (!product.designMode || !product.designUrl || !product.placement || !product.designColors?.length) return;

  const ids = [...new Set(product.designColors.map(color => color.mockup).filter(Boolean).map(String))];
  const mockups = await TshirtMockup.find({ _id: { $in: ids } }).select('image name hex').lean();
  const byId = new Map(mockups.map(mockup => [String(mockup._id), mockup]));
  // Keep the image composition sequential to bound peak memory.
  for (const color of product.designColors) {
    const mockup = byId.get(String(color.mockup));
    if (!mockup) continue;
    try {
      const composedBuf = await composeDesign(mockup.image, product.designUrl, product.placement);
      const filename = `snera_${product._id}_${color.mockup}_${Date.now()}.webp`;
      const { url } = await smartUpload(composedBuf, filename, null);
      color.image = url;
      color.name  = color.name  || mockup.name;
      color.hex   = color.hex   || mockup.hex;
    } catch (err) {
      console.error(`✗ Bake failed for colour ${color.name || color.mockup}:`, err.message);
    }
  }
  await product.save();
}

// ─── STATIC NAMED ROUTES FIRST (before /:slug wildcard) ──────────────────────

// GET /api/products/admin/all — admin: all products including inactive
router.get('/admin/all', auth, async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json({ products, total: products.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lightweight selectors; full details only when editing.
router.get('/admin/options', auth, async (req,res)=>{
 try { const products=await Product.find().select('name slug category price isActive').slice('images',1).sort({name:1}).lean(); res.json({products}); }
 catch(e){res.status(500).json({error:'Unable to load options'});}
});
router.get('/admin/image-usage', auth, async (req,res)=>{
 try {
   const products = await Product.find().select(
     'name images isActive colorGroups.name colorGroups.images designMode designUrl designColors.name designColors.image seo.ogImage'
   ).lean();
   res.json({ products });
 }
 catch(e){res.status(500).json({error:'Unable to load image usage'});}
});
router.get('/admin/detail/:id', auth, async (req,res)=>{
 try { if(!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({error:'Invalid ID'}); const product=await Product.findById(req.params.id).lean(); if(!product)return res.status(404).json({error:'Product not found'}); res.json({product}); }
 catch(e){res.status(500).json({error:'Unable to load product'});}
});
// Dashboard needs counts only, not the complete catalogue.
router.get('/admin/counts', auth, async (req,res)=>{
  try {
    const [counts] = await Product.aggregate([{ $group: {
      _id: null,
      total: { $sum: 1 },
      active: { $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] } },
      featured: { $sum: { $cond: [{ $eq: ['$isFeatured', true] }, 1, 0] } },
    } }]);
    const { total, active, featured } = counts || { total: 0, active: 0, featured: 0 };
    res.json({total,active,featured});
  } catch(err){res.status(500).json({error:'Unable to load product counts'});}
});

// Separate paginated endpoint; legacy admin/all remains unchanged for other screens.
router.get('/admin/list', auth, async (req,res) => {
  try {
    const {filter,sort,limit,page} = require('../services/adminProductQuery').build(req.query);
    const [total,categories] = await Promise.all([Product.countDocuments(filter),Product.distinct('category')]);
    const pages=Math.max(1,Math.ceil(total/limit)), current=Math.min(page,pages);
    const products=await Product.find(filter).select('name slug category price comparePrice sizes soldSizes colorGroups.images colorGroups.soldSizes images designMode designColors.image designColors.soldSizes isActive isFeatured').sort(sort).skip((current-1)*limit).limit(limit).lean();
    res.json({products:products.map(require('../services/adminListCard').card),total,categories:categories.sort(),page:current,pages});
  } catch(err){res.status(500).json({error:'Unable to load products'});}
});

// Fetch full image gallery only on explicit admin request (including inactive products).
router.get('/admin/gallery/:id', auth, async (req,res)=>{
  try {
    if(!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(400).json({error:'Invalid product ID'});
    const p=await Product.findById(req.params.id).select('name images colorGroups.images designColors.image').lean();
    if(!p) return res.status(404).json({error:'Product not found'});
    res.json({name:p.name,images:require('../services/adminListCard').photos(p)});
  } catch(err){res.status(500).json({error:'Unable to load gallery'});}
});

// ─── PUBLIC ───────────────────────────────────────────────────────────────────

// GET /api/products — list with filters
router.get('/', async (req, res) => {
  try {
    const { category, gender, featured, limit = 20, page = 1 } = req.query;
    const filter = { isActive: true };
    if (typeof category === "string" && category) filter.category   = category;
    if (typeof gender === "string" && gender)   filter.gender     = gender;
    if (featured === "true" || featured === "1") filter.isFeatured = true;
    const {shoppingSearch, budgetQuery, carFrameFilter} = require('../services/shoppingSearch');
    const budget = req.query.view === 'card' && budgetQuery(req.query.q);
    const query = budget ? budget.subject : req.query.q;
    if (req.query.view === 'card') Object.assign(filter,carFrameFilter(query));
    if (budget) {
      filter.price = { $gt: 0, [budget.inclusive ? '$lte' : '$lt']:budget.amount };
      filter['seo.noIndex'] = { $ne:true };
    }
    if (typeof query === 'string' && query.trim()) {
      const term = query.trim().slice(0,100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = ['name','category','sizes'].map(field => ({[field]: {$regex: term, $options:'i'}}));
    }

    const pageNum = Math.min(10000, Math.max(1, parseInt(page, 10) || 1));
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * pageSize;
    const lookup = criteria => Promise.all([
      Product.find(criteria).select(req.query.view === 'card' ? CARD_FIELDS : PUBLIC_FIELDS).sort({ createdAt: -1, _id: 1 }).skip(skip).limit(pageSize).lean(),
      Product.countDocuments(criteria),
    ]);
    let [products, total] = await lookup(filter);
    let suggested = false;
    if (!total && filter.$or && req.query.view === 'card') {
      const fallback = shoppingSearch(query);
      if (fallback) {
        delete filter.$or;
        [products, total] = await lookup({ ...filter, ...fallback, 'seo.noIndex': { $ne: true }, price: filter.price || { $gt: 0 } });
        suggested = total > 0;
      }
    }
    res.json({ products: products.map(req.query.view === 'card' ? card : publicProduct), total, page: pageNum, pages: Math.ceil(total / pageSize), ...(suggested ? { suggested } : {}), ...(budget ? {budget:{amount:budget.amount,inclusive:budget.inclusive}} : {}) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Canonical overrides (Admin → SEO) are only honoured when they point at another ACTIVE product.
async function activeSlugSet(product) {
  const set = new Set([product.slug]);
  const m = String((product.seo && product.seo.canonicalUrl) || '').match(/\/product\/([^/?#]+)/);
  if (m && m[1] !== product.slug && await Product.exists({ slug: m[1], isActive: true, price: { $gt: 0 }, "seo.noIndex": {$ne:true} })) set.add(m[1]);
  return set;
}

// Use the same ranking as prerendered pages. Skip custom canonical URLs so
// aliases cannot be recommended, even when their target is in another category.
async function relatedCards(product) {
  if (!product.category) return [];
  try {
    const peers = await Product.find({
      isActive: true, category: product.category, price: { $gt: 0 },
      slug: { $nin: [null, '', product.slug] },
      'seo.noIndex': { $ne: true }, 'seo.canonicalUrl': { $in: [null, ''] },
    }).select('name slug category price designColors.image -_id')
      .slice('images', 1).slice('colorGroups.images', 1)
      .sort({ slug: 1 }).limit(400).maxTimeMS(1000).lean();
    return relatedProducts(peers)(product).map(peer => {
      const { slug, name, price, images } = listingCard(peer);
      return { slug, name, price, images };
    });
  } catch (err) {
    // A recommendation lookup must never prevent viewing the requested product.
    console.warn('Related products unavailable:', err.name);
    return [];
  }
}

// Product as plain JSON + generated SEO data (title, description, canonical, JSON-LD …).
// Additive: existing consumers of this endpoint simply ignore `seoMeta`.
async function withSeoMeta(product, includeRelated = true) {
  const [collection, activeSlugs, recommendations] = await Promise.all([
    Collection.findOne({ name: product.category, isActive: true, 'seo.noIndex': { $ne: true } }).select('name slug group').lean(),
    activeSlugSet(product),
    includeRelated ? relatedCards(product) : Promise.resolve([]),
  ]);
  // Reviewed editorial copy checks the exact catalogue description before public cleanup.
  const obj = projectProduct(product.toObject());
  obj.seoMeta = buildProductSeo(obj, { collection, activeSlugs });
  // React intersects matches with the published collections embedded at build time.
  obj.seoMeta.topicSlugs = require('../services/searchCollections').definitions
    .filter(topic => topic.matches(obj)).map(topic => topic.slug);
  obj.relatedProducts = recommendations;
  return withBuyerDescription(obj);
}

// Recommendations are optional and can be fetched after the buyer sees the live
// price and ordering controls. Existing API callers still get them by default.
router.get('/:slug/related', async (req, res) => {
  try {
    const product = await Product.findOne({ slug:req.params.slug, isActive:true }).select('slug name category price').maxTimeMS(1500).lean();
    if (!product) return res.status(404).json({ error:'Product not found' });
    res.json({ relatedProducts:await relatedCards(product) });
  } catch { res.status(503).json({ error:'Recommendations temporarily unavailable' }); }
});

// GET /api/products/:slug — single product by slug.
// An OLD slug (renamed in Admin) still resolves; the storefront sees product.slug !== requested slug
// and redirects to the new URL (the static-host layer answers old URLs with a real 301, see .htaccess).
router.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const lookup = filter => Product.findOne({ ...filter, isActive: true }).select(PUBLIC_FIELDS);
    let product = await lookup({ slug });
    if (!product) product = await lookup({ slugHistory: slug });
    if (!product && Object.hasOwn(previousProductSlugs, slug)) {
      const target = previousProductSlugs[slug];
      product = await lookup({ $or: [{ slug: target }, { slugHistory: target }] });
    }
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(await withSeoMeta(product, req.query.related !== 'false'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ADMIN ────────────────────────────────────────────────────────────────────

async function availableSlug(name, custom) {
  const base = toSlug(custom) || slugify(name, { lower: true, strict: true });
  validateProductUrl(custom || name, base);
  let slug = base;
  let n = 1;
  while (Object.hasOwn(previousProductSlugs, slug) || await Product.exists({ $or: [{ slug }, { slugHistory: slug }] })) {
    slug = base + '-' + n++;
  }
  return slug;
}

// POST /api/products — create
router.post('/', auth, async (req, res) => {
  try {
    const { name } = req.body;
    // Admin may type a custom URL slug; otherwise it is generated from the name.
    validateProductFields(req.body);
    const slug = await availableSlug(name, req.body.slug);
    const product = await Product.create({ ...req.body, slug, slugHistory: [] });
    await bakeDesignColors(product);   // 🎨 compose design onto each selected mockup
    onProductCreated(product);   // 🔁 auto-sync to Google Merchant
    res.status(201).json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/products/:id — update
router.put('/:id', auth, async (req, res) => {
  try {
    const update = { ...req.body };
    ['_id', '__v', 'createdAt', 'updatedAt', 'slugHistory', 'seoMeta'].forEach(k => delete update[k]);
    validateProductFields(update);

    // Slug edit: keep the old slug so its URL can 301 to the new one, and never create duplicates.
    if ('slug' in update || update.isActive) {
      const existing = await Product.findById(req.params.id)
        .select('slug slugHistory isActive images designUrl colorGroups.images designColors.image seo').lean();
      if (!existing) return res.status(404).json({ error: 'Product not found' });
      const next = toSlug(update.slug);
      if (!next || next === existing.slug) {
        delete update.slug;
      } else {
        validateProductUrl(update.slug, next);
        if (Object.hasOwn(previousProductSlugs, next)) return res.status(409).json({ error: 'This slug is reserved for an old product link.' });
        const clash = await Product.exists({ $or: [{slug: next}, {slugHistory: next}], _id: { $ne: existing._id } });
        if (clash) return res.status(409).json({ error: `The URL slug "${next}" is already used by another product` });
        update.slug = next;
        update.slugHistory = [...new Set([...(existing.slugHistory || []), existing.slug])].filter(s => s !== next);
      }
      // The quick Publish button sends only isActive. Recheck stored URLs
      // before bringing an archived import back into the public catalogue.
      if (update.isActive && !existing.isActive) {
        const slug = update.slug || existing.slug;
        validateProductUrl(slug, slug);
        validateProductFields({ ...existing, ...update });
      }
    }

    const product = await Product.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    // Only re-bake when the design, its placement, or the colour list changed —
    // avoids re-compositing on unrelated edits (price, description, etc.)
    if (product.designMode && ('designUrl' in req.body || 'placement' in req.body || 'designColors' in req.body)) {
      await bakeDesignColors(product);
    }
    onProductUpdated(product);   // 🔁 auto-sync to Google Merchant + storefront rebuild hook
    res.json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/products/:id — soft delete
router.delete('/:id', auth, async (req, res) => {
  try {
    await Product.findByIdAndUpdate(req.params.id, { isActive: false });
    onProductDeleted(req.params.id);   // 🔁 remove from Google Merchant
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/admin/bulk-archive — archive many products at once (select-then-delete in Admin)
// body: { ids: [productId, ...] }
router.post('/admin/bulk-archive', auth, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || !ids.length)
      return res.status(400).json({ error: 'ids array required' });

    await Product.updateMany({ _id: { $in: ids } }, { isActive: false });
    ids.forEach(id => onProductDeleted(id)); // 🔁 remove each from Google Merchant

    res.json({ success: true, archived: ids.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/admin/bulk-import — bulk create from CSV
router.post('/admin/bulk-import', auth, async (req, res) => {
  try {
    const { products } = req.body;
    if (!Array.isArray(products) || !products.length)
      return res.status(400).json({ error: 'products array required' });

    const VALID_BADGES = ['New', 'Sale', ''];
    const VALID_GENDERS = ['Men', 'Women', 'Unisex'];

    const results = [];
    for (const p of products) {
      try {
        const canonicalUrl = p['seo.canonicalurl'] || p.seo_canonicalurl || '';
        validateProductFields({ seo: { canonicalUrl } });
        const slug = await availableSlug(p.name);

        const created = await Product.create({
          name:             p.name,
          slug,
          category:         p.category         || 'Tops',
          gender:           VALID_GENDERS.includes(p.gender) ? p.gender : 'Unisex',
          price:            Number(p.price)     || 0,
          comparePrice:     p.compareprice      ? Number(p.compareprice)  : (p.comparePrice ? Number(p.comparePrice) : undefined),
          description:      p.description       || '',
          fabric:           p.fabric            || '',
          careInstructions: p.careinstructions  || p.careInstructions || '',
          sizes:            p.sizes  ? String(p.sizes).split(/[,|]/).map(s => s.trim()).filter(Boolean) : [],
          soldSizes:        p.soldsizes ? String(p.soldsizes).split(/[,|]/).map(s => s.trim()).filter(Boolean) : [],
          // Optional per-size price add-on, e.g. "XL:50|XXL:100" → XL costs +₹50, XXL costs +₹100
          sizePricing:      (p.sizepricing || p.sizePricing)
            ? String(p.sizepricing || p.sizePricing).split(/[,|]/).map(pair => {
                const [size, extra] = pair.split(':').map(s => s.trim());
                return { size, extraPrice: Number(extra) || 0 };
              }).filter(sp => sp.size)
            : [],
          tags:             p.tags   ? String(p.tags).split(/[,|]/).map(t => t.trim()).filter(Boolean) : [],
          badge:            VALID_BADGES.includes(p.badge) ? p.badge : 'New',
          glyph:            p.glyph             || '◈',
          weight:           p.weight            ? Number(p.weight) : 200,
          isActive:         p.isactive  !== undefined ? (String(p.isactive).toLowerCase()  !== 'false' && p.isactive  !== '0') : true,
          isFeatured:       p.isfeatured !== undefined ? (String(p.isfeatured).toLowerCase() === 'true'  || p.isfeatured === '1') : false,
          images:           [],
          colorGroups:      [],
          seo: {
            metaTitle:       p['seo.metatitle']       || p.seo_metatitle       || '',
            metaDescription: p['seo.metadescription'] || p.seo_metadescription || '',
            focusKeyword:    p['seo.focuskeyword']     || p.seo_focuskeyword    || '',
            keywords:        p['seo.keywords']         ? String(p['seo.keywords']).split(',').map(k => k.trim()).filter(Boolean) : [],
            ogTitle:         p['seo.ogtitle']          || p.seo_ogtitle         || '',
            ogDescription:   p['seo.ogdescription']    || p.seo_ogdescription   || '',
            canonicalUrl,
            noIndex:         String(p['seo.noindex'] || p.seo_noindex || 'false').toLowerCase() === 'true',
          },
        });
        results.push({ status: 'ok', name: p.name, id: created._id });
      } catch (err) {
        results.push({ status: 'error', name: p.name, error: err.message });
      }
    }
    triggerRebuild('bulk-import');
    res.json({ results });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/products/admin/bulk-price-update — adjust ALL product prices in one click
// body: { amount: Number, direction: 'increase' | 'decrease', mode: 'flat' | 'percent', includeComparePrice?: Boolean }
router.post('/admin/bulk-price-update', auth, async (req, res) => {
  try {
    const { amount, direction = 'increase', mode = 'flat', includeComparePrice = false, ids } = req.body;

    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0)
      return res.status(400).json({ error: 'A positive amount is required' });
    if (!['increase', 'decrease'].includes(direction))
      return res.status(400).json({ error: "direction must be 'increase' or 'decrease'" });
    if (!['flat', 'percent'].includes(mode))
      return res.status(400).json({ error: "mode must be 'flat' or 'percent'" });

    const sign = direction === 'increase' ? 1 : -1;
    const adjust = (price) => {
      if (price == null) return price;
      const delta = mode === 'percent' ? price * (amt / 100) : amt;
      const next = price + sign * delta;
      return Math.max(0, Math.round(next * 100) / 100); // never go below 0, round to paise
    };

    if (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some(id => typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)))) return res.status(400).json({error:'Invalid selection'});
    const products = await Product.find(ids ? {_id:{$in:ids}} : {}, '_id price comparePrice');
    if (!products.length) return res.json({ success: true, updated: 0 });

    const ops = products.map(p => {
      const update = { price: adjust(p.price) };
      if (includeComparePrice && p.comparePrice != null) update.comparePrice = adjust(p.comparePrice);
      return { updateOne: { filter: { _id: p._id }, update: { $set: update } } };
    });

    await Product.bulkWrite(ops);
    triggerRebuild('bulk-price-update');
    res.json({ success: true, updated: ops.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
