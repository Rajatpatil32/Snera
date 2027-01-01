/**
 * sitemap.js — Dynamic XML sitemaps for SNERA (always reflect the current database).
 *
 *   GET /sitemap.xml  and  /api/sitemap.xml   → sitemap index   (mounted in server.js)
 *   GET /api/sitemap/                         → sitemap index
 *   GET /api/sitemap/pages.xml                → static pages + /custom landing pages
 *   GET /api/sitemap/products.xml             → active, indexable products (+ image entries)
 *   GET /api/sitemap/collections.xml          → active collections that contain ≥ 1 active product
 *   GET /api/sitemap/blog.xml                 → published blog posts
 *
 * Rules:
 *   • Every <loc> is the canonical https://snera.in URL (never the API host).
 *   • Archived / inactive products and noIndex products are excluded automatically.
 *   • Empty collections (thin pages) are excluded.
 *   • <lastmod> comes from the record's real updatedAt — never "today".
 *   • Cart, checkout, order, tracking and admin URLs are never listed.
 *
 * Changes vs the previous version:
 *   • FIX: require('../data/seoSlugs.json') → the file is committed as Seoslugs.json; on a
 *     case-sensitive filesystem (Render / Linux) the old require crashed the whole server at boot.
 *   • FIX: /api/sitemap.xml was never reachable (router mounted at /api/sitemap does not match
 *     /api/sitemap.xml) — server.js now mounts the index explicitly.
 *   • Added collection sitemap; image entries use real alt-derived data; dropped Google's
 *     deprecated <image:title>/<image:caption>.
 */
const router     = require('express').Router();
const Product    = require('../models/Product');
const Collection = require('../models/Collection');
const Blog       = require('../models/Blog');
const seoSlugs   = require('../data/Seoslugs.json');
const seo        = require('../services/seo');
const { buildSearchCollections, discoverableProducts } = require('../services/searchCollections');
const studio = require('../services/studio');
const studioCovers = require('../services/studio.json');
const { shareBuild } = require('../services/seoGeneration');

const SITE = seo.SITE_URL;

// Child sitemaps are served by the API host. When robots.txt on snera.in references the index,
// cross-host sitemaps are valid (sitemaps protocol "cross submit" via robots.txt).
const sitemapBase = () =>
  (process.env.SITEMAP_PUBLIC_URL || process.env.API_PUBLIC_URL || process.env.BACKEND_URL || process.env.RENDER_EXTERNAL_URL || SITE)
    .replace(/\/+$/, '');

// ── Helpers ───────────────────────────────────────────────────────────────────
function xmlEscape(str) {
  return String(str == null ? '' : str)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const day = (d) => d && Number.isFinite(new Date(d).getTime()) ? new Date(d).toISOString().split('T')[0] : null;

function send(res, xml, maxAge = 900) {
  res.set('Content-Type', 'application/xml; charset=utf-8');
  res.set('Cache-Control', `public, max-age=${maxAge}`);
  res.send(xml);
}

function fail(res, err) {
  console.error('[sitemap]', err.message);
  res.status(503).type('text/plain').send('Sitemap temporarily unavailable');
}

const urlEntry = ({ loc, lastmod, changefreq, priority, images = [] }) => `
  <url>
    <loc>${xmlEscape(loc)}</loc>${lastmod ? `
    <lastmod>${lastmod}</lastmod>` : ''}${changefreq ? `
    <changefreq>${changefreq}</changefreq>` : ''}${priority ? `
    <priority>${priority}</priority>` : ''}${images.map((u) => `
    <image:image>
      <image:loc>${xmlEscape(u)}</image:loc>
    </image:image>`).join('')}
  </url>`;

const urlset = (entries) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${entries.join('')}
</urlset>`;

function dynamicSitemap(build) {
  const generate = shareBuild(build);
  return async (req, res) => {
    try { send(res, await generate()); } catch (err) { fail(res, err); }
  };
}

async function latest(Model, filter) {
  try {
    const doc = await Model.findOne(filter).sort({ updatedAt: -1 }).select('updatedAt').lean();
    return doc && doc.updatedAt ? day(doc.updatedAt) : null;
  } catch (_) { return null; }
}

// ── Sitemap index ─────────────────────────────────────────────────────────────
const sitemapIndex = dynamicSitemap(async () => {
  const base = sitemapBase();
  const [products, collections, blog] = await Promise.all([
    latest(Product, { isActive: true }),
    latest(Collection, { isActive: true }),
    latest(Blog, { isPublished: true }),
  ]);
  const child = (name, lastmod) => `
  <sitemap>
    <loc>${xmlEscape(`${base}/api/sitemap/${name}.xml`)}</loc>${lastmod ? `
    <lastmod>${lastmod}</lastmod>` : ''}
  </sitemap>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${child('pages')}${child('products', products)}${child('collections', collections)}${child('blog', blog)}
</sitemapindex>`;
});

router.get('/', sitemapIndex);

// ── Static pages ──────────────────────────────────────────────────────────────
function staticSitemap() {
  const pages = [
    { loc: '/',               priority: '1.0', changefreq: 'daily'   },
    { loc: '/shop',           priority: '0.9', changefreq: 'daily'   },
    { loc: '/custom',         priority: '0.9', changefreq: 'weekly'  },
    { loc: '/blog',           priority: '0.8', changefreq: 'daily'   },
    { loc: '/about',          priority: '0.8', changefreq: 'monthly' },
    { loc: '/size-guide',     priority: '0.8', changefreq: 'monthly' },
    { loc: '/care-guide',     priority: '0.7', changefreq: 'monthly' },
    ...require('../data/packs.json').map(p => ({loc:p.path, priority:'0.8', changefreq:'monthly'})),
    ...require('../data/personalisedNfc.json').products.filter(item => item.path)
      .map(item => ({loc:item.path, priority:'0.8', changefreq:'monthly'})),
    { loc: '/personalised-nfc', priority: '0.8', changefreq: 'monthly' },
    ...['stl-kit','custom-stl','invitations','greetings','wedding-websites'].map(slug =>
      ({loc:'/digital/'+slug, priority:'0.8', changefreq:'monthly'})),
    ...require('../data/dailyPaths.json').map(loc => ({loc, priority:'0.7', changefreq:'monthly'})),
    { loc: '/stl-files',      priority: '0.8', changefreq: 'monthly' },
    { loc: require('../data/gravityKit.json').path, priority: '0.8', changefreq: 'monthly' },
    { loc: require('../data/chalisaKit.json').path, priority: '0.8', changefreq: 'monthly' },
    { loc: '/stl-files/pocket-5-cable-winder', priority: '0.8', changefreq: 'monthly' },
    ...require('../data/stl.json').guides.map(g => ({loc:g.path, priority:'0.7', changefreq:'monthly'})),
    { loc: '/contact',        priority: '0.7', changefreq: 'monthly' },
    { loc: '/shipping-policy', priority: '0.3', changefreq: 'yearly' },
    { loc: '/refund-policy',  priority: '0.3', changefreq: 'yearly'  },
    { loc: '/privacy-policy', priority: '0.3', changefreq: 'yearly'  },
    { loc: '/terms',          priority: '0.3', changefreq: 'yearly'  },
    ...seoSlugs.map((s) => ({ loc: `/custom/${s}`, priority: '0.8', changefreq: 'monthly' })),
  ];
  return urlset(pages.map((p) => urlEntry({ ...p, loc: p.loc === '/' ? SITE : `${SITE}${p.loc}` })));
}
const staticPages = staticSitemap();
router.get('/pages.xml', (req, res) => send(res, staticPages, 86400));

// ── Products (+ image sitemap extension) ──────────────────────────────────────
router.get('/products.xml', dynamicSitemap(async () => {
  const products = await Product.find({ isActive: true, 'seo.noIndex': { $ne: true } })
    .select('slug name price updatedAt images colorGroups designMode designColors seo')
    .sort({ updatedAt: -1 })
    .lean();

  const activeSlugs = new Set(products.filter(p => p.slug && Number.isFinite(Number(p.price)) && Number(p.price)>0).map(p => p.slug));
  const entries = products
    .filter((p) => p.slug && Number.isFinite(Number(p.price)) && Number(p.price) > 0)
    .filter(p => { return seo.resolveCanonical(p, { activeSlugs }) === seo.absUrl(seo.productPath(p.slug)); })
    .map((p) => urlEntry({
      loc: seo.absUrl(seo.productPath(p.slug)),
      lastmod: day(p.updatedAt),
      changefreq: 'weekly',
      priority: '0.9',
      images: seo.getImages(studioCovers[p.slug]?.[2] === 'nfc' ? studio(p) : p).slice(0, 10).map((i) => i.url),
    }));
  return urlset(entries);
}));

// ── Collections (only those with ≥ 1 active product — no thin pages) ──────────
router.get('/collections.xml', dynamicSitemap(async () => {
  // Include drafts for slug reservations only. Two small projections cover
  // both curated membership and the same topic rules as the storefront.
  const [collections, products] = await Promise.all([
    Collection.find({}).select('slug name image products updatedAt isActive seo.noIndex').lean(),
    Product.find({ isActive: true, 'seo.noIndex': { $ne: true }, price: { $gt: 0 } })
      .select('_id name slug category sizes price updatedAt seo.canonicalUrl').lean(),
  ]);
  const discoverable = discoverableProducts(products);
  const categories = new Set(discoverable.map(p => p.category));
  const productIds = new Set(discoverable.map(p => String(p._id)));
  const manual = collections.filter(c => c.slug && c.isActive !== false && !c.seo?.noIndex
    && (categories.has(c.name) || c.products?.some(id => productIds.has(String(id)))));
  const topics = buildSearchCollections(discoverable, collections);
  const entries = [...manual, ...topics]
    .map((c) => urlEntry({
      loc: seo.absUrl(seo.collectionPath(c.slug)),
      lastmod: day(c.updatedAt),
      changefreq: 'weekly',
      priority: '0.8',
      images: [seo.absMedia(c.image)].filter(Boolean),
    }));
  return urlset(entries);
}));

// ── Blog ──────────────────────────────────────────────────────────────────────
router.get('/blog.xml', dynamicSitemap(async () => {
  const posts = await Blog.find({ isPublished: true, 'seo.noIndex': { $ne: true } })
    .select('slug updatedAt publishedAt seo')
    .lean();
  const entries = posts
    .filter((b) => b.slug && (!b.seo?.canonicalUrl || b.seo.canonicalUrl === `${SITE}/blog/${b.slug}`))
    .map((b) => urlEntry({
      loc: `${SITE}/blog/${b.slug}`,
      lastmod: day(b.updatedAt || b.publishedAt),
      changefreq: 'monthly',
      priority: '0.6',
    }));
  return urlset(entries);
}));

module.exports = router;
module.exports.sitemapIndex = sitemapIndex;
