const { frameDetails, frameOption } = require('./frameDetails');
const { listingCard } = require('./catalogueCards');
const slugify = require('slugify');
const { createHash } = require('node:crypto');
/**
 * seo.js — single source of truth for SNERA SEO data.
 *
 * Pure functions (no DB / network access). Everything here is derived from the
 * product / collection data that already exists — nothing is invented.
 * Used by: GET /api/products/:slug, GET /api/seo/manifest (prerender),
 *          sitemap, Google Shopping feed, and the unit tests.
 *
 * ── Policy constants ──────────────────────────────────────────────────────
 * Shipping / returns numbers below MUST mirror the visible policy pages
 * (frontend/src/pages/ShippingPolicyPage.jsx and RefundPolicyPage.jsx),
 * because structured data has to match what customers can actually see.
 */


const BRAND = 'SNERA';
const CURRENCY = 'INR';

const SITE_URL = (process.env.SITE_URL || process.env.STORE_BASE_URL || 'https://snera.in').replace(/\/+$/, '');
const ORG_ID = `${SITE_URL}/#organization`;

const POLICY = {
  freeShippingThreshold: Number(process.env.FREE_SHIPPING_THRESHOLD) || 999, // ShippingPolicyPage §5
  standardShippingFee: Number(process.env.STANDARD_SHIPPING_FEE) || 99,     // ShippingPolicyPage §3
  handlingDays: { min: 1, max: 2 },                                          // "1–2 business days"
  transitDays: { min: 5, max: 7 },                                           // standard delivery
  returnDays: 7,                                                             // RefundPolicyPage
};

const ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const ROBOTS_NOINDEX = 'noindex, nofollow';

// ─── Text helpers ────────────────────────────────────────────────────────────
function clean(value) {
  return String(value == null ? '' : value)
    // control characters and unpaired surrogates are illegal in XML/HTML output and break validators
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** String.slice that never cuts an emoji / surrogate pair in half. */
function safeSlice(str, end) {
  const out = String(str).slice(0, end);
  const last = out.charCodeAt(out.length - 1);
  return last >= 0xD800 && last <= 0xDBFF ? out.slice(0, -1) : out;
}

function truncate(text, max) {
  const t = clean(text);
  if (t.length <= max) return t;
  const slice = safeSlice(t, max - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = (lastSpace > max * 0.6 ? slice.slice(0, lastSpace) : slice).replace(/[\s,;:–—-]+$/, '');
  return `${cut}…`;
}

/** Whole sentences from `text` up to `maxLen` characters (falls back to a word-boundary cut). */
function leadingSentences(text, maxLen) {
  const t = clean(text);
  if (!t) return '';
  const parts = t.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [t];
  let out = '';
  for (const part of parts) {
    const next = `${out} ${part.trim()}`.trim();
    if (next.length > maxLen) break;
    out = next;
  }
  return out || truncate(t, maxLen);
}

function inr(n) {
  return `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function unique(list) {
  const seen = new Set();
  return list.filter((x) => {
    const k = String(x).toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function toSlug(text) {
  return slugify(String(text || ''), { lower: true, strict: true });
}

// ─── URL helpers ─────────────────────────────────────────────────────────────
const absUrl = (path) => `${SITE_URL}${path}`;
const productPath = (slug) => `/product/${slug}`;
const collectionPath = (slug) => `/collection/${slug}`;

/** Base used for relative media paths such as /uploads/x.webp (local-storage fallback). */
function mediaBase() {
  return (process.env.API_PUBLIC_URL || process.env.BACKEND_URL || process.env.RENDER_EXTERNAL_URL || SITE_URL).replace(/\/+$/, '');
}

function absMedia(src) {
  if (!src) return null;
  const s = String(src).trim().replace(/\s/g, '%20');   // raw spaces are invalid in sitemap / feed URLs
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) { try { return new URL(s).href; } catch (_) { return null; } }
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(s)) return null;
  return `${mediaBase()}${s.startsWith('/') ? s : `/${s}`}`;
}

// ─── Product data normalisation ──────────────────────────────────────────────
/** Colour groups, or baked design colours, in one shape. Empty array = no colour variants. */
function getColours(product) {
  const groups = product.colorGroups;
  if (groups && groups.length) {
    return Array.from(groups).map((g) => ({
      name: clean(g.name), hex: g.hex, images: Array.from(g.images || []),
      soldSizes: Array.from(g.soldSizes || []), isDefault: !!g.isDefault,
    }));
  }
  const designColours = product.designColors;
  if (product.designMode && designColours && designColours.length) {
    return Array.from(designColours).map((c) => ({
      name: clean(c.name), hex: c.hex, images: c.image ? [c.image] : [],
      soldSizes: Array.from(c.soldSizes || []), isDefault: !!c.isDefault,
    }));
  }
  return [];
}

function imageAlt(product, { colour = null, position = 1 } = {}) {
  const override = clean(product.seo && product.seo.imageAlt);
  const base = override || clean(product.name);
  let alt = displayColour(colour) ? `${base} – ${colour}` : base;
  if (position > 1) alt += ` – view ${position}`;
  return truncate(alt, 125);
}

/** Ordered, de-duplicated, absolute product images with unique alt text. Default colour first. */
function getImages(product, colours = getColours(product)) {
  const out = [];
  const seen = new Set();
  const perColour = new Map();
  const push = (src, colour) => {
    const url = absMedia(src);
    if (!url || seen.has(url)) return;
    seen.add(url);
    const key = colour || '';
    const position = (perColour.get(key) || 0) + 1;
    perColour.set(key, position);
    out.push({ url, colour: colour || null, alt: imageAlt(product, { colour, position }) });
  };
  if (colours.length) {
    const defIdx = colours.findIndex((c) => c.isDefault);
    const ordered = defIdx > 0 ? [colours[defIdx], ...colours.filter((_, i) => i !== defIdx)] : colours;
    ordered.forEach((c) => c.images.forEach((src) => push(src, c.name)));
  }
  Array.from(product.images || []).forEach((src) => push(src, null));
  return out;
}

/**
 * One entry per purchasable combination (colour × size). Mirrors the product page logic:
 * a colour's own soldSizes win over the product-level soldSizes.
 */
function getVariants(product, colours = getColours(product)) {
  const sizes = Array.from(new Set(product.sizes || [])).filter(s => clean(s));
  const globalSold = Array.from(product.soldSizes || []);
  const extras = new Map();
  for (const row of product.sizePricing || []) {
    if (!extras.has(row.size)) extras.set(row.size, Number(row.extraPrice) || 0);
  }
  const basePrice = Number(product.price);          // imports may deliver "799" — never concatenate
  const baseCompare = Number(product.comparePrice);
  const id = String(product._id || product.slug);
  const onSale = Number.isFinite(baseCompare) && baseCompare > basePrice;
  const variants = [];
  const usedSkus = new Set();
  const seenColours = new Set();
  // Stable, readable variant ids: <productId>-<colour>-<size>, max 50 chars (Merchant Center limit).
  const makeSku = (colour, size) => {
    const sizePart = size ? toSlug(size) : '';
    const room = Math.max(4, 50 - id.length - sizePart.length - 2);
    const colourPart = colour ? toSlug(colour.name).slice(0, room).replace(/-+$/, '') : '';
    const raw = [id, colourPart, sizePart].filter(Boolean).join('-');
    // Keep existing Merchant IDs intact unless they exceed the 50 character limit.
    const stem = raw.length <= 50 ? raw : raw.slice(0, 39) + '-' + createHash('sha256').update(raw).digest('hex').slice(0, 10);
    let sku = stem;
    for (let n = 2; usedSkus.has(sku); n += 1) sku = stem.slice(0, 49 - String(n).length) + '-' + n;
    usedSkus.add(sku);
    return sku;
  };
  for (const [index, colour] of (colours.length ? colours : [null]).entries()) {
    // Checkout resolves a submitted colour name to its first matching row.
    if (colour && seenColours.has(colour.name)) continue;
    if (colour) seenColours.add(colour.name);
    const image = colour?.images.map(absMedia).find(Boolean) || null;
    for (const size of sizes.length ? sizes : [null]) {
      const sold = colour && colour.soldSizes.length ? colour.soldSizes : globalSold;
      const extra = size ? extras.get(size) || 0 : 0;
      variants.push({
        sku: makeSku(colour, size),
        colourIndex: colour ? index : null,
        colour: colour ? colour.name : null,
        size,
        price: round2(basePrice + extra),
        comparePrice: onSale ? round2(baseCompare + extra) : null,
        inStock: size ? !sold.includes(size) : true,
        image: frameOption(product, size)?.image || image,
      });
    }
  }
  return variants;
}

// The React selector and Merchant feed both use the original colour index
// and exact size label. Keep the canonical group URL free of selectors.
function variantUrl(url, variant, colourCount, variantCount) {
  if (variantCount <= 1) return url;
  const params = [];
  if (colourCount > 1 && variant.colourIndex != null) params.push(`colour=${variant.colourIndex}`);
  if (variant.size) params.push(`size=${encodeURIComponent(String(variant.size).toWellFormed())}`);
  return params.length ? `${url}?${params.join('&')}` : url;
}

function optionLabel(size) {
  const label = clean(size);
  return /^(standard|default title)$/i.test(label) ? '' : label;
}

function buyingOptions(variants, colours) {
  const priced = variants.filter(v => Number.isFinite(v.price) && v.price > 0);
  const stock = priced.filter(v => v.inStock);
  const available = stock.length ? stock : priced;
  const index = Math.max(0, colours.findIndex(c => c.isDefault));
  const current = available.find(v => v.colourIndex === index) || available[0];
  const prices = available.map(v => v.price);
  const min = prices.length ? Math.min(...prices) : null;
  const max = prices.length ? Math.max(...prices) : null;
  return {
    current, min, max, priced, stock,
    range: min == null ? '' : min === max ? inr(min) : `${inr(min)}–${inr(max)}`,
  };
}

// Match the checkout and merchant feed guards, including their legacy slug fallback.
const isInvitation = p => p.productType === 'digital-invitation' || p.slug === 'personalized-video-invitation';

/**
 * Clothing-style attributes (gender / audience / age group) are only emitted for apparel.
 * `gender` defaults to "Unisex" in the Product model, so it is NOT evidence by itself:
 * a product counts as apparel when it has sizes, or is explicitly Men/Women, or looks like a garment.
 */
function isApparel(product) {
  if (isInvitation(product)) return false;
  if (/phone cases|car frames|3d print|gift|accessor/i.test(product.category || '')) return false;
  if (Array.from(product.sizes || []).some(s => /^(XS|S|M|L|XL|XXL|XXXL|[2-6]XL)$/i.test(s))) return true;
  if (product.gender === 'Men' || product.gender === 'Women') return true;
  return /\b(t-?shirts?|tees?|hoodies?|sweatshirts?|jackets?|shirts?|tops?|joggers?|pants|trousers|shorts|dress(es)?|kurtas?|apparel|clothing)\b/i
    .test(`${product.name} ${product.category}`);
}

// Homepage grouping: "Personalised Gifts" vs "T-Shirts & Apparel".
// KEEP IN SYNC with GIFT_RE in frontend/src/pages/HomePage.jsx.
const GIFT_RE = /mug|keychain|key chain|case|bag|gift|bottle|cushion|pillow|frame|\bcups?\b|mouse ?pad|notebook|diary|calendar|lamp/i;
function collectionGroup(collection) {
  if (collection.group === 'gifts' || collection.group === 'apparel') return collection.group;
  return GIFT_RE.test(clean(collection.name)) ? 'gifts' : 'apparel';
}

function genderLabel(gender) {
  return gender === 'Men' ? 'men' : gender === 'Women' ? 'women' : '';
}

// ─── Product SEO text (auto-generated unless overridden in admin) ────────────
// These four imports use the destination design in the name. The buyer must
// select their existing phone, which can differ between the ring and bumper.
const sideBumper = {
  part: 'Converter Kit with Side Bumper',
  detail: 'The kit pairs a snap-on side bumper with a frame around the rear cameras.',
  imported: 'Transform Your iPhone into the iPhone 17 Pro Look Instantly',
};
const converterKits = new Map([
  ['iphone-13-16-pro-series-to-iphone-17-pro-converter-with-side-bumper-camera-frame-upgrade-kit', {
    design: 'iPhone 17 Pro', ...sideBumper,
  }],
  ['iphone-13-17-pro-series-to-iphone-18-pro-converter-with-side-bumper-camera-frame-upgrade-kit', {
    design: 'iPhone 18 Pro', ...sideBumper,
  }],
  ['iphone-13-16-pro-series-to-iphone-17-pro-converter-camera-ring-upgrade-adapter', {
    design: 'iPhone 17 Pro', part: 'Camera Ring Converter Kit',
    detail: 'The aluminium rings use an adhesive backing to fit around the camera lenses.',
    imported: 'Upgrade your older iPhone to the latest iPhone 17 Pro look with our Premium Converter Adapter Kit',
  }],
  ['iphone-13-17-pro-series-to-iphone-18-pro-converter-case-camera-ring-upgrade-adapter', {
    design: 'iPhone 18 Pro', part: 'Converter Case with Camera Ring',
    detail: 'The camera ring is part of the case design and frames the rear lenses.',
    imported: '✨ CONVERTER CASE FOR IPHONE',
  }],
]);

function converterKit(product) {
  const kit = converterKits.get(product.slug);
  if (kit && product.category === 'Phone Cases & Accessories' && clean(product.name).includes('to ' + kit.design + ' Converter')) return kit;
}

// Search terms must describe actual catalogue attributes, never inferred compatibility.
function productSearchName(product, name = clean(product.name)) {
  const kit = converterKit(product);
  if (kit) return `${kit.design} Style ${kit.part}`;
  const category = clean(product.category);
  let subject = name.replace(/^SNERA\s+/i, '').replace(/\s*\|\s*(?:SNERA|CaseSafe(?:\.in)?)$/i, '').trim() || name;
  if (/phone cases/i.test(category) && !/\b(case|cover|holder|strap|charm|protector|accessor\w*)\b/i.test(subject)) return subject;
  if (/3d car frames/i.test(category) && !/\bframe\b/i.test(subject)) subject += ' 3D Car Frame';
  return subject;
}

// Recognise text written by scripts/complete-product-seo.js, which shortened
// model names and sometimes suffixed a counter. Compare each field exactly
// so a later custom title, description or social preview still takes priority.
// This is read-only. The original catalogue and overrides stay in the database.
function catalogueText(product) {
  const seo = product.seo || {};
  const focus = clean(seo.focusKeyword);
  const category = clean(product.category);
  const name = clean(product.name);
  const original = String(product.description || '');
  if (!focus || clean(seo.imageAlt) !== name) return { fields: seo, original };

  const format = text => {
    const value = clean(text);
    if (value.length <= 160) return value;
    const head = value.slice(0, 161);
    return head.slice(0, head.lastIndexOf(' ')).replace(/[\s–—|,:-]+$/, '');
  };
  const sourceBrand = /\b(?:case\s*safe|wheels\s*on\s*frame)(?:\.in)?\b/i;
  const material = clean(product.fabric);
  const colours = unique([...(product.colorGroups || []), ...(product.designColors || [])]
    .map(c => clean(c.name)).filter(c => c && !sourceBrand.test(c)));
  const sizes = (product.sizes || []).filter(s => !/^(?:standard|default title)$/i.test(s));
  const details = [
    /car frame/i.test(category) ? 'Automotive wall decor for car enthusiasts.'
      : /phone cases/i.test(category) ? 'Explore the listed device and accessory options.'
      : `Explore ${category || 'this collection'} at SNERA.`,
    material && !sourceBrand.test(material) && `Material: ${material}.`,
    colours.length && `Colours: ${colours.slice(0, 3).join(', ')}.`,
    sizes.length && `Options: ${sizes.slice(0, 3).join(', ')}.`,
  ].filter(Boolean).join(' ');
  const title = focus + (focus.length + ' | SNERA'.length < 30 ? ' | Shop Online at SNERA' : ' | SNERA');
  let description = format(`${focus}. ${details} Shop online in India.`);
  if (description.length < 100) description = format(description + ' See the product photos and available choices at SNERA.');
  const fields = { ...seo };
  if (![seo.metaDescription, seo.ogDescription].some(value => clean(value) === description)) return { fields: seo, original };
  for (const key of ['metaTitle', 'ogTitle']) if (clean(fields[key]) === title) delete fields[key];
  for (const key of ['metaDescription', 'ogDescription']) if (clean(fields[key]) === description) delete fields[key];
  if (converterKit(product) && /^iPhone 13–1[67] Pro Series to 2$/.test(focus)) {
    fields.focusKeyword = productSearchName(product, name).toLowerCase();
    const obsolete = [focus.toLowerCase(), focus.toLowerCase() + ' india'];
    fields.keywords = Array.from(fields.keywords || []).filter(k => !obsolete.includes(clean(k).toLowerCase()));
  }
  const tail = '\n\n' + name + '. ' + details;
  return { fields, original: original.endsWith(tail) ? original.slice(0, -tail.length) : original };
}

function productCopy(value) {
  // Keep author paragraphs while cleaning source tags and control characters.
  return String(value || '').split(/\r?\n+/).map(clean).filter(Boolean).join('\n\n');
}

function publicMaterial(value) {
  return clean(value).replace(/\s*\(exact filament type to be confirmed\)\.?$/i, '').replace(/\.+$/, '');
}

// A legacy single-colour record can have a placeholder group. Retain its
// internal selector and SKU while keeping placeholders out of shopper copy.
function displayColour(value) {
  const name = clean(value);
  return /^(?:default(?: title)?|new colou?r)$/i.test(name) ? '' : name;
}

function colourNames(colours) {
  return unique(colours.map(c => displayColour(c.name)).filter(Boolean));
}

// SEO audit 2026-12-22: targeted, descriptive titles. Preserve subsequent editor changes.
const reviewedTitles = new Map(Object.entries({
  "my-bodyguard-since-2001-raksha-bandhan-oversized-t-shirt": [
    "My Bodyguard Since 2001 Raksha Bandhan Oversized T-Shirt | SNERA",
    "My Bodyguard Since 2001 Rakhi Oversized Tee | SNERA"
  ],
  "my-bodyguard-since-2001-cartoon-raksha-bandhan-oversized-t-shirt": [
    "My Bodyguard Since 2001 Cartoon Raksha Bandhan Oversized T-Shirt",
    "My Bodyguard Since 2001 Cartoon Rakhi Tee | SNERA"
  ],
  "personalized-name-purple-girl-phone-case-custom-floral-cover": [
    "Personalized Name Purple Girl Phone Case – Custom Floral Cover",
    "Personalised Purple Floral Girl Phone Case | SNERA"
  ],
  "still-stuck-with-you-raksha-bandhan-oversized-t-shirt": [
    "Still Stuck With You Raksha Bandhan Oversized T-Shirt | SNERA",
    "Still Stuck With You Rakhi Oversized T-Shirt | SNERA"
  ],
  "snera-balance-0-tee-1": [
    "Balance 0 Tee | SNERA",
    "Balance 0 Graphic T-Shirt | SNERA"
  ],
  "barbie-cartoon-charger-cover-20w-18w-iphone-adapter-case-with-cable-protector": [
    "Barbie Cartoon Charger Cover",
    "Barbie Cartoon iPhone Charger Cover & Cable Protector"
  ],
  "black-crystal-glitter-case-for-iphone-17-rhinestone-phone-cover": [
    "Black Crystal Glitter Case for iPhone 17 – Rhinestone Phone Cover",
    "Black Crystal Glitter Case for iPhone 17 | SNERA"
  ],
  "santa-barbara-polo-club-leather-case-for-iphone-series": [
    "Santa Barbara Polo Club Leather Case for iPhone Series | SNERA",
    "Santa Barbara Polo Club iPhone Leather Case | SNERA"
  ],
  "snera-aaj-se-baat-band-tee-1": [
    "Aaj Se Baat Band Tee | SNERA",
    "Aaj Se Baat Band Graphic T-Shirt | SNERA"
  ],
  "groot-bust-keychain": [
    "Groot Bust Keychain | SNERA",
    "Groot Bust Keychain for Bags & Keys | SNERA"
  ],
  "bmw-roundel-keychain": [
    "BMW Roundel Keychain | SNERA",
    "BMW Roundel Keychain for Car Keys | SNERA"
  ],
  "only-you-aesthetic-oversized-t-shirt-or-romantic-eyes-graphic-tee-or-snera": [
    "Only You Aesthetic Oversized T-Shirt | Romantic Eyes Graphic Tee",
    "Only You Romantic Eyes Oversized T-Shirt | SNERA"
  ],
  "snera-ruka-nahi-hoon-tee-1": [
    "Ruka Nahi Hoon Tee | SNERA",
    "Ruka Nahi Hoon Graphic T-Shirt | SNERA"
  ],
  "snera-toxic-nahi-hoon-tee-1": [
    "Toxic Nahi Hoon Tee | SNERA",
    "Toxic Nahi Hoon Graphic T-Shirt | SNERA"
  ],
  "snera-sabko-jawab-dunga-tee-1": [
    "Sabko Jawab Dunga Tee | SNERA",
    "Sabko Jawab Dunga Graphic T-Shirt | SNERA"
  ]
}));
function reviewedTitle(slug, title) {
  const review = reviewedTitles.get(slug);
  return review && review[0] === title ? review[1] : title;
}

function buildTitle(product, name, fields) {
  const override = clean(fields.metaTitle);
  if (override) return override;
  const subject = productSearchName(product, name);
  const branded = `${subject} | ${BRAND}`;
  if (branded.length <= 65) return branded;
  if (subject.length <= 65) return subject;
  // Remove a long marketing subtitle first. Retain model numbers and
  // named designs even when they appear at the end of a long product name.
  let concise = subject.replace(/\s+\|\s+(?=\D).*$/, '').trim();
  if (concise.length > 65) concise = concise
    .replace(/\b(?:premium|luxury|stylish|aesthetic)\s+(?:& )?/gi, '')
    .replace(/\b(\d{2}) Pro (?:&|\/) (?:iPhone )?\1 Pro Max\b/g, '$1 Pro & Pro Max')
    .replace(/\s+Illustrated Design$/i, '');
  if (concise.length > 65) concise = concise.replace(/\s+[–—-]\s+(?:soft )?(?:shockproof |slim |protective )*Cover (?=for )/i, ' ');
  if (concise.length > 65) concise = concise.replace(/\s+[–—]\s+.*$/, '');
  if (concise.length > 65) concise = concise.replace(/\s+for iPhone & Android$/i, '');
  if (concise && concise.length <= 65) return concise;
  // Preserve the exact source and target models even if this takes a few
  // extra characters. The search engine can decide where to truncate.
  return concise.replace(/\bPro Series to iPhone /i, 'Pro to ')
    .replace(/^iPhone Converter Case MagSafe Compatible \| (.+) Series Adapter Back Cover/i, 'iPhone $1 Converter Case, MagSafe Compatible')
    .replace(/^Cartoon 3D /i, '3D ') || subject;
}

// Use selectable, in-stock options only. Never infer compatibility from a product title.
function deviceOption(product, size) {
  if (!/phone cases|mobile accessories/i.test(product.category || '')) return '';
  return clean(size).split(/\s+\/\s+/).find(part =>
    /^(?:iPhone|Samsung Galaxy|Galaxy|Google Pixel|Pixel|OnePlus|Redmi|Nothing Phone|Vivo|Oppo|Realme)\s+[a-z0-9]+(?:[ .+-][a-z0-9]+)*$/i.test(part)
  ) || '';
}

// Explicit names from the catalogue's finish selectors. Keep the underlying
// order option and variant URLs unchanged, including historical spellings.
const namedFinishes = new Set([
  'wine', 'anchor blue', 'purple fog', 'light moss', 'bright guava', 'vanilla', 'electric lavender',
  'lime green', 'bright yellow', 'ultraviolet', 'grapefruit', 'antique white', 'pink sand',
  'marigold', 'clover', 'blue jay', 'blue fog', 'eucalyptus', 'abyss blue', 'off white',
  'elderberry', 'succulent', 'sunglow', 'canary yellow', 'sky', 'iris', 'sunshine', 'clay',
  'orange sorbet', 'cypress', 'guava', 'terra cotta', 'taupe', 'titanium brown', 'titanium grey',
  'transparent beige', 'blush pink', 'clear white', 'smoky black', 'glacier', 'denim',
  'lake green', 'plum', 'star fruit', 'stone gray', 'ultramarine', 'evergreen', 'champagne',
  'everest black', 'rocky blue', 'alpine grey', 'crisp blue', 'chambray blue', 'mulberry',
  'black & burgundy', 'granite grey', 'bedrock blue', 'lime stone', 'pebble pink',
]);
const finishLabels = new Map([
  ['seaira blue', 'Sierra Blue'], ['cosmic ornage','Cosmic Orange'], ['levender','Lavender'],
  ['dessert titanium','Desert Titanium'], ['fuchisa','Fuchsia'], ['crips blue','Crisp Blue'],
]);

// Device selectors often combine the finish and model in either order.
// Only explicit colour names qualify. Never treat a model, tier or option
// number as a garment size, colour or pattern.
function optionColour(product, value) {
  if (!/phone cases|mobile accessories/i.test(product.category || '')) return '';
  const colour = clean(value).split(/\s+\/\s+/).find(part =>
    namedFinishes.has(part.toLowerCase()) || finishLabels.has(part.toLowerCase()) ||
    /^(?:(?:light|dark|hot|baby|sand|pine|sky|navy|ocean|sierra|sea|wine|mint|cosmic|olive|charcoal|matt|matte|neon|glacier|storm|midnight|chalk|soft|carbon|winter|rose|deep|forest|pastel|pacific|royal|lavender|space|natural) )?(?:red|black|white|blue|green|pink|silver|gold|orange|yellow|grey|gray|purple|brown|lavender|maroon|beige|burgundy|cream|mint|olive|teal|violet|coral|turquoise|peach|lilac|magenta|charcoal|transparent|clear|ivory|navy|cyan|titanium|midnight|sienna|stone|rose)$/i.test(part));
  return colour ? finishLabels.get(colour.toLowerCase()) || colour : '';
}

function devicePrices(product, options) {
  const models = new Map();
  for (const v of options.stock) {
    const model = deviceOption(product, v.size);
    if (!model) continue;
    const key = model.toLowerCase();
    const entry = models.get(key) || { model, min: v.price, max: v.price };
    entry.min = Math.min(entry.min, v.price);
    entry.max = Math.max(entry.max, v.price);
    models.set(key, entry);
  }
  return [...models.values()];
}

function buildDescription(product, name, colours, sizes, options, fields) {
  const override = clean(fields.metaDescription);
  if (override) return override;

  const fullName = productSearchName(product, name);
  const subject = truncate(fullName.length > 92 ? buildTitle(product, name, {}) : fullName, 105).replace(/[.\s]+$/, '');
  const choices = sizes.map(optionLabel).filter(Boolean);
  const material = publicMaterial(product.fabric);
  const palette = colourNames(colours);
  const price = options.range ? ` · ${options.range}` : '';
  let text = `${subject}${price}.`;
  const add = fact => {
    if (fact && text.length + fact.length < 160) text += ' ' + fact;
  };
  if (options.priced.length && !options.stock.length) add('Currently out of stock.');
  const models = devicePrices(product, options);
  if (converterKit(product)) {
    if (models.length) {
      const prefix = models.length > 2 ? `${models.length} models available, including ` : 'Available for ';
      add(prefix + models.slice(0, 2).map(m => m.model).join(' and ') + '.');
      add('Check your exact model.');
    }
    return text;
  }
  if (material) add(`${material}.`);
  if (models.length) {
    const finishes = unique(options.stock.map(v => optionColour(product, v.size)).filter(Boolean));
    if (finishes.length && models.length <= 2 && models.every(m => subject.toLowerCase().includes(m.model.toLowerCase()))) {
      add('Colours include ' + finishes.slice(0, 3).join(', ') + '.');
    }
    for (let count = Math.min(3, models.length); count; count--) {
      const detail = 'Options include ' + models.slice(0, count).map(x => x.model).join(', ') + '.';
      if (text.length + detail.length < 160) { add(detail); break; }
    }
  } else if (isApparel(product) && choices.length) add(`Sizes ${choices.join(', ')}.`);
  else if (choices.length) {
    const example = choices[0];
    add(choices.length <= 3 ? `Options include ${choices.join(', ')}.`
      : `${choices.length} options including ${example}.`);
  }
  if (palette.length) add(`Colours include ${palette.slice(0, 3).join(', ')}.`);
  if (/car frames/i.test(product.category)) add('Explore automotive wall decor and gifts for car enthusiasts.');
  if (text.length < 85 && /phone cases/i.test(product.category) && /\b(case|cover|protector)\b/i.test(subject)) {
    add('Check the phone model and design before ordering.');
  }
  if (text.length < 88) add('See product photos and order online from SNERA in India.');
  else add('Shop online in India.');
  return text;
}

function shortList(labels) {
  if (labels.length <= 6 && labels.join(', ').length <= 140) return labels.join(', ');
  return `${labels.length} choices including ${truncate(labels.slice(0, 3).join(', '), 105)}`;
}

// Use the same values in visible storefront facts, prerendered HTML and answers.
function buildFacts(product, category, colours, sizes, customisable, noReturns, options) {
  const facts = [];
  if (category) facts.push({ label: 'Category', value: category });
  if (isInvitation(product)) {
    if (options.range) facts.push({ label: 'Price', value: options.range });
    facts.push(
      { label: 'Personalisation', value: 'Add names, event details, photos and music in SNERA Invitation Studio. Preview your design for free.' },
      { label: 'Delivery', value: 'Download the finished HD MP4 from My video orders. There is no shipping charge.' },
    );
    return facts;
  }
  if (isApparel(product) && (product.gender === 'Men' || product.gender === 'Women')) facts.push({ label: 'For', value: product.gender });
  const palette = colourNames(colours);
  if (palette.length) facts.push({ label: 'Colours', value: shortList(palette) });
  const choices = sizes.map(optionLabel).filter(Boolean);
  if (choices.length) facts.push({ label: isApparel(product) ? 'Sizes' : 'Options', value: shortList(choices) });
  if (product.fabric) facts.push({ label: 'Material', value: publicMaterial(product.fabric) });
  if (product.careInstructions) facts.push({ label: 'Care', value: clean(product.careInstructions) });
  if (options.range) facts.push({ label: 'Price', value: options.range });
  if (customisable) facts.push({ label: 'Personalisation', value: 'Enter your instructions at checkout or choose to send them later on WhatsApp.' });
  facts.push({ label: 'Shipping', value: `Standard shipping in India costs ${inr(POLICY.standardShippingFee)} and is free on orders of ${inr(POLICY.freeShippingThreshold)} or more.` });
  facts.push({ label: 'Returns', value: noReturns ? 'This item is excluded from standard returns.' : `Eligible items may be returned within ${POLICY.returnDays} days of delivery, unused and in the original packaging with tags intact.` });
  return facts;
}

function buildFaq(product, name, customisable, noReturns, options) {
  const faq = [];
  if (isInvitation(product)) {
    if (options.stock.length) faq.push({
      q: 'What is included in the price?',
      a: `The preview is free. The one-time price of ${options.range} covers one personalised HD MP4 without the preview watermark.`,
    });
    faq.push(
      { q: 'Where do I create my video invitation?', a: 'Open SNERA Invitation Studio, choose a template and check your event details in the preview before paying.' },
      { q: 'How do I share my invitation on WhatsApp?', a: 'SNERA renders your video after payment verification. When it is ready, download the MP4 from My video orders and attach it to a WhatsApp chat.' },
    );
    return faq;
  }
  if (options.current) {
    const { current, range, min, max, stock } = options;
    const label = [displayColour(current.colour), optionLabel(current.size)].filter(Boolean).join(' / ');
    const answer = !stock.length ? `${name} is currently out of stock.`
      : min !== max && label ? `In-stock options range from ${inr(min)} to ${inr(max)}. The ${label} option costs ${inr(current.price)}.`
      : `${name} costs ${range} before shipping.`;
    faq.push({ q: stock.length ? `How much does ${name} cost?` : `Is ${name} in stock?`, a: answer });
  }
  const models = devicePrices(product, options);
  if (models.length) {
    if (converterKit(product)) {
      const series = models.map(m => m.model).filter(model => /^iPhone 13\b/i.test(model));
      if (series.length && !series.some(model => /^iPhone 13$/i.test(model))) {
        faq.push({
          q: 'Can I order this converter for a standard iPhone 13?',
          a: 'There is currently no option for the standard iPhone 13. The only iPhone 13 series ' +
            (series.length === 1 ? 'option in stock is ' : 'options in stock are ') + series.join(' and ') + '.',
        });
      }
    }
    const examples = models.slice(0, 12).map(({model, min, max}) =>
      model + ' (' + inr(min) + (max > min ? '–' + inr(max) : '') + ')');
    faq.push({
      q: 'Which phone models can I order this design for?',
      a: 'In-stock options include ' + examples.join(', ') + '. Select the exact model shown in your phone settings before adding it to your cart.',
    });
  } else if (options.stock.length && !isApparel(product)) {
    const choices = [...new Set(options.stock.map(v => optionLabel(v.size)).filter(Boolean))];
    if (choices.length > 1 && choices.length <= 8 && options.min !== options.max) {
      const prices = choices.map(label => {
        const amounts = options.stock.filter(v => optionLabel(v.size) === label).map(v => v.price);
        return label + (Math.min(...amounts) < Math.max(...amounts) ? ' from ' : ' ') + inr(Math.min(...amounts));
      });
      faq.push({q: 'How does the price vary by option?', a: prices.join(', ') + ' before shipping.'});
    }
  }
  if (product.fabric) faq.push({ q: `What is ${name} made of?`, a: `The listed material is ${publicMaterial(product.fabric)}.` });
  if (customisable) faq.push({ q: `How do I personalise ${name}?`, a: 'Enter your instructions at checkout or choose to send them later on WhatsApp.' });
  faq.push({ q: 'How long does delivery take?', a: `Processing takes ${POLICY.handlingDays.min}–${POLICY.handlingDays.max} business days after payment confirmation. Standard shipping in India takes an estimated ${POLICY.transitDays.min}–${POLICY.transitDays.max} business days.` });
  faq.push({
    q: 'Can I return it?',
    a: noReturns
      ? 'This item is excluded from standard returns. Please report damaged, defective or incorrect items within 48 hours of delivery.'
      : `Eligible unused items can be returned within ${POLICY.returnDays} days of delivery with the original packaging and tags intact. Contact SNERA first for return instructions.`,
  });
  return faq;
}

function faqJsonLd(faq) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}

function buildKeywords(product, name, category, colours, seo) {
  const focus = clean(seo.focusKeyword) || name.toLowerCase();
  const g = genderLabel(product.gender);
  const list = [
    focus,
    `buy ${name.toLowerCase()} online`,
    category && category.toLowerCase(),
    category && g && `${category.toLowerCase()} for ${g}`,
    ...Array.from(seo.keywords || []).map(clean),
    ...Array.from(product.tags || []).map(clean),
    ...colours.map((c) => `${c.name.toLowerCase()} ${name.toLowerCase()}`),
    BRAND.toLowerCase(),
  ].filter(Boolean);
  return unique(list).slice(0, 12);
}

/**
 * Canonical: self-referencing by default. An admin override is accepted only when it points
 * to an ACTIVE product page on this site (ctx.activeSlugs) — a stale/typo'd override must
 * never de-index a page.
 */
function resolveCanonical(product, ctx) {
  const self = absUrl(productPath(product.slug));
  const override = clean(product.seo && product.seo.canonicalUrl);
  if (!override || !ctx.activeSlugs) return self;
  try {
    const u = new URL(override);
    const site = new URL(SITE_URL);
    const m = u.pathname.replace(/\/+$/, '').match(/^\/product\/([^/]+)$/);
    if (u.origin === site.origin && m && ctx.activeSlugs.has(m[1])) return absUrl(productPath(m[1]));
  } catch (_) { /* fall through */ }
  return self;
}

// ─── Structured data ─────────────────────────────────────────────────────────
function shippingDetails(price) {
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: {
      '@type': 'MonetaryAmount',
      value: price >= POLICY.freeShippingThreshold ? 0 : POLICY.standardShippingFee,
      currency: CURRENCY,
    },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: POLICY.handlingDays.min, maxValue: POLICY.handlingDays.max, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: POLICY.transitDays.min, maxValue: POLICY.transitDays.max, unitCode: 'DAY' },
    },
  };
}

function returnPolicy(noReturns) {
  const base = { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', merchantReturnLink: absUrl('/refund-policy') };
  // RefundPolicyPage: "Sale items and customized products are not eligible for returns."
  if (noReturns) return { ...base, returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' };
  return {
    ...base,
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: POLICY.returnDays,
    returnMethod: 'https://schema.org/ReturnByMail',
    // RefundPolicyPage §6: return shipping is borne by the customer (unless damaged/defective).
    returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
  };
}

// In a large group, describe each shipping rate and the returns policy once.
// A local JSON-LD @id lets all other offers reference that same policy.
function offerFor(url, variant, noReturns, policies, digital) {
  const { price, comparePrice, inStock } = variant;
  const share = (key, getPolicy) => {
    if (!policies) return getPolicy();
    const id = `#${key}`;
    if (policies.has(id)) return { '@id': id };
    policies.add(id);
    return { '@id': id, ...getPolicy() };
  };
  return {
    '@type': 'Offer',
    url,
    priceCurrency: CURRENCY,
    price,
    ...(comparePrice > price ? { priceSpecification: {
      '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/StrikethroughPrice',
      priceCurrency: CURRENCY, price: comparePrice,
    } } : {}),
    availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    seller: { '@id': ORG_ID },
    ...(digital ? {
      availableDeliveryMethod: 'http://purl.org/goodrelations/v1#DeliveryModeDirectDownload',
    } : {
      itemCondition: 'https://schema.org/NewCondition',
      shippingDetails: share(price >= POLICY.freeShippingThreshold ? 'free-shipping' : 'standard-shipping', () => shippingDetails(price)),
      hasMerchantReturnPolicy: share('returns', () => returnPolicy(noReturns)),
    }),
  };
}

function productJsonLd(product, seo, variants = getVariants(product)) {
  const id = String(product._id || product.slug);
  const name = clean(product.name);
  const apparel = isApparel(product);
  const gender = product.gender === 'Men' ? 'male' : product.gender === 'Women' ? 'female' : 'unisex';
  const priced = variants.filter(v => Number.isFinite(v.price) && v.price > 0);
  const noReturns = seo.noReturns ?? (!!priced[0]?.comparePrice || !!seo.customisable);
  const colourCount = seo.colours?.length ?? getColours(product).length;
  const frame = frameDetails(product);
  const common = {
    ...(frame?.facts.Materials ? { material: frame.facts.Materials } : {}),
    ...(frame ? { additionalProperty: Object.entries(frame.facts)
      .filter(([, value]) => !/confirm|ask for/i.test(value))
      .map(([name, value]) => ({ '@type': 'PropertyValue', name, value })) } : {}),
    '@context': 'https://schema.org',
    '@id': `${seo.url}#product`,
    name,
    description: seo.longDescription,
    url: seo.url,
    brand: { '@type': 'Brand', name: BRAND },
    ...(seo.images.length ? { image: seo.images.slice(0, 10).map(i => i.url) } : {}),
    ...(product.category ? { category: clean(product.category) } : {}),
    ...(product.fabric ? { material: publicMaterial(product.fabric) } : {}),
    mainEntityOfPage: seo.canonical || seo.url,
    ...(apparel ? { audience: { '@type': 'PeopleAudience', suggestedGender: gender } } : {}),
  };
  if (!priced.length) return { ...common, '@type': 'Product', sku: id };

  const grouped = priced.length > 1;
  const policies = grouped ? new Set() : null;
  const varyingSizes = new Set(priced.map(v => v.size)).size > 1;
  const measured = !apparel && !frame && priced.every(v => /^\d+(?:\.\d+)?(?:[-–]\d+(?:\.\d+)?)?\s*(?:mm|cm|inches|inch)$/i.test(clean(v.size)));
  const attributes = v => {
    const frameAttrs = frameOption(product, v.size)?.attributes || {};
    const color = frameAttrs.color || displayColour(v.colour) || optionColour(product, v.size);
    const size = (apparel || measured) && (varyingSizes ? clean(v.size) : optionLabel(v.size));
    return { ...frameAttrs, ...(color && {color}), ...(size && {size}) };
  };
  const productFor = v => {
    // The storefront uses its size selector for phone models and other
    // custom options as well. Only actual clothing sizes go in schema:size.
    const label = varyingSizes ? clean(v.size) : optionLabel(v.size);
    const url = variantUrl(seo.url, v, colourCount, variants.length);
    const image = v.image || seo.images[0]?.url;
    return {
      '@type': 'Product',
      sku: v.sku,
      ...attributes(v),
      ...(deviceOption(product, label) ? { isAccessoryOrSparePartFor: { '@type':'ProductModel', name:deviceOption(product, label) } } : {}),
      ...(label && !apparel ? { additionalProperty: { '@type': 'PropertyValue', name: 'Option', value: label } } : {}),
      ...(grouped ? {
        name: [name, displayColour(v.colour), label].filter(Boolean).join(' – '),
        // Google evaluates the child Product as a merchant item in its own right.
        // Use the existing concise catalogue description and exact option labels.
        description: [seo.description || truncate(seo.longDescription, 160),
          displayColour(v.colour) ? 'Colour: ' + displayColour(v.colour) + '.' : '',
          label ? (apparel ? 'Size: ' : 'Option: ') + label + '.' : ''].filter(Boolean).join(' '),
      } : {}),
      ...(grouped && image ? { image } : {}),
      offers: offerFor(url, v, noReturns, policies, isInvitation(product)),
    };
  };
  if (!grouped) return { ...common, ...productFor(priced[0]) };
  const children = priced.map(productFor);
  const varies = ['color', 'pattern', 'size'].filter(key => {
    const values = children.map(child => clean(child[key]).toLowerCase());
    return values.every(Boolean) && new Set(values).size > 1;
  }).map(key => 'https://schema.org/' + key);
  return {
    ...common,
    '@type': 'ProductGroup',
    productGroupID: id,
    ...(varies.length ? { variesBy: varies } : {}),
    hasVariant: children,
  };
}

// Fixed custom packs have valid, orderable configurations (packPricing.js).
// The advertised prices are the standard keychain finish, excluding band upgrades.
function packProductJsonLd(pack) {
  const url = absUrl(pack.path);
  return {
    '@context': 'https://schema.org', '@type': 'Product', name: pack.name,
    description: pack.description, image: pack.images, url,
    brand: { '@type': 'Brand', name: BRAND },
    offers: Object.entries(pack.prices).map(([n, price]) => ({
      ...offerFor(url, { price, inStock: true }, true),
      name: 'Pack of ' + n,
    })),
  };
}

function breadcrumbJsonLd(crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem', position: i + 1, name: c.name, item: absUrl(c.url),
    })),
  };
}

// ─── Public builders ─────────────────────────────────────────────────────────
// Shared by the product page and Merchant feed. The feed does not need
// breadcrumbs, keywords, FAQs or a second set of variants in JSON-LD.
function productDetails(product, collection) {
  if (frameDetails(product) && product.sizes?.length > 1) {
    // The original copy describes a single cover even after choosing another variant.
    const neutral = text => text?.replace(/The preview shows (?:a silver Porsche against charcoal|the purple version in a slim black frame|the red, blue and yellow arrangement|the white car|the black option)\./g, 'Select an option to see its design preview.')
      .replace(' in the purple preview.', ' on the printed backing.');
    product = { ...(product.toObject?.() || product), description: neutral(product.description),
      seo: { ...(product.seo?.toObject?.() || product.seo), metaDescription: neutral(product.seo?.metaDescription) } };
  }
  const name = clean(product.name);
  const category = clean(product.category);
  const colours = getColours(product);
  const sizes = Array.from(new Set(product.sizes || [])).filter(s => clean(s));
  const variants = getVariants(product, colours);
  const options = buyingOptions(variants, colours);
  const images = getImages(product, colours);
  // Keep the initial photo in sync with the storefront if the default colour is sold out.
  const first = images.findIndex(i => i.url === options.current?.image);
  if (first > 0) images.unshift(...images.splice(first, 1));
  const url = absUrl(productPath(product.slug));
  // Customised gifts ask the customer for instructions at checkout (see services/orderPricing.js)
  const customisable = !['Phone Cases & Accessories', '3D Car Frames'].includes(category) && collectionGroup(collection || { name: category || name }) === 'gifts';
  const { fields, original } = catalogueText(product);
  const description = buildDescription(product, name, colours, sizes, options, fields);
  return { name, category, colours, sizes, images, variants, url, customisable, description, options, fields, original };
}

/**
 * @param {object} product  Product document / lean object
 * @param {object} ctx      { collection?: {name, slug}, activeSlugs?: Set<string> }
 */
function buildProductSeo(product, ctx = {}) {
  const { name, category, colours, sizes, images, variants, url, customisable, description, options, fields: seoFields, original } = productDetails(product, ctx.collection);
  const canonical = resolveCanonical(product, ctx);
  const indexable = !!(name && product.slug && options.priced.length) && !seoFields.noIndex && product.isActive !== false && Number.isFinite(Number(product.price)) && Number(product.price) > 0;

  const title = reviewedTitle(product.slug, buildTitle(product, name, seoFields));
  const noReturns = !!options.current?.comparePrice || customisable ||
    /\b(personali[sz]ed|customi[sz]ed|final sale|innerwear|intimate apparel)\b/i.test(`${name} ${category}`);
  const facts = buildFacts(product, category, colours, sizes, customisable, noReturns, options);
  const frame = frameDetails(product);
  const optionImages = {};
  if (frame) {
    facts.push(...Object.entries(frame.facts).map(([label, value]) => ({label, value})));
    for (const variant of variants) {
      const option = frameOption(product, variant.size);
      if (option) optionImages[variant.size] = option.image;
    }
  }
  const faq = buildFaq(product, name, customisable, noReturns, options);
  let longDescription = productCopy(original) || description;
  if (category === 'Just Mind Things' && longDescription === 'Premium cotton tee with relaxed fit and a quote on the back') {
    const material = publicMaterial(product.fabric);
    longDescription = productSearchName(product, name) + ' has a relaxed fit and a printed quote on the back.' +
      (material ? ' Fabric: ' + material + '.' : '');
  }
  // Replace only the importer's boilerplate. Keep the seller's design notes
  // and use the actual in-stock choices instead of a stale inventory dump.
  const lead = /^Explore [^\n]+? at SNERA\. Choose the available (?:options that suit your device or accessory needs|personalisation options for your design)\.(?:\s+|$)/;
  if (category === 'Phone Cases & Accessories' && lead.test(longDescription)) {
    const notes = longDescription.replace(lead, '')
      .replace(/^Available catalogue options: [^\n]+?\. Check the selected option before ordering\.(?:\s+|$)/, '')
      .split('\n\n').filter(Boolean);
    const models = devicePrices(product, options).map(m => m.model);
    const colours = unique(options.stock.map(v => optionColour(product, v.size)).filter(Boolean));
    const kit = converterKit(product);
    const summary = [productSearchName(product, name) + (options.range && options.stock.length ? ' · ' + options.range : '') + '.'];
    if (kit) {
      // One imported paragraph mixes design generations and lists stale
      // options. Keep any additional seller paragraphs and future rewrites.
      if (notes[0]?.normalize('NFKC').startsWith(kit.imported)) notes.shift();
      summary.push(kit.detail, 'This changes the appearance only. Your camera hardware stays the same.');
      longDescription = [
        summary.join(' '),
        models.length && 'Choose the exact model shown in Settings → General → About. Available models include ' + models.join(', ') + '.',
        colours.length && 'Available colours include ' + colours.join(', ') + '.',
        !options.stock.length && 'Currently out of stock.',
        ...notes,
      ].filter(Boolean).join('\n\n');
    } else {
      if (models.length) summary.push('Phone models: ' + shortList(models) + '.');
      if (colours.length) summary.push('Colours: ' + shortList(colours) + '.');
      if (/\bconverter\b/i.test(name)) summary.push('Choose the model you own. A converter changes the appearance of your phone, not its hardware.');
      else if (/\b(charger|cable)\b/i.test(name) && /charger (?:case|cover)/i.test(name)) summary.push('Check the shape and wattage of your charger before choosing a cover.');
      else if (models.length && /\b(case|cover)\b/i.test(name)) summary.push('Match your exact phone model and camera layout before ordering.');
      longDescription = [summary.join(' '), ...notes].join('\n\n');
    }
  }

  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }];
  if (ctx.collection && ctx.collection.slug) crumbs.push({ name: clean(ctx.collection.name), url: collectionPath(ctx.collection.slug) });
  crumbs.push({ name, url: productPath(product.slug) });

  const seo = {
    customisable, noReturns, facts, faq,
    ...(frame ? { optionImages } : {}),
    slug: product.slug,
    path: productPath(product.slug),
    url,
    canonical,
    indexable,
    robots: indexable ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    title,
    description,
    manualMetadata: !!(seoFields.metaTitle && seoFields.metaDescription),
    longDescription,
    h1: name,
    focusKeyword: clean(seoFields.focusKeyword) || productSearchName(product, name).toLowerCase(),
    keywords: buildKeywords(product, name, category, colours, seoFields),
    images,
    image: images[0] ? images[0].url : null,
    imageAlt: images[0] ? images[0].alt : name,
    price: options.current?.price ?? null,
    comparePrice: options.current?.comparePrice ?? null,
    currency: CURRENCY,
    inStock: options.stock.length > 0,
    colours: colours.map((c) => ({ name: c.name, hex: c.hex })),
    sizes,
    breadcrumbs: crumbs,
    og: {
      type: 'product',
      title: clean(seoFields.ogTitle) || title,
      description: clean(seoFields.ogDescription) || description,
      image: images[0] ? images[0].url : `${SITE_URL}/images/og-share.webp`,
      imageAlt: images[0] ? images[0].alt : name,
    },
  };
  seo.jsonLd = { product: productJsonLd(product, seo, variants), breadcrumb: breadcrumbJsonLd(crumbs), faq: faqJsonLd(faq) };
  return seo;
}

// The API and the static catalogue can list the same frames in different
// orders. Keep the fallback cover stable without reordering the products.
function carFrameCover(products) {
  const cars = products.filter(p => p.isActive !== false && p.slug && /\bcar frame\b/i.test(p.name) &&
    !/\b(?:(?:super|motor)[ -]?)?bikes?\b|\bmotor[ -]?cycles?\b/i.test(p.name));
  cars.sort((a, b) => a.slug.localeCompare(b.slug, 'en'));
  for (const p of cars) {
    const image = absMedia(listingCard(p).images[0]);
    if (image) return image;
  }
  return null;
}

function collectionGuide(slug, products) {
  if (!products.length) return '';
  switch (slug) {
    case '3d-car-frames':
      return 'Look for a mounted miniature if you want the car to stand out from the background. For a multi-panel print, allow space between the panels when measuring your wall.';
    case 'just-mind-things': {
      const quotes = ['Ek Din Zaroor', 'Ruka Nahi Hoon'].filter(quote =>
        products.some(p => p.isActive !== false && clean(p.name).includes(quote)));
      const example = quotes.length ? ' like ' + quotes.map(q => '“' + q + '”').join(' or ') : '';
      return 'Pick a back print' + example + '. Check the size guide against a T-shirt you like to wear for a relaxed fit.';
    }
    case 'phone-cases-accessories':
      return 'Find your model name in Settings. A Pro Max case may look like the Pro version in a photo, but the two phones need different sizes.';
    case 'digital-video-invitations':
      return 'For celebrations with several functions, check the time and venue for each one. Play the preview on a phone to see if guests have time to read every detail.';
    default:
      return '';
  }
}

/**
 * @param {object} collection  { name, slug, description, image, seo }
 * @param {object[]} products  ACTIVE products in the collection
 */
function buildCollectionSeo(collection, products = []) {
  const s = collection.seo || {};
  const name = clean(collection.name);
  const path = collectionPath(collection.slug);
  const url = absUrl(path);
  const count = products.length;

  const invitations = collection.slug === 'digital-video-invitations';
  const hasKeys = collection.slug === 'gifts' && products.some(p => /keychain/i.test(p.name));
  const frames = collection.slug === '3d-car-frames';
  const tees = collection.slug === 'outerwear' && count > 0 && products.every(p => /\b(?:t[ -]?shirts?|tees?)\b/i.test(p.name));
  const oldGiftsCopy = hasKeys && !products.some(p => /\bmugs?\b/i.test(p.name));
  const oldGiftTitle = oldGiftsCopy && clean(s.metaTitle) === 'Custom Gifts Online India | Mugs, Keychains & More | SNERA';
  const oldGiftMeta = oldGiftsCopy && clean(s.metaDescription) === 'Shop personalised gifts online at SNERA — custom photo mugs, keychains, LED lamps, showpieces and gift sets. Free shipping above ₹999 across India.';
  const title = (!oldGiftTitle && clean(s.metaTitle)) || (tees && 'Graphic T-Shirts & Oversized Tees Online in India | SNERA') || (frames && '3D Car Frames & Automotive Wall Art Online in India | SNERA') || (hasKeys && '3D Printed Keychains & Personalised Gifts in India | SNERA') || (invitations ? `Digital Video Invitations for WhatsApp | ${BRAND}` : `${name} Collection | Buy Online | ${BRAND}`);
  const sample = products.slice(0, 3).map((p) => clean(p.name)).filter(Boolean);
  const generated = tees
    ? 'Shop graphic T-shirts from SNERA. Compare the front and back prints, fit and fabric, then use the size guide to choose your tee.'
    : frames
    ? 'Browse 3D car frames and automotive wall art by model. Compare miniatures, colours and panel sets. Check the dimensions for your wall or desk.'
    : invitations
    ? 'Explore wedding, engagement and birthday video invitations for WhatsApp. Add photos and music, preview for free and buy a personalised HD MP4.'
    : count
    ? `Shop the ${BRAND} ${name} collection — ${count} ${count === 1 ? 'piece' : 'pieces'} including ${sample.join(', ')}. Free shipping above ${inr(POLICY.freeShippingThreshold)}.`
    : `The ${BRAND} ${name} collection.`;
  const supplied = clean(collection.description);
  const oldGiftIntro = oldGiftsCopy && supplied === 'Personalised gifts crafted and printed just for you — from custom photo mugs and keychains to LED lamps, showpieces, and curated gift sets. The perfect way to make any occasion memorable.';
  const intro = oldGiftIntro ? 'Choose a 3D printed keychain or a personalised gift. Compare designs and check which details you can customise before ordering.'
    : invitations && supplied === 'Personalized digital invitation videos for every celebration.' ? generated : supplied || generated;
  const description = (!oldGiftMeta && clean(s.metaDescription)) || (hasKeys
    ? 'Shop 3D printed keychains and personalised gifts in India. Browse name tags, miniature designs and bag charms, or ask SNERA about an STL file for your own print.'
    : truncate(intro, 158));
  const guide = collectionGuide(collection.slug, products);
  const cover = absMedia(s.ogImage || collection.image) || (frames && carFrameCover(products));
  const image = cover || `${SITE_URL}/images/og-share.webp`;
  const indexable = count > 0 && !s.noIndex; // thin/empty collections stay out of the index
  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }, { name, url: path }];

  return {
    slug: collection.slug, path, url, canonical: url, indexable,
    robots: indexable ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    title, description, intro, h1: name, image, count,
    ...(guide ? { guide } : {}),
    keywords: unique([name.toLowerCase(), `${name.toLowerCase()} ${BRAND.toLowerCase()}`, ...Array.from(s.keywords || []).map(clean)]).slice(0, 10),
    breadcrumbs: crumbs,
    og: { type: 'website', title: clean(s.ogTitle) || title, description: clean(s.ogDescription) || description, image, imageAlt: name },
    jsonLd: {
      breadcrumb: breadcrumbJsonLd(crumbs),
      collection: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url, name: title, description,
        ...(guide && cover ? { image: cover } : {}),
        isPartOf: { '@id': `${SITE_URL}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: count,
          itemListElement: products.slice(0, 50).map((p, i) => ({
            '@type': 'ListItem', position: i + 1, url: absUrl(productPath(p.slug)), name: clean(p.name),
          })),
        },
      },
    },
  };
}

// The homepage hero image (LCP). KEEP IN SYNC with the hero <img src> in frontend/src/pages/HomePage.jsx.
const HERO_IMAGE = process.env.HERO_IMAGE_URL || `${SITE_URL}/snera-be-you.webp`;

const HOME = {
  path: '/',
  title: 'Phone Cases, Car Frames, Fashion & Gifts India | SNERA',
  description: 'Shop graphic T-shirts, phone cases, personalised gifts, 3D printed creations and car frames online at SNERA.',
};
const SHOP = {
  path: '/shop',
  title: 'Shop Phone Cases, T-Shirts & Personalised Gifts | SNERA',
  description: 'Browse phone cases, graphic tees, car frames, 3D prints and personalised gifts. Compare designs and prices in rupees and order online across India.',
};

module.exports = {
  BRAND, CURRENCY, SITE_URL, ORG_ID, POLICY, ROBOTS_INDEX, ROBOTS_NOINDEX, HOME, SHOP, HERO_IMAGE,
  clean, truncate, leadingSentences, inr, round2, unique, toSlug,
  absUrl, absMedia, productPath, collectionPath,
  getColours, getImages, getVariants, variantUrl, optionLabel, imageAlt, genderLabel, isApparel, isInvitation, collectionGroup, productDetails,
  productSearchName, buildProductSeo, buildCollectionSeo, breadcrumbJsonLd, productJsonLd, packProductJsonLd, safeSlice, resolveCanonical,
};
