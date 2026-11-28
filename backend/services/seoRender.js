/**
 * seoRender.js — turns the data from seo.js into crawlable HTML.
 *
 * The React app is a client-side SPA served from static hosting, so the HTML a crawler
 * receives is an empty shell. These helpers produce:
 *   • head  — <title>, meta, canonical, Open Graph, Twitter, JSON-LD
 *   • body  — a semantic, text-and-anchor snapshot (headings, price, description, links)
 * which frontend/scripts/prerender.js bakes into one static HTML file per URL at build time.
 * React replaces the snapshot as soon as it mounts, so the live UI is unchanged.
 *
 * Pure functions, no DB access: buildManifest() receives already-loaded data.
 */
const seo = require('./seo');

const esc = (v) =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** JSON for a <script type="application/ld+json"> block — '<' escaped so data can never close the tag. */
function jsonLdScript(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}

// ─── <head> ─────────────────────────────────────────────────────────────────
function renderHead({ title, description, canonical, robots, keywords = [], og = {}, jsonLd = [], extraMeta = [] }) {
  const ogImage = og.image || `${seo.SITE_URL}/images/og-image.webp`;
  const lines = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    keywords.length ? `<meta name="keywords" content="${esc(keywords.join(', '))}" />` : '',
    `<meta name="robots" content="${esc(robots || seo.ROBOTS_INDEX)}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<link rel="alternate" hreflang="en-IN" href="${esc(canonical)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${esc(canonical)}" />`,
    `<meta property="og:type" content="${esc(og.type || 'website')}" />`,
    `<meta property="og:title" content="${esc(og.title || title)}" />`,
    `<meta property="og:description" content="${esc(og.description || description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    `<meta property="og:image" content="${esc(ogImage)}" />`,
    og.imageAlt ? `<meta property="og:image:alt" content="${esc(og.imageAlt)}" />` : '',
    `<meta property="og:site_name" content="${seo.BRAND}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(og.title || title)}" />`,
    `<meta name="twitter:description" content="${esc(og.description || description)}" />`,
    `<meta name="twitter:image" content="${esc(ogImage)}" />`,
    og.imageAlt ? `<meta name="twitter:image:alt" content="${esc(og.imageAlt)}" />` : '',
    ...extraMeta,
    ...jsonLd.filter(Boolean).map(jsonLdScript),
  ];
  return lines.filter(Boolean).join('\n    ');
}

// ─── <body> snapshots ───────────────────────────────────────────────────────
function breadcrumbNav(crumbs) {
  const items = crumbs.map((c, i) =>
    i === crumbs.length - 1
      ? `<li aria-current="page">${esc(c.name)}</li>`
      : `<li><a href="${esc(c.url)}">${esc(c.name)}</a></li>`);
  return `<nav aria-label="Breadcrumb"><ol>${items.join('')}</ol></nav>`;
}

const productLink = (p) => `<a href="${esc(seo.productPath(p.slug))}">${esc(seo.clean(p.name))}</a> — ${esc(seo.inr(p.price))}`;

function wrap(inner) {
  return `<div id="seo-snapshot">${inner}</div>`;
}

function renderProductBody(p, s, related = []) {
  const parts = [breadcrumbNav(s.breadcrumbs), '<main><article>'];
  parts.push(`<h1>${esc(s.h1)}</h1>`);
  if (p.category || p.gender) parts.push(`<p>${esc([p.category, p.gender].filter(Boolean).join(' · '))}</p>`);
  parts.push(
    `<p><strong>${esc(seo.inr(s.price))}</strong>${s.comparePrice ? ` <s>${esc(seo.inr(s.comparePrice))}</s>` : ''} · ${s.inStock ? 'In stock' : 'Out of stock'}</p>`,
  );
  parts.push(`<p>${esc(s.longDescription)}</p>`);
  if (s.colours.length) parts.push(`<h2>Colours</h2><ul>${s.colours.map((c) => `<li>${esc(c.name)}</li>`).join('')}</ul>`);
  if (s.sizes.length) parts.push(`<h2>Sizes</h2><ul>${s.sizes.map((z) => `<li>${esc(z)}</li>`).join('')}</ul>`);
  const details = [];
  if (p.fabric) details.push(`<dt>Fabric</dt><dd>${esc(seo.clean(p.fabric))}</dd>`);
  if (p.careInstructions) details.push(`<dt>Care</dt><dd>${esc(seo.clean(p.careInstructions))}</dd>`);
  if (details.length) parts.push(`<h2>Details</h2><dl>${details.join('')}</dl>`);
  if (s.images.length) {
    parts.push(
      '<div>' +
        s.images.slice(0, 4).map((im) => `<img src="${esc(im.url)}" alt="${esc(im.alt)}" loading="lazy" decoding="async" fetchpriority="low" />`).join('') +
        '</div>',
    );
  }
  parts.push(
    `<h2>Shipping and returns</h2><p>Delivery across India in ${seo.POLICY.transitDays.min}–${seo.POLICY.transitDays.max} business days. ` +
      `Free shipping above ${esc(seo.inr(seo.POLICY.freeShippingThreshold))}. ` +
      `See our <a href="/shipping-policy">shipping policy</a>, <a href="/refund-policy">refund policy</a> and <a href="/size-guide">size guide</a>.</p>`,
  );
  if (related.length) parts.push(`<h2>More from SNERA</h2><ul>${related.map((r) => `<li>${productLink(r)}</li>`).join('')}</ul>`);
  parts.push('</article></main>');
  return wrap(parts.join(''));
}

function renderCollectionBody(c, products) {
  const parts = [breadcrumbNav(c.breadcrumbs), '<main>', `<h1>${esc(c.h1)}</h1>`, `<p>${esc(c.intro)}</p>`];
  if (products.length) parts.push(`<h2>${esc(c.h1)} products</h2><ul>${products.map((p) => `<li>${productLink(p)}</li>`).join('')}</ul>`);
  parts.push('<p><a href="/shop">Browse all products</a></p></main>');
  return wrap(parts.join(''));
}

function renderHomeBody(collections, products) {
  const parts = ['<main>', '<h1>PERSONALISE ANYTHING. WEAR IT. GIFT IT.</h1>'];
  parts.push('<p>Custom t-shirts and personalised gifts, printed on demand — design your own, no minimum order, delivered across India in 5–7 days.</p>');
  parts.push('<p><a href="/shop">Browse the collection</a> · <a href="/custom">Custom printing</a> · <a href="/about">About SNERA</a></p>');
  const groups = [['apparel', 'Custom T-Shirts & Apparel'], ['gifts', 'Personalised Gifts']];
  for (const [key, label] of groups) {
    const list = collections.filter((c) => seo.collectionGroup(c) === key);
    if (list.length) parts.push(`<h2>${esc(label)}</h2><ul>${list.map((c) => `<li><a href="${esc(seo.collectionPath(c.slug))}">${esc(seo.clean(c.name))}</a></li>`).join('')}</ul>`);
  }
  if (products.length) parts.push(`<h2>Featured products</h2><ul>${products.map((p) => `<li>${productLink(p)}</li>`).join('')}</ul>`);
  parts.push('</main>');
  return wrap(parts.join(''));
}

function renderShopBody(collections, products) {
  const parts = [breadcrumbNav([{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }]), '<main>', '<h1>All Apparel &amp; Tees</h1>'];
  if (collections.length) parts.push(`<h2>Collections</h2><ul>${collections.map((c) => `<li><a href="${esc(seo.collectionPath(c.slug))}">${esc(seo.clean(c.name))}</a></li>`).join('')}</ul>`);
  if (products.length) parts.push(`<h2>Products</h2><ul>${products.map((p) => `<li>${productLink(p)}</li>`).join('')}</ul>`);
  parts.push('</main>');
  return wrap(parts.join(''));
}

// ─── Static pages ───────────────────────────────────────────────────────────
// Titles/descriptions mirror the <SEOHead> of each page component. Without these, crawlers that
// don't run JavaScript would see the generic homepage title on every static page.
const STATIC_PAGES = [
  { path: '/about', h1: 'About SNERA', title: 'About SNERA | Indian Fashion Brand — snera.in', description: 'SNERA is an Indian fashion brand founded in 2026. We design and sell premium minimal essentials for men and women exclusively at snera.in.' },
  { path: '/size-guide', h1: 'SNERA Size Guide', title: 'SNERA Size Guide | Clothing Size Chart — Men & Women', description: 'Official SNERA size chart. Find your correct size for SNERA tops, bottoms, and outerwear. Chest, waist, hip measurements in inches and centimetres.' },
  { path: '/care-guide', h1: 'SNERA Care Guide', title: 'SNERA Care Guide | How to Wash & Care for SNERA Clothes', description: 'Official SNERA care guide. How to wash, dry, iron and store SNERA garments by fabric type. Keep your SNERA clothes looking new.' },
  { path: '/contact', h1: 'Contact Us', title: 'Contact Us | SNERA', description: "Get in touch with SNERA's team. We respond within 24–48 hours, Monday–Saturday." },
  { path: '/shipping-policy', h1: 'Shipping Policy', title: 'Shipping Policy | SNERA', description: 'SNERA offers standard and express delivery across India. Free shipping above ₹999.' },
  { path: '/refund-policy', h1: 'Refund & Return Policy', title: 'Refund & Return Policy | SNERA', description: 'SNERA accepts returns within 7 days of delivery. Read our full refund and exchange policy.' },
  { path: '/privacy-policy', h1: 'Privacy Policy', title: 'Privacy Policy | SNERA', description: "Read SNERA's Privacy Policy — how we collect, use, and protect your personal information." },
  { path: '/terms', h1: 'Terms & Conditions', title: 'Terms & Conditions | SNERA', description: "Read SNERA's Terms & Conditions governing your use of our website and purchase of products." },
  { path: '/blog', h1: 'Fashion & Style Blog', title: 'Fashion & Style Blog | SNERA', description: 'Discover fashion tips, care guides, style inspiration and behind-the-scenes stories from SNERA.' },
  { path: '/custom', h1: 'Custom T-Shirt Printing in India', title: 'Custom T-Shirt Printing in India — On Demand | SNERA', description: 'Custom and on-demand t-shirt printing in India: t-shirts, hoodies, mugs and more for groups, events, brands and gifts. No minimum order. Free shipping above ₹999.' },
];

function renderStaticBody(pg) {
  return wrap(`${breadcrumbNav([{ name: 'Home', url: '/' }, { name: pg.h1, url: pg.path }])}<main><h1>${esc(pg.h1)}</h1><p>${esc(pg.description)}</p>` +
    '<p><a href="/shop">Shop</a> · <a href="/custom">Custom printing</a> · <a href="/size-guide">Size guide</a> · <a href="/shipping-policy">Shipping</a> · <a href="/refund-policy">Returns</a> · <a href="/contact">Contact</a></p></main>');
}

// ─── Manifest consumed by frontend/scripts/prerender.js ─────────────────────
/**
 * @param {object[]} products     ALL products (active and inactive) — lean objects
 * @param {object[]} collections  ALL active collections — lean objects (products = ObjectId[])
 */
function buildManifest(products, collections) {
  const active = products.filter((p) => p.isActive !== false && p.slug && Number(p.price) > 0);
  const activeSlugs = new Set(active.map((p) => p.slug));
  const byId = new Map(active.map((p) => [String(p._id), p]));
  const collByName = new Map(collections.map((c) => [seo.clean(c.name).toLowerCase(), c]));

  const pages = [];
  const redirects = [];
  const gone = [];

  // Products
  for (const p of active) {
    const coll = collByName.get(seo.clean(p.category).toLowerCase());
    const s = seo.buildProductSeo(p, { collection: coll, activeSlugs });
    const related = active.filter((o) => o.slug !== p.slug && o.category === p.category).slice(0, 6);
    pages.push({
      path: s.path,
      indexable: s.indexable,
      head: renderHead({
        title: s.title, description: s.description, canonical: s.canonical, robots: s.robots, keywords: s.keywords,
        og: s.og,
        extraMeta: [
          `<meta property="product:price:amount" content="${esc(s.price)}" />`,
          `<meta property="product:price:currency" content="${seo.CURRENCY}" />`,
        ],
        jsonLd: [s.jsonLd.product, s.jsonLd.breadcrumb],
      }),
      body: renderProductBody(p, s, related),
    });
    // 301: previous slugs of an active product
    for (const old of p.slugHistory || []) {
      if (old && old !== p.slug && !activeSlugs.has(old)) redirects.push({ from: seo.productPath(old), to: seo.productPath(p.slug) });
    }
  }
  // 410: archived / deleted products (soft-deleted rows keep their slug)
  for (const p of products) {
    if (p.isActive === false && p.slug && !activeSlugs.has(p.slug)) gone.push(seo.productPath(p.slug));
  }

  // Collections
  const live = [];
  for (const c of collections) {
    if (!c.slug) continue;
    const prods = (c.products || []).map((id) => byId.get(String(id && id._id ? id._id : id))).filter(Boolean);
    const cs = seo.buildCollectionSeo(c, prods);
    if (cs.indexable) live.push(c);
    pages.push({
      path: cs.path,
      indexable: cs.indexable,
      head: renderHead({
        title: cs.title, description: cs.description, canonical: cs.canonical, robots: cs.robots, keywords: cs.keywords,
        og: cs.og, jsonLd: [cs.jsonLd.collection, cs.jsonLd.breadcrumb],
      }),
      body: renderCollectionBody(cs, prods),
    });
  }

  // Shop
  const shopCrumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }];
  pages.push({
    path: seo.SHOP.path,
    indexable: true,
    head: renderHead({
      title: seo.SHOP.title, description: seo.SHOP.description, canonical: seo.absUrl('/shop'),
      jsonLd: [seo.breadcrumbJsonLd(shopCrumbs), {
        '@context': 'https://schema.org', '@type': 'ItemList', name: `${seo.BRAND} — All Products`, url: seo.absUrl('/shop'),
        numberOfItems: active.length,
        itemListElement: active.slice(0, 50).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: seo.absUrl(seo.productPath(p.slug)), name: seo.clean(p.name) })),
      }],
    }),
    body: renderShopBody(live, active.slice(0, 60)),
  });

  // Static pages
  for (const pg of STATIC_PAGES) {
    pages.push({
      path: pg.path,
      indexable: true,
      head: renderHead({
        title: pg.title, description: pg.description, canonical: seo.absUrl(pg.path),
        jsonLd: [seo.breadcrumbJsonLd([{ name: 'Home', url: '/' }, { name: pg.h1, url: pg.path }])],
      }),
      body: renderStaticBody(pg),
    });
  }

  // Home
  const featured = active.filter((p) => p.isFeatured);
  pages.push({
    path: '/',
    indexable: true,
    head: renderHead({
      title: seo.HOME.title, description: seo.HOME.description, canonical: seo.SITE_URL,
      // Preload the real hero image, in the home page's HTML only (no crossorigin: the <img> has none)
      extraMeta: [`<link rel="preload" as="image" href="${esc(seo.HERO_IMAGE)}" fetchpriority="high" />`],
      jsonLd: [seo.breadcrumbJsonLd([{ name: 'Home', url: '/' }])],
    }),
    body: renderHomeBody(live, (featured.length ? featured : active).slice(0, 12)),
  });

  return { generatedAt: new Date().toISOString(), siteUrl: seo.SITE_URL, pages, redirects, gone };
}

module.exports = {
  esc, jsonLdScript, renderHead, renderProductBody, renderCollectionBody, renderHomeBody, renderShopBody, buildManifest,
};