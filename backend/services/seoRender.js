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
const SNAPSHOT_VERSION = 97; // Publish the V3 physical and digital pages together.
const buyerRevision = '2027-01-01T07:00:00Z';
const discoveryRevision = '2026-12-23T00:00:00Z';
// Keep the actual editorial revision date stable across unrelated rebuilds.
const collectionGuideRevision = Date.parse('2026-12-21T00:00:00Z');
const packs = require('../data/packs.json');
const nfc = require('../data/personalisedNfc.json');
const multiLink = nfc.products.find(p=>p.id==='multi-link');
const studioPages = nfc.products.filter(p=>p.path);
const isStudioProduct = pg => studioPages.some(p=>p.path===pg.path);
const nfcProfessions = require('../data/nfcProfessions.json');
const isNfcProduct = p => /(?:^|[-_])nfc(?:[-_]|$)/i.test(p.slug || '') || /\bnfc\b/i.test(p.name || '') ||
  (Array.isArray(p.tags) && p.tags.some(tag => /^nfc$/i.test(String(tag).trim())));
const nfcTechUrl = message => 'https://wa.me/919826992021?text=' + encodeURIComponent(message);
const packLinks = '<p><a href="/build-your-nfc-pack">Personalised NFC keychain packs</a> · <a href="/build-your-bag-charm-pack">Build a bag charm pack</a></p>';
const stl = require('../data/stl.json');
const cube = require('../data/cubeKit.json');
const chalisa = require('../data/chalisaKit.json');
const gravity = require('../data/gravityKit.json');
const stlPages = [stl, ...stl.guides];
const printDemos = require('../data/printDemos.json');
function printVideo(clip) {
  const path = '/demos/' + clip.file;
  return '<figure><video controls muted playsinline preload="none" width="236" height="420" style="max-width:100%;height:auto" aria-label="'+esc(clip.name)+'" poster="'+path+'.jpg" src="'+path+'.mp4"></video>'+
    '<figcaption><strong>'+esc(clip.title)+'</strong> · '+esc(clip.time)+' · Silent video. '+esc(clip.description)+'</figcaption></figure>';
}
function videoSchema(clip) {
  const base = seo.absUrl('/demos/' + clip.file);
  return {'@context':'https://schema.org','@type':'VideoObject',name:clip.name,description:clip.description,
    uploadDate:clip.uploadDate,duration:clip.duration,thumbnailUrl:base+'.jpg',contentUrl:base+'.mp4'};
}

const stlLink = '<p><a href="/stl-files">Request an STL file</a> to print a design yourself. A physical purchase does not include the digital file.</p>';

const esc = (v) =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const nfcAlternatives = current => studioPages.filter(p=>p.path!==current)
  .map(p=>'<a href="'+esc(p.path)+'">'+esc(p.name)+'</a>').join(' · ');
const nfcLink = '<p><a href="/personalised-nfc">Personalised NFC cards, keychains and review stands</a> · '+nfcAlternatives()+'</p>';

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

function productLink(p, showImage = false) {
  const { options } = seo.productDetails(p);
  const image = showImage && seo.getImages(p)[0];
  const thumbnail = image ? `<img src="${esc(image.url)}" alt="${esc(image.alt)}" width="120" height="120" loading="lazy" decoding="async" style="object-fit:contain" />` : '';
  const link = `<a href="${esc(seo.productPath(p.slug))}">${thumbnail}${esc(seo.clean(p.name))}</a>`;
  if (!options.priced.length) return link;
  return link + ' — ' + (options.stock.length ? esc(options.range) : 'Out of stock');
}

function wrap(inner) {
  return `<div id="seo-snapshot">${inner}</div>`;
}

function renderStudioAnswers(answers = []) {
  return answers.map(({ q, a, lang, path, label }) =>
    '<section' + (lang ? ' lang="' + esc(lang) + '"' : '') + '><h2>' + esc(q) + '</h2><p>' + esc(a) +
    (path ? ' <a href="' + esc(path) + '">' + esc(label) + '</a>' : '') + '</p></section>').join('');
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
  const tech = isNfcProduct(p);
  const parts = [breadcrumbNav(s.breadcrumbs), '<main><article'+(tech?' data-snera-nfc-product="'+esc(seo.productPath(p.slug))+'"':'')+'>'];
  parts.push(`<h1>${esc(s.h1)}</h1>`);
  const digital = seo.isInvitation(p);
  const subtitle = digital ? 'Digital download · HD MP4' : [seo.collectionLabel(p.category), seo.isApparel(p) && p.gender].filter(Boolean).join(' · ');
  if (subtitle) parts.push(`<p>${esc(subtitle)}</p>`);
  parts.push(
    `<p><strong>${esc(seo.inr(s.price))}</strong>${s.comparePrice ? ` <s>${esc(seo.inr(s.comparePrice))}</s>` : ''} · ${s.inStock ? (s.preOrder ? 'Prototype pre-order · CAD preview' : digital ? 'One-time purchase' : s.madeToOrder ? 'Made to order · Design preview' : 'In stock') : 'Out of stock'}</p>`,
  );
  if (digital) parts.push(renderStudioAnswers(s.studioAnswers));
  if (s.preOrderAdvice) parts.push(`<p class="product-preorder-advice">${esc(s.preOrderAdvice)}</p>`);
  const tip = s.buyerTip;
  if (tip?.a) parts.push(`<details id="${esc(tip.anchor || 'buyer-advice')}"><summary>${esc(tip.q)}</summary><p>${esc(tip.a)}${tip.href ? ' <a href="' + esc(tip.href) + '">' + esc(tip.label) + '</a>' : ''}</p></details>`);
  for (const line of String(s.longDescription || '').split(/[━─]{3,}|\n+/).map(t => t.trim()).filter(Boolean)) {
    parts.push(`<p>${esc(line)}</p>`);
  }
  if (digital) parts.push(invitationLinks, occasionLinks);
  else if (p.category === 'Gifts' || /3d[ -]?print/i.test([p.category,p.name,...(p.tags || [])].join(' '))) parts.push(stlLink);
  if (seo.productPath(p.slug) === cube.physicalPath) parts.push(cubeDemo,'<p>'+cubeLink+'</p>');
  if (!digital) parts.push(/3d[ -]?print/i.test([p.name,...(p.tags||[])].join(' ')) || seo.productPath(p.slug)===cube.physicalPath || seo.productPath(p.slug)===gravity.physicalPath || p.slug===printDemos.slug
    ? printerExample : '<details><summary>Inside SNERA · Watch 3D printing (8 sec)</summary>'+printerExample+'</details>');
  if (p.slug === gravity.physicalPath.split('/').pop()) parts.push('<p><a href="'+esc(gravity.path)+'">Print it yourself · ₹'+gravity.price+' V2 STL and 3MF files</a></p>');
  if (p.slug === printDemos.slug) parts.push(printVideo(printDemos.book), '<p><a href="'+esc(chalisa.path)+'">Hanuman Chalisa mini book STL · ₹'+chalisa.price+'</a> for printing at home.</p>');
  // Same details and FAQ as the live product page (both come from seo.js), so crawlers and visitors read identical content
  parts.push(`<h2>About this product</h2><dl>${s.facts.map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd>`).join('')}</dl>`);
  if (s.images.length) {
    parts.push(
      '<div>' +
        s.images.slice(0, 4).map((im, i) => `<img src="${esc(im.url)}" alt="${esc(im.alt)}" loading="${i ? 'lazy' : 'eager'}" decoding="async" fetchpriority="${i ? 'low' : 'high'}" />`).join('') +
        '</div>',
    );
  }
  if (s.imageNotice) parts.push(`<p class="product-image-notice">${esc(s.imageNotice)}</p>`);
  parts.push(`<h2 id="product-faq">Frequently asked questions</h2>${s.faq.filter(f=>f.a!==tip?.a).map((f) => `<h3 id="${esc(f.anchor)}">${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}`);
  parts.push('<p>' + (digital ? '' : '<a href="/shipping-policy">Shipping policy</a> · ') + '<a href="/refund-policy">Refund policy</a>' +
    (seo.isApparel(p) ? ' · <a href="/size-guide">Size guide</a>' : '') + '</p>');
  if (tech) parts.push(`<p><a href="${esc(nfcTechUrl("Hi SNERA Tech Team! I would like to ask about "+p.name+". "+seo.absUrl(seo.productPath(p.slug))))}" target="_blank" rel="noopener noreferrer">Ask the NFC tech team on WhatsApp</a> · <a href="/personalised-nfc${/key[ -]?(?:chain|ring)/i.test(p.name) ? '#nfc-keychain' : ''}">Personalised NFC studio</a></p>`);
  else if (s.enquiry) parts.push(`<p><a href="https://wa.me/919407104122?text=${esc(encodeURIComponent(s.enquiry.message))}" target="_blank" rel="noopener noreferrer">${esc(s.enquiry.label)}</a></p>`);
  parts.push(collectionLinks('Related collections', topics));
  if (related.length) parts.push(`<h2>More from SNERA</h2><ul>${related.map((r) => `<li>${productLink(r)}</li>`).join('')}</ul>`);
  parts.push('</article></main>');
  return wrap(parts.join(''));
}

function renderCollectionBody(c, products, related = []) {
  const parts = [breadcrumbNav(c.breadcrumbs), '<main>', `<h1>${esc(c.slug === 'gifts' ? 'Personalised gifts and keychains' : c.h1)}</h1>`, `<p>${esc(c.intro)}</p>`];
  if (c.giftGuides?.length) parts.push('<nav aria-label="Gift ideas by occasion and recipient">' +
    c.giftGuides.map(g => '<a href="'+esc(g.path)+'">'+esc(g.label)+'</a>').join(' · ') + '</nav>');
  if (c.jsonLd?.video) {
    const v = c.jsonLd.video;
    parts.push(`<figure><video controls muted playsinline preload="none" width="444" height="378" style="max-width:100%;height:auto" poster="${esc(v.thumbnailUrl)}" src="${esc(v.contentUrl)}" aria-label="${esc(v.name)}"></video><figcaption>${esc(v.description)}</figcaption></figure>`);
  }
  if (c.guide) c.guide.split(/\n\n+/).forEach((text, i) => {
    parts.push(`<p>${esc(text)}${i === 0 && c.slug === 'just-mind-things' ? ' <a href="/size-guide">View size guide</a>' : ''}</p>`);
  });
  if (c.shoppingLinks?.length) parts.push('<h2>' + esc(c.shoppingHeading || 'Compare phone accessories') + '</h2><ul>' + c.shoppingLinks.map(x => '<li><a href="' + esc(x.path) + '">' + esc(x.label) + '</a></li>').join('') + '</ul>');
  if (c.designChoices?.length) {
    parts.push(renderStudioAnswers(c.studioAnswers));
    parts.push('<nav aria-label="Compare invitation designs"><h2>Choose a video by occasion</h2><ul>' +
      c.designChoices.map(x => '<li><a href="' + esc(x.path) + '">' + esc(x.occasion) + ' · ' + esc(x.design) + '</a> ' + esc(x.tip) + '</li>').join('') +
      '</ul></nav>');
  }
  if (c.h1 === 'Gifts') parts.push(nfcLink, packLinks, stlLink);
  if (c.slug === 'browse-nfc-keychains') {
    parts.push('<p><a href="/build-your-nfc-pack">Compare NFC pack sizes</a> · <a href="/personalised-nfc#nfc-keychain">Customise an NFC keychain</a> · ' +
      '<a href="' + nfcTechUrl('Hi SNERA Tech Team! I would like help choosing a personalised NFC keychain. https://snera.in/collection/browse-nfc-keychains') + '">Ask the NFC tech team on WhatsApp</a></p>');
  }
  if (['browse-bmw-car-frames','browse-fortuner-car-frames'].includes(c.slug)) parts.push('<p>Printing a stand for your miniature? <a href="/stl-files">Request a custom STL design</a>.</p>');
  parts.push(collectionLinks('Explore related collections', related));
  if (products.some(seo.isInvitation)) parts.push(invitationLinks, occasionLinks);
  if (products.length) parts.push(`<h2>${esc(c.h1)} products</h2><ul>${products.map((p, i) => `<li>${productLink(p, i < 6)}</li>`).join('')}</ul>`);
  parts.push('<p><a href="/shop">Browse all products</a></p></main>');
  return wrap(parts.join(''));
}

function collectionLinks(title, items) {
  if (!items.length) return '';
  return `<h2>${esc(title)}</h2><ul>${items.map(c => `<li><a href="${esc(seo.collectionPath(c.slug))}">${esc(seo.collectionLabel(c.name))}</a></li>`).join('')}</ul>`;
}

function renderHomeBody(collections, products, topics = [], spotlight = []) {
  const parts = ['<main>', '<h1>Personalised gifts, phone cases and 3D car frames from SNERA</h1>', `<p>${esc(seo.HOME.description)}</p>`];
  parts.push('<h2>STL files for 3D printing</h2><p>Send a photo, sketch or product link for a <a href="/stl-files">custom STL file for 3D printing</a>. <a href="/stl-files#scale">Calculate STL scale</a>.</p><p><a href="'+esc(chalisa.path)+'">Hanuman Chalisa mini book STL &amp; 3MF download · ₹'+chalisa.price+'</a> · <a href="/stl-files#sample">Download a free fit-test STL</a></p>');
  const topic = (slug, label) => topics.some(t => t.slug === slug) ? `<a href="/collection/${slug}">${label}</a>` : label;
  parts.push('<p>Explore <a href="/stl-files/daily-use">everyday 3D designs</a> and ask about a printed item or a file for your own printer.</p>');
  if (spotlight.some(p => p.slug === '3d-printed-hanuman-chalisa-mini-book-keychain')) parts.push('<p>Want the finished item? See the <a href="/product/3d-printed-hanuman-chalisa-mini-book-keychain">3D-printed Hanuman Chalisa book keychain</a>.</p>');
  parts.push('<h2>Find the right design</h2><p>Shopping for a driver? Compare ' +
    topic('browse-bmw-car-frames', 'BMW 3D car frames') + ' and ' + topic('browse-fortuner-car-frames', 'Fortuner frames') +
    ' by model, colour and display format.</p><p>For ' + topic('browse-iphone-converter-kits', 'iPhone converter cases and kits') +
    ', match the model name in Settings. A converter changes the look of your phone while the camera and internal hardware stay the same.</p>');
  const phonePicks = spotlight.filter(p => ['multi-color-silicone-suction-pads','pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover','xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max'].includes(p.slug));
  if (phonePicks.length) parts.push('<p>Compare phone accessories: ' + phonePicks.map(p => '<a href="' + esc(seo.productPath(p.slug)) + '">' + esc(p.name) + '</a>').join(' · ') + '. Check your model or surface before ordering.</p>');
  parts.push('<p>For a personal gift, explore <a href="/custom/personalised-gifts-for-men">gifts for him</a>, <a href="/custom/personalised-gifts-for-women">gifts for her</a> or <a href="/custom/customised-clothing-online-india">custom clothing</a>. </p><p>Browse <a href="/collection/gifts">personalised gifts</a> by occasion. Compare <a href="/custom/birthday-gift-ideas-personalised">birthday gifts</a> and <a href="/custom/anniversary-gift-ideas-personalised">anniversary gifts</a>, or see <a href="/blog/personalised-gift-ideas-for-women">how to choose a gift for her</a>.</p>');
  parts.push('<p><a href="/shop">Browse all products</a> · <a href="/custom">Custom printing</a> · <a href="/about">About SNERA</a></p>');
  parts.push(invitationLinks, '<p><a href="/invitations/engagement-invitations.html">Engagement</a> · <a href="/invitations/baby-shower-invitations.html">Baby shower</a> · <a href="/invitations/hindi-invitation-maker.html">हिंदी निमंत्रण</a></p>', nfcLink, packLinks, collectionLinks('Shop by category', collections), collectionLinks('Shop by interest', topics));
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
  ['How long does delivery take?', 'Allow 24–48 hours for printing and dispatch after approval, then 5–7 business days for standard delivery in India. Confirm the timing for your PIN code before ordering for an event.'],
  ['Can I see a preview before you print?', 'Yes. We share a digital preview on WhatsApp and print only after you approve it.'],
];
const HUB = {
  path: '/custom',
  title: 'Custom Printing Online in India | T-Shirts & Gifts | SNERA',
  description: 'Print a single T-shirt or plan a group order. Compare custom clothing, photo gifts and name keychains, then request a design preview on WhatsApp.',
  h1: 'Custom printing and personalised gifts in India',
  intro: 'Choose a gift by recipient or occasion, or start with the item you want to print. For a quote, send your design, quantity, delivery PIN code and the date you need it.',
};
const withBrand = (t) => (t.includes('SNERA') ? t : `${t} — SNERA`);
const steps = [
  'Share your idea, text or artwork',
  'Approve the digital preview on WhatsApp',
  'We print your design and dispatch in 24–48 hours',
  'Allow 5–7 business days in India after dispatch',
];

// Only the storefront build renders /custom, so backend-only installs do not need frontend files.
function customPageActions(page, allowed) {
  const { customActions, giftIdeas } = require('../../frontend/src/data/customActions');
  const { message, serviceType, links } = customActions(page);
  const chat = `<a href="https://wa.me/919407104122?text=${esc(encodeURIComponent(message))}" target="_blank" rel="noopener noreferrer">Start your design on WhatsApp</a>`;
  const browse = links.map(([path, label]) => `<a href="${esc(path)}">${esc(label)}</a>`);
  const picks = giftIdeas(page, allowed);
  const guide = picks.length ? '<h2>Gift ideas to compare</h2><ul>' + picks.map(([slug, label, tip]) =>
    `<li><a href="/product/${esc(slug)}">${esc(label)}</a> — ${esc(tip)}</li>`).join('') + '</ul>' : '';
  return { serviceType, html: `<p>${[chat, ...browse].join(' · ')}</p>` + guide, picks };
}

function buildLandingPage(page, allPages, allowed) {
  const actions = customPageActions(page, allowed);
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
        serviceType: actions.serviceType,
        provider: { '@id': seo.ORG_ID }, areaServed: { '@type': 'Country', name: 'India' }, url,
      },
    ],
  });
  const related = (page.related || []).map((r) => allPages.find((x) => x.slug === r)).filter(Boolean);
  const body = wrap(
    `${breadcrumbNav(crumbs)}<main><h1>${esc(page.h1)}</h1><p>${esc(page.intro)}</p>${actions.html}` +
    `<h2>What you get</h2><ul>${page.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` +
    `<h2>How it works</h2><ol>${steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` +
    `<h2>Frequently asked questions</h2>${faqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}` +
    `<h2>Related</h2><ul>${related.map((r) => `<li><a href="/custom/${esc(r.slug)}">${esc(r.h1)}</a></li>`).join('')}<li><a href="/custom">All custom printing</a></li><li><a href="/shop">Shop</a></li></ul></main>`,
  );
  const lastmod = Date.parse(page.editorialRevision) > Date.parse(discoveryRevision) ? page.editorialRevision : discoveryRevision;
  return { path: p, directoryName: page.h1, indexable: true, lastmod, head, body, giftSlugs: actions.picks.map(([slug]) => slug) };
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
  return { path: '/custom', indexable: true, lastmod: buyerRevision, head, body: wrap(`${breadcrumbNav(crumbs)}<main><h1>${esc(HUB.h1)}</h1><p>${esc(HUB.intro)}</p>${customPageActions().html}${sections}</main>`) };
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
  const originalTitle = seo.clean(s.metaTitle) || seo.clean(blog.title);
  const title = originalTitle === "SNERA: Premium Oversized T-Shirts That Tell Your Story" ? "Oversized T-Shirts That Tell Your Story | SNERA" : /\bSNERA\b/i.test(originalTitle) ? originalTitle : `${originalTitle} | SNERA`;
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
const nfcQuote = 'https://wa.me/919826992021?text=' + encodeURIComponent('Hi SNERA Tech Team! I would like a quote for a personalised NFC product. (Sent from snera.in/personalised-nfc)');
const multiQuote = nfcTechUrl('Hi SNERA Tech Team! I would like a quote for the Multi-Link Social NFC Card with QR. '+seo.absUrl(multiLink.path));
function studioQuote(pg) {
  if (pg.path === multiLink.path) return multiQuote;
  if (pg.path === nfc.path) return nfcQuote;
  if (pg.path === '/build-your-nfc-pack') return nfcTechUrl('Hi SNERA Tech Team! Please help me customise an NFC keychain pack. https://snera.in/build-your-nfc-pack');
  if (isStudioProduct(pg)) return nfcTechUrl('Hi SNERA Tech Team! Please share a quote and turnaround for '+pg.name+'. '+seo.absUrl(pg.path));
  return null;
}
const staticCrumbs = pg => [
  { name:'Home', url:'/' },
  ...(isStudioProduct(pg) ? [{ name:'Personalised NFC', url:nfc.path }] : []),
  ...(pg.path.startsWith(stl.path+'/') ? [{ name:stl.h1, url:stl.path }] : []),
  { name:pg.h1, url:pg.path }
];
function renderStudioProduct(item) {
  const roles = nfcProfessions.filter(r=>r.product===item.id);
  const size = item.id==='review' ? 800 : 512;
  return {
    ...item,
    details: '<img width="'+size+'" height="'+size+'" src="'+esc(item.image)+'" alt="'+esc(item.alt)+'"/>'+
      '<p>Design example</p><p>'+esc(item.intro)+'</p>'+
      '<p><a href="'+esc(studioQuote(item))+'">Get a quote on WhatsApp</a> · +91 98269 92021</p>'+
      '<h2 id="nfc-live">What will your customers see?</h2><p>'+esc(item.demoIntro)+' Interactive previews require JavaScript.</p><ul>'+
      roles.map(r=>'<li id="nfc-for-'+esc(r.id)+'"><strong>'+esc(r.role)+'</strong> · '+esc(r.goal)+'</li>').join('')+'</ul>'+
      '<h2>'+esc(item.guide)+'</h2>'+
      item.examples.map(([name,details,role])=>'<h3>'+esc(name)+'</h3><p>'+esc(details)+' <a href="#nfc-for-'+esc(role)+'">Try this example</a></p>').join('')+
      '<h2 id="nfc-design">Make it yours.</h2><p>Share the print text, quantity, preferred finish, public link and delivery PIN code with the SNERA tech team. Attach your artwork in WhatsApp. Confirm the design, price and turnaround before ordering.</p>'+
      '<h2>Before you order</h2>'+item.questions.map(([q,a])=>'<h3>'+esc(q)+'</h3><p>'+esc(a)+'</p>').join('')+
      '<h2>Compare other NFC products</h2><p>'+nfcAlternatives(item.path)+' · <a href="'+nfc.path+'">Explore the NFC studio</a></p>'
  };
}
function renderStlAnswers(page) {
  return page.questions.map(([q,a]) => {
    const id = esc(page.answerIds[q]);
    const hi = /[\u0900-\u097f]/.test(q);
    return '<div id="'+id+'"'+(hi?' lang="hi"':'')+'><h3>'+esc(q)+'</h3><p>'+esc(a)+'</p>'+
      '<a href="#'+id+'">'+(hi?'इस जवाब का लिंक':'Link to this answer')+'</a></div>';
  }).join('');
}

function stlFaqSchema(page) {
  const url = seo.absUrl(page.path);
  return {'@context':'https://schema.org','@type':'FAQPage',mainEntity:page.questions.map(([name,text])=>({
    '@type':'Question',name,url:url+'#'+page.answerIds[name],acceptedAnswer:{'@type':'Answer',text}
  }))};
}

function renderChalisaDetails(kit) {
  const gallery = kit.gallery.map(({src,alt},i) =>
    '<img '+(i ? 'loading="lazy" ' : 'fetchpriority="high" ')+'width="1280" height="720" style="max-width:100%;height:auto" src="'+esc(src)+'" alt="'+esc(alt)+'"/>').join('');
  const stars = '<span aria-hidden="true" style="color:#925900">'+'★'.repeat(kit.customerPrint.stars)+'</span>';
  return '<p><strong>₹'+kit.price+' · Digital ZIP only · No shipping</strong></p>'+
    '<p><a href="#customer-print" aria-label="Watch the buyer’s print. This buyer rated the STL kit '+kit.customerPrint.stars+' out of 5.">'+stars+' Watch the buyer’s print</a></p>'+
    '<div id="kit-previews">'+gallery+'</div>'+
    '<p>'+esc(kit.intro)+'</p><p id="buy">'+esc(kit.notice)+'</p>'+
    '<p>Agree to the licence at checkout. Pay through Razorpay and download here after confirmation. Save your reference and keep this tab open.</p>'+
    '<p><a href="https://wa.me/919407104122?text='+encodeURIComponent(kit.message)+'">Ask on WhatsApp</a> · '+
    '<a href="/product/'+esc(printDemos.slug)+'">Buy the printed keychain</a></p>'+
    '<h2 id="digital-delivery">Digital delivery and returns</h2><p>'+esc(kit.delivery)+'</p>'+
    '<p>'+esc(kit.returns)+' '+esc(kit.support)+'</p><p><a href="/refund-policy#digital-kit">Refund policy</a></p>'+
    '<h2 id="contents">Inside the download</h2>'+kit.contents.map(([name,text])=>'<h3>'+esc(name)+'</h3><p>'+esc(text)+'</p>').join('')+
    '<h2>Choose one nozzle edition</h2><table><thead><tr><th>Nozzle</th><th>Detail</th><th>Trial layer height</th></tr></thead><tbody>'+
    kit.editions.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table><h3>Test the slide before the full print</h3><p>'+esc(kit.test)+'</p>'+
    '<section id="customer-print" aria-labelledby="customer-print-title"><h2 id="customer-print-title">'+esc(kit.customerPrint.heading)+'</h2>'+
    '<p>'+stars+' <strong>Buyer’s rating for the STL kit · '+kit.customerPrint.stars+'/5</strong></p>'+
    '<p>'+esc(kit.customerPrint.note)+'</p><p><a href="#kit-previews">See the ZIP previews</a></p>'+
    printVideo(printDemos.book)+'<p><a href="#buy">Back to the ₹'+kit.price+' kit</a></p></section>'+
    '<h2>Printing, licence and download help</h2>'+
    renderStlAnswers(kit)+
    '<p><a href="mailto:contact@snera.in">Email SNERA</a> · <a href="/stl-files#sample">Try the free 5 mm ring STL</a></p>';
}

function renderGravityDetails(kit) {
  return '<p>₹'+kit.price+' · Digital ZIP · Personal licence</p>'+
    '<img src="'+esc(kit.gallery[0].src)+'" width="420" height="420" alt="'+esc(kit.gallery[0].alt)+'">'+
    '<p>'+esc(kit.intro)+'</p><p>'+esc(kit.notice)+'</p>'+
    '<p>Six bearings, two steel pins, screws, nuts and epoxy are required. Hardware is sold separately.</p>'+
    '<p><a href="'+esc(kit.physicalPath)+'">Pre-order the assembled desk stand · ₹1,199</a></p>'+
    '<video controls preload="none" poster="/gravity-v2/phone.webp" src="/gravity-v2/preview.mp4" aria-label="V2 phone holder movement simulation"></video>'+
    kit.contents.map(([name,detail])=>'<h2>'+esc(name)+'</h2><p>'+esc(detail)+'</p>').join('')+
    '<p>'+esc(kit.delivery)+'</p><p>'+esc(kit.returns)+'</p><p>'+esc(kit.support)+'</p>'+
    '<h2>Phone stand file questions</h2>'+renderStlAnswers(kit)+'<a href="/stl-files">Explore all STL files</a>';
}
const printerExample = '<section><h2>Inside SNERA · 3D printing</h2>'+printVideo(printDemos.printer)+'<p>This studio example shows a separate print.</p></section>';
const cubeDemo = '<img src="'+esc(cube.gallery[1].src)+'" alt="'+esc(cube.gallery[1].alt)+'" width="540" height="384" style="max-width:100%;height:auto" loading="lazy">';
const cubeLink = '<a href="'+esc(cube.path)+'">Hanuman Chalisa photo cube V3 STL and 3MF · ₹'+cube.price+'</a>';
const physicalCube = '<a href="'+esc(cube.physicalPath)+'">Pre-order the printed photo cube · ₹'+cube.physicalPrice+'</a>';
function renderCubeDetails(kit) {
  return '<p>₹'+kit.price+' · Personal licence · Digital ZIP</p>'+cubeDemo+'<p>'+esc(kit.intro)+'</p><p>'+esc(kit.notice)+'</p>'+
    '<p>'+physicalCube+'</p><h2 id="contents">Inside the 0.4 mm print kit</h2>'+
    kit.contents.map(([title,detail])=>'<h3>'+esc(title)+'</h3><p>'+esc(detail)+'</p>').join('')+
    printerExample+'<h2>Photo cube questions</h2>'+renderStlAnswers(kit)+
    '<p>'+esc(kit.delivery)+' '+esc(kit.returns)+' '+esc(kit.support)+'</p><a href="/stl-files">Browse STL files</a>';
}
function kitSchemas(kit) {
  const url = seo.absUrl(kit.path);
  return [
    {'@context':'https://schema.org','@type':'Product','@id':url+'#product',url,name:kit.h1,...(kit.sku && {sku:kit.sku}),
      image:kit.gallery.map(item=>seo.absUrl(item.src)),description:kit.description,category:'Digital 3D printing files',
      brand:{'@type':'Brand',name:seo.BRAND},offers:{'@type':'Offer',url,price:kit.price,priceCurrency:'INR',...kit.offerTerms,
        seller:{'@type':'Organization',name:seo.BRAND,'@id':seo.ORG_ID}}},
    stlFaqSchema(kit), videoSchema(printDemos.printer),
    ...(kit.path===chalisa.path ? [videoSchema(printDemos.book)] : [])
  ];
}

const STATIC_PAGES = [
  {...cube, image:cube.gallery[0].src, details:renderCubeDetails(cube)},
  {...gravity, image:gravity.gallery[0].src, details:renderGravityDetails(gravity)+printerExample},
  {...chalisa, image:chalisa.gallery[0].src, details:renderChalisaDetails(chalisa)+printerExample},
  ...studioPages.filter(p=>p.examples).map(renderStudioProduct),
  {
    ...multiLink, h1:multiLink.name,
    details:'<img width="1024" height="1024" src="'+esc(multiLink.image)+'" alt="'+esc(multiLink.alt)+'"/>'+
      '<p>Design example · Sample QR</p><p>'+esc(multiLink.intro)+'</p>'+
      '<p><a href="'+esc(multiQuote)+'">Get a quote on WhatsApp</a> · +91 98269 92021</p>'+
      '<h2>What customers see</h2><p>Choose your buttons in the interactive demo with JavaScript enabled.</p>'+
      multiLink.actions.map(([label,title,text])=>'<h3>'+esc(label)+' · '+esc(title)+'</h3><p>'+esc(text)+'</p>').join('')+
      '<h2>Before you order</h2>'+multiLink.questions.map(([q,a])=>'<h3>'+esc(q)+'</h3><p>'+esc(a)+'</p>').join('')+
      '<p>'+nfcAlternatives(multiLink.path)+' · <a href="'+nfc.path+'">Explore the NFC studio</a></p>'
  },
  {...nfc, details: '<img src="'+esc(nfc.image)+'" width="1200" height="800" alt="SNERA NFC product design concepts"/><p>'+esc(nfc.intro)+'</p><p><a href="'+nfcQuote+'">Ask the SNERA tech team for a quote</a> · +91 98269 92021</p><p><a href="'+multiLink.path+'">Try the Multi-Link Social NFC Card demo</a></p><h2 id="nfc-live">Live NFC demo by profession</h2><p>Choose your profession and preview a sample tap on a phone. Interactive previews require JavaScript. One NFC link opens one destination. For multiple buttons, ask about a linked page.</p><ul>'+nfcProfessions.map(r=>'<li id="nfc-for-'+esc(r.id)+'"><strong>'+esc(r.role)+'</strong> · '+esc(r.goal)+'</li>').join('')+'</ul><h2>Explore personalised NFC products</h2>'+nfc.products.map(p=>'<h3>'+(p.path ? '<a href="'+esc(p.path)+'">'+esc(p.name)+'</a>' : esc(p.name))+'</h3><img src="'+esc(p.image)+'" width="512" height="512" alt="'+esc(p.alt)+'" loading="lazy"/><p>'+esc(p.description)+'</p>').join('')+'<p>Product images are realistic design examples, not stock photographs. Sample QR codes are illustrative. Choose a product, quantity, name, colour and tap destination. Confirm materials, availability, compatibility, price and turnaround with the tech team. Attach artwork in WhatsApp and press Send to enquire.</p><h2>Questions about personalised NFC</h2>'+nfc.questions.map(([q,a])=>'<h3>'+esc(q)+'</h3><p>'+esc(a)+'</p>').join('')+'<p><a href="'+nfcQuote+'">Get an NFC quote on WhatsApp</a> · <a href="/collection/browse-nfc-keychains">Compare NFC keychain designs</a> · <a href="/build-your-nfc-pack">Build an NFC keychain pack</a></p>'},
  ...packs.map(p => ({...p,details:
    '<img width="480" height="480" alt="'+esc(p.h1)+'" src="'+p.image+'"/>'+
    '<p>Pick 1, 3, 5, 10 or 20. Choose your own designs or request a surprise mix. Add your pack to the cart and check out with SNERA.</p><p>'+Object.entries(p.prices).map(([n,price])=>n+' for ₹'+price).join(' · ')+'</p>'+
    '<p>Standard shipping in India costs '+seo.inr(seo.POLICY.standardShippingFee)+' and is free on orders of '+seo.inr(seo.POLICY.freeShippingThreshold)+' or more. Customised packs are excluded from standard returns; see our <a href="/refund-policy">refund policy</a> for damaged or incorrect items.</p>'+
    '<h2>Design previews</h2><p>'+p.designs.map(esc).join(', ')+'</p>'+
    p.faq.map(([q,a])=>'<h2>'+esc(q)+'</h2><p>'+esc(a)+'</p>').join('')+
    '<p><a href="https://wa.me/'+(p.path === '/build-your-nfc-pack' ? '919826992021' : '919407104122')+'">Ask about this pack</a> · <a href="/collection/gifts?section=keychains">Shop keychains</a></p>'} )),
  ...stlPages.map(entry => ({ ...entry, ...(entry===stl && {image:stl.projects[0].src}),
    details: (entry===stl ? '<p><strong>'+esc(stl.tagline)+'</strong></p>' : '') + '<p>'+esc(entry.intro)+'</p><a href="https://wa.me/919407104122?text='+encodeURIComponent(entry.message)+'">Get an STL quote on WhatsApp</a>' +
    '<p>Request a free quote. No name, email, form, payment or account is needed to enquire on WhatsApp. We confirm the file price, format and estimated delivery before you decide. Attach photos in WhatsApp and press Send. Prefer an email reply? <a href="mailto:contact@snera.in">Email SNERA</a>.</p>' +
    (entry===stl ? '<h2 id="quote">What would you like to make?</h2><ol>' +
      stl.steps.map(([name,tip])=>'<li><strong>'+esc(name)+'</strong> '+esc(tip)+'</li>').join('') +
      '</ol><nav aria-label="STL design examples">' +
      stl.projects.map(project=>'<a href="'+esc(project.path)+'">'+esc(project.name)+' · '+esc(project.idea)+'</a>').join(' · ') +
      '</nav><h2 id="catalogue">STL files and 3D printing ideas</h2>' +
      '<p><a href="/stl-files/daily-use">Browse 45 everyday 3D printing ideas</a>. These are design concepts available by enquiry.</p>' +
      '<h3 id="hanuman-photo-cube">'+cubeLink+'</h3>'+cubeDemo+'<p>'+esc(cube.intro)+' '+esc(cube.notice)+'</p><p>'+physicalCube+'</p>' +
      '<h3 id="gravity"><a href="'+esc(gravity.path)+'">Gravity phone holder V2 STL and 3MF · ₹'+gravity.price+'</a></h3><p>Desk and wall layouts for a 0.4 mm nozzle. This digital prototype requires hardware and assembly. <a href="'+esc(gravity.physicalPath)+'">Pre-order the assembled desk stand</a>.</p><h3 id="pocket-5"><a href="/stl-files/pocket-5-cable-winder">Pocket 5 cable winder and SIM card organiser STL</a></h3><p>Download the ₹300 personal-use ZIP after verified payment in India. Six PETG parts snap together without screws. The 1 m USB-C reel keeps both plugs accessible with the lid shut. View the CAD animation and check cable fit before printing.</p><h3 id="sample">Free 5 mm fit-test ring</h3><p>Free 20 mm fit-test ring · 5 mm nominal opening · 3 mm thick. Check the printed hole against your own hardware before ordering a custom file. Dimensions are in millimetres; this mesh is digitally checked, not physically print-tested.</p><p><a href="/downloads/snera-5mm-fit-test.stl" download>Download free STL</a> · ₹0 · No sign-in · Free to print and modify. Not a load-bearing part.</p><p><a href="/downloads/snera-5mm-fit-test-license.txt">Free sample licence</a></p><h3 id="chalisa">Hanuman Chalisa mini book STL · ₹250</h3><p>The digital ZIP includes 0.4 mm and 0.2 mm nozzle editions. Each comes with 13 STL files, four 3MF layouts and an assembly guide. Two digital demos show how the cover and five sliding plates move. Six printable Hindi inserts are included. Supply your own paper and adhesive.</p><p><a href="'+esc(chalisa.path)+'">File list, print settings and licence</a></p><p>Test the included rail first. Check the fit on your printer before printing the whole book. <a href="#print-videos">Watch the customer’s print</a>.</p><p>Files only. For a finished item, <a href="/product/3d-printed-hanuman-chalisa-mini-book-keychain">see the printed keychain</a>.</p><p><a href="https://wa.me/919407104122?text='+encodeURIComponent('Hi SNERA! I am interested in the Hanuman Chalisa mini book digital STL file. Please confirm the available nozzle versions, price and licence.')+'">Enquire about the Hanuman Chalisa STL</a></p>' : '') +
    (entry.path==='/stl-files/keychains' ? '<h2 id="hanuman-photo-cube">'+cubeLink+'</h2>'+cubeDemo+printerExample+'<p>' +physicalCube+'</p><p><a href="'+esc(chalisa.path)+'">Hanuman Chalisa mini book STL and 3MF files · ₹250</a></p>' : '') +
    (entry===stl ? '<section id="print-videos" aria-label="Mini book and 3D printer videos">'+printVideo(printDemos.book)+printVideo(printDemos.printer)+
      '<p>The first video shows a customer’s finished mini book. The second shows a separate print in progress. The ₹250 ZIP contains digital files only. Check the digital previews for the supplied design.</p></section>' : '') +
    '<nav aria-label="STL design guides">' + stlPages.filter(g=>g!==entry).map(g=>
      '<a href="'+esc(g.path)+'">'+esc(g.label||'All STL requests')+'</a>').join(' · ') + '</nav>' +
    (entry===stl ? '<h2 id="scale">STL scale calculator</h2><p>Divide the desired length by the current length and multiply by 100. For example, going from 40 mm to 60 mm takes 150% scale. Uniform scaling also changes holes and wall thickness. If a screw or connector needs to fit, tell us which dimensions must stay fixed.</p>' :
      '<p><a href="/stl-files#scale">Calculate the scale for a 3D print</a></p>') +
    '<h2>'+esc(entry.heading)+'</h2><p>'+esc(entry.guide)+'</p>' + entry.examples.map(([name,tip,draft]) =>
      '<h3>'+esc(name)+'</h3><p>'+esc(tip)+'</p><a href="https://wa.me/919407104122?text='+encodeURIComponent(entry.message+'\n'+draft)+'">Request on WhatsApp</a>').join('') +
    (entry===stl ? '<h2>STL design for print businesses</h2><p>3D printing shops, makers and resellers: ask for a quote for repeated designs, commercial print permissions or quantity-based modelling work.</p><p><a href="https://wa.me/919407104122?text='+encodeURIComponent('Hi SNERA! I run a 3D printing or design business. Please discuss STL modelling, commercial print permissions and repeat orders.')+'">Discuss business orders on WhatsApp</a></p>' : '') +
    '<h2>Before you request a file</h2>' + renderStlAnswers(entry) +
    '<p><a href="/collection/gifts">Gifts and keychains</a></p>' })),
  {
    path: '/about', h1: 'About SNERA', title: 'About SNERA | Personalised Gifts, Phone Cases & Apparel',
    description: 'SNERA is an Indian online store for phone cases, 3D car frames, graphic T-shirts and personalised gifts. Order at snera.in for delivery across India.',
    details: '<h2>What can you personalise?</h2><p>Some designs let you add a name, a photograph or your own artwork. Check the product options or explore <a href="/custom">custom printing</a>.</p>' +
      '<h2>Delivery and help with an order</h2><p>Prices are listed in Indian rupees. Email <a href="mailto:contact@snera.in">contact@snera.in</a> with the product link or your order number.</p>' +
      '<p>Follow SNERA on Instagram <a href="https://www.instagram.com/snera.store/">@snera.store</a>.</p>',
  },
  { path: '/size-guide', h1: 'SNERA Size Guide', title: 'SNERA Size Guide | Clothing Size Chart — Men & Women', description: 'Official SNERA size chart. Find your correct size for SNERA tops, bottoms, and outerwear. Chest, waist, hip measurements in inches and centimetres.' },
  { path: '/care-guide', h1: 'SNERA Care Guide', title: 'SNERA Care Guide | How to Wash & Care for SNERA Clothes', description: 'Official SNERA care guide. How to wash, dry, iron and store SNERA garments by fabric type. Keep your SNERA clothes looking new.' },
  { path: '/contact', h1: 'Contact Us', title: 'Contact SNERA for Orders & Product Support', description: "Get in touch with SNERA's team. We respond within 24–48 hours, Monday–Saturday.", details: '<p>Email <a href="mailto:contact@snera.in">contact@snera.in</a>.</p>' +
      '<p>WhatsApp <a href="https://wa.me/919407104122">+91 94071 04122</a>.</p>' },
  { path: '/shipping-policy', h1: 'Shipping Policy', title: 'Shipping Policy & Delivery Times in India | SNERA', description: 'SNERA offers standard and express delivery across India. Free standard shipping from ₹999.' },
  { path: '/refund-policy', h1: 'Refund & Return Policy', title: 'Refund & Return Policy | SNERA', description: 'See the 7-day return conditions for eligible physical items and how to get help with a Hanuman Chalisa digital download or a duplicate payment.' },
  { path: '/privacy-policy', h1: 'Privacy Policy', title: 'Privacy Policy & Data Choices | SNERA', description: "Read SNERA's Privacy Policy — how we collect, use, and protect your personal information." },
  { path: '/terms', h1: 'Terms & Conditions', title: 'Website Terms & Conditions | SNERA', description: "Read SNERA's Terms & Conditions governing your use of our website and purchase of products." },
  { path: '/blog', h1: 'Fashion, Gifts & Style Blog', title: 'Fashion & Style Blog | SNERA', description: 'Discover fashion tips, care guides, style inspiration and behind-the-scenes stories from SNERA.' },
];

// Extracted from the corresponding public pages. Exclude browser-specific settings.
const storeInformation = {
  "/about": "<h2>How to shop with SNERA</h2><p>Start with the item you want to use. If you are replacing a phone cover, look up the full model name and compare the camera layout with the selected option. Some designs appear on several handsets. The pictured phone is an example, so use the option list to check whether your device is available.</p><p>For wall art, compare the vehicle in the photograph with the model you have in mind. A flat print, a mounted miniature and a set of panels take up different amounts of space. Measure the whole arrangement, including any gaps. Ask us about a specific finish or fitting before ordering if it matters to your display.</p><h2>Personal projects and celebrations</h2><p>For custom clothing, bring the original artwork or tell us the idea, the number of pieces and the sizes you need. If you are ordering for a group, send a separate spelling list for names. For a keychain that opens a page with a tap, check the public link from another phone first.</p><p>Our digital invitations work differently from a parcel. You can choose a design, review the names and event details in the preview and download the finished video after payment verification and rendering. For a guest list that needs replies and directions, explore our wedding websites. Send us the relevant product or design link if you need help choosing.</p>",
  "/contact": "<h2>What to include in your message</h2><h3>Questions before ordering</h3><p>Choose Product Question and paste the link to the item you are considering. Include the colour, size or design you selected. For a phone case, send the model name from Settings. Leave out the serial number and device identifiers. For a frame, give us the available wall or shelf measurements and tell us whether you are comparing a print with a mounted model.</p><h3>Orders and deliveries</h3><p>For an existing purchase, choose Order Inquiry and include the order number and the item that needs attention. If the question concerns a shipment, choose Shipping Query and tell us the latest tracking update and the date it appeared. For a parcel containing several items, list which ones arrived and which ones you are asking about. Avoid posting your address in a public comment.</p><h3>Returns and product concerns</h3><p>Choose Return or Refund and describe what you received, the date of delivery and how the item differs from your order. Keep the packaging and photographs available. If a picture would help, ask us how to share it privately. Check the refund policy for eligibility and exclusions before sending an item back.</p><h3>Digital orders and custom projects</h3><p>For an invitation, include the template name and the step where you need help, such as preview, payment or download. For a custom project, send the quantity, the date you need it and a short description of the artwork. Keep private guest information out of the initial message. Never include passwords, verification codes or full payment card numbers.</p><p>If you use the email draft option, check the recipient and press send in your email app. Opening a draft alone does not deliver the message.</p>",
  "/terms": "<h2>1. Use of the Website</h2> <p>You may use our website for lawful purposes only. You agree not to use this website:</p> <ul> <li>In any way that violates applicable local, national, or international laws or regulations</li> <li>To transmit any unsolicited or unauthorized advertising or promotional material</li> <li>To knowingly transmit any data or material that contains viruses or malicious code</li> <li>To scrape, crawl, or extract data from this website without our express written consent</li> </ul> <h2>2. Products and Pricing</h2> <p>We reserve the right to modify or discontinue any product at any time without notice. Prices for products are subject to change without notice. We shall not be liable to you or any third party for any modification, price change, or discontinuance of products.</p> <p>We have made every effort to display the colors and images of our products accurately. However, we cannot guarantee that your device's display of colors will be accurate.</p> <h2>3. Orders and Payments</h2> <p>By placing an order, you represent that you are authorized to use the payment method provided. All payments are processed securely through Razorpay. We reserve the right to refuse or cancel any order for reasons including product unavailability, errors in product or pricing information, or suspected fraud.</p> <p>Order confirmation does not constitute acceptance of your order. We reserve the right to accept or decline your order at any time after receipt.</p> <h2>4. Intellectual Property</h2> <p>All content on this website, including but not limited to text, images, graphics, logos, and software, is the property of SNERA and is protected by applicable intellectual property laws. You may not reproduce, distribute, or create derivative works without our express written permission.</p> <h2>5. Limitation of Liability</h2> <p>To the fullest extent permitted by law, SNERA shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising out of or related to your use of the website or purchase of products. Our total liability for any claim shall not exceed the amount paid by you for the product(s) in question.</p> <h2>6. Governing Law</h2> <p>These Terms and Conditions are governed by and construed in accordance with the laws of India. Any disputes arising out of or related to these Terms shall be subject to the exclusive jurisdiction of the courts located in India.</p> <h2>7. Changes to Terms</h2> <p>We reserve the right to update or modify these Terms and Conditions at any time. Changes will be effective immediately upon posting to the website. Your continued use of the website after any changes constitutes your acceptance of the new Terms.</p> <h2>8. Contact Us</h2> <p>If you have any questions about these Terms and Conditions, please contact us:</p> <p><strong>Email:</strong> contact@snera.in</p> <p><strong>Website:</strong> snera.in</p> ",
  "/privacy-policy": "<h2>1. Information We Collect</h2> <p>If you choose to review the digital kit, we verify the purchase and save your public name, rating, feedback and permission to publish. Only approved reviews appear on the product page. Your order reference and payment information stay private.</p><p>For digital kit orders, a private recovery code in your browser tab lets you recheck payment and download your files for seven days. We keep the order reference, licence, payment status and gateway identifiers to verify purchases and provide support. Our private admin inbox keeps website enquiries, including the message, supplied contact details, page and submission time, for 30 days to help us reply. Opening a WhatsApp link alone does not submit an enquiry. We collect information you provide directly to us when you place an order or contact us. This includes your name, email address, shipping address, phone number, and payment information.</p> <p>We also collect certain information automatically when you use our website, such as your IP address, browser type, pages viewed, and referring URLs.</p> <h2>2. How We Use Your Information</h2> <p>We use the information we collect to:</p> <ul> <li>Process and fulfill your orders</li> <li>Send order confirmations and shipping updates</li> <li>When checkout reminders are enabled, we use a temporary browser token to restart a 30-minute timer when you interact with the store. We may send one email about an unfinished checkout and copy the SNERA team. You can switch this off at checkout.</li> <li>Respond to your comments, questions, and customer service requests</li> <li>Send you marketing communications (with your consent)</li> <li>Monitor and analyze trends, usage, and activities on our website</li> <li>Detect and prevent fraudulent transactions and other illegal activities</li> </ul> <h2>3. Sharing of Information</h2> <p>We do not sell, trade, or rent your personal information to third parties. We may share your information with:</p> <ul> <li><strong>Payment processors:</strong> To handle payment transactions securely (e.g., Razorpay)</li> <li><strong>Shipping partners:</strong> To deliver your orders</li> <li><strong>Email service providers:</strong> To send order confirmations and communications</li> <li><strong>Analytics providers:</strong> To help us understand how customers use our website</li> </ul> <p>These third parties are obligated to keep your information confidential and may only use it for the purposes described above.</p> <h2>4. Payment Security</h2> <p>All payment information is processed through Razorpay, a PCI DSS-compliant payment gateway. We do not store your credit card or debit card details on our servers. Your payment information is encrypted and transmitted securely.</p> <h2>5. Cookies</h2> <p>If you choose “Include Google”, Google Analytics uses cookies for up to 90 days to measure public store page views, product views, cart additions and WhatsApp clicks. Google receives page paths, product IDs and browser and device information. With Google enabled, SNERA counts Google tag load successes and failures by day for up to 90 days. These totals contain no visitor IDs or page addresses. We disable advertising features. Switch to SNERA only or turn analytics off here at any time. You can remove stored cookies in your browser.</p> <p>We use cookies and similar tracking technologies to track activity on our website and hold certain information. Cookies are files with a small amount of data that are sent to your browser from a website and stored on your device.</p> <p>You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent. However, if you do not accept cookies, some portions of our website may not function properly.</p> <h2>6. Data Retention</h2> <p>We retain your personal information for as long as necessary to fulfill the purposes outlined in this Privacy Policy, unless a longer retention period is required or permitted by law. Order records are typically retained for 7 years for legal and tax purposes.</p> <h2>7. Your Rights</h2> <p>You have the right to:</p> <ul> <li>Access the personal information we hold about you</li> <li>Request correction of inaccurate data</li> <li>Request deletion of your personal data</li> <li>Opt out of marketing communications at any time</li> </ul> <p>To exercise any of these rights, please contact us at the details provided below.</p> <h2>8. Changes to This Policy</h2> <p>We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new policy on this page and updating the \"Last updated\" date. We encourage you to review this Privacy Policy periodically.</p> <h2>9. Contact Us</h2> <p>If you have any questions about this Privacy Policy, please contact us:</p> <p><strong>Email:</strong> contact@snera.in</p> <p><strong>Address:</strong> SNERA, India</p> ",
  "/shipping-policy": '<h2 id="digital-kit">STL and 3MF digital kits</h2><p>'+esc(chalisa.delivery)+'</p><a href="'+esc(chalisa.path)+'">Hanuman Chalisa kit · ₹250</a> · <a href="'+esc(gravity.path)+'">Gravity phone holder V2 · ₹'+gravity.price+'</a>' +
    "<h2>1. Processing Time</h2> <p>Physical orders are processed within <strong>1–2 business days</strong> of receiving payment confirmation. Orders placed on weekends or public holidays will be processed on the next business day.</p> <p>You will receive an email with your order confirmation and tracking details once your order has been dispatched.</p> <h2>2. Shipping Methods & Delivery Times</h2> <p>We offer the following shipping options for domestic orders within India:</p> <ul> <li><strong>Standard Shipping:</strong> 5–7 business days — ₹99 (Free on orders of ₹999 or more)</li> <li><strong>Express Shipping:</strong> 2–3 business days — ₹199. Confirm availability with us before ordering.</li> </ul> <p>Delivery times are estimates and may vary depending on your location, courier partner availability, and other unforeseen circumstances such as weather disruptions or public holidays.</p> <h2>3. Shipping Coverage</h2> <p>We currently ship to all pin codes across India. For remote or restricted areas, delivery may take additional time. If we are unable to ship to your location, we will notify you and issue a full refund.</p> <p>At this time, we do not offer international shipping.</p> <h2>4. Tracking Your Order</h2> <p>Once your order is dispatched, you will receive a shipping confirmation email containing your tracking number and a link to track your package. You can also track your order on our website using the Track Order page.</p> <p>Please allow up to 24 hours for tracking information to be updated after dispatch.</p> <h2>5. Free Shipping</h2> <p>We offer free standard shipping on all orders with a cart value of <strong>₹999 or above</strong> within India. We check the merchandise subtotal before applying a coupon. You can review your shipping charge and final total at checkout.</p> <h2>6. Failed Deliveries</h2> <p>If a delivery attempt fails because no one is available to receive the package, the courier will typically attempt redelivery or hold it at a nearby facility. Please ensure your delivery address and contact number are correct when placing your order.</p> <p>If a package is returned to us due to an incorrect address or failure to collect, we will contact you. Re-shipping charges may apply.</p> <h2>7. Damaged in Transit</h2> <p>In the rare event that your order arrives damaged, please contact us within <strong>48 hours</strong> of delivery at <strong>contact@snera.in</strong> with photographs of the damaged packaging and product. We will arrange a replacement or refund promptly.</p> <h2>8. Contact Us</h2> <p>For any shipping-related queries, please contact us:</p> <p><strong>Email:</strong> contact@snera.in</p> <p><strong>Response time:</strong> Within 24–48 hours on business days</p> ",
  "/refund-policy": '<h2 id="digital-kit">STL and 3MF digital kits</h2><p>'+esc(chalisa.returns)+' '+esc(chalisa.support)+'</p><a href="'+esc(chalisa.path)+'">Hanuman Chalisa kit · ₹250</a> · <a href="'+esc(gravity.path)+'">Gravity phone holder V2 · ₹'+gravity.price+'</a>' +
    "<h2>1. Eligibility for physical returns</h2> <p>To be eligible for a return, your item must be:</p> <ul> <li>Unused and in the same condition as received</li> <li>In its original packaging with all tags intact</li> <li>Returned within 7 days of the delivery date</li> </ul> <p>The following items are <strong>not eligible</strong> for return:</p> <ul> <li>Sale or discounted items</li> <li>Items marked as \"Final Sale\"</li> <li>Customized or personalized products</li> <li>Innerwear or intimate apparel (for hygiene reasons)</li> <li>Items that have been worn, washed, or damaged by the customer</li> </ul> <h2>2. How to Initiate a Return</h2> <p>To initiate a return, please follow these steps:</p> <ol> <li>Email us at <strong>contact@snera.in</strong> with your order number and reason for return</li> <li>Our team will respond within 24–48 hours with return instructions</li> <li>Pack the item securely in its original packaging</li> <li>Ship the item to the address provided by our team</li> <li>Share the tracking details with us via email</li> </ol> <p>Please do not ship items back without prior approval from our team.</p> <h2>3. Refund Process</h2> <p>Once we receive and inspect your return, we will notify you via email about the approval or rejection of your refund.</p> <p>If approved, your refund will be processed within <strong>5–7 business days</strong>. The refund will be credited to your original payment method:</p> <ul> <li><strong>Credit/Debit Card:</strong> 5–7 business days</li> <li><strong>UPI / Net Banking:</strong> 3–5 business days</li> <li><strong>Razorpay Wallet:</strong> 1–2 business days</li> </ul> <h2>4. Exchanges</h2> <p>We offer exchanges for a different size or colour of the same product, subject to availability. To request an exchange, contact us at <strong>contact@snera.in</strong> within 7 days of delivery.</p> <p>If the item you want is not available, we will issue a full refund instead.</p> <h2>5. Damaged or Defective Items</h2> <p>If you receive a damaged, defective, or incorrect item, please contact us within <strong>48 hours</strong> of delivery with photographs of the issue. We will arrange a replacement or full refund at no additional cost to you.</p> <h2>6. Return Shipping Costs</h2> <p>Return shipping costs are borne by the customer, except in cases where the item is damaged, defective, or incorrect. We recommend using a trackable shipping service for returns. We are not responsible for returns lost in transit.</p> <h2>7. Contact Us</h2> <p>If you have any questions about our Refund Policy, please contact us:</p> <p><strong>Email:</strong> contact@snera.in</p> <p><strong>Response time:</strong> Within 24–48 hours on business days</p> ",
  "/size-guide": "<h2>Body size chart for tops (inches)</h2><p>Measure around the fullest part of your chest with tape kept level. This is a body circumference reference, not the width of a finished T-shirt laid flat. Check the sizes offered for your chosen style.</p><table><caption>Body chest reference</caption><thead><tr><th scope=\"col\">Size</th><th scope=\"col\">Chest (inches)</th></tr></thead><tbody><tr><th scope=\"row\">XS</th><td>34–35</td></tr><tr><th scope=\"row\">S</th><td>36–37</td></tr><tr><th scope=\"row\">M</th><td>38–39</td></tr><tr><th scope=\"row\">L</th><td>40–41</td></tr><tr><th scope=\"row\">XL</th><td>42–43</td></tr><tr><th scope=\"row\">XXL</th><td>44–45</td></tr></tbody></table><h2>Body size chart for bottoms (inches)</h2><table><caption>Body waist and hip reference</caption><thead><tr><th scope=\"col\">Size</th><th scope=\"col\">Waist (inches)</th><th scope=\"col\">Hips (inches)</th></tr></thead><tbody><tr><th scope=\"row\">XS</th><td>26–27</td><td>34–35</td></tr><tr><th scope=\"row\">S</th><td>28–29</td><td>36–37</td></tr><tr><th scope=\"row\">M</th><td>30–31</td><td>38–39</td></tr><tr><th scope=\"row\">L</th><td>32–33</td><td>40–41</td></tr><tr><th scope=\"row\">XL</th><td>34–35</td><td>42–43</td></tr><tr><th scope=\"row\">XXL</th><td>36–37</td><td>44–45</td></tr></tbody></table><h2>How do SNERA clothes fit — true to size or small?</h2><p>SNERA garments are cut with a relaxed, minimal silhouette. They fit true to size. If you are between sizes or prefer a looser drape, size up by one.</p><h2>What size should I order from SNERA if I am between sizes?</h2><p>Always size up when in doubt. SNERA's minimal cut means a larger size drapes cleanly without looking oversized. Sizing down risks a fitted look that doesn't match the minimal aesthetic.</p><h2>Does SNERA offer plus sizes?</h2><p>SNERA currently offers sizes XS to XXL. Check individual product pages for exact availability per style.</p><h2>How do I measure my chest for SNERA tops?</h2><p>Wrap a measuring tape around the fullest part of your chest, keeping it level. Match this number to the chest column in the SNERA size chart above.</p><h2>How do I measure my waist for SNERA bottoms?</h2><p>Measure around your natural waist — the narrowest part of your torso, roughly 2–3 cm above your navel. Match this to the waist column in the chart.</p><h2>Can I exchange a SNERA product for a different size?</h2><p>Yes. SNERA accepts size exchanges within 7 days of delivery. The item must be unused, unwashed, and in original packaging. Email contact@snera.in with your order ID to initiate.</p><h2>What is the inseam length of SNERA bottoms?</h2><p>Inseam length varies by style. It is listed in centimetres on each product page under the specifications section.</p><h2>Do SNERA clothes shrink after washing?</h2><p>SNERA garments are pre-washed where required. Follow the care label: cold machine wash or hand wash for cotton styles. Avoid tumble drying to maintain fit and fabric integrity.</p><p>Measure twice using the same units as the chart. Use the body measurements in these charts; ask SNERA for finished garment dimensions if needed. Confirm the selected product and size are eligible for exchange before ordering.</p>",
  "/care-guide": "<h2>How do I wash SNERA clothes?</h2><p>Most SNERA garments should be washed in cold water on a gentle or delicate machine cycle. Turn the garment inside out before washing. For best results, use a mild detergent without bleach.</p><h2>Can I put SNERA clothes in the dryer?</h2><p>Avoid tumble drying SNERA garments. High heat shrinks fabric and breaks down fibre integrity. Lay flat or hang dry in shade.</p><h2>How do I remove wrinkles from SNERA clothes?</h2><p>Use a steam iron or garment steamer on a low setting. Do not iron directly on prints or embroidered details. Place a thin cloth between the iron and the garment.</p><h2>How do I store SNERA clothes?</h2><p>Store folded in a cool, dry place away from direct sunlight. For outerwear, use padded hangers to maintain shoulder shape. Avoid cramped storage that creases fabric permanently.</p><h2>Do SNERA clothes shrink after washing?</h2><p>SNERA garments are pre-washed where applicable to minimise shrinkage. Cold wash and air dry maintain original fit. Hot water or machine drying may cause slight shrinkage.</p><h2>How do I care for SNERA cotton garments?</h2><p>Machine wash cold, gentle cycle. Mild detergent. No bleach. Tumble dry low or air dry flat. Iron on medium heat inside out.</p><h2>How do I care for SNERA linen garments?</h2><p>Hand wash or machine wash cold on delicate. Lay flat to dry — linen loses shape when hung wet. Iron while slightly damp for best results. Linen softens with each wash.</p><h2>Can I dry clean SNERA clothes?</h2><p>Dry cleaning is safe for most SNERA outerwear and structured garments. Check the individual care label before dry cleaning knits or delicate fabrics.</p><p>Read the label on the particular item first. A printed design, trim or lining can require different care from the main fabric. Separate new colours for the first wash and check the surface before applying heat.</p>"
};
function renderStaticBody(pg, extra = '') {
  if (pg.path === chalisa.path || pg.path === gravity.path || pg.path === cube.path) return wrap(breadcrumbNav(staticCrumbs(pg))+'<main><h1>'+esc(pg.h1)+'</h1><p>'+esc(pg.description)+'</p>'+pg.details+'</main>');
  const techQuote = studioQuote(pg);
  return wrap(`${breadcrumbNav(staticCrumbs(pg))}<main><h1>${esc(pg.h1)}</h1>${pg.path===stl.path ? '' : '<p>'+esc(pg.description)+'</p>'}${pg.details || ''}${storeInformation[pg.path] || ''}${extra}` +
    '<p><a href="/shop">Shop</a> · <a href="/custom">Custom printing</a> · <a href="/size-guide">Size guide</a> · <a href="/shipping-policy">Shipping</a> · <a href="/refund-policy">Returns</a> · ' + (techQuote ? '<a href="'+esc(techQuote)+'">Contact the NFC tech team</a>' : '<a href="/contact">Contact</a>') + '</p></main>');
}

// ─── Manifest consumed by frontend/scripts/prerender.js ─────────────────────
// Catalogue creation can precede publication (for example, a draft).
function productDates({ createdAt, updatedAt }) {
  const iso = value => {
    if (!(value instanceof Date) && typeof value !== 'string') return null;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  };
  const created = iso(createdAt);
  const modified = iso(updatedAt);
  return {
    ...(created && { dateCreated: created }),
    ...(modified && (!created || modified >= created) && { dateModified: modified }),
  };
}

// Tokenise and sort each category once. Use the next slug in the same
// category as a tie-breaker so equal scores don't all promote the same items.
function relatedProducts(discoverable) {
  // Weight distinctive model names and numbers above shared catalogue words.
  const terms = p => {
    const name = seo.clean(p.name).toLowerCase();
    const subject = name.replace(/\b(?:design|style|print)\s*#?\d+\b/g, '');
    const tokens = subject.match(/[\p{L}\p{N}]+/gu) || [];
    const words = tokens.filter(w => w.length >= 2 && !/^(the|and|for|with|design|premium|snera|graphic|oversized|tshirts?|shirts?|tees?|print|printed|keychains?|frames?|3d|car|case|cover|phone|iphone|pro|max|series|style)$/.test(w));
    // A model mentioned in a converter title can describe the desired look,
    // not the handset it fits. Keep converter comparisons together.
    if (/phone cases/i.test(p.category || '')) {
      if (/\bconverter\b/.test(name)) words.push('type:converter');
      else {
        const model = name.match(/\biphone\s*(\d{1,2})(?:\s*(pro\s*max|pro|plus|mini|max))?\b/);
        if (model) words.push('model:' + model[1] + (model[2] || '').replace(/\s/g, ''));
      }
    }
    return [...new Set(words)];
  };
  const weight = w => /^(?:model|type):/.test(w) ? 12 : /\d/.test(w) ? 4 : 1;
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
      giftPrice: s.inStock && !s.preOrder ? s.facts.find(f => f.label === 'Price')?.value : undefined,
      sourceSummary: s.description, sourceImage: s.og.image, sourceUpdated: s.editorialRevision,
      answerLinks: s.indexable && s.canonical === s.url
        ? s.faq.map(f => [f.q, f.anchor]) : [],
      path: s.path, directoryName: s.h1, directoryCategory: s.facts.find(f=>f.label==='Category')?.value || 'Other products',
      indexable: s.indexable && s.canonical === s.url,
      lastmod: s.editorialRevision && (!p.updatedAt || Date.parse(s.editorialRevision) > Date.parse(p.updatedAt)) ? s.editorialRevision : p.updatedAt, images: s.images.slice(0,10).map(i=>i.url),
      head: renderHead({
        title: s.title, description: s.description, canonical: s.canonical, robots: s.robots, keywords: s.keywords,
        og: s.og,
        extraMeta: [
          s.images[0] ? `<link rel="preload" as="image" href="${esc(s.images[0].url)}" fetchpriority="high" />` : '',
          `<meta property="product:price:amount" content="${esc(s.price)}" />`,
          `<meta property="product:brand" content="SNERA" />`,
          `<meta property="product:availability" content="${s.inStock ? (s.preOrder ? 'preorder' : 'in stock') : 'out of stock'}" />`,
          `<meta property="product:price:currency" content="${seo.CURRENCY}" />`,
        ],
        jsonLd: [s.jsonLd.product, { ...s.jsonLd.breadcrumb, '@id': s.url + '#breadcrumb' }, ...(seo.productPath(p.slug)===cube.physicalPath || seo.productPath(p.slug)===gravity.physicalPath || p.slug===printDemos.slug ? [videoSchema(printDemos.printer)] : []), ...(p.slug===printDemos.slug ? [videoSchema(printDemos.book)] : []), ...(s.editorialRevision && s.jsonLd.faq && (s.devotional || s.photoGift || s.phoneGuide || /^(Anime|Just Mind Things)$/.test(p.category)) ? [s.jsonLd.faq] : []), {
          '@context': 'https://schema.org', '@type': 'WebPage', '@id': s.url + '#webpage',
          url: s.url, name: s.title, description: s.description, inLanguage: 'en-IN',
          isPartOf: { '@id': seo.SITE_URL + '/#website' }, publisher: { '@id': seo.ORG_ID },
          mainEntity: { '@id': s.jsonLd.product['@id'] },
          breadcrumb: { '@id': s.url + '#breadcrumb' },
          ...productDates(p),
          ...(s.images[0] ? {primaryImageOfPage: {'@type':'ImageObject',contentUrl:s.images[0].url, url:s.images[0].url,caption:s.images[0].alt}} : {}),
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
  const departments = new Set(['3d-car-frames', 'phone-cases-accessories','gifts','outerwear','anime','just-mind-things']);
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
    }, cs.slug === 'gifts' ? Date.parse(buyerRevision) : cs.slug === 'browse-iphone-converter-kits' ? Date.parse(require('./phoneReviewedEditorial').revision) : ['browse-bmw-car-frames','3d-car-frames'].includes(cs.slug) ? Date.parse('2026-12-24T10:30:00Z') : ['anime','outerwear','gifts','browse-personalised-phone-cases', '3d-car-frames'].includes(cs.slug) ? Date.parse('2026-12-24T00:00:00Z')
      : cs.slug === 'phone-cases-accessories' ? Date.parse(require('./phoneEditorial').revision) : cs.slug === 'browse-iphone-converter-kits' ? Date.parse(discoveryRevision)
      : cs.slug === 'digital-video-invitations' ? Date.parse('2026-12-28T06:11:00Z')
      : cs.slug === 'browse-nfc-keychains' ? Date.parse('2026-12-28T05:15:00Z') : cs.guide ? collectionGuideRevision : 0);
    pages.push({
      path: cs.path,
      indexable: cs.indexable,
      lastmod: lastmod ? new Date(lastmod).toISOString() : undefined,
      images: cs.image && cs.image !== seo.absUrl('/images/og-share.webp') ? [cs.image] : [],
      head: renderHead({
        title: cs.title, description: cs.description, canonical: cs.canonical, robots: cs.robots, keywords: cs.keywords,
        og: cs.og, jsonLd: [cs.jsonLd.collection, cs.jsonLd.breadcrumb, cs.jsonLd.video],
      }),
      body: renderCollectionBody(cs, prods, related),
    });
  }

  // Search landing pages must not republish an inactive department in store menus.
  const menu = manual.map(({name,slug,group}) => ({name,slug,group}));
  const showPhones = menu.some(c => c.slug === 'phone-cases-accessories' || /phone cases/i.test(c.name));
  const menuTopics = topicLinks.filter(t => showPhones || !/(?:-cases$|^phone-cases-accessories$|^browse-phone-charms$|^browse-iphone-converter-kits$)/.test(t.slug));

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

  const nfcGifts = discoverable.filter(p => p.category === 'Gifts' && isNfcProduct(p));
  const nfcLinks = nfcGifts.length
    ? '<h2>More NFC keychains in Gifts</h2><ul>' + nfcGifts.map(p => '<li>' + productLink(p) + '</li>').join('') + '</ul>'
    : '';

  // Blog posts (published only)
  const posts = blogs.filter((b) => b.slug && b.isPublished !== false);
  const visiblePosts = posts.filter(b => {
    const page = buildBlogPage(b);
    pages.push(page);
    return page.indexable !== false;
  });

  // Static pages
  for (const pg of STATIC_PAGES) {
    const isKit = pg.path === chalisa.path || pg.path === gravity.path || pg.path === cube.path;
    const isStl = stlPages.some(entry => entry.path === pg.path);
    const isCard = isStudioProduct(pg);
    const isNfc = isCard || pg.path === nfc.path;
    pages.push({
      path: pg.path,
      ...(isKit && {kitPrice:pg.price, images:pg.gallery.map(item=>seo.absUrl(item.src))}),
      ...((isStl || isKit) && {
        lastmod:pg.path===cube.path || pg.path==='/stl-files/keychains' ? '2027-01-01T12:44:00Z' : pg.path===stl.path ? '2027-01-01T12:00:00Z' : pg.path===gravity.path ? '2027-01-01T00:00:00Z' : '2026-12-30T00:00:00Z',
        ...(pg.path===stl.path && {
          images:stl.projects.map(project=>seo.absUrl(project.src)),
          stlService:{name:stl.h1,summary:stl.intro,quoteUrl:seo.absUrl(stl.path)+'#quote',
            examples:stl.projects.map(({name,path})=>({name,url:seo.absUrl(path)}))}
        }),
        stlQuestions:pg.questions.map(([question])=>question),
        stlAnswerLinks:pg.questions.map(([question])=>[question,pg.answerIds[question]])
      }),
      ...(isNfc && {
        lastmod:'2026-12-28T00:00:00Z',
        images:(isCard ? [pg.image] : [nfc.image,...nfc.products.map(p=>p.image)]).map(image=>seo.absUrl(image)),
      }),
      indexable: true,
      head: renderHead({
        title: pg.title, description: pg.description, canonical: seo.absUrl(pg.path),
        og: isKit ? {type:'product',image:seo.absUrl(pg.image),imageAlt:pg.gallery[0].alt} :
          pg.image ? {image: seo.absUrl(pg.image), imageAlt: pg.path===stl.path ? stl.projects[0].alt : pg.h1} : {},
        extraMeta: isKit ? [
          '<link rel="preload" as="image" href="'+esc(seo.absUrl(pg.gallery[0].src))+'" fetchpriority="high" />',
          '<meta property="product:price:amount" content="'+pg.price+'" />',
          '<meta property="product:price:currency" content="INR" />',
          '<meta property="product:brand" content="SNERA" />'
        ] : pg.path===stl.path ? ['<link rel="preload" as="image" href="'+esc(pg.image)+'" fetchpriority="high" />'] : [],
        jsonLd: [...(isKit ? kitSchemas(pg) : []), ...(isNfc ? [
          {'@context':'https://schema.org','@type':'Service','@id':seo.absUrl(pg.path)+'#service',name:isCard ? pg.name : 'Personalised NFC products',url:seo.absUrl(pg.path),description:pg.description,serviceType:pg.serviceType || (isCard ? 'Custom NFC and QR social card design and setup' : 'Custom NFC product design and configuration'),areaServed:'India',image:seo.absUrl(pg.image),provider:{'@type':'Organization',name:'SNERA','@id':seo.ORG_ID}},
          {'@context':'https://schema.org','@type':'FAQPage',mainEntity:pg.questions.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}
        ] : []), ...(pg.prices ? [seo.packProductJsonLd(pg)] : []), ...(isStl ? [
          ...(pg.path===stl.path ? [videoSchema(printDemos.book),videoSchema(printDemos.printer), {
            '@context':'https://schema.org','@type':'ItemList',name:'STL design examples',
            itemListElement:stl.projects.map((project,i)=>({
              '@type':'ListItem',position:i+1,name:project.name,url:seo.absUrl(project.path)
            }))
          }] : []),
          {'@context':'https://schema.org','@type':'Service',name:pg.h1,url:seo.absUrl(pg.path),description:pg.description,
            '@id':seo.absUrl(pg.path)+'#service',serviceType:'Custom STL file design for 3D printing',areaServed:'India',provider:{'@type':'Organization',name:'SNERA','@id':seo.ORG_ID}},
          stlFaqSchema(pg)
        ] : []), seo.breadcrumbJsonLd(staticCrumbs(pg)), {
          '@context': 'https://schema.org',
          '@type': pg.path === '/about' ? 'AboutPage' : pg.path === '/contact' ? 'ContactPage' : 'WebPage',
          '@id': seo.absUrl(pg.path) + '#webpage', name: pg.title, url: seo.absUrl(pg.path),
          description: pg.description, inLanguage: 'en-IN', isPartOf: { '@id': seo.SITE_URL + '/#website' },
          publisher: { '@id': seo.ORG_ID },
          ...(isNfc && {mainEntity:{'@id':seo.absUrl(pg.path)+'#service'}}),
          ...(isKit && {mainEntity:{'@id':seo.absUrl(pg.path)+'#product'}}),
          ...(isStl && {mainEntity:{'@id':seo.absUrl(pg.path)+'#service'}}),
          ...(pg.path === '/about' && { mainEntity: { '@id': seo.ORG_ID } }),
        }],
      }),
      body: renderStaticBody(pg, pg.path === '/build-your-nfc-pack' ? nfcLink + nfcLinks : pg.path === '/blog' && visiblePosts.length
        ? `<h2>Latest posts</h2><ul>${visiblePosts.slice(0, 30).map((b) => `<li><a href="/blog/${esc(b.slug)}">${esc(seo.clean(b.title))}</a> — ${esc(seo.clean(b.excerpt))}</li>`).join('')}</ul>`
        : ''),
    });
  }

  // Home
  const featured = discoverable.filter((p) => p.isFeatured);
  const publicPaths = new Set(pages.filter(p => p.indexable).map(p => p.path));
  const spotlight = [
    {slug:'3d-printed-hanuman-chalisa-mini-book-keychain', name:'Hanuman Chalisa mini book keychain'},
    {slug:'personalised-spotify-photo-nfc-keychain', name:'Personalised photo NFC keychain'},
    {slug:'ferrari-488-3d-car-frame-racing-red', name:'Ferrari 488 3D frame'},
    {slug:'multi-color-silicone-suction-pads', name:'Silicone suction stickers for phones'},
    {slug:'pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover', name:'Pitaka slim iPhone cases'},
    {slug:'xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max', name:'Xmart 8K tempered glass'},
    {slug:'luxury-iphone-diamond-camera-ring', name:'Decorative iPhone camera rings'},
  ].filter(p => publicPaths.has(seo.productPath(p.slug)));
  pages.push({
    path: '/',
    lastmod: buyerRevision,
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
    body: renderHomeBody(live, (featured.length ? featured : discoverable).slice(0, 12), menuTopics, spotlight),
  });

  return attachProductAliases({
    generatedAt: new Date().toISOString(), siteUrl: seo.SITE_URL, pages, redirects, gone,
    // The public search directory can list indexed topics even when their
    // department is hidden from the shop's navigation.
    snapshotVersion: SNAPSHOT_VERSION, discovery: { topics: menuTopics, allTopics: topicLinks, collections: live, relatedSlugs, menu, spotlight },
  });
}

module.exports = {
  SNAPSHOT_VERSION, relatedProducts, attachProductAliases,
  esc, jsonLdScript, renderHead, buildLandingPage, buildHubPage, buildBlogPage, sanitizeHtml, renderProductBody, renderCollectionBody, renderHomeBody, renderShopBody, buildManifest,
};
