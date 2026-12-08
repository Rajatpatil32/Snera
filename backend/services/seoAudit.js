/**
 * seoAudit.js — scores every ACTIVE product page and lists what to fix, using your real catalogue.
 * Used by `node scripts/seo-audit.js` and GET /api/seo/audit (admin only).
 * (Scores are on-page health, not ranking predictions — see seoScore.js.)
 */
const seo = require('./seo');
const render = require('./seoRender');
const { scoreProductPage } = require('./seoScore');

const ADVICE = {
  title_length: 'Title should be 30–60 characters (SEO title in Admin → Product → SEO).',
  title_keyword_front: 'Title should start with the product name.',
  title_intent: 'Title should say what it is, e.g. include the category or "Buy … Online".',
  desc_length: 'Meta description should be 70–160 characters.',
  desc_keyword: 'Meta description should mention the product name.',
  desc_commercial: 'Meta description should include the price or delivery / shipping.',
  h1: 'Page should have exactly one heading with the product name.',
  canonical: 'Canonical address is missing or wrong.',
  indexable: 'Product is set to "No index" — it will not appear in search.',
  jsonld_core: 'Product data is incomplete — usually because the product has no image.',
  jsonld_shipping_returns: 'Shipping / returns data missing from the product markup.',
  breadcrumb_ld: 'Breadcrumb data missing.',
  images_present: 'Add at least one product photo.',
  images_gallery: 'Add at least 3 photos (different angles / colours).',
  alt_unique: 'Images need unique alt text (Admin → Product → SEO → Image alt text).',
  og_twitter: 'Social sharing tags are missing.',
  content_depth: 'Write a longer description (aim for 60+ words about the product).',
  internal_links: 'Page has few internal links (add the product to a collection).',
  url_quality: 'URL slug is long or has odd characters — shorten it in Admin.',
  headings: 'Page has too few section headings.',
};

/** @param {object[]} products lean products  @param {object[]} collections lean collections */
function auditCatalogue(products, collections = []) {
  const active = products.filter((p) => p.isActive !== false && p.slug && Number(p.price) > 0 && !(p.seo && p.seo.noIndex));
  const activeSlugs = new Set(active.map((p) => p.slug));
  const collByName = new Map(collections.map((c) => [seo.clean(c.name).toLowerCase(), c]));
  const byCategory = new Map();
  active.forEach((p) => { const k = p.category || ''; byCategory.set(k, [...(byCategory.get(k) || []), p]); });

  const pages = [];
  const titles = new Map();
  const descs = new Map();
  for (const p of active) {
    const s = seo.buildProductSeo(p, { collection: collByName.get(seo.clean(p.category).toLowerCase()), activeSlugs });
    const related = (byCategory.get(p.category || '') || []).filter((o) => o !== p).slice(0, 6);
    const head = render.renderHead({ title: s.title, description: s.description, canonical: s.canonical, robots: s.robots, keywords: s.keywords, og: s.og, jsonLd: [s.jsonLd.product, s.jsonLd.breadcrumb, s.jsonLd.faq] });
    const body = render.renderProductBody(p, s, related);
    const r = scoreProductPage({ product: p, seo: s, head, body });
    pages.push({ slug: p.slug, name: seo.clean(p.name), score: r.score, issues: r.checks.filter((c) => c.points < c.max).map((c) => ADVICE[c.id] || c.id) });
    titles.set(s.title, [...(titles.get(s.title) || []), p.slug]);
    descs.set(s.description, [...(descs.get(s.description) || []), p.slug]);
  }

  const scores = pages.map((x) => x.score);
  const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const band = (lo, hi) => scores.filter((x) => x >= lo && x <= hi).length;
  return {
    pages: pages.length,
    meanScore: Math.round(mean * 10) / 10,
    distribution: { '90-100': band(90, 100), '75-89': band(75, 89), '60-74': band(60, 74), 'below 60': band(0, 59) },
    weakest: [...pages].sort((a, b) => a.score - b.score).slice(0, 25),
    duplicateTitles: [...titles].filter(([, v]) => v.length > 1).map(([title, slugs]) => ({ title, slugs })),
    duplicateDescriptions: [...descs].filter(([, v]) => v.length > 1).map(([description, slugs]) => ({ description, slugs })),
  };
}

module.exports = { auditCatalogue, ADVICE };