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
const { attachProductAliases } = require('./establishedUrls');
const { buildSearchCollections } = require('./searchCollections');
// Bump when pre-rendered catalogue HTML or structured data changes.
const SNAPSHOT_VERSION = 29;
// Keep the actual editorial revision date stable across unrelated rebuilds.
const collectionGuideRevision = Date.parse('2026-12-21T00:00:00Z');
const packs = require('../data/packs.json');
const packLinks = '<p><a href="/build-your-nfc-pack">Personalised NFC keychain packs</a> · <a href="/build-your-bag-charm-pack">Build a bag charm pack</a></p>';
const stl = require('../data/stl.json');
const stlLink = '<p><a href="/stl-files">Request an STL file</a> for a listed product or your own design.</p>';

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
  const ogImage = og.image || `${seo.SITE_URL}/images/og-share.webp`;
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

function productLink(p) {
  const { options } = seo.productDetails(p);
  const link = `<a href="${esc(seo.productPath(p.slug))}">${esc(seo.clean(p.name))}</a>`;
  if (!options.priced.length) return link;
  return link + ' — ' + (options.stock.length ? esc(options.range) : 'Out of stock');
}

function wrap(inner) {
  return `<div id="seo-snapshot">${inner}</div>`;
}

const invitationLinks = '<p><a href="/invitations/index.html">Create a video invitation online</a> · ' +
  '<a href="/invitations/invitation-templates.html">Browse invitation templates</a> · <a href="/invitations/wedding-invitations.html">Wedding invitation videos</a> · <a href="/invitations/birthday-invitations.html">Birthday invitations</a> · <a href="/invitations/whatsapp-invitation-message.html">Invitation messages</a> · <a href="/invitations/weddings.html">Wedding websites with RSVP</a> · <a href="/wedding-invitation-message">Free WhatsApp wedding message maker</a></p>';

// Keep the same short, occasion-specific routes before and after React mounts.
// The product, collection and the Studio are separate public entry points.
const occasionLinks = '<nav aria-label="More invitation ideas">' +
  '<h2>Wedding events</h2><p><a href="/invitations/save-the-date.html">Save the date</a> · <a href="/invitations/engagement-invitations.html">Engagement</a> · <a href="/invitations/haldi-mehndi-invitations.html">Haldi and mehndi</a></p>' +
  '<h2>Welcoming a baby</h2><p><a href="/invitations/baby-shower-invitations.html">Baby shower</a> · <a href="/invitations/create-announcement.html">Family announcement</a> · <a href="/invitations/create-chhathi.html">Chhathi blessings</a> · <a href="/invitations/create-naming.html">Naming ceremony</a> · <a href="/invitations/create-dhund.html">Dhund Utsav for a first Holi</a></p>' +
  '<h2>What to write</h2><p><a href="/invitations/wedding-invitation-wording.html">Wedding wording</a> · <a href="/invitations/birthday-invitation-wording.html">Birthday wording</a> · <a href="/invitations/hindi-invitation-maker.html">Invitations in Hindi</a></p></nav>';

function renderProductBody(p, s, related = [], topics = []) {
  const parts = [breadcrumbNav(s.breadcrumbs), '<main><article>'];
  parts.push(`<h1>${esc(s.h1)}</h1>`);
  const digital = seo.isInvitation(p);
  const subtitle = digital ? 'Digital download · HD MP4' : [p.category, seo.isApparel(p) && p.gender].filter(Boolean).join(' · ');
  if (subtitle) parts.push(`<p>${esc(subtitle)}</p>`);
  parts.push(
    `<p><strong>${esc(seo.inr(s.price))}</strong>${s.comparePrice ? ` <s>${esc(seo.inr(s.comparePrice))}</s>` : ''} · ${s.inStock ? (digital ? 'One-time purchase' : 'In stock') : 'Out of stock'}</p>`,
  );
  for (const line of String(s.longDescription || '').split(/[━─]{3,}|\n+/).map(t => t.trim()).filter(Boolean)) {
    parts.push(`<p>${esc(line)}</p>`);
  }
  if (digital) parts.push(invitationLinks, occasionLinks);
  else if (p.category === 'Gifts' || /3d[ -]?print/i.test([p.category,p.name,...(p.tags || [])].join(' '))) parts.push(stlLink);
  // Same details and FAQ as the live product page (both come from seo.js), so crawlers and visitors read identical content
  parts.push(`<h2>About this product</h2><dl>${s.facts.map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd>`).join('')}</dl>`);
  if (s.images.length) {
    parts.push(
      '<div>' +
        s.images.slice(0, 4).map((im, i) => `<img src="${esc(im.url)}" alt="${esc(im.alt)}" loading="${i ? 'lazy' : 'eager'}" decoding="async" fetchpriority="${i ? 'low' : 'high'}" />`).join('') +
        '</div>',
    );
  }
  parts.push(`<h2>Frequently asked questions</h2>${s.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`);
  parts.push('<p>' + (digital ? '' : '<a href="/shipping-policy">Shipping policy</a> · ') + '<a href="/refund-policy">Refund policy</a>' +
    (seo.isApparel(p) ? ' · <a href="/size-guide">Size guide</a>' : '') + '</p>');
  parts.push(collectionLinks('Related collections', topics));
  if (related.length) parts.push(`<h2>More from SNERA</h2><ul>${related.map((r) => `<li>${productLink(r)}</li>`).join('')}</ul>`);
  parts.push('</article></main>');
  return wrap(parts.join(''));
}

function renderCollectionBody(c, products, related = []) {
  const parts = [breadcrumbNav(c.breadcrumbs), '<main>', `<h1>${esc(c.h1)}</h1>`, `<p>${esc(c.intro)}</p>`];
  if (c.guide) parts.push(`<p>${esc(c.guide)}${c.slug === 'just-mind-things' ? ' <a href="/size-guide">View size guide</a>' : ''}</p>`);
  if (c.h1 === 'Gifts') parts.push(packLinks, stlLink);
  parts.push(collectionLinks('Explore related collections', related));
  if (products.some(seo.isInvitation)) parts.push(invitationLinks, occasionLinks);
  if (products.length) parts.push(`<h2>${esc(c.h1)} products</h2><ul>${products.map((p) => `<li>${productLink(p)}</li>`).join('')}</ul>`);
  parts.push('<p><a href="/shop">Browse all products</a></p></main>');
  return wrap(parts.join(''));
}

function collectionLinks(title, items) {
  if (!items.length) return '';
  return `<h2>${esc(title)}</h2><ul>${items.map(c => `<li><a href="${esc(seo.collectionPath(c.slug))}">${esc(seo.clean(c.name))}</a></li>`).join('')}</ul>`;
}

function renderHomeBody(collections, products, topics = []) {
  const parts = ['<main>', '<h1>Find your style. Make it yours.</h1>', `<p>${esc(seo.HOME.description)}</p>`];
  parts.push('<p><a href="/shop">Browse all products</a> · <a href="/custom">Custom printing</a> · <a href="/about">About SNERA</a></p>');
  parts.push(invitationLinks, packLinks, collectionLinks('Shop by category', collections), collectionLinks('Shop by interest', topics));
  if (products.length) parts.push(`<h2>Featured products</h2><ul>${products.map((p) => `<li>${productLink(p)}</li>`).join('')}</ul>`);
  parts.push('</main><footer><nav aria-label="Store information">' +
    STATIC_PAGES.map(pg => `<a href="${esc(pg.path)}">${esc(pg.h1)}</a>`).join(' · ') + '</nav></footer>');
  return wrap(parts.join(''));
}

function renderShopBody(collections, products, topics = []) {
  const parts = [breadcrumbNav([{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }]), '<main>', '<h1>All products</h1>', `<p>${esc(seo.SHOP.description)}</p>`];
  parts.push(invitationLinks, collectionLinks('Collections', collections), collectionLinks('Shop by interest', topics));
  if (products.length) parts.push(`<h2>Products</h2><ul>${products.map((p) => `<li>${productLink(p)}</li>`).join('')}</ul>`);
  parts.push('</main>');
  return wrap(parts.join(''));
}

// ─── /custom landing pages (data lives in frontend/src/data/seoPages.js) ─────
// Mirrors frontend/src/pages/SeoLandingPage.jsx: same title/description, FAQ + Service JSON-LD,
// same headings and the same "How it works" steps.
const SHARED_FAQS = [
  ['How long does delivery take?', 'Your order is printed and dispatched within 24–48 hours and reaches you in 5–7 business days anywhere in India.'],
  ['Can I see a preview before you print?', 'Yes. We share a digital preview on WhatsApp and print only after you approve it.'],
];
const HUB = {
  path: '/custom',
  title: 'Custom Printing & Personalised Gift Ideas in India | SNERA',
  description: 'Custom t-shirts, hoodies, mugs and personalised gift ideas for men, women, couples and groups in India. Made on demand, no minimum order.',
  h1: 'Custom Printing & Personalised Gift Ideas in India',
  intro: 'SNERA prints t-shirts, hoodies and gifts only after you order them. Pick a use below, or describe your idea and we will turn it into a print-ready design.',
};
const withBrand = (t) => (t.includes('SNERA') ? t : `${t} — SNERA`);
const steps = (page) => [
  'Share your idea, text or artwork',
  'Approve the digital preview on WhatsApp',
  page.group === 'gift' ? 'We print your design and dispatch in 24–48 hours' : 'We print on 220 GSM cotton and dispatch in 24–48 hours',
  'Delivered across India in 5–7 business days',
];

function buildLandingPage(page, allPages) {
  const p = `/custom/${page.slug}`;
  const url = seo.absUrl(p);
  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Custom Printing', url: '/custom' }, { name: page.h1, url: p }];
  const faqs = [...page.faqs, ...SHARED_FAQS];
  const head = renderHead({
    title: withBrand(page.title), description: page.desc, canonical: url, keywords: page.keywords || [],
    jsonLd: [
      seo.breadcrumbJsonLd(crumbs),
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
      {
        '@context': 'https://schema.org', '@type': 'Service', name: page.h1, description: page.desc,
        serviceType: page.group === 'gift' ? 'Personalised gift printing' : page.group === 'wear' ? 'Custom clothing printing' : 'Custom t-shirt printing',
        provider: { '@id': seo.ORG_ID }, areaServed: { '@type': 'Country', name: 'India' }, url,
      },
    ],
  });
  const related = (page.related || []).map((r) => allPages.find((x) => x.slug === r)).filter(Boolean);
  const body = wrap(
    `${breadcrumbNav(crumbs)}<main><h1>${esc(page.h1)}</h1><p>${esc(page.intro)}</p>` +
    `<h2>What you get</h2><ul>${page.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` +
    `<h2>How it works</h2><ol>${steps(page).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` +
    `<h2>Frequently asked questions</h2>${faqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}` +
    `<h2>Related</h2><ul>${related.map((r) => `<li><a href="/custom/${esc(r.slug)}">${esc(r.h1)}</a></li>`).join('')}<li><a href="/custom">All custom printing</a></li><li><a href="/shop">Shop</a></li></ul></main>`,
  );
  return { path: p, indexable: true, lastmod: page.editorialRevision, head, body };
}

function buildHubPage(allPages, groups) {
  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Custom Printing', url: '/custom' }];
  const head = renderHead({
    title: HUB.title, description: HUB.description, canonical: seo.absUrl('/custom'), jsonLd: [seo.breadcrumbJsonLd(crumbs)],
  });
  const sections = groups.map(([g, label]) => {
    const list = allPages.filter((x) => x.group === g);
    return list.length ? `<section><h2>${esc(label)}</h2><ul>${list.map((x) => `<li><a href="/custom/${esc(x.slug)}">${esc(x.h1)}</a></li>`).join('')}</ul></section>` : '';
  }).join('');
  return { path: '/custom', indexable: true, head, body: wrap(`${breadcrumbNav(crumbs)}<main><h1>${esc(HUB.h1)}</h1><p>${esc(HUB.intro)}</p>${sections}</main>`) };
}

// ─── Blog posts ─────────────────────────────────────────────────────────────
// Blog content is admin-authored HTML. It is trusted, but scripts / iframes / inline handlers are
// stripped anyway before it is baked into a static page.
function sanitizeHtml(html) {
  return String(html || '')
    .replace(/<(script|style|iframe|object|embed)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

function blogImage(src) {
  if (!src) return `${seo.SITE_URL}/images/og-share.webp`;
  return String(src).startsWith('/images/') ? `${seo.SITE_URL}${src}` : seo.absMedia(src);
}

function buildBlogPage(blog) {
  const s = blog.seo || {};
  const p = `/blog/${blog.slug}`;
  const self = seo.absUrl(p);
  const canonical = s.canonicalUrl && String(s.canonicalUrl).startsWith(`${seo.SITE_URL}/`) ? s.canonicalUrl : self;
  const title = `${seo.clean(s.metaTitle) || seo.clean(blog.title)} | SNERA`;
  const description = seo.clean(s.metaDescription) || seo.clean(blog.excerpt);
  const image = blogImage(s.ogImage || blog.featuredImage);
  const iso = (d) => (d ? new Date(d).toISOString() : undefined);
  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Blog', url: '/blog' }, { name: seo.clean(blog.title), url: p }];
  const head = renderHead({
    title, description, canonical, keywords: (s.keywords || []).map(seo.clean),
    robots: s.noIndex ? seo.ROBOTS_NOINDEX : seo.ROBOTS_INDEX,
    og: { type: 'article', title: seo.clean(s.ogTitle) || seo.clean(blog.title), description: seo.clean(s.ogDescription) || description, image, imageAlt: seo.clean(blog.title) },
    jsonLd: [
      seo.breadcrumbJsonLd(crumbs),
      {
        '@context': 'https://schema.org', '@type': 'Article', headline: seo.clean(blog.title), description, image: [image],
        author: { '@type': 'Organization', name: seo.clean(blog.author) || 'SNERA' },
        datePublished: iso(blog.publishedAt || blog.createdAt), dateModified: iso(blog.updatedAt || blog.publishedAt),
        mainEntityOfPage: self,
        publisher: { '@id': seo.ORG_ID },
      },
    ],
  });
  const body = wrap(
    `${breadcrumbNav(crumbs)}<main><article><h1>${esc(blog.title)}</h1>` +
    `<p>${esc([blog.category, blog.readTime ? `${blog.readTime} min read` : ''].filter(Boolean).join(' · '))}</p>` +
    `<img src="${esc(image)}" alt="${esc(blog.title)}" loading="eager" decoding="async" fetchpriority="high" />` +
    `${sanitizeHtml(blog.content).replace(/<(\/?)h1(?=[\s>])/gi, '<$1h2')}<p><a href="/blog">More from the SNERA blog</a></p></article></main>`,
  );
  return { path: p, indexable: !s.noIndex && canonical === self, lastmod: blog.updatedAt, head, body };
}

// ─── Static pages ───────────────────────────────────────────────────────────
// Titles/descriptions mirror the <SEOHead> of each page component. Without these, crawlers that
// don't run JavaScript would see the generic homepage title on every static page.
const STATIC_PAGES = [
  ...packs.map(p => ({...p,details:
    '<img width="480" height="480" alt="'+esc(p.h1)+'" src="'+p.image+'"/>'+
    '<p>Pick 1, 3, 5, 10 or 20. Choose your own designs or request a surprise mix. Add your pack to the cart and check out with SNERA.</p><p>'+Object.entries(p.prices).map(([n,price])=>n+' for ₹'+price).join(' · ')+'</p>'+
    '<p>Standard shipping in India costs '+seo.inr(seo.POLICY.standardShippingFee)+' and is free on orders of '+seo.inr(seo.POLICY.freeShippingThreshold)+' or more. Customised packs are excluded from standard returns; see our <a href="/refund-policy">refund policy</a> for damaged or incorrect items.</p>'+
    '<h2>Design previews</h2><p>'+p.designs.map(esc).join(', ')+'</p>'+
    p.faq.map(([q,a])=>'<h2>'+esc(q)+'</h2><p>'+esc(a)+'</p>').join('')+
    '<p><a href="https://wa.me/919009651839">Ask about this pack</a> · <a href="/collection/gifts?section=keychains">Shop keychains</a></p>'} )),
  { ...stl, details: '<p><a href="https://wa.me/919009651839">Ask SNERA on WhatsApp</a> or <a href="mailto:contact@snera.in">enquire by email</a>.</p>' +
    '<h2>Before you request a file</h2>' + stl.questions.map(([q,a]) => '<h3>'+esc(q)+'</h3><p>'+esc(a)+'</p>').join('') +
    '<p><a href="/collection/gifts">Gifts and keychains</a></p>' },
  {
    path: '/about', h1: 'About SNERA', title: 'About SNERA | Personalised Gifts, Phone Cases & Apparel',
    description: 'SNERA is an Indian online store for phone cases, 3D car frames, graphic T-shirts and personalised gifts. Order at snera.in for delivery across India.',
    details: '<h2>What can you personalise?</h2><p>Some designs let you add a name, a photograph or your own artwork. Check the product options or explore <a href="/custom">custom printing</a>.</p>' +
      '<h2>Delivery and help with an order</h2><p>Prices are listed in Indian rupees. Email <a href="mailto:contact@snera.in">contact@snera.in</a> with the product link or your order number.</p>' +
      '<p>Follow SNERA on Instagram <a href="https://www.instagram.com/snera.store/">@snera.store</a>.</p>',
  },
  { path: '/size-guide', h1: 'SNERA Size Guide', title: 'SNERA Size Guide | Clothing Size Chart — Men & Women', description: 'Official SNERA size chart. Find your correct size for SNERA tops, bottoms, and outerwear. Chest, waist, hip measurements in inches and centimetres.' },
  { path: '/care-guide', h1: 'SNERA Care Guide', title: 'SNERA Care Guide | How to Wash & Care for SNERA Clothes', description: 'Official SNERA care guide. How to wash, dry, iron and store SNERA garments by fabric type. Keep your SNERA clothes looking new.' },
  { path: '/contact', h1: 'Contact Us', title: 'Contact Us | SNERA', description: "Get in touch with SNERA's team. We respond within 24–48 hours, Monday–Saturday.", details: '<p>Email <a href="mailto:contact@snera.in">contact@snera.in</a>.</p>' +
      '<p>WhatsApp <a href="https://wa.me/919009651839">+91 90096 51839</a>.</p>' },
  { path: '/shipping-policy', h1: 'Shipping Policy', title: 'Shipping Policy | SNERA', description: 'SNERA offers standard and express delivery across India. Free shipping above ₹999.' },
  { path: '/refund-policy', h1: 'Refund & Return Policy', title: 'Refund & Return Policy | SNERA', description: 'SNERA accepts returns within 7 days of delivery. Read our full refund and exchange policy.' },
  { path: '/privacy-policy', h1: 'Privacy Policy', title: 'Privacy Policy | SNERA', description: "Read SNERA's Privacy Policy — how we collect, use, and protect your personal information." },
  { path: '/terms', h1: 'Terms & Conditions', title: 'Terms & Conditions | SNERA', description: "Read SNERA's Terms & Conditions governing your use of our website and purchase of products." },
  { path: '/blog', h1: 'Fashion & Style Blog', title: 'Fashion & Style Blog | SNERA', description: 'Discover fashion tips, care guides, style inspiration and behind-the-scenes stories from SNERA.' },
];

function renderStaticBody(pg, extra = '') {
  return wrap(`${breadcrumbNav([{ name: 'Home', url: '/' }, { name: pg.h1, url: pg.path }])}<main><h1>${esc(pg.h1)}</h1><p>${esc(pg.description)}</p>${pg.details || ''}${extra}` +
    '<p><a href="/shop">Shop</a> · <a href="/custom">Custom printing</a> · <a href="/size-guide">Size guide</a> · <a href="/shipping-policy">Shipping</a> · <a href="/refund-policy">Returns</a> · <a href="/contact">Contact</a></p></main>');
}

// ─── Manifest consumed by frontend/scripts/prerender.js ─────────────────────
// Tokenise and sort each category once. Use the next slug in the same
// category as a tie-breaker so equal scores don't all promote the same items.
function relatedProducts(discoverable) {
  // Weight distinctive model names and numbers above shared catalogue words.
  const terms = p => {
    const name = seo.clean(p.name).toLowerCase();
    if (!/phone cases|car frames/i.test(p.category || '')) {
      return name.split(/[^a-z0-9]+/).filter(w => w.length > 2);
    }
    const tokens = name.replace(/\bdesign\s*#?\d+\b/g, '').match(/[\p{L}\p{N}]+/gu) || [];
    const words = tokens.filter(w => w.length >= 2 && !/^(the|and|for|with|design|premium|snera)$/.test(w));
    return [...new Set(words)];
  };
  const weight = w => /\d/.test(w) && w.length >= 2 ? 4 : 1;
  const categories = new Map();
  for (const product of discoverable) {
    if (!categories.has(product.category)) categories.set(product.category, []);
    categories.get(product.category).push({ product, words: terms(product) });
  }
  for (const peers of categories.values()) {
    peers.sort((a, b) => String(a.product.slug).localeCompare(String(b.product.slug)));
  }
  return current => {
    const peers = categories.get(current.category) || [];
    // The product API excludes the current slug, whereas the static build
    // includes it. Start strictly after that slug in either case, wrapping
    // from the last product to the first.
    const start = Math.max(0, peers.findIndex(({ product }) =>
      String(product.slug).localeCompare(String(current.slug)) > 0));
    const wanted = new Set(terms(current));
    const best = [];
    let next;
    for (let i = 0; i < peers.length; i++) {
      const { product, words } = peers[(start + i) % peers.length];
      if (product.slug === current.slug) continue;
      if (!next) next = product;
      let score = 0;
      for (const word of words) if (wanted.has(word)) score += weight(word);
      if (best.length === 6 && score <= best[5].score) continue;
      const at = best.findIndex(entry => entry.score < score);
      best.splice(at === -1 ? best.length : at, 0, { product, score });
      if (best.length > 6) best.pop();
    }
    const links = best.map(entry => entry.product);
    // Keep the strongest matches first, reserving at most one place so every
    // product in a multi-item category receives an inbound product link.
    if (next && !links.includes(next)) links[5] = next;
    return links;
  };
}

/**
 * @param {object[]} products     ALL products (active and inactive) — lean objects
 * @param {object[]} collections  ALL collections (inactive slugs are reserved) — lean objects (products = ObjectId[])
 */
function buildManifest(products, collections, blogs = []) {
  products = products.map(require('./studio'));
  const active = products.filter((p) => p.isActive !== false && p.slug && Number.isFinite(Number(p.price)) && Number(p.price) > 0);
  const activeSlugs = new Set(active.map((p) => p.slug));
  const canonicalSlugs = new Set(active.filter(p=>!p.seo?.noIndex).map(p=>p.slug));
  const discoverable = active.filter(p => !p.seo?.noIndex && seo.resolveCanonical(p, {activeSlugs: canonicalSlugs}) === seo.absUrl(seo.productPath(p.slug)));
  const byId = new Map(discoverable.map((p) => [String(p._id), p]));
  const manual = collections.filter(c => c.isActive !== false && c.slug);
  const topics = buildSearchCollections(discoverable, collections);
  const collByName = new Map(manual.filter(c => !c.seo?.noIndex).map((c) => [seo.clean(c.name).toLowerCase(), c]));

  const pages = [];
  const redirects = [];
  const historicalOwners = new Map();
  for (const p of active) for (const old of new Set(p.slugHistory || [])) {
    if (!old || old === p.slug || activeSlugs.has(old)) continue;
    if (historicalOwners.has(old) && historicalOwners.get(old) !== p.slug) throw new Error(`Conflicting historical slug: ${old}`);
    historicalOwners.set(old, p.slug);
  }
  const gone = [];

  // Products
  const relatedFor = relatedProducts(discoverable);
  const topicsBySlug = new Map();
  for (const topic of topics) for (const row of topic.products) {
    if (!topicsBySlug.has(row.slug)) topicsBySlug.set(row.slug, []);
    topicsBySlug.get(row.slug).push(topic);
  }
  for (const p of active) {
    const coll = collByName.get(seo.clean(p.category).toLowerCase());
    const s = seo.buildProductSeo(p, { collection: coll, activeSlugs: canonicalSlugs });
    pages.push({
      path: s.path,
      indexable: s.indexable && s.canonical === s.url,
      lastmod: s.editorialRevision && (!p.updatedAt || Date.parse(s.editorialRevision) > Date.parse(p.updatedAt)) ? s.editorialRevision : p.updatedAt, images: s.images.slice(0,10).map(i=>i.url),
      head: renderHead({
        title: s.title, description: s.description, canonical: s.canonical, robots: s.robots, keywords: s.keywords,
        og: s.og,
        extraMeta: [
          s.images[0] ? `<link rel="preload" as="image" href="${esc(s.images[0].url)}" fetchpriority="high" />` : '',
          `<meta property="product:price:amount" content="${esc(s.price)}" />`,
          `<meta property="product:price:currency" content="${seo.CURRENCY}" />`,
        ],
        jsonLd: [s.jsonLd.product, s.jsonLd.breadcrumb, {
          '@context': 'https://schema.org', '@type': 'WebPage', '@id': s.url + '#webpage',
          url: s.url, name: s.title, description: s.description, inLanguage: 'en-IN',
          isPartOf: { '@id': seo.SITE_URL + '/#website' }, publisher: { '@id': seo.ORG_ID },
          mainEntity: { '@id': s.jsonLd.product['@id'] },
        }],
      }),
      body: renderProductBody(p, s, relatedFor(p), topicsBySlug.get(p.slug)),
    });
    // 301: previous slugs of an active product
    for (const old of new Set(p.slugHistory || [])) {
      if (old && old !== p.slug && !activeSlugs.has(old)) redirects.push({ from: seo.productPath(old), to: seo.productPath(p.slug) });
    }
  }
  // 410: archived / deleted products (soft-deleted rows keep their slug)
  for (const p of products) {
    if (p.isActive === false && p.slug && !activeSlugs.has(p.slug)) gone.push(seo.productPath(p.slug));
  }

  // Collections
  const live = [];
  const topicLinks = [];
  const relatedSlugs = {};
  const departments = new Set(['3d-car-frames', 'phone-cases-accessories']);
  for (const c of [...manual, ...topics]) {
    const curated = (c.products || []).map(id => byId.get(String(id?._id || id))).filter(Boolean);
    const members = [...curated, ...discoverable.filter(p => p.category === c.name)];
    const prods = c.searchLanding ? c.products : [...new Map(members.map(p => [p.slug, p])).values()];
    const cs = seo.buildCollectionSeo(c, prods);
    if (cs.indexable) (c.searchLanding ? topicLinks : live).push({ slug: c.slug, name: cs.h1 });
    // Only link departments and public topics that actually share products.
    // An inactive phone menu is independent of the published phone topic.
    const related = departments.has(c.slug)
      ? topics.filter(t => t.slug !== c.slug && t.products.some(p => prods.includes(p)))
      : c.searchLanding ? [...manual, ...topics].filter(t =>
          departments.has(t.slug) && !t.seo?.noIndex && prods.some(p =>
            t.searchLanding ? t.products.includes(p) : p.category === t.name))
        : [];
    if (cs.indexable && related.length) relatedSlugs[c.slug] = related.map(t => t.slug);
    const lastmod = [c, ...prods].reduce((latest, item) => {
      const time = Date.parse(item.updatedAt);
      return Number.isFinite(time) ? Math.max(time, latest) : latest;
    }, cs.slug === 'digital-video-invitations' ? Date.parse('2026-12-22T00:00:00Z') : cs.guide ? collectionGuideRevision : 0);
    pages.push({
      path: cs.path,
      indexable: cs.indexable,
      lastmod: lastmod ? new Date(lastmod).toISOString() : undefined,
      images: cs.image && cs.image !== seo.absUrl('/images/og-share.webp') ? [cs.image] : [],
      head: renderHead({
        title: cs.title, description: cs.description, canonical: cs.canonical, robots: cs.robots, keywords: cs.keywords,
        og: cs.og, jsonLd: [cs.jsonLd.collection, cs.jsonLd.breadcrumb],
      }),
      body: renderCollectionBody(cs, prods, related),
    });
  }

  // Search landing pages must not republish an inactive department in store menus.
  const menu = manual.map(({name,slug,group}) => ({name,slug,group}));
  const showPhones = menu.some(c => c.slug === 'phone-cases-accessories' || /phone cases/i.test(c.name));
  const menuTopics = topicLinks.filter(t => showPhones || !/(?:-cases$|^phone-cases-accessories$|^browse-phone-charms$)/.test(t.slug));

  // Shop
  const shopCrumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }];
  pages.push({
    path: seo.SHOP.path,
    indexable: true,
    head: renderHead({
      title: seo.SHOP.title, description: seo.SHOP.description, canonical: seo.absUrl('/shop'),
      jsonLd: [seo.breadcrumbJsonLd(shopCrumbs), {
        '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': seo.absUrl('/shop') + '#webpage',
        url: seo.absUrl('/shop'), name: seo.SHOP.title, description: seo.SHOP.description, inLanguage: 'en-IN',
        isPartOf: { '@id': seo.SITE_URL + '/#website' }, publisher: { '@id': seo.ORG_ID },
      }, {
        '@context': 'https://schema.org', '@type': 'ItemList', name: `${seo.BRAND} — All Products`, url: seo.absUrl('/shop'),
        numberOfItems: discoverable.length,
        itemListElement: discoverable.slice(0, 50).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: seo.absUrl(seo.productPath(p.slug)), name: seo.clean(p.name) })),
      }],
    }),
    body: renderShopBody(live, discoverable, menuTopics),
  });

  // Blog posts (published only)
  const posts = blogs.filter((b) => b.slug && b.isPublished !== false);
  const visiblePosts = posts.filter(b => {
    const page = buildBlogPage(b);
    pages.push(page);
    return page.indexable !== false;
  });

  // Static pages
  for (const pg of STATIC_PAGES) {
    pages.push({
      path: pg.path,
      indexable: true,
      head: renderHead({
        title: pg.title, description: pg.description, canonical: seo.absUrl(pg.path),
        og: pg.image ? {image: seo.absUrl(pg.image), imageAlt: pg.h1} : {},
        jsonLd: [...(pg.prices ? [seo.packProductJsonLd(pg)] : []), ...(pg.path === stl.path ? [
          {'@context':'https://schema.org','@type':'Service',name:stl.h1,url:seo.absUrl(stl.path),description:stl.description,
            serviceType:'STL file enquiries for 3D printing',provider:{'@type':'Organization',name:'SNERA','@id':seo.ORG_ID}},
          {'@context':'https://schema.org','@type':'FAQPage',mainEntity:stl.questions.map(([name,text])=>({
            '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}
          }))}
        ] : []), seo.breadcrumbJsonLd([{ name: 'Home', url: '/' }, { name: pg.h1, url: pg.path }]), {
          '@context': 'https://schema.org',
          '@type': pg.path === '/about' ? 'AboutPage' : pg.path === '/contact' ? 'ContactPage' : 'WebPage',
          '@id': seo.absUrl(pg.path) + '#webpage', name: pg.title, url: seo.absUrl(pg.path),
          description: pg.description, inLanguage: 'en-IN', isPartOf: { '@id': seo.SITE_URL + '/#website' },
          publisher: { '@id': seo.ORG_ID },
          ...(pg.path === '/about' && { mainEntity: { '@id': seo.ORG_ID } }),
        }],
      }),
      body: renderStaticBody(pg, pg.path === '/blog' && visiblePosts.length
        ? `<h2>Latest posts</h2><ul>${visiblePosts.slice(0, 30).map((b) => `<li><a href="/blog/${esc(b.slug)}">${esc(seo.clean(b.title))}</a> — ${esc(seo.clean(b.excerpt))}</li>`).join('')}</ul>`
        : ''),
    });
  }

  // Home
  const featured = discoverable.filter((p) => p.isFeatured);
  pages.push({
    path: '/',
    indexable: true,
    head: renderHead({
      title: seo.HOME.title, description: seo.HOME.description, canonical: seo.SITE_URL,
      // Preload the real hero image, in the home page's HTML only (no crossorigin: the <img> has none)
      extraMeta: [`<link rel="preload" as="image" href="${esc(seo.HERO_IMAGE)}" fetchpriority="high" />`],
      jsonLd: [{
        '@context': 'https://schema.org', '@type': 'WebPage', '@id': seo.SITE_URL + '/#webpage',
        url: seo.SITE_URL + '/', name: seo.HOME.title, description: seo.HOME.description, inLanguage: 'en-IN',
        isPartOf: { '@id': seo.SITE_URL + '/#website' }, publisher: { '@id': seo.ORG_ID },
      }],
    }),
    body: renderHomeBody(live, (featured.length ? featured : discoverable).slice(0, 12), menuTopics),
  });

  return attachProductAliases({
    generatedAt: new Date().toISOString(), siteUrl: seo.SITE_URL, pages, redirects, gone,
    // The public search directory can list indexed topics even when their
    // department is hidden from the shop's navigation.
    snapshotVersion: SNAPSHOT_VERSION, discovery: { topics: menuTopics, allTopics: topicLinks, collections: live, relatedSlugs, menu },
  });
}

module.exports = {
  SNAPSHOT_VERSION, relatedProducts, attachProductAliases,
  esc, jsonLdScript, renderHead, buildLandingPage, buildHubPage, buildBlogPage, sanitizeHtml, renderProductBody, renderCollectionBody, renderHomeBody, renderShopBody, buildManifest,
};
