const { photo: cataloguePhoto } = require('./catalogueMedia');
const { frameDetails, frameOption } = require('./frameDetails');
const { listingCard, buyerDescription } = require('./catalogueCards');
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
  let alt = displayColour(colour) ? `${base} – ${displayColour(colour)}` : base;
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
    out.push({ url, colour: colourLabel(colour) || null, alt: imageAlt(product, { colour, position }) });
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
function sellableSizes(product) {
  return Array.from(new Set(product.sizes || [])).filter(s => clean(s) && !/^(true|false)$/i.test(clean(s)));
}

function getVariants(product, colours = getColours(product)) {
  const sizes = sellableSizes(product);
  // Never advertise a fabricated one-size offer after a broken import.
  if (!sizes.length && product.sizes?.length) return [];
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
        colour: colour ? colourLabel(colour.name) : null,
        size,
        price: round2(basePrice + extra),
        comparePrice: onSale ? round2(baseCompare + extra) : null,
        inStock: size ? !sold.includes(size) : true,
        image: cataloguePhoto(product.slug, frameOption(product, size)?.image || image),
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
  return /^(standard|default title|true|false)$/i.test(label) ? '' : label;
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
  if (product.slug === 'xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max' &&
      focus === 'Xmart 8K Borderless Tempered 2') {
    fields.focusKeyword = 'Xmart 8K tempered glass';
    fields.keywords = Array.from(fields.keywords || []).filter(k => ![focus.toLowerCase(), focus.toLowerCase() + ' india'].includes(clean(k).toLowerCase()));
  }
  if (converterKit(product) && /^iPhone 13–1[67] Pro Series to 2$/.test(focus)) {
    fields.focusKeyword = productSearchName(product, name).toLowerCase();
    const obsolete = [focus.toLowerCase(), focus.toLowerCase() + ' india'];
    fields.keywords = Array.from(fields.keywords || []).filter(k => !obsolete.includes(clean(k).toLowerCase()));
  }
  const tail = '\n\n' + name + '. ' + details;
  // studio() can append a disclosure after the importer's redundant summary.
  // Keep the disclosure and all seller copy, removing only the exact summary.
  const at = original.lastIndexOf(tail);
  if (at >= 0) {
    const after = original.slice(at + tail.length);
    if (!after || /^\n\n(?:Illustrative (?:case )?preview|Design preview)\./.test(after)) {
      return { fields, original: original.slice(0, at) + after };
    }
  }
  return { fields, original };
}

function productCopy(value) {
  // Keep author paragraphs while cleaning source tags and control characters.
  return String(value || '').split(/\r?\n+/).map(clean).filter(Boolean).join('\n\n');
}

// Import prompts and sample values are not verified product specifications.
function publicMaterial(value) {
  if (/enter the actual fabric composition|before publishing|only if confirmed/i.test(value || '')) return '';
  if (/^Premium 240 GSM (Bio-Washed )?Cotton (?:• )?Oversized Unisex Fit/i.test(value)) {
    return /Bio-Washed/i.test(value) ? '240 GSM bio-washed cotton' : '240 GSM cotton';
  }
  if (value === 'Cute cartoon artwork Premium oversized fit Soft 100% cotton fabric') return '100% cotton';
  return clean(value).replace(/;\s*(?:lighting component and |exact )?filament type to be confirmed\.?$/i, '').replace(/\s*\(exact filament type to be confirmed\)(?=,|\.?$)/i, '').replace(/\.+$/, '');
}

// A legacy single-colour record can have a placeholder group. Retain its
// internal selector and SKU while keeping placeholders out of shopper copy.
function colourLabel(value) {
  return /^muti-colou?r$/i.test(value) ? 'Multicolour' : value;
}

function displayColour(value) {
  const name = colourLabel(clean(value));
  return /^(?:default(?: title)?|new colou?r)$/i.test(name) ? '' : name;
}

function colourNames(colours) {
  return unique(colours.map(c => displayColour(c.name)).filter(Boolean));
}

// SEO audit 2026-12-22: targeted, descriptive titles. Preserve subsequent editor changes.
const reviewedTitles = new Map(Object.entries({
  "multi-color-silicone-suction-pads": [
    "Multi-Color Silicone Suction Pads | SNERA",
    "Silicone Suction Stickers for Phones & Mirrors | SNERA"
  ],
  "luxury-iphone-diamond-camera-ring": [
    "Luxury iPhone Diamond Camera Ring | SNERA",
    "iPhone Camera Ring with Diamond-Style Trim | SNERA"
  ],
  "g-wagon-3d-car-frame": [
    "G Wagon 3D Car Frame | SNERA",
    "G Wagon 3D Car Frame for Display | SNERA"
  ],
  "dulero-magnetic-transparent-case-for-iphone-17-17-pro-17-pro-max": [
    "Dulero Magnetic Transparent Case for iPhone 17, 17 Pro & Pro Max",
    "Dulero Clear Magnetic Case for iPhone 17, 17 Pro & Pro Max"
  ],
  "defender-3d-car-frame": [
    "Defender 3D Car Frame | SNERA",
    "Defender 3D Car Frame for Display | SNERA"
  ],
  "iphone-18-pro-18-pro-max-8k-borderless-tempered-glass": [
    "iPhone 18 Pro & 18 Pro Max 8K Borderless Tempered Glass | SNERA",
    "iPhone 18 Pro & Pro Max 8K Borderless Tempered Glass"
  ],
  "njoyny-leather-metal-magsafe-case-for-iphone-17-18-pro-series": [
    "NJOYNY Leather Metal MagSafe Case for iPhone 17/18 Pro Series",
    "NJOYNY Leather Metal MagSafe Case for iPhone 17/18 Pro"
  ],
  "beats-rugged-case-for-18-pro-iphone-18-pro-max-magsafe-protective-cover": [
    "Beats Rugged Case for 18 Pro & Pro Max – MagSafe Protective Cover",
    "Beats Rugged MagSafe Case for iPhone 18 Pro & Pro Max"
  ],
  "njoyny-clear-magsafe-case-for-iphone-18-pro-18-pro-max-design-2": [
    "NJOYNY Clear MagSafe Case for iPhone 18 Pro & Pro Max – Design 2",
    "NJOYNY Clear MagSafe Case – iPhone 18 Pro & Pro Max, No. 2"
  ],
  "dark-brown-silicone-case-for-iphone-16-16-plus-16-pro-16-pro-max": [
    "Dark Brown Silicone Case for iPhone 16, 16 Plus, 16 Pro & Pro Max",
    "Dark Brown Silicone Case – iPhone 16, Plus, Pro & Pro Max"
  ],
  "snera-bhai-tu-bol-tee-1": [
    "Bhai Tu Bol Tee | SNERA",
    "Bhai Tu Bol Graphic T-Shirt | SNERA"
  ],
  "xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max": [
    "Xmart 8K Borderless Tempered Glass for iPhone 18 Pro & 18 Pro Max",
    "Xmart 8K Tempered Glass for iPhone 18 Pro & Pro Max"
  ],
  "wine-red-silicone-case-for-iphone-16-16e-16-plus-16-pro-16-pro-max": [
    "Wine Red Silicone Case for iPhone 16, 16E, 16 Plus, 16 Pro & Pro Max",
    "Wine Red Case – iPhone 16, 16e, Plus, Pro & Pro Max"
  ],
  "bmw-m8-3d-car-frame": [
    "BMW M8 3D Car Frame | SNERA",
    "BMW M8 3D Car Frame for Display | SNERA"
  ],
  "njoyny-fabric-military-magsafe-case-for-iphone-18-pro-18-pro-max": [
    "NJOYNY Fabric Military MagSafe Case for iPhone 18 Pro & Pro Max",
    "NJOYNY Military Fabric MagSafe Case – iPhone 18 Pro/Pro Max"
  ],
  "thar-red-3d-car-frame": [
    "Thar Red 3D Car Frame | SNERA",
    "Red Thar 3D Car Frame for Display | SNERA"
  ],
  "wine-red-silicone-case-for-iphone-18-pro-18-pro-max": [
    "Wine Red Silicone Case for iPhone 18 Pro & 18 Pro Max | SNERA",
    "Wine Red Silicone Case for iPhone 18 Pro & Pro Max | SNERA"
  ],
  "wine-red-silicone-case-for-iphone-17-17-air-17-pro-17-pro-max": [
    "Wine Red Silicone Case for iPhone 17, 17 Air, 17 Pro & 17 Pro Max",
    "Wine Red Silicone Case – iPhone 17, Air, Pro & Pro Max"
  ],
  "iphone-converter-case-magsafe-compatible-13-16-pro-to-17-pro-series-adapter-back-cover": [
    "iPhone 13–16 Pro to 17 Pro Converter Case, MagSafe Compatible",
    "iPhone 13–16 Pro to 17 Pro Style Converter Case, MagSafe"
  ],
  "snera-udhaar-baaki-hai-tee-1": [
    "Udhaar Baaki Hai Tee | SNERA",
    "Udhaar Baaki Hai Graphic T-Shirt | SNERA"
  ],
  "njoyny-clear-magsafe-case-for-iphone-18-pro-18-pro-max-design-1": [
    "NJOYNY Clear MagSafe Case for iPhone 18 Pro & Pro Max – Design 1",
    "NJOYNY Clear MagSafe Case – iPhone 18 Pro & Pro Max, No. 1"
  ],
  "cartoon-3d-pokemon-charger-case-for-iphone-18w-20w-with-cable-protector": [
    "3D Pokémon Charger Case for iPhone 18W/20W with Cable Protector",
    "3D Pokémon iPhone Charger Case & Cable Guard, 18W/20W"
  ],
  "trendy-polka-dot-phone-case-with-charm-iphone-13-to-17-pro-max": [
    "Trendy Polka Dot Phone Case with Charm – iPhone 13 to 17 Pro Max",
    "Polka Dot Case with Charm for iPhone 13 to 17 Pro Max"
  ],
  "iphone-18-pro-iphone-18-pro-max-premium-silicone-case": [
    "iPhone 18 Pro & iPhone 18 Pro Max Premium Silicone Case | SNERA",
    "iPhone 18 Pro & Pro Max Premium Silicone Case | SNERA"
  ],
  "midnight-lantern-glow-glass-case-starry-night-aesthetic-cover": [
    "Midnight Lantern Glow Glass Case – Starry Night Aesthetic Cover",
    "Midnight Lantern Glow Glass Case – Starry Night | SNERA"
  ],
  "brother-sister-phone-case-raksha-bandhan-special-transparent-case": [
    "Brother Sister Phone Case",
    "Brother Sister Phone Case | SNERA"
  ],
  "njoyny-iphone-17-18-pro-metal-magsafe-ring-stand-case": [
    "NJOYNY iPhone 17/18 Pro Metal MagSafe Ring Stand Case | SNERA",
    "NJOYNY iPhone 17/18 Pro Metal MagSafe Ring Stand Case"
  ],
  "techwoven-magsafe-case-for-iphone-18-pro-18-pro-max": [
    "TechWoven MagSafe Case for iPhone 18 Pro & 18 Pro Max | SNERA",
    "TechWoven MagSafe Case for iPhone 18 Pro & Pro Max"
  ],
  "bmw-m-badge-keychain": [
    "BMW M Badge Keychain | SNERA",
    "BMW M Badge Keychain for Car Keys | SNERA"
  ],
  "luxury-z-shape-metal-case-for-iphone-magsafe-compatible-full-protection": [
    "Z Shape Metal Case for iPhone",
    "Z Shape Metal Case for iPhone | SNERA"
  ],
  "pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover": [
    "Pitaka MagSafe Case for iPhone – Ultra Slim Aramid Fiber Cover",
    "Pitaka Slim Aramid Fiber MagSafe Case for iPhone"
  ],
  "fashion-magsafe-matte-case-for-iphone-17-air-17-pro-17-pro-max": [
    "Fashion MagSafe Matte Case for iPhone 17, Air, 17 Pro & Pro Max",
    "Matte MagSafe Case for iPhone 17, Air, 17 Pro & Pro Max"
  ],
  "snera-ek-din-zaroor-tee-1": [
    "Ek Din Zaroor Tee | SNERA",
    "Ek Din Zaroor Graphic T-Shirt | SNERA"
  ],
  "vexo-magsafe-silicone-case-with-metal-camera-protection": [
    "VEXO MagSafe Silicone Case with Metal Camera Protection | SNERA",
    "VEXO MagSafe Silicone Case with Metal Camera Guard"
  ],
  "personalized-name-butterfly-girl-phone-case-custom-floral-cover": [
    "Personalized Name Butterfly Girl Phone Case – Custom Floral Cover",
    "Butterfly Girl Floral Phone Case with Custom Name | SNERA"
  ],
  "floral-girl-with-flower-basket-personalized-name-phone-case": [
    "Floral Girl with Flower Basket – Personalized Name Phone Case",
    "Flower Basket Girl Phone Case with Custom Name | SNERA"
  ],
  "kitten-nfc-keychain": [
    "Kitten NFC Keychain | SNERA",
    "Kitten NFC Keychain for Bags & Keys | SNERA"
  ],
  "i-love-you-keychain": [
    "I Love You Keychain | SNERA",
    "I Love You Keychain for Bags & Keys | SNERA"
  ],
  "gta-v-wasted-keychain": [
    "GTA V Wasted Keychain | SNERA",
    "GTA V Wasted Keychain for Bags & Keys | SNERA"
  ],
  "gta-v-busted-keychain": [
    "GTA V Busted Keychain | SNERA",
    "GTA V Busted Keychain for Bags & Keys | SNERA"
  ],
  "mini-chair-keychain": [
    "Mini Chair Keychain | SNERA",
    "Mini Chair Keychain for Bags & Keys | SNERA"
  ],
  "red-spider-keychain": [
    "Red Spider Keychain | SNERA",
    "Red Spider Keychain for Bags & Keys | SNERA"
  ],
  "carrot-fidget-toy": [
    "Carrot Fidget Toy | SNERA",
    "Carrot Fidget Toy for Desk Breaks | SNERA"
  ],
  "pizza-slice-keychain": [
    "Pizza Slice Keychain | SNERA",
    "Pizza Slice Keychain for Bags & Keys | SNERA"
  ],
  "iphone-leather-wallet": [
    "iPhone Leather Wallet | SNERA",
    "Leather Wallet for iPhone | SNERA"
  ],
  "iphone-u1-metal-stand-case-with-camera-lens-back-cover": [
    "iPhone U1 Metal Stand Case With Camera Lens Back Cover | SNERA",
    "iPhone U1 Metal Stand Case with Camera Lens Cover"
  ],
  "alpin-loop-for-apple-watch-rugged-stylish-band-for-adventurers": [
    "Alpin Loop for Apple Watch",
    "Alpin Loop for Apple Watch | SNERA"
  ],
  "3d-tom-charger-cover-for-iphone-18w-20w-with-spiral-cable-protector": [
    "3D Tom Charger Cover for iPhone 18W/20W with Spiral Cable Protector",
    "3D Tom iPhone Charger Cover & Spiral Cable Guard, 18W/20W"
  ],
  "iphone-16-series-u1-metal-stand-case-with-camera-lens-protection": [
    "iPhone 16 Series U1 Metal Stand Case with Camera Lens Protection",
    "iPhone 16 Series U1 Metal Stand Case with Lens Guard"
  ],
  "nillkin-super-frosted-shield-pro-case-for-samsung-galaxy": [
    "Nillkin Super Frosted Shield Pro Case for Samsung Galaxy | SNERA",
    "Nillkin Super Frosted Shield Pro Case for Samsung Galaxy"
  ],
  "3d-heart-embossed-soft-silicone-case-for-iphone-11-to-18-series": [
    "3D Heart Embossed Soft Silicone Case for iPhone (11 to 18 Series)",
    "3D Heart Silicone Case for iPhone 11 to 18 Series"
  ],
  "iphone-converter-case-magsafe-compatible-13-16-pro-to-17-pro-series-adapter-back-cover-with-apple-logo": [
    "iPhone 13–16 Pro to 17 Pro Converter Case, MagSafe Compatible with Apple Logo",
    "iPhone 13–16 Pro to 17 Pro Style MagSafe Case – Apple Logo"
  ],
  "personalized-floral-girl-phone-case-custom-name-aesthetic-cover": [
    "Personalized Floral Girl Phone Case – Custom Name Aesthetic Cover",
    "Personalised Floral Girl Phone Case with Name | SNERA"
  ],
  "personalized-pink-bow-girl-phone-case-with-name-floral-aesthetic-cover": [
    "Personalized Pink Bow Girl Phone Case with Name – Floral Cover",
    "Pink Bow Girl Floral Phone Case with Custom Name | SNERA"
  ],
  "beats-kickstand-case-with-magsafe-for-iphone-17-pro-iphone-17-pro-max": [
    "Beats Kickstand Case with MagSafe for iPhone 17 Pro & Pro Max",
    "Beats MagSafe Kickstand Case for iPhone 17 Pro & Pro Max"
  ],
  "fifa-world-cup-edition-phone-case-for-iphone-13-14-15-16-17-series": [
    "FIFA World Cup Edition Phone Case for iPhone 13, 14, 15, 16 & 17 Series",
    "FIFA World Cup Phone Case for iPhone 13 to 17 Series"
  ],
  "personalized-couple-illustration-phone-case-for-iphone-android": [
    "Personalized Couple Illustration Phone Case for iPhone & Android",
    "Custom Couple Illustration Case for iPhone & Android"
  ],
  "snera-mind-nahi-karta-tee-1": [
    "Mind Nahi Karta Tee | SNERA",
    "Mind Nahi Karta Graphic T-Shirt | SNERA"
  ],
  "personalized-football-boy-name-phone-case-for-iphone-android-custom-sports-cover": [
    "Personalized Football Boy Name Phone Case for iPhone & Android",
    "Football Boy Name Case for iPhone & Android | SNERA"
  ],
  "personalized-name-girl-floral-phone-case-custom-phone-cover": [
    "Personalized Name Girl Floral Phone Case – Custom Phone Cover",
    "Girl Floral Phone Cover with Personalised Name | SNERA"
  ],
  "iphone-18-17-pro-series-clear-anti-yellow-magsafe-case": [
    "iPhone 18/17 Pro Series Clear Anti-Yellow MagSafe Case | SNERA",
    "iPhone 18/17 Pro Series Clear Anti-Yellow MagSafe Case"
  ],
  "personalized-couple-name-phone-case-romantic-hug-design": [
    "Personalized Couple Name Phone Case – Romantic Hug Design | SNERA",
    "Romantic Hug Phone Case with Couple Names | SNERA"
  ],
  "snera-struggle-ki-story-tee-1": [
    "Struggle Ki Story Tee | SNERA",
    "Struggle Ki Story Graphic T-Shirt | SNERA"
  ],
  "snera-meri-kaun-sunega-tee-1": [
    "Meri Kaun Sunega Tee | SNERA",
    "Meri Kaun Sunega Graphic T-Shirt | SNERA"
  ],
  "snera-papa-ko-proud-tee-1": [
    "Papa Ko Proud Tee | SNERA",
    "Papa Ko Proud Graphic T-Shirt | SNERA"
  ],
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
    !/^iPhone 13 Plus$/i.test(part) &&
    /^(?:iPhone|Samsung(?: Galaxy)?|Galaxy(?= [a-z]?[0-9])|Google Pixel|Pixel|OnePlus|Redmi|Nothing Phone|Vivo|Oppo|Realme)\s+[a-z0-9]+(?:[ .+-][a-z0-9]+)*$/i.test(part)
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
  'light rainbow', 'pink rainbow',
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
  if (category) facts.push({ label: 'Category', value: collectionLabel(category) });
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
  const fabric = publicMaterial(product.fabric);
  if (fabric) facts.push({ label: 'Material', value: fabric });
  if (product.careInstructions) facts.push({ label: 'Care', value: clean(product.careInstructions) });
  if (options.range) facts.push({ label: 'Price', value: options.range });
  if (customisable) facts.push({ label: 'Personalisation', value: 'Enter your instructions at checkout or choose to send them later on WhatsApp.' });
  facts.push({ label: 'Shipping', value: `Standard shipping in India costs ${inr(POLICY.standardShippingFee)} and is free on orders of ${inr(POLICY.freeShippingThreshold)} or more.` });
  facts.push({ label: 'Returns', value: noReturns ? 'This item is excluded from standard returns.' : `Eligible items may be returned within ${POLICY.returnDays} days of delivery, unused and in the original packaging with tags intact.` });
  return facts;
}

const accessoryAnswers = new Map([
  ['multi-color-silicone-suction-pads', {
    q: 'Will a silicone suction sticker hold my phone on a mirror?',
    a: 'A clean, dry, flat mirror gives the cups a better seal than a textured wall. Keep one hand under the phone while checking the grip. If a cup lifts or the phone slides, remove it and use a stand instead.',
  }],
  ['luxury-iphone-diamond-camera-ring', {
    q: 'Will this iPhone camera ring fit under my case?',
    a: 'Look at the camera opening on your current case. Separate holes around each lens can leave little room for decorative trim. Check the exact iPhone model and ring clearance before fitting it, especially if you already use lens protectors.',
  }],
  ['xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max', {
    q: 'Which Xmart 8K tempered glass size should I choose?',
    a: 'Use the full model name in Settings → General → About. Pro and Pro Max have different screen sizes. Check that your case lip clears the edge of the glass before you take off the protective film.',
  }],
  ['dulero-magnetic-transparent-case-for-iphone-17-17-pro-17-pro-max', {
    q: 'Which Dulero iPhone 17 case matches my phone?',
    a: 'Match the full device name to the option on this page. Check the camera opening and button positions for your model. The magnetic ring on the back alone does not identify the size.',
  }],
  ['airpods-pro-pro-2-cartoon-cover', {
    q: 'Does the cartoon cover replace my AirPods charging case?',
    a: 'The cartoon cover fits over your existing charging case. Keep the original case to store and charge your earbuds. If you have a replacement case, check its shape and openings against the cover before choosing the Pro or Pro 2 version.',
  }],
  ['spigen-rugged-armor-airpods-pro-cover', {
    q: 'How do I check the fit of the Spigen Rugged Armor cover?',
    a: 'Line up the charging port with the opening in the cover before pressing the case into place. Check that the lid opens fully and that your usual cable plugs in without force. A wide cable housing can touch the edge of the cutout even when the connector is correct.',
  }],
  ['premium-silicone-iphone-case-77-colors', {
    q: 'Can I choose any of the 77 colours for my iPhone?',
    a: 'The number describes the full colour range. Start with the exact iPhone model you own and check which shades you can select for it. To match an existing accessory, send SNERA a photo in natural light and ask which available shade is closest.',
  }],
]);

function buildFaq(product, name, customisable, noReturns, options) {
  const faq = [];
  const questions = require('./buyerQuestions');
  if (Object.hasOwn(questions, product.slug)) {
    const [q,a] = questions[product.slug];
    faq.push({q,a});
  }
  if (isInvitation(product)) {
    if (options.stock.length) faq.push({
      q: 'What is included in the price?',
      a: `The preview is free. The one-time price of ${options.range} covers one personalised HD MP4 without the preview watermark.`,
    });
    faq.push(
      { q: 'How do I check the price of my video design?', a: 'Choose your design in Invitation Studio. Preview it for free, then check the HD MP4 price for that template before payment. A custom film has a separate quote.' },
      { q: 'Where do I create my video invitation?', a: 'Open SNERA Invitation Studio, choose a template and check your event details in the preview before paying.' },
      { q: 'What should I check in my wedding video preview?', a: 'Watch the full preview on a phone. Check the spelling of both names, event date, venue and photo crops before paying for the finished MP4.' },
      { q: 'How do I share my invitation on WhatsApp?', a: 'SNERA renders your video after payment verification. When it is ready, download the MP4 from My video orders and attach it to a WhatsApp chat.' },
    );
    return faq;
  }
  if (options.current) {
    const { current, range, min, max, stock } = options;
    const label = [displayColour(current.colour), optionLabel(current.size)].filter(Boolean).join(' / ');
    const answer = !stock.length ? `${name} is currently out of stock. Ask us to check availability before planning your order.`
      : min !== max && label ? `In-stock options range from ${inr(min)} to ${inr(max)}. The ${label} option costs ${inr(current.price)}.`
      : `${name} costs ${range} before shipping.`;
    faq.push({ q: stock.length ? `How much does ${name} cost?` : `Is ${name} in stock?`, a: answer });
    if (stock.length) {
      const totals = stock.map(({price}) => round2(price + (price >= POLICY.freeShippingThreshold ? 0 : POLICY.standardShippingFee)));
      const low = Math.min(...totals), high = Math.max(...totals);
      const estimate = low === high ? inr(low) : inr(low) + ' to ' + inr(high) + ', depending on the option';
      // Compare delivered totals, not sticker prices. A higher priced option
      // can cost less delivered when it crosses the free shipping threshold.
      const breakdown = (i) => {
        const v = stock[i];
        const option = [displayColour(v.colour), optionLabel(v.size)].filter(Boolean).join(' / ');
        const cost = v.price >= POLICY.freeShippingThreshold
          ? inr(v.price) + ' with free standard shipping'
          : inr(v.price) + ' + ' + inr(POLICY.standardShippingFee) + ' shipping = ' + inr(totals[i]);
        return (option && low !== high ? option + ' · ' : '') + cost;
      };
      const examples = low !== high
        ? [breakdown(totals.indexOf(low)), breakdown(totals.indexOf(high))].join('. ')
        : breakdown(0);
      faq.push({
        q: 'How much is one item with standard shipping in India?',
        a: `For one ${name}, the estimated total is ${estimate}. ${examples}. These prices are before discounts. Check the final amount at checkout.`,
      });
    }
  }
  if (product.category === 'Phone Cases & Accessories' && accessoryAnswers.has(product.slug)) {
    faq.push({ ...accessoryAnswers.get(product.slug) });
  }
  if (product.slug === '3d-printed-hanuman-chalisa-mini-book-keychain') {
    faq.push({
      q: 'Does the Hanuman Chalisa book keychain open?',
      a: 'Yes. The 3D-printed miniature book folds open and attaches to keys or a bag. If you need readable verses inside, ask SNERA to confirm the interior before ordering.',
    });
  }
  if (product.category === 'Gifts' && /keychain|keyring/i.test(name) && /3d[ -]?print/i.test(name)) {
    faq.push({
      q: 'Does this keychain come with an STL file?',
      a: product.slug === '3d-printed-hanuman-chalisa-mini-book-keychain'
        ? 'This order is for the physical keychain. If you have a 3D printer, the separate digital kit includes STL and 3MF files.'
        : 'The order is for the physical keychain. To print your own, use Request an STL file and share the design and dimensions. SNERA confirms availability, permissions and pricing separately.',
    });
  }
  const frame = frameDetails(product);
  if (frame) {
    const { Format, Materials, Dimensions, Depth, Mounting, 'Model scale': scale } = frame.facts;
    const format = Format || Materials;
    if (format) faq.push({
      q: `What comes with ${name}?`,
      a: `${format}.${scale ? ' Model scale: ' + scale + '.' : ''}`,
    });
    if (Dimensions) faq.push({
      q: `How much space do I need to display ${name}?`,
      a: [Dimensions, Depth && 'Frame depth: ' + Depth, Mounting]
        .filter(Boolean).map(text => text.replace(/\.?$/, '.')).join(' '),
    });
  }
  const models = devicePrices(product, options);
  if (models.length) {
    if (converterKit(product)) {
      const kit = converterKit(product);
      faq.push({
        q: 'Does this converter turn my phone into an ' + kit.design + '?',
        a: 'No. It changes the appearance of your phone. ' + kit.detail +
          ' The camera, processor and software stay the same. Choose the model you own in Settings → General → About.',
      });
      const series = models.map(m => m.model).filter(model => /^iPhone 13\b/i.test(model));
      if (series.length && !series.some(model => /^iPhone 13$/i.test(model))) {
        faq.push({
          q: 'Can I order this converter for a standard iPhone 13?',
          a: 'There is currently no option for the standard iPhone 13. The only iPhone 13 series ' +
            (series.length === 1 ? 'option in stock is ' : 'options in stock are ') + series.join(' and ') + '.',
        });
      }
    }
    const converter = converterKit(product) ||
      (product.category === 'Phone Cases & Accessories' &&
        /^iphone-converter-case-magsafe-compatible-13-16-pro-to-17-pro-series-adapter-back-cover(?:-with-apple-logo)?$/.test(product.slug) &&
        /17 Pro/i.test(name) && {design:'iPhone 17 Pro'});
    const examples = models.slice(0, converter ? models.length : 12).map(({model, min, max}) =>
      model + ' (' + inr(min) + (max > min ? '–' + inr(max) : '') + ')');
    if (converter) {
      const selected = models.find(m => m.model === 'iPhone 13 Pro') || models[0];
      const range = inr(selected.min) + (selected.max > selected.min ? '–' + inr(selected.max) : '');
      const others = examples.filter((_, i) => models[i] !== selected);
      faq.push({
        q: 'What is the price of the ' + selected.model + ' to ' + converter.design + ' style converter?',
        a: 'For ' + selected.model + ', this design costs ' + range + ' before shipping.' +
          (others.length ? ' Other available models and prices include ' + others.join(', ') + '.' : '') +
          ' Select the phone you own to see the exact price for your chosen finish.',
      });
    } else faq.push({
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
  if (isApparel(product) && options.stock.length) {
    const sizesByColour = new Map();
    for (const v of options.stock) {
      const size = optionLabel(v.size);
      if (!size) continue;
      const colour = displayColour(v.colour) || '';
      if (!sizesByColour.has(colour)) sizesByColour.set(colour, new Set());
      sizesByColour.get(colour).add(size);
    }
    const rows = [...sizesByColour].map(([colour, sizes]) =>
      (colour ? colour + ': ' : '') + apparelSizes([...sizes]).join(', '));
    if (rows.length && rows.length <= 8) faq.push({
      q: 'Which sizes are available for ' + name + '?',
      a: rows.join('. ') + '. Compare the size guide with a garment you wear comfortably. Check the selected size and colour together before ordering.',
    });
  }
  const fabric = publicMaterial(product.fabric);
  if (fabric) faq.push({ q: `What is ${name} made of?`, a: `The listed material is ${fabric}.` });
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
    ...colours.filter(c => displayColour(c.name)).map((c) => `${c.name.toLowerCase()} ${name.toLowerCase()}`),
    BRAND.toLowerCase(),
  ].filter(Boolean);
  return unique(list).filter(word => !/^(?:default\s|rights-review$|snera-keychains-|keychains-source-|motor-collection-|back-print-pair$)/i.test(word)).slice(0, 8);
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
function shippingDetails(price, preOrder) {
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: {
      '@type': 'MonetaryAmount',
      value: price >= POLICY.freeShippingThreshold ? 0 : POLICY.standardShippingFee,
      currency: CURRENCY,
    },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' },
    // Prototype pre-orders have a confirmed shipping rate but no dispatch window.
    ...(!preOrder && {deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: POLICY.handlingDays.min, maxValue: POLICY.handlingDays.max, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: POLICY.transitDays.min, maxValue: POLICY.transitDays.max, unitCode: 'DAY' },
    }}),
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
function offerFor(url, variant, noReturns, policies, digital, madeToOrder, preOrder) {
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
    availability: !inStock ? 'https://schema.org/OutOfStock' : preOrder ? 'https://schema.org/PreOrder'
      : madeToOrder ? 'https://schema.org/OnlineOnly' : 'https://schema.org/InStock',
    seller: { '@id': ORG_ID },
    ...(digital ? {
      availableDeliveryMethod: 'http://purl.org/goodrelations/v1#DeliveryModeDirectDownload',
    } : {
      itemCondition: 'https://schema.org/NewCondition',
      shippingDetails: share(price >= POLICY.freeShippingThreshold ? 'free-shipping' : 'standard-shipping', () => shippingDetails(price, preOrder)),
      hasMerchantReturnPolicy: share('returns', () => returnPolicy(noReturns)),
    }),
  };
}

// Both the store and the shopping feed must use the same verified option.
// Models and generic labels such as "other" carry no colour information.
function variantColour(product, variant) {
  return frameOption(product, variant.size)?.attributes?.color ||
    displayColour(variant.colour) || optionColour(product, variant.size);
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
    ...(product.category ? { category: collectionLabel(product.category) } : {}),
    ...(publicMaterial(product.fabric) ? { material: publicMaterial(product.fabric) } : {}),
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
    const color = variantColour(product, v);
    const size = (apparel || measured) && (varyingSizes && !/^(true|false)$/i.test(clean(v.size)) ? clean(v.size) : optionLabel(v.size));
    return { ...frameAttrs, ...(color && {color}), ...(size && {size}) };
  };
  const productFor = v => {
    // The storefront uses its size selector for phone models and other
    // custom options as well. Only actual clothing sizes go in schema:size.
    const label = varyingSizes && !/^(true|false)$/i.test(clean(v.size)) ? clean(v.size) : optionLabel(v.size);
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
          label ? (apparel ? 'Size: ' : 'Option: ') + label + '.' : '',
          seo.imageNotice || ''].filter(Boolean).join(' '),
      } : {}),
      ...(grouped && image ? { image } : {}),
      offers: offerFor(url, v, noReturns, policies, isInvitation(product), seo.madeToOrder, seo.preOrder),
    };
  };
  if (!grouped) {
    const item = productFor(priced[0]);
    if (common.additionalProperty && item.additionalProperty) {
      item.additionalProperty = [...common.additionalProperty, item.additionalProperty];
    }
    return { ...common, ...item };
  }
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
// Present apparel sizes consistently without reordering variants or changing the default SKU.
function apparelSizes(sizes) {
  const order = ['XS','S','M','L','XL','XXL','XXXL'];
  return sizes.every(size => order.includes(size))
    ? [...sizes].sort((a,b) => order.indexOf(a) - order.indexOf(b)) : sizes;
}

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
  const sizes = isApparel(product) ? apparelSizes(sellableSizes(product)) : sellableSizes(product);
  const variants = getVariants(product, colours);
  const options = buyingOptions(variants, colours);
  const images = getImages(product, colours);
  // Keep the initial photo in sync with the storefront if the default colour is sold out.
  const first = images.findIndex(i => i.url === options.current?.image);
  if (first > 0) images.unshift(...images.splice(first, 1));
  const url = absUrl(productPath(product.slug));
  // Customised gifts ask the customer for instructions at checkout (see services/orderPricing.js)
  const customisable = !['Phone Cases & Accessories', '3D Car Frames'].includes(category) && collectionGroup(collection || { name: category || name }) === 'gifts';
  const { fields, original: source } = catalogueText(product);
  const original = buyerDescription(category, source);
  const description = buildDescription(product, name, colours, sizes, options, fields);
  return { name, category, colours, sizes, images, variants, url, customisable, description, options, fields, original, shippingCopyUpdated: source !== original };
}

/**
 * @param {object} product  Product document / lean object
 * @param {object} ctx      { collection?: {name, slug}, activeSlugs?: Set<string> }
 */
const reviewedBuyerGuides = Object.freeze({
  "minecraft-totem-of-undying-keychain": "The Totem of Undying gives a Minecraft player a recognisable inventory item to carry. Choose this design over the pixel heart if the totem itself is a favourite game reference. For a matching pair of bags, give each player a different item so they can identify theirs quickly.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "goku-black-orange-vertical-graphic-t-shirt-1": "The vertical orange composition draws the eye along the length of the shirt. Compare it with the red Goku artwork if you prefer a more compact graphic. Try the preview at phone size to judge how the figure reads from a distance.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "goku-black-red-graphic-t-shirt-1": "If you prefer red accents to the orange vertical Goku print, compare the two graphics at the same scale. A dark overshirt may change how much of the figure shows when worn open.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "snera-bhai-tu-bol-tee-1": "“Bhai Tu Bol” reads like the start of a conversation between friends. For a group gift, match the line to the friend who usually gets called first when someone needs advice. Check how the words are arranged in the design photo.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "evil-eye-double-charm-keychain": "The two charms let the eye motif move against a second shape. Look at their relative lengths in the photos and consider where they will hang when the zip is closed. A side pocket keeps the pair visible without competing with another large charm.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "snera-udhaar-baaki-hai-tee-1": "“Udhaar Baaki Hai” turns an unpaid tab into a running joke. For a reunion, pair it with a note about a shared canteen bill or a memorable outing. Check whether the wording will show in your planned group photo.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "pain-akatsuki-graphic-t-shirt": "Pain’s Akatsuki motif gives this graphic a different emphasis from a shirt that only carries a series logo. Look at the character detail and surrounding space before choosing a colour. For a gift, ask which character the fan follows and compare that with the image on the shirt.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "shaun-the-sheep-figure-keychain": "A Shaun figure can mark the zip of a craft pouch or a travel bag. Check how the head and feet project from the figure before deciding where to attach it. An outside loop with room around it helps keep the silhouette visible against the fabric.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "why-not-me-goku-t-shirt-1": "The question in “WHY NOT ME!” makes this Goku design a good fit for a personal goal or a friendly challenge. Choose it for someone who enjoys wearing a message as well as character artwork.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "minecraft-tnt-cube-keychain": "A TNT block makes a different Minecraft reference from a Creeper face. The cube shape can help you find a particular zip by touch. If the bag goes inside another bag, allow for the depth of the block and avoid squeezing it between hard items.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "chaos-kitty-oversized-t-shirt": "Pair the Chaos Kitty print with a plain bottom if you want the illustration to stand out. Check the hem length against your favourite loose tee.",
  "midnight-lantern-glow-glass-case-starry-night-aesthetic-cover": "The lantern and night sky are the artwork theme. Check the product photos for the printed effect before choosing a phone model.",
  "iphone-7-plus-silicone-case": "iPhone 7 Plus has a wider body and a different rear camera opening from iPhone 7. Check for the word Plus in the model name. Compare the camera aperture with any lens accessory you already use.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "krishna-flute-and-peacock-feather-showpiece": "Place the flute and feather against a simple background where their outlines can be seen separately. For a small prayer shelf, measure the space between neighbouring items and allow room to lift the piece out for dusting without catching either detail.\n\nIf giving this as a housewarming present, ask whether the recipient has a dedicated display niche. The width of the widest detail matters as much as the footprint of the base.",
  "mini-stethoscope-keychain": "A miniature stethoscope is a way to mark a graduation, first posting or new clinic. Pair it with a short note naming the occasion. It is a decorative accessory, so keep it on personal keys or a bag away from working instruments and check workplace rules before using it on a uniform.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "minecraft-creeper-keychain": "The Creeper design uses a character reference instead of a block of text. A plain background makes the facial pattern easier to pick out. For siblings with similar backpacks, pair this with the TNT cube or pixel heart so each person has a different marker.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "iphone-8-silicone-case": "The standard iPhone 8 uses a smaller case than the 8 Plus. Check the rear camera area and the position of the side switch before fitting. If the phone has a screen guard, make sure the case lip does not lift its edges.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-6-silicone-case": "For an iPhone 6, confirm the exact name in Settings before comparing finishes. The 6 Plus is larger, and a similar-looking phone from another generation may place its controls differently. Check that the lower opening leaves space for the headphone plug and the charging lead you actually use.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "bmw-m-badge-keychain": "The M badge puts the lettering first. Choose it over the round BMW design if the recipient prefers the motorsport reference. For a car key, check the opening on the fob and whether a second ornament would brush against the buttons when you hold it.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "pen-and-keychain-gift-set": "For a first job or graduation, the pen and keychain mark two everyday moments, signing a document and picking up a new set of keys. Check whether the selected set allows separate names on the two items before planning an inscription.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "mini-gym-dumbbell-keychain": "A miniature dumbbell can mark the zip on a gym bag or distinguish a locker key from house keys. Compare the two ends with the flatter weight plate design. The dumbbell shape works best where there is space for it to turn.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "ak-47-silhouette-keychain": "This decorative silhouette uses the outline as its main detail. Check the length in relation to the pocket or pouch where you plan to carry it. A long narrow charm may catch in loose mesh. Consider venue rules on replica shapes before attaching it to a bag used for travel or school.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "minecraft-pixel-heart-keychain": "The pixel heart is a subtler gaming reference than a full game title. Pair two hearts for matching bags, or combine it with a different Minecraft symbol to make the bags easy to tell apart. The stepped outline stands out best against a solid fabric.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "bitten-chocolate-bar-keychain": "A missing bite distinguishes this chocolate bar charm from a plain rectangular tag. Attach it to a lunch bag zip or a café loyalty card ring. Keep the decoration separate from real snacks, especially when giving it as part of a chocolate hamper.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "new-balance-mini-trainer-keychain": "The trainer shape suits a running club gift or a marker for a shoe bag. Match the design to a favourite pair by checking the side view and sole in the product photos. If you want a taller shoe silhouette, compare it with the high top design.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "flexi-dolphin-keychain": "The dolphin’s flexible shape makes the tail part of the design. Pick a zip where it can hang freely instead of folding sharply against a pocket seam. If you are choosing a sea-themed gift, check the side profile against the colour of the bag.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children.",
  "personalised-kettlebell-keychain": "The kettlebell handle creates a distinct outline around the personalised area. Keep the name short enough to read at keychain scale. If ordering for several training partners, pair each spelling with its option and confirm whether numbers or initials can be included.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "3d-hammer-proof-iphone-screen-protector": "The product name describes a screen protector. Check the actual phone option and front camera opening before ordering. No screen protector can guarantee a phone will survive a particular impact. Follow the fitting instructions and check touch response after installation.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-11-clear-case-with-magsafe": "The standard iPhone 11 has two rear cameras. Compare the opening with your device before choosing the clear case. A magnetic ring on a case does not add newer charging hardware to the phone.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "silicone-grip-cover-for-iphone-15-pro": "Select iPhone 15 Pro for the smaller Pro body. Check access to the Action button and the USB-C opening, especially if you use a cable with a wide plug.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-7-silicone-case": "An iPhone 7 case needs the standard body and single rear camera layout. The Plus version uses a different opening. If the phone is a hand-me-down, confirm the model in Settings instead of relying on the box. Check the mute switch and speaker openings once fitted.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "snera-ek-din-zaroor-tee-1": "“Ek Din Zaroor” fits a goal that is still a work in progress. Add a note with the specific milestone if this is a gift. Check the line breaks in the printed quote before choosing it for a photo.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "power-comes-with-responsibility-goku-t-shirt-1": "This Goku shirt pairs a character graphic with a message about responsibility. Compare the balance of text and illustration with the question-led Goku tee if the recipient has a preference for one or the other.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "black-notebook-pen-card-holder-and-keychain-gift-set": "For onboarding, check whether the card holder fits the cards the recipient uses. If names are offered, confirm whether all four pieces carry the same inscription.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "chod-de-oversized-t-shirt": "The short “Chod De” phrase works as a visual punchline. Check the exact spelling and lettering on the preview before choosing it for a friend.",
  "performance-trio-3d-car-frame": "Use the three vehicles as a group when planning the display. Compare their arrangement with a single model frame and mark the entire outer footprint on the wall before choosing a spot above a desk.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "porsche-duo-3d-car-frame": "The Porsche pair works when you want to compare two cars in one view. Check which cars and colours appear together in the selected option. Leave enough width to see both from your usual seat.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "porsche-911-gt2-rs-led-frame-night": "The Night design uses a darker setting for the GT2 RS. Check the unlit artwork as well as the illuminated view if the frame will hang in a bright room.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "red-bull-formula-1-3d-race-car-frame": "For a race fan, compare the Red Bull livery with the Apex layout. Look closely at the model and markings if matching a particular season matters to the recipient.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "bmw-s1000rr-3d-bike-frame": "The S1000RR and M1000RR are separate BMW bike designs. Check the model lettering and fairing in the photograph before ordering for a rider. A side view needs clear space across the width of the display.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "kawasaki-ninja-h2r-3d-bike-frame": "Choose the Ninja H2R by its bodywork and wheel profile. If you are creating a row of superbike frames, compare the direction each bike faces and line up the outer edges first.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "bmw-m8-led-car-frame-motorsport-stripe": "The motorsport stripe gives the M8 a directional background. Consider whether it runs towards the centre of a gallery wall or away from it.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "bentley-continental-gt-led-frame-crimson": "Crimson gives the Continental GT a warmer backdrop than the Racing Arc design. Compare both against the wall colour in daylight. Leave a clear margin around the artwork if other red pieces share the same wall.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "toyota-supra-mk5-led-frame-gold-line": "The gold line draws attention to the Supra profile. Compare the effect against the Lime design if your room already has a strong accent colour.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "porsche-911-3d-car-frame-red-track": "The red track provides a racing setting for the 911. Check the car’s orientation if matching this piece with a second Porsche print.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "luxury-car-trio-led-frame-gold": "The gold theme ties three cars together. View the complete composition at a distance before deciding whether you prefer a trio or one large vehicle as the focal point.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "porsche-911-gt2-rs-led-frame-aqua": "Aqua offers a cool colour option for a GT2 RS display. Compare it with the warmer Amber design in the lighting where you plan to hang it.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "dodge-challenger-srt-demon-170-led-frame": "Check the Demon 170 designation when choosing this Challenger for a collector. The diagonal Challenger artwork is a separate design with a different composition.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "bugatti-chiron-led-car-frame-contrast": "Compare the light and dark areas around the Chiron with the Twin Lines version. A plain section of wall lets the contrast frame the car without competing patterns.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "dodge-viper-police-led-car-frame": "The police livery distinguishes this Viper from a standard road car design. For a themed collection, compare the vehicle markings and the background together rather than judging by the model name alone.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "supercar-trio-led-car-frame-deep-box": "Allow for the depth of the box when positioning this trio beside a shallow print. Check clearance near doors or shelves.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "toyota-land-cruiser-led-car-frame": "A Land Cruiser display can anchor an off-road collection. Look at the specific body shape in the listing if you are matching a family vehicle. Choose a location where the roofline remains visible from a seat.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "mercedes-g63-led-car-frame-ember": "The Ember setting adds warmth around the G63 silhouette. Compare it with your other G Wagon artwork and avoid placing the frame where a nearby lamp reflects across the vehicle.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "bugatti-chiron-3d-car-frame-twin-lines": "Twin Lines gives the Chiron a linear backdrop. Look at how the lines meet the edge of the artwork when choosing another piece to hang alongside it.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "porsche-gt2-rs-led-car-frame-amber": "The Amber edition puts warm light around the GT2 RS. Check how the printed design looks when switched off if it will double as daytime wall art.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "dodge-challenger-demon-3d-car-frame-diagonal": "The diagonal arrangement gives the Challenger a sense of movement. Try a paper outline beside your other frames to check whether the direction of the artwork draws the eye into the group.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "kitten-nfc-keychain": "Choose the kitten design for a pet profile, a photo album or a link to a public contact page. Check that the destination opens on another phone without your account being signed in. Avoid sharing private information through a tag that others can tap.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "porsche-911-gt2-rs-3d-car-frame-centre-stripe": "The centre stripe makes a useful alignment point above a shelf. Centre the outside frame before judging the position of the car.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "bentley-3d-car-frame-racing-arc": "The curved Racing Arc graphic offers a different look from the Crimson Bentley. Check how much space surrounds the vehicle if matching the artwork with a more tightly cropped print.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "supercar-trio-3d-car-frame-slim": "A slim trio is worth comparing with the deep box version for narrow spaces. Measure the projection from the wall as well as the visible artwork and check clearance above furniture.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "formula-1-3d-race-car-frame-apex": "The Apex composition is a way to bring a race theme to a desk area. Confirm the depicted car in the listing if a specific team matters.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "pagani-huayra-3d-car-frame-carbon-black": "The Carbon Black setting uses a dark palette around the Huayra. Check whether the outline and wheels remain visible against the background in your preferred display lighting.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "mercedes-amg-3d-car-frame-black-stripe": "The black stripe creates a strong axis across the AMG artwork. Compare it with the orientation of any adjacent prints before choosing the order of a gallery row.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "toyota-supra-mk5-3d-car-frame-lime": "Lime adds a bright accent to the MK5. Use the preview to decide whether the colour will echo nearby accessories or stand out as the single bright element.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "nissan-gt-r-r35-3d-car-frame-twin-stripes": "The twin stripes emphasise the R35 body shape. Check the generation and the stripe layout if choosing a gift for a GT-R owner.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "lamborghini-aventador-svj-3d-car-frame-yellow": "The yellow Aventador makes a bright centrepiece. A neutral background beside the frame keeps the car visible when displayed with other colourful models.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "performance-car-print-single-frame": "This is a single framed print. Choose the artwork by its composition and compare it with a miniature frame if raised detail matters.",
  "superbike-trio-3d-bike-frame-led-display": "Check all three bike designs together before choosing this display. Allow enough space to see the outer bikes without a shelf edge obscuring them.\n\nBefore choosing a display location, check the power arrangement for the selected option and leave room for any cable. Measure the outside of the frame, including its depth, and confirm which fittings are supplied.",
  "bmw-m1000rr-3d-bike-frame": "The M1000RR artwork is distinct from the S1000RR frame. For a two-bike arrangement, compare the viewing angles and fairing colours so each model can be identified separately.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "performance-car-wall-art-seven-frame-set": "Lay out all seven paper outlines first. Include the gaps between frames and photograph the arrangement before deciding where each piece belongs.",
  "porsche-911-wall-art-three-panel-set": "Align the horizon across the three Porsche panels. Include two equal gaps in your width measurement before centring the complete image.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "ferrari-488-3d-car-frame-racing-red": "Racing Red makes the 488 the colour focus of a group. Compare the vehicle colour with the background if you are matching other Ferrari pieces.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "bugatti-chiron-3d-car-frame-black-gold": "The black and gold palette pairs well with a light wall. Compare the wheel and body detail with the Contrast Chiron before choosing.\n\nMark the outer dimensions with removable tape and step back to your usual viewing distance. Check whether the design you selected is a print or a mounted model, and confirm the depth and mounting details before choosing a fixing.",
  "articulated-giraffe-keychain": "The giraffe’s long neck needs room to move when the charm hangs. Try an upper bag loop with a clear drop below it. On a short zip near the base of a backpack, the head or feet could catch when the bag is put down.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children.",
  "articulated-pony-keychain": "The pony silhouette is easiest to see from the side. Choose a loop that lets the legs hang away from the zip teeth. For a riding club gift, match the design to a tack bag or a personal pouch rather than equipment used during riding.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children.",
  "articulated-skeleton-keychain": "The skeleton has a longer outline than a compact face charm. Check how far the limbs will hang from a closed pocket. A smooth fabric panel behind it makes the moving parts easier to see and reduces the chance of catching them in mesh.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children. Keep the ring above the skull so that the limbs have enough clearance.",
  "dog-quotes-nfc-set-of-six-keychain": "For a six-piece dog quote set, match each phrase to a recipient before assigning links. Confirm which designs are included and whether destinations can differ. Keep a simple list pairing each tag with its intended public page.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "articulated-flexi-fox-keychain": "The flexi fox works best where the tail can swing without hitting a hard buckle. Compare the length of the body and tail with the loop on a rucksack. A contrasting bag makes the fox shape visible even when the bag is hanging up.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children.",
  "i-love-you-keychain": "The words are the main feature of this charm. Give it with a note about the key it will share, perhaps a first flat or a new workspace. Check how the lettering reads when the ring is held upright.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "gta-v-wasted-keychain": "The Wasted design references a game screen rather than the main title. Match it with the Busted version for two different sets of keys. Choose which message each person will enjoy seeing on a bag in everyday settings before buying the pair.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "gta-v-busted-keychain": "Busted makes a companion piece to the Wasted design. If the recipient prefers a game logo to a screen message, compare the lettering version instead. Leave space on the ring for the full word to face outwards when the keys hang from a hook.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "captain-america-shield-keychain": "The shield shape is a compact alternative to a full figure. Check the central star and circular outline in the photos if choosing a design to match a backpack. A flat section of fabric lets the front face show without another charm hanging across it.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "personalised-vehicle-number-plate-keychain": "Review the registration text one character at a time. The letter O and zero can look alike at a small size. For a gift, confirm the spacing and decide whether to use a nickname instead of a real registration where others could see it.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "deadpool-mask-keychain": "The Deadpool mask focuses on the eye shapes and outline. Compare the front view with a full character charm if the recipient likes smaller designs. Keep it on a separate zip from other face charms so the expression can be read at a glance.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "iphone-16-pro-miniature-keychain": "The miniature phone is a decorative reference to the 16 Pro. Compare the rear camera layout with the 17 Pro miniature if the recipient follows different phone generations. Choose by appearance because this charm does not need to fit a handset.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "personalised-name-tag-keychain": "For a name tag on a school or travel bag, consider using initials or a first name. Check capital letters and accents carefully. Leave addresses and personal phone numbers off a tag that will hang in public.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "spinning-wheel-keychain": "The spinning wheel needs clearance around its rim. Choose an attachment where a second metal key will not sit against the moving section. Before placing it in a pocket, check that threads from the lining cannot wrap around the centre.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children.",
  "ps5-mini-console-keychain": "The mini console shape suits a gaming pouch or the zip on a controller case. Compare the console silhouette with the retro gamepad charm if the recipient collects gaming accessories. Leave enough space beside the zip so the projecting edges do not press into the case.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "custom-gym-weight-plate-keychain": "For a personal best, confirm the number and unit you want on the plate. Check whether the selected design accepts both text and figures. A short date can mark a competition if the layout allows.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "knit-texture-puppy-keychain": "The knit effect is a visual texture. Look at the detail around the ears and face to decide how it will show against your bag. If choosing a puppy gift, pair it with a photograph of the recipient’s pet for a personal touch.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "volkswagen-beetle-keychain": "The Beetle’s rounded outline distinguishes it from the Polo GT charm. Check the profile in the images if matching a favourite model or a first car. A small tag beside it can identify the spare key without covering the miniature vehicle.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "squid-game-guard-keychain": "The guard design is recognised by the face symbol and hood. Check which symbol is shown for the selected option if the recipient follows the series. A plain bag panel gives the mask a clear background and keeps the outline visible from across a room.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "folded-paper-plane-keychain": "The folded plane makes a travel reference without printing a destination. Attach it to a passport pouch or a cabin bag zip with enough room for the wing tips. Avoid using a narrow mesh loop where the pointed outline might snag while packing.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "volkswagen-polo-gt-keychain": "Choose the Polo GT outline if you want a hatchback reference. Compare the roofline and front end in the photos with the car you have in mind. If several people share a vehicle, use different charms to distinguish the main and spare keys.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "jordan-high-tops-keychain": "The high collar is a useful detail when comparing this sneaker charm with a low trainer. Check the side profile and lace pattern in the listing before matching it to a pair of shoes. Allow extra space above the shoe shape for the attachment.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "custom-meme-face-keychain": "Pick a face with a clear expression and enough space around the chin and hair. Crop out chat controls and captions unless they belong in the design. Use a photo you have permission to share and confirm how the face will be cropped.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "grand-theft-auto-lettering-keychain": "The Grand Theft Auto wordmark is the option to compare with Wasted and Busted if the recipient likes title lettering. Check the shape of the stacked text and how it will sit on a zip. A wider panel makes the complete title easier to see.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "personalised-toad-kart-keychain": "For a kart racing fan, decide whether to use a player name or a short nickname. Check the available text area beside the kart in the preview and confirm the spelling, especially if the gamer tag includes punctuation or repeated letters.\n\nFor a personalised order, send one clear reference for each item. Check the details against the selected design, including any link destination or lettering. If you are ordering a set, label the references by recipient so the right information stays with each piece. Confirm any special requests with SNERA before placing the order.",
  "mini-chair-keychain": "A tiny chair makes an unusual marker for a studio or office key. Check the legs and backrest against the space inside a pocket. If it will hang on a work bag, choose a point where the legs stay clear of loose fabric.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "red-spider-keychain": "The red spider stands out against a plain light surface. Check the spread of the legs in the product image and allow space on either side of the attachment. A bag with a smooth outer panel is a better match than a loose knitted pouch.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "carrot-fidget-toy": "The carrot shape is easy to recognise in a desk tray. Check the product photos for the way the pieces fit together before deciding how you want to handle it. Keep the item separate from food and store it away from loose stationery.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "pizza-slice-keychain": "A pizza slice makes a playful reminder of a regular meal with friends. Pair it with a handwritten invitation to the next pizza night. On a lunch bag, place the charm on the outside so the pointed end stays clear of the lining.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "hellboy-figure-keychain": "The Hellboy figure puts the character’s silhouette ahead of lettering. Look at the shape from the side as well as the front before choosing where to hang it. Give any raised details room to clear buckles, zips and other hard ornaments.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "shiva-and-trishul-keychain": "The Shiva and trishul design combines a devotional image with a distinct vertical outline. Choose an attachment where the image stays upright and away from the ground. For a gift, consider how the recipient prefers to carry or display devotional symbols.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "gyro-fidget-spinner-keychain": "A gyro design needs space around its moving sections. Separate the spinner from other keys before turning it and check that the rings can travel freely. A small pouch keeps lint and loose threads away from the gaps between the parts.\n\nCheck the joint gaps in the close-up picture. When fitting the ring, hold the attachment point rather than pulling on a moving part. If a joint catches, free it gently without twisting it past its normal range. Store it away from loose threads and keep small moving parts out of reach of young children.",
  "minecraft-lettering-keychain": "The lettering identifies the game directly, while the pixel heart and TNT designs use individual objects. Compare the width of the word with the available space on a pencil case. A single attachment point can keep the lettering facing out when the case is carried.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "superman-shield-keychain": "The angled outline of the Superman shield can help distinguish a key by touch. Compare the size of the centre emblem against the border in the photos. A plain background leaves the shape readable without a second symbol competing for attention.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "wolverine-mask-keychain": "The upper points of the Wolverine mask give this charm its outline. Check where those points will sit when the ring is clipped to a pocket. A clear drop underneath a handle helps keep them away from woven straps and zip teeth.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "x-men-wordmark-keychain": "The X-Men lettering represents the group, which can suit someone who follows several characters. Compare the wordmark with the individual Wolverine mask before choosing. A long zip panel gives the text room to hang without folding underneath the edge of a pocket.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "hand-painted-sneaker-keychain": "Look closely at the painted panels and sole before choosing a sneaker charm to match a favourite shoe. Hand finishing may vary between pieces. If a precise accent colour matters, ask for a current photo and avoid rubbing the surface against other metal accessories.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "fortnite-lettering-keychain": "The Fortnite lettering is a straightforward title reference for a gaming bag. If choosing for a group, pair each charm with a different colour zip pull to tell identical cases apart. Check the width across the lettering against the handle before attaching it.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "mini-jewellery-case-keychain": "Before carrying earrings or a ring, check the internal space and how the case closes. Test the closure while the case is empty. Use a separate secure jewellery box for valuable pieces and avoid hanging anything precious on an exposed bag zip.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "miniature-cigarette-keychain": "The miniature cigarette design is an ornamental novelty. Check the length and scale in the listing if it is intended for a themed display. Store it separately from real tobacco products and keep the small imitation item away from children.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "cigarette-storage-tube-keychain": "Check the tube’s internal dimensions and closure before deciding whether it suits a small personal item. Test it empty to see how it opens while attached to the ring. Do not assume the container seals against moisture or protects fragile contents.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "iphone-17-pro-miniature-keychain": "The camera area is a useful detail for distinguishing the 17 Pro miniature from the 16 Pro charm. Compare the back views if matching a phone enthusiast’s favourite design. It serves as a bag ornament and does not connect to a device.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "nike-air-max-1-sneaker-keychain": "For an Air Max fan, compare the sole shape and the contrasting panels in the side view. A sneaker charm can identify a shoe bag at practice. Check which colour treatment is pictured for the option you choose.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "nike-slide-sandal-keychain": "A slide has a lower profile than a high top trainer. Compare the strap and sole detail if you are matching it to a holiday bag. A loop near the handle keeps the charm visible without letting it trail below the base.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "marlboro-lettering-keychain": "The lettering is the central element of this novelty design. Check how the text fits the outline and how it reads from a distance. Consider the rules of the place where it will be displayed, especially around schools or workplaces that restrict tobacco branding.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "winged-caduceus-keychain": "The winged caduceus and miniature stethoscope offer different references for a medical graduation. Compare the wing span with the width of the intended bag strap. Check the exact symbol in the listing if the recipient has requested a particular professional emblem.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "pocket-phone-stand-keychain": "Check your phone’s thickness with its usual cover in place before choosing a stand. Test the viewing angle on a flat surface and make sure the phone sits securely before letting go. Keep the key ring clear of the support point.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "piano-keyboard-keychain": "The keyboard pattern can mark a music folder or instrument case. Compare the layout of the black and white keys with the space on the zip. Position it on an outside handle where it will not press against the instrument inside.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "gamer-question-block-keychain": "The question block references a game object rather than a controller. Choose it for someone who enjoys pixel art or classic platform games. Leave room for the corners if it will share a pocket with a phone or a pair of glasses.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "retro-gamepad-keychain": "The gamepad shape is a reference to classic controllers. Compare the button layout and directional pad in the photo if the recipient collects a particular era of games. Attach it to the outside of a controller pouch to identify the contents quickly.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "helmeted-bike-rider-keychain": "A helmeted rider marks a bike key or a spare gear pouch. Check whether the shape would swing against a painted surface if attached to the ignition key. A bag loop is a useful alternative when clearance around the controls is limited.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "winking-tongue-out-emoji-keychain": "The wink and tongue make the expression the main detail. Check that the face will sit upright on the intended attachment. For a pair of similar bags, choose a second expression or another distinctive charm so they can be identified quickly.\n\nFor a bag, compare the outline with the width of the zip panel. For keys, check how much room is left on the ring after the fob is attached. If the exact scale matters, ask for a measurement including the attachment before ordering. To keep the surface visible, position the charm beside the keys instead of between them.",
  "screw-top-pill-box-capsule-keychain": "Check the capsule dimensions and screw closure while it is empty. Do not assume it is waterproof, child resistant or suitable for medicines. Keep medication in its recommended packaging. A small folded note is an alternative use if it fits without catching in the threads.\n\nTo check the fit, measure the drop from the attachment loop to the nearest seam or pocket edge. Ask for the overall dimensions including the ring if clearance is tight. Keep a shaped charm in a separate pocket from screens and glasses. When opening a bag, pull the zip tab itself so the decoration carries no strain.",
  "personalized-video-invitation": "For a wedding with several events, prepare a list of the function names, dates, times and locations before opening the editor. For a single birthday or housewarming, give the main address more space. Watch the preview with sound off to check that guests can still follow the details. Send directions as text alongside the finished MP4 so guests can copy them into a map.",
  "silicone-grip-cover-for-iphone-15": "The standard 15 has a different rear camera opening from the 15 Pro. Check the fit around the USB-C port if you use a cable with a wide connector.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-13-pro": "For the 13 Pro, compare the triple camera opening with any lens rings you have fitted. Check the smaller Pro size before choosing a finish.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-13-mini": "The 13 mini needs the compact body size. Check the diagonal camera layout and make sure the side edges leave room for your screen protector.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-13": "For the standard 13, check both diagonal camera openings. Confirm the fit at the corners if you already use an edge-to-edge screen guard.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-leather-wallet": "Decide which cards you carry daily and check the wallet capacity before ordering. Confirm the attachment method and whether it works with your current case.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-11": "An iPhone 11 grip cover should clear the two rear cameras. Compare its edge thickness with the gap in your usual phone holder.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-12": "The iPhone 12 has flat sides. Check the camera aperture and the position of the side switch, especially if you previously used a 12 Pro case.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-12-pro-max": "Allow for the width of the 12 Pro Max when using a grip cover with a car cradle. Check access to all three rear lenses.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-14": "Check the standard 14 option if your phone has two diagonal rear cameras. The larger Plus body requires a different cover.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-14-plus": "For the 14 Plus, check the larger body size and the two rear lenses. The Pro Max option has a different camera layout.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "impact-screen-protector-for-iphone-15-pro-max": "Before applying the 15 Pro Max protector, line up the top edge and check the border against the case. Remove dust before exposing the adhesive.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-15-silicone-case-with-magsafe": "For an iPhone 15, decide whether you want a magnetic accessory on the back or a flat grip surface. Check alignment with your usual charger after fitting.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-14-silicone-case-with-magsafe": "The iPhone 14 magnetic case is designed around the standard handset. Check the camera opening and whether the edges of a magnetic wallet touch the camera area.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-14-pro": "The 14 Pro camera housing takes up more room than the standard 14. Check the cover opening against any fitted lens guards before pressing down the corners.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "silicone-grip-cover-for-iphone-11-pro": "The 11 Pro has a smaller body than the Pro Max. Check the three camera openings and side control positions before fitting the cover.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-15-pro-max-clear-case-with-magsafe": "The 15 Pro Max has a large camera area. Compare the gap between the camera edge and the magnetic accessory you plan to attach. The clear finish leaves the original phone colour visible.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-15-pro-clear-case-with-magsafe": "The 15 Pro has an Action button. Check that it remains easy to press after fitting the clear case. Try a magnetic stand in portrait and landscape orientation to check the viewing angle.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-14-pro-clear-case-with-magsafe": "A clear 14 Pro cover shows the phone finish around the magnetic ring. Check whether a separate lens protector sits inside the opening and whether a wallet lies flat below the camera housing.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-14-pro-max-clear-case-with-magsafe": "The 14 Pro Max combines a large body with a raised camera area. Check the clearance in a car mount once the cover is on. Test alignment before relying on a magnetic accessory.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-15-clear-case-with-magsafe": "The standard 15 has a USB-C port. Check your cable plug against the case opening and compare the ring position with your usual magnetic stand. Remove any trapped dust before seating the corners.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-15-plus-clear-case-with-magsafe": "For a 15 Plus, select the larger two-camera handset. Check the bottom opening with your charging cable and make sure your magnetic grip sits clear of the camera area.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-14-plus-clear-case-with-magsafe": "A 14 Plus is similar in overall scale to some Pro Max devices. Check the model name and dual camera opening. If you use a magnetic wallet, check that it sits flat without rocking.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-13-pro-max-clear-case-with-magsafe": "The 13 Pro Max has a substantial camera bump. Check the top edge of your magnetic wallet against the case opening after fitting.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-13-mini-clear-case-with-magsafe": "Space on the back of a 13 mini is limited. Check the footprint of the magnetic accessory against both the lower edge and the camera area.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-13-clear-case-with-magsafe": "The standard 13 uses diagonal rear lenses. Compare the position of the visible ring with the finish of your phone and check the alignment of any charging stand.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-12-pro-max-clear-case-with-magsafe": "For a 12 Pro Max, compare the case width with the opening of your usual mount. Check that the camera housing has enough space above any magnetic wallet.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-12-pro-clear-case-with-magsafe": "The 12 Pro and standard 12 have different rear camera arrangements. Verify all three lenses are clear and check the ring position against your charging pad before attaching other accessories.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-12-mini-clear-case-with-magsafe": "The compact 12 mini has less room for a wallet or grip. Compare the accessory dimensions with the available space below the lenses. Check for overhang at the bottom edge.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-11-pro-clear-case-with-magsafe": "The 11 Pro does not have a built-in MagSafe ring. Check the case attachment with your accessory and confirm charging compatibility separately. The magnetic case cannot upgrade the phone’s charging hardware.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "iphone-11-pro-max-clear-case-with-magsafe": "For the 11 Pro Max, check the case ring with the accessory you use. The phone predates built-in MagSafe, so verify charging behaviour separately from magnetic attachment.\n\nTo keep the phone finish visible, wipe the inside of the cover with a clean, soft cloth before installation. Check for dust around the edges in daylight. Remove the case occasionally to clean trapped grit, especially after carrying it in a pocket.",
  "silicone-grip-cover-for-iphone-15-pro-max": "The grip cover adds material around the 15 Pro Max. Check the reach of the Action button and whether the covered phone fits your usual clamp.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "iphone-8-plus-silicone-case": "Confirm the 8 Plus name and horizontal camera opening. If you already have a thick screen protector, check whether the silicone corners press against it when fitted.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "airpods-pro-pro-2-cartoon-cover": "Check the charging case generation before choosing a cartoon cover. Compare the charging port, speaker openings and lanyard attachment where present. Open the lid fully after fitting to check that the decorative portion clears the hinge.\n\nFor wireless charging, check the listed cover compatibility and try the case on your existing charging surface. Remove any hanging accessory that prevents the case from resting flat.",
  "diamonds-flower-apple-watch-strap": "Check the watch case size and your wrist measurement separately. Compare the floral detail with your preferred position for the clasp, then verify the connector is seated on both sides before wearing it.\n\nCompare the strap length with a band you already use, measuring both sections separately. Check that the fastening sits comfortably away from the underside of the watch.",
  "premium-silicone-case-for-iphone-16-pro": "The 16 Pro has a Camera Control area on the side. Compare that opening with the listing photo before fitting.",
  "multi-color-silicone-suction-pads": "Silicone suction stickers need a clean, smooth contact area. Test the pad at low height over a soft surface before using it with a phone. Avoid textured surfaces and never rely on suction alone to secure a device overhead.",
  "cute-girl-pink-floral-custom-name-soft-case": "Check the name spelling against the pink floral layout. Leave space between the lettering and the camera cutout.",
  "cute-line-art-flower-clear-soft-case-cover": "The clear areas let your handset colour show through the line art. Compare the flower outline with the finish of your phone.",
  "artlyn-grace-floral-glass-phone-case": "The floral print sits around the camera area. Check the exact device preview to see how much of the design remains visible. Check how the printed glass meets the side edges before fitting a grip.",
  "premium-silicone-iphone-case-77-colors": "Compare the colour selected in the order menu with the swatch image. Some finishes may only appear for particular models.",
  "summer-dream-frame-glass-case-ocean-fire-camp-vibe": "Look at the horizon and camp illustration in the preview for your device. The camera cutout can change how the scene is framed.",
  "barbie-fire-mood-glass-case-pink-flame-vibe-cover": "The pink flame graphic is the main contrast on this glass case. Check whether a rear grip would cover the artwork.",
  "premium-silicone-case-for-iphone-16e": "Select the 16e option for the single rear camera. Compare its opening with the photo of your phone before ordering.",
  "lito-wooden-magsafe-case": "Check the wood finish against the visible magnetic area. Confirm the exact phone option before choosing a wallet or magnetic grip. Compare grain and colour in the selected option photo. Ask for a current image if matching a particular desk accessory.",
  "iphone-17-silicone-magsafe-case": "Check the standard 17 model option and the camera opening before fitting. Confirm that your magnetic stand sits flat against the silicone.\n\nCheck the model name under Settings → General → About. Match the complete name with the selected option. If you use another protective accessory, compare its edges with the product pictures first and check for any overlap when fitting both pieces.",
  "snera-mind-nahi-karta-tee-1": "“Mind Nahi Karta” is a casual expression of reluctance. A loose layer can hide part of the sentence, so compare the text position with how you usually wear a shirt.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "personalised-3d-printed-name-pen-holder": "Measure your pen and compare it with the support shown in the chosen design. Check the available desk space and ask whether the pen is supplied before ordering.",
  "snera-struggle-ki-story-tee-1": "“Struggle Ki Story” makes a personal milestone the theme of the outfit. For a gift, write a note about a specific challenge the recipient has come through and let the printed words carry the rest.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "snera-meri-kaun-sunega-tee-1": "“Meri Kaun Sunega” can work as a familiar line between friends. Look at the position of the question in the preview and choose a colour that keeps the lettering easy to read.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "snera-papa-ko-proud-tee-1": "“Papa Ko Proud” makes sense for a graduation or a first day at work. Check whether the wording will be visible under a gown or jacket before choosing it for a celebration photo.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "snera-ladke-bhi-toot-te-hain-tee-1": "“Ladke Bhi Toot-te Hain” carries a more personal message than a casual joke tee. Choose it for someone who wants to share that sentiment publicly and check the lettering against the garment colour.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "lonely-nights-anime-graphic-t-shirt-1": "For Lonely Nights, compare the dark details of the anime illustration with your preferred shirt colour. A lighter outer layer can frame the artwork when worn open.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "personalized-led-anniversary-lamp": "Decide whether the lamp should show a wedding date or the date of the celebration. Check names in the order the couple uses and write the month in words to avoid ambiguity. Measure the display surface and check access to the power connection before choosing a spot.\n\nIf the lamp includes a photograph, keep faces away from the crop edges and choose an original image with even lighting.",
  "cat-family-hanging-leg-figurine-set": "The hanging legs need an open shelf edge. Measure the usable depth behind the edge and make sure the figures can sit without the legs resting against a drawer or door.\n\nPlace a sheet of paper under the planned arrangement to check the combined footprint before unpacking the set.",
  "decorative-hand-gesture-showpiece-set-1": "Try the hand gestures in different orders before settling on a layout. Leave space between the silhouettes so the fingers are easy to distinguish from the usual viewing angle.\n\nView the arrangement from both sides if it will sit on an open divider. Keep narrow projections clear of the edge.",
  "three-mask-face-decorative-showpiece-set": "Arrange the three faces together at eye level and check how the expressions read from the room entrance. Space them evenly and allow room to dust around each piece without disturbing its neighbours.\n\nA plain background helps the different faces stand out. Try a straight row and a shallow arc before choosing.",
  "roll-the-dice-oversized-t-shirt": "A dice theme works well for a games evening or a casual group photo. Check where the illustration falls against your usual trouser waistband and whether you want the lower edge to show when the shirt is tucked in.\n\nFor fit, measure a favourite shirt across the chest and from the shoulder to the hem. Compare those measurements with the size guide, checking whether it lists body or garment measurements. If choosing between two sizes, consider how you want the sleeves to fall and how much length you need.",
  "believe-in-him-oversized-t-shirt": "Check how the message reads from a distance. Choose a contrasting garment colour if the lettering is your priority.",
  "jai-hanuman-oversized-t-shirt": "Compare the devotional artwork with the full shirt preview to check the image placement and surrounding space.",
  "reaper-breakout-oversized-t-shirt": "The Reaper illustration has a dramatic outline. Check whether a jacket or backpack would cover the main part of the artwork.",
  "break-the-rules-oversized-t-shirt": "Use the line breaks in the slogan to judge how it will look under an open overshirt. A plain layer keeps the words easy to read.",
  "brown-leather-style-4-piece-gift-set": "Coordinate this brown leather-style set with a work bag or desk accessories. Check the pictured four pieces against the listing before gifting; a coordinated set is useful for someone starting a new job.\n\nFor gifting, review the available options, item photographs and the delivery estimate before checkout. If the listing offers personalization, send the exact spelling and confirm any proof before production. Consider what the recipient actually uses, rather than choosing by appearance alone. Allow time to check the order before handing over the gift, especially for a fixed celebration date.",
  "silicone-grip-cover-for-iphone-15-plus": "The 15 Plus has a larger body than the standard iPhone 15. A grip cover makes sense if you prefer a surface that feels less slippery rather than a transparent display of the phone finish.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "my-bodyguard-since-2001-raksha-bandhan-oversized-t-shirt": "For a Raksha Bandhan photo, pair the bodyguard slogan with a sibling's complementary outfit. The year is part of the design; choose another print if the date is not meaningful to your family.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "turtle-secret-compartment-keychain": "The turtle shape gives the key ring a playful silhouette. If using its hidden compartment, check the closure before attaching it and keep anything valuable or sensitive elsewhere.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "personalized-led-acrylic-name-lamp-1": "Choose the name spelling and capitalization before submitting your personalization. Consider where the lamp will sit at night and whether the name will remain readable from the planned viewpoint.\n\nReview the selected design and personalization carefully before checkout. Use a clear original photo if the design accepts one, rather than a screenshot or heavily compressed message attachment. Verify the dimensions and power requirements in the product details before deciding where to place the item. Keep electrical accessories away from moisture and follow the supplied care instructions.",
  "batman-glitter-wordmark-keychain": "The glitter wordmark is a decorative accent rather than a miniature figurine. Pair it with a plain backpack or key ring so the lettering stays visible.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "mini-backpack-keychain": "The miniature backpack shape works particularly well as a school bag charm. Treat it as a decorative accessory rather than assuming the tiny shape provides usable storage.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "my-bodyguard-since-2001-cartoon-raksha-bandhan-oversized-t-shirt": "The cartoon version adds an illustrated element to the sibling slogan. Compare its artwork with the text-only version if you want a more playful family photograph.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "believe-beyond-limits-oversized-t-shirt": "The motivational wording makes this a choice for casual study or training days. Keep other patterns simple so the typography is the focal point.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "still-stuck-with-you-raksha-bandhan-oversized-t-shirt": "This teasing sibling message is suited to a light-hearted Rakhi gift. Choose it for someone who enjoys that kind of joke rather than a formal family occasion.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "instagram-profile-nfc-keychain": "Decide which Instagram account should open before ordering. Use its public profile URL rather than a password, private message or temporary story link. Test the tag on a compatible phone after receipt.\n\nNFC requires a compatible phone with the feature available and enabled where applicable. Unlock the phone and hold it near the tag; antenna positions differ between devices. For a gift, explain what link it opens and confirm that the recipient has the relevant app or browser access. Do not store sensitive account details on a tag.",
  "learn-more-earn-more-oversized-t-shirt": "The learning and earning slogan suits a course milestone, graduation gift or casual study outfit. Compare the print placement with other motivational tees, especially if you usually wear an open jacket or backpack.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic. For a study group gift, check whether everyone prefers the same print and collect their measurements individually rather than ordering one size for the entire group.",
  "snera-balance-0-tee-1": "The balance-themed graphic is a casual conversation starter for a friend who likes account-balance jokes. Pair it with plain trousers and choose the size for the recipient rather than guessing from their height.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "beast-mustang-oversized-t-shirt": "Choose this Mustang-themed art for an automotive enthusiast who prefers clothing to a display frame. Compare the image composition with other car graphics if you want the car itself to be the focus.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "ae-zindagi-gala-daba-de-oversized-t-shirt": "The Hindi phrase uses dark humour about everyday frustrations. It works best as informal streetwear for someone who is comfortable with the message being visible in public.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "heart-shaped-led-wedding-photo-frame-1": "Plan the image around the heart-shaped frame: put the important faces near the centre and avoid cropping heads or text close to the curved edges. Review names and wedding date if included.\n\nReview the selected design and personalization carefully before checkout. Use a clear original photo if the design accepts one, rather than a screenshot or heavily compressed message attachment. Verify the dimensions and power requirements in the product details before deciding where to place the item. Keep electrical accessories away from moisture and follow the supplied care instructions.",
  "iphone-13-pro-clear-case-with-magsafe": "The 13 Pro camera arrangement differs from other iPhone 13 models. Choose this transparent design if retaining the visible phone colour matters; remove dust before fitting to avoid trapped particles.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "venom-strike-oversized-t-shirt": "The Venom strike graphic makes a strong statement as part of a dark streetwear outfit. Compare the design image if choosing between a portrait and action-oriented print.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "honeycomb-tennis-ball-keychain": "The tennis-ball inspired geometry makes a small token for a tennis partner or sports-bag decoration. The keychain is an ornament, not a playable ball or piece of sporting equipment.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "waiting-for-my-perfect-time-oversized-tee": "This patient, aspirational message works as an understated daily reminder. Style it with simple jeans or relaxed trousers rather than competing slogan pieces.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "everything-is-bullshit-oversized-t-shirt": "The blunt phrase is intentionally irreverent. Consider workplace or school dress rules before buying it for daily wear; it may be more appropriate for an informal weekend outfit.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "never-stop-learning-oversized-t-shirt": "This learning-themed message can mark a new course, book club or exam milestone. A simple overshirt can change the outfit while leaving room for the print when worn open.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "goku-silhouette-back-print-t-shirt-1": "The silhouette back print is intended to be seen from behind, so consider whether a backpack or jacket will cover it. Choose this version for the silhouette rather than a full character portrait.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "batman-mini-figure-keychain": "The mini figure design adds a three-dimensional accent to a bag rather than a flat logo. Avoid attaching it to a zipper that is pulled forcefully every day.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "iphone-12-clear-case-with-magsafe": "Standard iPhone 12 and other similarly named models can differ in fit. Confirm the option is for your actual model, and test your preferred magnetic attachment after fitting.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "silicone-grip-cover-for-iphone-12-pro": "The 12 Pro is not the same body or camera layout as the Pro Max. Compare the case opening with your phone before fitting, particularly around the camera bump and mute switch.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "silicone-grip-cover-for-iphone-14-pro-max": "A 14 Pro Max cover must match its large body and camera bump. If you carry the phone in a narrow pocket or mount, consider the extra bulk of a cover.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "dont-overthink-oversized-t-shirt": "The overthinking slogan is ideal if you want casual clothing with a reassuring message rather than intense motivational lettering. Try a neutral outfit to let the message stand out. If it is a gift, pick a recipient who likes wearing text-based designs; consider a lighter or darker colour option depending on how they style their everyday wardrobe.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "walter-white-portrait-keychain": "A Walter White portrait is a character-inspired television-themed accessory. Choose it for a fan who appreciates portrait art rather than a generic logo; keep the face clear of other bulky charms.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "snera-aaj-se-baat-band-tee-1": "The Hindi line is a playful way to express temporary silence or irritation. It makes a better casual gift between friends who understand the joke than a formal present.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "born-to-be-winner-oversized-t-shirt": "The winner message fits a sports victory or personal milestone outfit. For a group photo, coordinate neutral bottoms rather than expecting a matching team uniform from this individual tee.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "oreo-sandwich-cookie-keychain": "The sandwich-cookie shape is a humorous bag charm for a snack lover. This is a decorative item, not food; keep it separate from treats and away from very young children.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "the-master-planner-oversized-t-shirt": "The master planner slogan makes a practical gift idea for someone known for organizing trips or projects. If the recipient is usually in fitted office attire, consider whether they would enjoy a relaxed casual cut.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "venom-portrait-keychain": "This design focuses on a character portrait rather than an emblem. Attach it where the detail stays visible, such as a simple bag loop, instead of a crowded bundle of keys.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "crimson-grip-oversized-t-shirt": "The crimson graphic works with muted denim or dark joggers if you want its colour to stand out. Compare the artwork against the available garment colours before deciding.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "wooden-notebook-pen-and-keychain-gift-set-1": "A notebook, pen and keychain combination is suited to a study or office milestone. Confirm the actual set contents and any name or engraving options shown before planning a personalized gift.\n\nFor gifting, review the available options, item photographs and the delivery estimate before checkout. If the listing offers personalization, send the exact spelling and confirm any proof before production. Consider what the recipient actually uses, rather than choosing by appearance alone. Allow time to check the order before handing over the gift, especially for a fixed celebration date.",
  "against-all-odds-oversized-t-shirt": "The resilience message makes sense for someone celebrating a goal reached after setbacks. Keep accessories understated so the design reads clearly, and choose the cut based on a tee the recipient already likes.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "currently-focused-on-better-things-oversized-t-shirt": "The focus-oriented slogan is an informal choice for study sessions or everyday errands. For a coordinated look use solid-colour bottoms and let the statement design stand on its own.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "iphone-14-clear-case-with-magsafe": "The iPhone 14 clear magnetic design is intended to display the original phone finish. Check that your selected model is the standard 14 rather than Plus or Pro; compare accessory alignment before relying on it.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "groot-bust-keychain": "A sculptural bust is a different display choice from a flat symbol. Pick it for a character fan and avoid placing delicate protrusions where they may snag on fabric.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "camera-lens-protector-for-iphone": "Before choosing a lens protector, identify both the exact model and the camera layout. Test camera focus and flash afterward; remove it if it obstructs the lens or produces reflections.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "replying-in-my-head-oversized-t-shirt": "The replying-in-my-head slogan suits someone who likes dry humour about messaging. Wear it as a relaxed weekend piece or gift it to a friend who will recognize the joke.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "friday-loading-oversized-t-shirt": "The Friday loading concept is a casual end-of-week outfit idea. It can pair with sneakers and jeans, particularly if you prefer a single graphic statement instead of layered prints.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "eternal-krishna-oversized-t-shirt": "Choose the Krishna-themed artwork for its visual and devotional significance. Consider the occasion and how you will wear and care for the graphic respectfully.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "bmw-roundel-keychain": "The roundel shape is a compact automotive-themed accent. Use it for a car enthusiast's bag or everyday keys rather than treating the accessory as an original vehicle part.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "out-of-time-oversized-t-shirt": "The out-of-time theme makes a statement about deadlines or passing time. Compare colour contrast in the product images and consider how much of the design will remain visible under layers.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "forbidden-creation-oversized-t-shirt": "Choose the forbidden-creation graphic if you like expressive artwork rather than a simple slogan. Let the print lead by pairing it with neutral clothing.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "batman-oval-emblem-keychain": "The oval emblem is a flatter logo-oriented alternative to miniature character designs. Compare the outline and visual finish if you want a compact charm with a recognizable motif.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "porsche-911-gt2-3d-car-frame-sky-blue": "The sky-blue GT2 miniature is a colour-led display choice for Porsche enthusiasts. Compare its listed dimensions with the available wall space and other frames; position it away from direct sunlight and damp areas.\n\nMeasure the display area with space around the frame and check the listed mounting method before purchase. If grouping frames, use their actual outside dimensions rather than the vehicle model scale to plan spacing. Check the wall surface and suitable fixings before mounting. Dust gently and keep away from impacts.",
  "ferrari-f40-miniature-keychain": "The miniature F40 is a small automotive-inspired keepsake for a car fan. It is not a working model vehicle; keep the charm away from heavy keys that could scratch the detailing.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "glitter-cannabis-leaf-keychain": "The glitter leaf motif is a decorative design, not a product containing cannabis. Check the appearance against the listing and consider where the motif is appropriate to display.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items.",
  "silicone-grip-cover-for-iphone-12-mini": "The iPhone 12 mini is the compact model, so full-size iPhone 12 covers will not fit correctly. Choose the mini-specific option and check pocket fit after attaching the cover.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "stay-independent-oversized-t-shirt": "The independence slogan suits a casual wardrobe built around self-expression. It is a useful gift for someone marking a personal move or new chapter, if they enjoy message-led clothing.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "silicone-grip-cover-for-iphone-13-pro-max": "The 13 Pro Max has its own dimensions and camera bump. Check that the option specifically names the Pro Max rather than the standard 13 or 13 Pro before ordering.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "snera-ruka-nahi-hoon-tee-1": "The Ruka Nahi Hoon phrase signals persistence. Pair the Hindi quote with a plain outfit and consider this design for someone celebrating progress rather than a completed goal.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "snera-toxic-nahi-hoon-tee-1": "The Toxic Nahi Hoon phrase is a tongue-in-cheek conversational print. Consider whether the recipient appreciates the humour before gifting and choose a casual setting where it feels appropriate.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "snera-sabko-jawab-dunga-tee-1": "The Sabko Jawab Dunga phrase expresses determination in Hindi. For a statement outfit, keep other graphics minimal and compare the print placement with your preferred everyday layering.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "future-trunks-back-print-t-shirt-1": "The Future Trunks back graphic works well without a backpack covering it. Compare the artwork with the Goku silhouette design to choose between two character-inspired looks.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "impact-screen-protector-for-iphone-14-pro-max": "For the 14 Pro Max, compare the screen protector outline with your case edges. Clean the screen thoroughly before following the supplied fitting instructions; avoid assuming the protector makes the phone unbreakable.\n\nBefore checkout, open Settings, General, About and check the model name rather than relying on the generation number alone. Review the listing photos for button and camera openings. If using a mount, screen protector or other accessory, check the combined fit rather than assuming universal compatibility. Inspect the product after installation and stop using it if it blocks any camera, button or charging connection.",
  "behind-the-strength-oversized-t-shirt": "The strength-themed design makes a thoughtful informal gift for somebody who values resilience. Consider how the artwork appears with a jacket or bag, and coordinate it with understated accessories.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "personalised-spotify-photo-nfc-keychain": "Choose the photo and Spotify track or playlist URL together. Use a shareable link from Spotify, not your login details; check that it works for the recipient before submitting it.\n\nNFC requires a compatible phone with the feature available and enabled where applicable. Unlock the phone and hold it near the tag; antenna positions differ between devices. For a gift, explain what link it opens and confirm that the recipient has the relevant app or browser access. Do not store sensitive account details on a tag.",
  "phantom-spider-oversized-t-shirt": "The spider-inspired artwork is an expressive streetwear choice. Compare its print with the other character-inspired pieces and select the garment colour that shows the contrast you prefer.\n\nFor fit, lay a favourite T-shirt flat and compare its chest width and length with SNERA's size guide. An oversized label describes the intended silhouette; sizing up further changes the shoulder and sleeve proportions. Check the available colour and size before ordering. To protect the printed artwork, follow the garment care label, turn the tee inside out before washing and avoid ironing directly on the graphic.",
  "stranger-things-character-keychain": "A television character charm is a small gift for a fan who enjoys the show's visual style. Use a separate ring from bulky metal keys if you want the design to remain easy to see.\n\nBefore ordering, compare the pictured attachment and overall shape with the place you want to use it. A decorative keychain works well on a bag loop or a spare set of keys, but it should not be used as a load-bearing clip. Keep small accessories away from young children. Wipe gently when dirty and avoid prolonged heat, moisture or pressure from heavier items."
});

function productEnquiry(product, name, url) {
  const [label, question] = isInvitation(product)
    ? ['Ask about a video template', 'Can you help me choose a template for my event?']
    : product.category === 'Phone Cases & Accessories'
    ? ['Check compatibility', 'Can you help me check compatibility with my device?']
    : product.category === '3D Car Frames'
    ? ['Ask about the frame', 'Can you confirm the display format and dimensions?']
    : isApparel(product)
    ? ['Ask about fit', 'Can you help me choose the right fit?']
    : ['Ask about this product', 'Can you help me check the details before I order?'];
  return { label: label + ' on WhatsApp', message: `Hi SNERA, I’m interested in ${name}. ${question}\n${url}` };
}

// Keep answers tied to the selected design and current sellable options.
const giftDecisions = new Map([
  ['3d-printed-hanuman-chalisa-mini-book-keychain', ['Does the Hanuman Chalisa book keychain open?', 'Yes. The 3D-printed miniature book folds open and attaches to keys or a bag. If you need readable verses inside, ask SNERA to confirm the interior before ordering.']],
  ['instagram-profile-nfc-keychain', ['What link should I use for an Instagram NFC keychain?', 'Copy your Instagram profile link and open it in a signed-out browser to check what a visitor can see. A tap on a compatible NFC phone opens the link. Private posts stay private.']],
  ['personalised-spotify-photo-nfc-keychain', ['How do I choose a song and photo for my Spotify NFC keychain?', 'Use Share → Copy link on the exact Spotify track, then open it to check the artist and version. Send the link with your original photo and short message. The NFC tag opens the song link on a compatible phone.']],
  ['dog-quotes-nfc-set-of-six-keychain', ['How do I prepare links for the six dog keychains?', 'Make a list pairing each dog design with its intended link. Check every destination on a phone and confirm the six pairings with SNERA before ordering.']],
  ['kitten-nfc-keychain', ['How does the kitten NFC keychain work?', 'Tap the tag with an unlocked NFC-enabled phone and open the notification. Test your chosen link on another device first so you know what the recipient will see.']],
  ['mechanical-photo-flipper', ['Which photos should I choose for a mechanical photo flipper?', 'Choose a sequence that tells a story when the photos flip. Ask for the panel size, orientation and photo count before cropping or printing the pictures.']],
  ['3d-printed-headphone-stand', ['Will my headphones fit this desk stand?', 'Measure from the inside of the headband to the bottom of the ear cups. Compare that distance with the clearance under the support and check the footprint against your desk.']],
  ['3d-printed-christmas-tree-house-light', ['What should I check before displaying the Christmas tree house?', 'Measure the shelf space and ask which lighting component is included and how it is powered before choosing a spot.']],
  ['3d-printed-shree-hanuman-ji-statue', ['How do I check the fit for a mandir shelf?', 'Measure the clearance above the shelf and the usable depth. Ask for the total height including the arch and the depth of the base.']],
  ['since-2005-heart-couple-figurines', ['Can the heart figurines sit on a shelf?', 'The two figures have dangling legs. Choose a ledge with clear space below the front edge and check that both hearts fit side by side.']],
  ['minecraft-totem-of-undying-keychain', ['What does the Totem of Undying keychain look like?', 'The keychain depicts a gold pixel figure with green eyes. It is a physical accessory for keys or a bag. It does not unlock an in-game item.']],
]);

function applyShoppingAnswers(p, s, options) {
  if (!s.inStock) return;
  const specific = giftDecisions.get(p.slug);
  const kit = converterKit(p);
  const title = s.title.replace(/\s*\|\s*SNERA$/i, '');
  const price = options.range;
  let answer;
  if (specific) {
    answer = {q:specific[0], a:specific[1]};
  } else if (kit) {
    const models = devicePrices(p, options);
    const pro = models.find(m=>m.model === 'iPhone 13 Pro');
    if (pro && !models.some(m=>m.model === 'iPhone 13')) {
      const amount = inr(pro.min) + (pro.max > pro.min ? '–' + inr(pro.max) : '');
      answer = {q:'Will this ' + kit.design + ' style kit fit a regular iPhone 13?',
        a:'The standard iPhone 13 is not listed for this kit. The iPhone 13 Pro option costs ' + amount + ' before shipping. Check Model Name in Settings → General → About. The kit changes the look of the phone only.'};
      const snippet = title + '. iPhone 13 Pro option ' + amount + '. Standard iPhone 13 not listed. Cosmetic change only.';
      if (snippet.length <= 160 && /option listed|Match the bumper|camera layout/.test(s.description)) s.og.description = s.description = snippet;
    }
  } else if (s.buyerTip?.q === 'What should I prepare?' && p.category === 'Gifts' && /keychain|keyring/i.test(p.name) && !/name|photo|custom|personal|initial/i.test(p.name)) {
    if (/articulated|fidget/i.test(p.name)) {
      answer = {q:'How should I carry a moving keychain?', a:'Clip the ring to a zip pull with enough room for the moving parts. Pull the zip by its tab so the small joints on ' + title + ' do not carry the load.'};
    } else answer = {q:'Will this work as a bag charm?',a:'Compare the opening on your zip pull with the attachment shown for ' + title + '. For a small zip, ask for the ring diameter and charm length before ordering.'};
  }
  if (answer) {
    s.buyerTip = answer;
    if (!s.faq.some(row=>row.q===answer.q)) s.faq.unshift(answer);
  }
  if (p.category === 'Gifts' && /Explore gifts at SNERA\.|to be confirmed|Shop online in India\.$/i.test(s.description)) {
    const first = clean(s.longDescription.split(/\n|(?<=\.)\s/)[0]);
    const copy = title + (price ? ' · ' + price : '') + '. ' + first;
    if (first.length > 25 && copy.length <= 160 && !/confirm|publishing|catalogue|Explore Gifts/i.test(first) && !first.startsWith(title)) {
      s.description = s.og.description = copy;
    }
  }
  if (p.category === 'Gifts' && /3D-printed plastic\. See product photos/i.test(s.description)) {
    const lead = clean(s.longDescription.split('. ')[0]).replace(/\.$/, '');
    const snippet = title + ' · ' + price + '. ' + lead + '.';
    if (lead && snippet.length <= 160) s.og.description = s.description = snippet;
  }
  if (p.category === '3D Car Frames' && /BMW|Fortuner/i.test(p.name) && !s.madeToOrder && !/bike/i.test(p.name)) {
    const model = /BMW/i.test(p.name) ? 'BMW' : 'Fortuner';
    s.faq.push({q:'How do I choose a ' + model + ' 3D car frame as a gift?',
      a:'Match the vehicle in the preview to the recipient’s favourite model. Check the grille, body colour and background. For a frame based on a personal car photo, confirm customisation with SNERA before ordering.'});
  }
  if (p.category === '3D Car Frames' && /Explore automotive wall decor/i.test(s.description)) {
    const format = frameDetails(p)?.facts?.Format;
    const snippet = title + ' · ' + price + '. ' + (format || '') + '.';
    if (format && snippet.length <= 160 && !/confirm|ask for/i.test(format)) s.og.description = s.description = snippet.replace(/\.\.$/, '.');
  }
  if (isApparel(p)) {
    const gsm = publicMaterial(p.fabric).match(/\b(\d{3})\s*gsm\b/i);
    if (gsm && !s.faq.some(f=>/gsm/i.test(f.q))) {
      s.faq.push({q:'What does ' + gsm[1] + ' GSM mean for this T-shirt?',
        a:'The fabric weighs ' + gsm[1] + ' grams per square metre. GSM describes the fabric weight. To choose a size, compare the chest width and length of a tee you wear with the size guide.'});
    }
  }
  if (isInvitation(p)) s.faq.push({q:'Should I send a wedding video or a wedding website on WhatsApp?',
    a:'Choose the MP4 invitation for a video guests can replay. Choose a wedding website if guests need a link to open directions, check the schedule or reply online. The website is a separate product.'});
}

function buildProductSeo(product, ctx = {}) {
  const { name, category, colours, sizes, images, variants, url, customisable, description, options, fields: seoFields, original, shippingCopyUpdated } = productDetails(product, ctx.collection);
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
      if (option) optionImages[variant.size] = cataloguePhoto(product.slug, option.image);
    }
  }
  const faq = buildFaq(product, name, customisable, noReturns, options);
  let longDescription = productCopy(original) || description;
  // Correct the reviewed legacy Ninja record only; the other name holder is a separate design.
  const ninjaLegacy = product.slug === 'personalised-3d-printed-name-pen-holder' &&
    name === '3D Printed Ninja Pen Holder' &&
    images[0]?.url === 'https://cdn.snera.in/images/snera_1796377974023_977813.webp' &&
    images[1]?.url === 'https://cdn.snera.in/images/snera_1796377989626_660199.webp' &&
    longDescription === 'A personalised 3D printed name pen holder that adds a creative touch to any desk. Customise it with your name and favourite colours to create a unique and practical gift.';
  if (ninjaLegacy) {
    longDescription = 'A black 3D printed ninja-style desk figure for displaying a pen. The gallery shows two kneeling warrior designs, with a pen resting across their hands. Ask which design is available and confirm any personalisation before placing your order.';
  }
  if (product.slug === '3d-printed-hanuman-chalisa-mini-book-keychain') {
    longDescription = longDescription.replace('Its detailed orange finish makes it a distinctive devotional keepsake', 'It is a devotional keepsake');
  }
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

  if (Object.hasOwn(reviewedBuyerGuides, product.slug)) {
    longDescription = [longDescription, reviewedBuyerGuides[product.slug]].filter(Boolean).join('\n\n');
  }

  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }];
  if (ctx.collection && ctx.collection.slug) crumbs.push({ name: collectionLabel(ctx.collection.name), url: collectionPath(ctx.collection.slug) });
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
    description: product.slug === '3d-printed-hanuman-chalisa-mini-book-keychain' && !seoFields.metaDescription
      ? 'A 3D-printed Hanuman Chalisa keychain shaped like a tiny folding book. Attach it to keys or a backpack, or give it as a devotional gift in India.'
      : description,
    manualMetadata: !!(seoFields.metaTitle && seoFields.metaDescription),
    enquiry: productEnquiry(product, name, url),
    longDescription,
    ...(frame || (category === 'Phone Cases & Accessories' && (accessoryAnswers.has(product.slug) ||
      (original !== String(product.description || '') && /(?:Illustrative (?:case )?preview|Design preview)\./.test(original))))
      ? { editorialRevision: '2026-12-23T00:00:00Z' }
      : Object.hasOwn(reviewedBuyerGuides, product.slug) ? { editorialRevision: '2026-12-22T00:00:00Z' } : {}),
    h1: name,
    focusKeyword: clean(seoFields.focusKeyword) || productSearchName(product, name).toLowerCase(),
    keywords: buildKeywords(product, name, category, colours, seoFields).map(k => k.replace(/\bmuti-colou?r\b/gi, 'multicolour')),
    images,
    image: images[0] ? images[0].url : null,
    imageAlt: images[0] ? images[0].alt : name,
    price: options.current?.price ?? null,
    comparePrice: options.current?.comparePrice ?? null,
    currency: CURRENCY,
    inStock: options.stock.length > 0,
    ...(!isInvitation(product) && options.stock.length ? {
      standardDelivery: { threshold: POLICY.freeShippingThreshold, fee: POLICY.standardShippingFee },
    } : {}),
    colours: colours.map((c) => ({ name: colourLabel(c.name), hex: c.hex })),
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
  if (!clean(seoFields.ogDescription)) seo.og.description = seo.description;
  require('./teeEditorial')(product, seo, seoFields);
  // Use the public design title rather than truncated import terms. Keep
  // model numbers and distinct designs intact. Never expose workflow tags.
  const subject = clean(seo.title).replace(/\s*[|—–-]\s*SNERA$/i, '').trim();
  if (subject) {
    seo.keywords = unique([subject, ...seo.keywords.filter(k => k.toLowerCase() !== subject.toLowerCase())]).slice(0,8);
  }
  if (!isInvitation(product)) {
    const models = devicePrices(product, options);
    const frameSize = facts.find(f=>f.label === 'Dimensions')?.value;
    const sizes = unique(options.stock.map(v=>optionLabel(v.size)).filter(Boolean));
    if (Object.hasOwn(require('./buyerQuestions'), product.slug)) {
      seo.buyerTip = { ...faq[0] };
    } else if (!options.stock.length) {
      seo.buyerTip = {q:'Can I order this design now?', a:'This design is currently out of stock. Check related products below or ask SNERA about alternatives before placing an order.'};
    } else if (models.length) {
      const examples = models.slice(0,3).map(m=>m.model + ' (' + (m.min === m.max ? '' : 'from ') + inr(m.min) + ')');
      seo.buyerTip = {q:'Which phone should I select?', a:'Match the model in your phone settings. Available options include ' + examples.join(', ') + '.'};
    } else if (frameSize) {
      seo.buyerTip = {q:'Will it fit my wall?', a:'Check the listed dimensions against your display space. ' + frameSize};
    } else if (isApparel(product) && sizes.length) {
      seo.buyerTip = {q:'Which size should I order?', a:'Compare a favourite tee with the size guide. Current size options include ' + shortList(apparelSizes(sizes)) + '. Check your chosen colour for availability.', href:'/size-guide', label:'See size guide'};
    } else if (customisable) {
      seo.buyerTip = {q:'What should I prepare?', a:'Have your exact spelling or original photo ready. Add instructions at checkout or ask about the layout on WhatsApp.'};
    } else if (options.stock.length) {
      seo.buyerTip = {q:'What will I pay with delivery?', a:faq.find(f=>f.q.includes('standard shipping in India'))?.a};
    }
  }
  // The delivered-price answer was added once, independently of build time.
  if (seo.standardDelivery && !(Date.parse(seo.editorialRevision) >= Date.parse('2026-12-23T00:00:00Z'))) {
    seo.editorialRevision = '2026-12-23T00:00:00Z';
  }
  // Stable links let shoppers cite an answer without preserving tracking or option parameters.
  if (product.tags?.includes('made to order')) {
    seo.madeToOrder = true;
    seo.buyerTip = {q:'Is this frame ready to ship?', a:'This frame is made to order. The image is a design preview. Confirm the finish, dimensions and dispatch timing with SNERA before ordering.'};
    if (category === 'Gifts') require('./photoGifts').guide(product, seo);
    if (product.slug === 'self-centring-gravity-phone-holder-v2') require('./gravityHolder').guide(product, seo);
    const timing = faq.findIndex(row => row.q === 'How long does delivery take?');
    if (timing >= 0) faq.splice(timing, 1);
    faq.unshift(seo.buyerTip);
  }
  if (category === 'Phone Cases & Accessories') require('./phoneEditorial')(seo, subject, devicePrices(product, options), options.range, seoFields);
  require('./devotionalEditorial')(product, seo);
  applyShoppingAnswers(product, seo, options);
  require('./frameEditorial')(product, seo);
  require('./phoneReviewedEditorial')(product, seo);
  if (product.slug === '3d-printed-hanuman-chalisa-mini-book-keychain' && seo.inStock) seo.editorialRevision='2026-12-27T22:20:00Z';
  // Retire only the original invitation listing copy. Later edits in the shop take precedence.
  if (product.slug === 'personalized-video-invitation' && seo.inStock && options.min > 0) {
    const price = inr(options.min);
    if (!clean(seoFields.metaTitle) || clean(seoFields.metaTitle) === 'Personalized Video Invitations Online | SNERA') {
      seo.title = `Video Invitation Maker for WhatsApp | HD MP4 from ${price} | SNERA`;
      if (!clean(seoFields.ogTitle)) seo.og.title = seo.title;
    }
    if (!clean(seoFields.metaDescription) || clean(seoFields.metaDescription) === 'Customize original video invitation templates for weddings, birthdays and more. Add event details, preview, and download your MP4 invitation online.') {
      seo.description = `Make a wedding, birthday or engagement video invitation with your photos and music. Preview free, then download an HD MP4 from ${price} to share on WhatsApp.`;
      if (!clean(seoFields.ogDescription)) seo.og.description = seo.description;
    }
    seo.studioAnswers = [{
      q: 'Can I preview my video invitation without signing in?',
      a: 'Yes. Choose a template, add your details and play the preview for free. Sign in or create an account when you want to save your design or order the HD MP4.',
    }];
    seo.editorialRevision = '2026-12-28T06:11:00Z';
  }
  // Preserve curated copy. Only quote prices for orderable variants.
  if (seo.inStock && options.range && !isInvitation(product)) {
    const label = options.min === options.max ? options.range : 'from ' + inr(options.min);
    const stem = seo.title.replace(/\s*\|\s*SNERA$/i, '');
    const kit = converterKit(product);
    const supportsPro = kit && devicePrices(product, options).some(m=>m.model==='iPhone 13 Pro');
    const pricedTitle = supportsPro
      ? 'iPhone 13 Pro to ' + kit.design.replace('iPhone ','') + ' Style ' + kit.part
      : stem + ' · ' + label;
    if (!clean(seoFields.metaTitle) && !/₹|\bINR\b/i.test(stem) && pricedTitle.length <= 60) {
      seo.title = pricedTitle.length < 30 ? pricedTitle.replace(/Silicone case/i, 'Silicone Case') + ' | SNERA' : pricedTitle;
      if (pricedTitle.length < 30 && !(Date.parse(seo.editorialRevision) >= Date.parse('2026-12-24T10:43:00Z'))) {
        seo.editorialRevision = '2026-12-24T10:43:00Z';
      }
      if (!clean(seoFields.ogTitle)) seo.og.title = seo.title;
    }
    if (!clean(seoFields.metaDescription) && !/₹|\bINR\b/i.test(seo.description)) {
      const prefix = stem + ' · ' + options.range + '. ';
      const detail = seo.description.toLowerCase().startsWith(stem.toLowerCase())
        ? seo.description.slice(stem.length).replace(/^[ .:–—-]+/, '') : seo.description;
      const sentence = detail.match(/^.+?[.!?](?:\s|$)/)?.[0]?.trim();
      const copy = [detail, sentence, seo.buyerTip?.a].find(t => t && (prefix+t).length <= 160 && (prefix+t).length >= 105);
      if (copy) seo.description = prefix + copy;
      else if ((seo.description + ' ' + options.range + '.').length <= 160) seo.description += ' ' + options.range + '.';
      if (!clean(seoFields.ogDescription)) seo.og.description = seo.description;
    }
  }
  if (!(Date.parse(seo.editorialRevision) >= Date.parse('2026-12-24T10:30:00Z'))) seo.editorialRevision = '2026-12-24T10:30:00Z';
  // Use the design itself to distinguish tees with the same price and size range.
  const designCopy = {
    'shiva-blue-aura-oversized-tshirt': 'The black oversized tee pairs a trident on the front with electric-blue Shiva artwork on the back.',
    'only-you-aesthetic-oversized-t-shirt-or-romantic-eyes-graphic-tee-or-snera': 'Expressive eyes and the words “Only You” feature on this oversized tee. Sold individually, so choose a size for each person.',
    'dont-overthink-oversized-t-shirt': 'A minimal slogan print on an oversized tee. Check the chest width in the size guide to choose your fit.',
  };
  if (Object.hasOwn(designCopy, product.slug) && !clean(seoFields.metaDescription)) {
    const copy = seo.title.replace(/\s*\|\s*SNERA$/, '') + '. ' + designCopy[product.slug];
    seo.description = copy.length <= 160 ? copy : designCopy[product.slug];
    if (!clean(seoFields.ogDescription)) seo.og.description = seo.description;
  }
  if (isApparel(product) && (Object.hasOwn(designCopy, product.slug) ||
      product.slug === 'snera-eren-and-mikasa-red-scarf-tee' ||
      sizes.some((size,i) => size !== product.sizes?.[i]) ||
      publicMaterial(product.fabric) !== clean(product.fabric)) &&
      !(Date.parse(seo.editorialRevision) >= Date.parse('2026-12-25T10:30:00Z'))) {
    seo.editorialRevision = '2026-12-25T10:30:00Z';
  }
  if (ninjaLegacy && !clean(seoFields.metaDescription)) {
    seo.description = '3D printed ninja pen holder' + (seo.inStock && options.range ? ' · ' + options.range : '') + '. Black desk figure displaying a pen across its hands. Confirm design and pen fit with SNERA.';
    if (!clean(seoFields.ogDescription)) seo.og.description = seo.description;
  }
  if (['personalised-3d-printed-name-pen-holder', 'personalised-3d-printed-name-pen-holder-1'].includes(product.slug) &&
      !(Date.parse(seo.editorialRevision) >= Date.parse('2026-12-28T01:17:00Z'))) {
    seo.editorialRevision = '2026-12-28T01:17:00Z';
  }
  // A shared gallery can illustrate multiple options, but it cannot confirm
  // the colour selected. Retain more specific, reviewed guidance when present.
  const sharedGallery = !seo.imageNotice && category === 'Phone Cases & Accessories' &&
    seo.images.length > 0 && new Set(options.priced.map(v => v.image || seo.image)).size === 1 &&
    new Set(options.priced.map(v => variantColour(product, v)).filter(Boolean)).size > 1;
  if (sharedGallery) seo.imageNotice = 'These photos are shared across colours. Check the colour in your selected option before ordering.';

  const searchRevision = '2026-12-28T04:30:00Z';
  if ((sharedGallery || shippingCopyUpdated || (product.slug === 'xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max' &&
      !clean(seoFields.metaTitle) && title.startsWith('Xmart 8K Tempered Glass '))) &&
      !(Date.parse(seo.editorialRevision) >= Date.parse(searchRevision))) seo.editorialRevision = searchRevision;
  require('./apparelSearchCopy')(product, seo);
  // Match only reviewed copy. Preserve seller edits, disabled offers and price changes.
  if (seo.inStock && options.range && !clean(seoFields.metaDescription) &&
      product.slug === '3d-printed-hanuman-chalisa-mini-book-keychain' &&
      seo.description.includes('tiny folding book')) {
    seo.description = 'Buy the physical Hanuman Chalisa mini book keychain for ' + options.range +
      '. The 3D printed book folds open and clips to a bag or keys. STL files are sold separately.';
    if (!clean(seoFields.ogDescription)) seo.og.description = seo.description;
    seo.editorialRevision = '2027-01-01T07:00:00Z';
  }
  if (product.slug === 'jai-shri-ram-hanuman-folding-photo-cube-keychain') {
    const kit = require('../data/cubeKit.json');
    seo.preOrder = true;
    seo.madeToOrder = true;
    seo.devotional = true;
    seo.editorialRevision = '2027-01-01T12:44:00Z';
    seo.preOrderAdvice = 'India pre-order for one assembled V3 keychain. The animation is a CAD preview. Physical testing is pending. Please confirm dispatch timing before payment.';
    seo.enquiry = {label:'Check cube availability', message:'Hi SNERA, when could the assembled Hanuman Chalisa V3 photo cube be dispatched? '+seo.url};
    seo.longDescription = product.description;
    seo.buyerTip = {q:'What comes with the Hanuman Chalisa photo cube?',a:'One assembled red keychain with five Hanuman pictures, 11 folding pages and a metal ring. The digital files are sold separately.'};
    seo.faq = [seo.buyerTip, {q:kit.questions[2][0],a:kit.questions[2][1]}, {q:kit.questions[3][0],a:kit.questions[3][1]},
      {q:'Can I order this as a Hanuman Jayanti return gift?',a:'Yes. Ask SNERA to confirm the quantity, PIN code and event date before placing a bulk order.'},
      {q:'Is this the sliding mini book?',a:'This cube opens into five photo panels with hinged pages. The sliding mini book is a separate design.'},
      {q:'क्या यह तैयार हनुमान चालीसा कीचेन है?',a:'हाँ, यह पाँच तस्वीरों और 11 पन्नों वाला तैयार कीचेन है। प्री-ऑर्डर से पहले भेजने की तारीख पूछ लें।'}];
    seo.facts = [{label:'Format',value:'Assembled photo cube keychain'}, {label:'Closed size',value:'Approx. 51 × 49 × 43 mm, excluding ring'}, {label:'Availability',value:seo.inStock?'Pre-order in India':'Out of stock'}, {label:'Care',value:'Remove the ring before opening. Keep dry and away from small children.'}];
  }
  const anchors = new Set();
  seo.faq = seo.faq.map(row => {
    const stem = 'answer-' + (toSlug(row.q).slice(0,84).replace(/-+$/, '') || 'detail');
    let anchor = stem;
    for (let i=2; anchors.has(anchor); i++) anchor = stem + '-' + i;
    anchors.add(anchor);
    return {...row, anchor};
  });
  if (seo.buyerTip?.a) {
    const linked = seo.faq.find(row=>row.a === seo.buyerTip.a);
    seo.buyerTip.anchor = linked?.anchor || 'buyer-advice';
  }
  seo.jsonLd = { product: productJsonLd(product, seo, variants), breadcrumb: breadcrumbJsonLd(crumbs), faq: faqJsonLd(seo.faq) };
  return seo;
}

// The API and the static catalogue can list the same frames in different
// orders. Keep the fallback cover stable without reordering the products.
function collectionLabel(name) {
  return clean(name) === '3D Car Frames' ? '3D Frame' : clean(name);
}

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

const collectionAdvice = {
  "browse-bmw-car-frames": "If you know the model, start with the lettering on the car and compare the bonnet, grille and roofline in the selected photo. An M4 and an M8 can share a colour without being the same gift. When several versions show the same car, look at the artwork behind it and the direction the car faces. A matching pair can face inwards above a desk, while a single bold stripe can carry a smaller wall. For a lit frame, check how the artwork looks in daylight and where the power connection would sit. For an existing gallery, line up paper outlines with the frames already on your wall. Include the border in each measurement.",
  "browse-fortuner-car-frames": "To match a real Fortuner, start with a clear photo of the vehicle. Compare the front grille, headlamps and wheel design with the selected listing. These details can differ even when the colour looks right. For a gift celebrating a first car, decide which view best captures the memory. A front view highlights the grille, while a side view emphasises the length of the vehicle. Check whether the image shows a mounted vehicle or flat artwork. These formats need different amounts of clearance on a shallow shelf. If the frame will hang above a desk, mark its four corners on the wall with paper and sit in the chair to check the viewing angle. Avoid a reflection from the window across the windscreen in the picture. When grouping the Fortuner with other SUVs, align either the bottom borders or the wheels in the artwork. The two arrangements can look very different. If matching a specific edition matters, share the listing and the distinguishing detail with SNERA before ordering. Leave any number plate or identifying information out of a reference photo unless it is needed.",
  "anime": "Start with the character or scene you want to wear. A silhouette reads clearly from across a room, while a portrait rewards a closer look at the expression and line work. Compare the front and back views of each design. If you carry a backpack most days, a large back graphic may spend much of the day covered. For an open overshirt, look for artwork that sits inside the visible panel. When choosing between two versions of a character, compare the pose and lettering as well as the shirt colour. Check the dark areas of the drawing against the fabric. A black outline may look quite different on a dark shirt than it does on white. To choose a fit, lay your favourite tee flat and measure its width just below the sleeves and its length from shoulder to hem. Check whether the size chart lists garment measurements or body measurements before comparing the numbers. A wide cut and a longer hem are separate choices. For a gift, ask which version of the character the recipient likes or use a shirt they already wear as a guide. Read the care label before the first wash. Turn printed clothing inside out and keep direct heat away from the illustration. If you are planning coordinated outfits, check the available size for each colour before choosing a shared design.",
  "just-mind-things": "Choose a line that sounds like something you would actually say. Some of the quotes are meant as an inside joke between friends, while others work as a personal reminder. Read the full phrase from the image, including punctuation and line breaks. A short phrase can sit high on the back, while a longer one may extend closer to the hem. Think about how you will wear it. A tucked shirt, a long braid or a backpack can cover part of the message. For a gift, decide whether the person enjoys wearing a joke in public or would prefer a quieter statement. Check the available colour and size together. If you like a relaxed shoulder without much extra length, compare both measurements with a shirt you own before changing size. For group photos, take a quick test picture with the camera you plan to use. A mirrored selfie can reverse the words. Use the rear camera or check the saved image so the quote reads correctly.",
  "browse-samsung-cases": "Open Settings on the phone and look under About phone for the model name and model number. Write down the whole name, including any Plus, Ultra, FE or generation suffix. A similar screen size does not guarantee that the camera openings or side buttons line up. Compare the individual lenses and flash on the back with the case image for the exact option. If a listing covers several devices, the first image may illustrate the finish on a different handset. Check which model is selected before comparing prices. For a desk stand or a car holder, measure the space between the arms and allow for the edge of the cover. If you use a stylus, check that the bottom opening leaves space to remove it. For a phone with a screen protector already fitted, look for clearance along the corners. After fitting the case, try the volume keys, camera and charging cable. A wide connector may need more room than a slim one. If you are buying a gift, ask for the model name without requesting a photo that includes personal device identifiers. Send the model name and the product link to SNERA if two options look alike.",
  "browse-oversized-graphic-tshirts": "Shoulder width, sleeve length and body length each affect the silhouette. Lay a favourite loose tee flat and measure across the chest just under the armholes. Measure from the highest point of the shoulder to the hem, then check where the sleeve ends on your arm. Compare like measurements with the chart and check the units. A body circumference is different from the width of a garment laid flat. For a large back print, look at the position of the lowest line of artwork. If you usually tuck the hem, that line may disappear. For a front graphic, try holding an open jacket over a similar tee to judge how much space is visible. A high contrast illustration is easier to see at a distance. Small type and fine line work are easier to appreciate up close. When ordering for several people, check the available size and colour combination for each person and note any differences in print placement between designs."
};
const accessoryChoices = {
  "multi-color-silicone-suction-pads": "Silicone suction stickers for phones",
  "iphone-converter-case-magsafe-compatible-13-16-pro-to-17-pro-series-adapter-back-cover": "MagSafe-compatible 17 Pro style converter case",
  "iphone-converter-case-magsafe-compatible-13-16-pro-to-17-pro-series-adapter-back-cover-with-apple-logo": "MagSafe-compatible 17 Pro style converter case with logo",
  "iphone-13-17-pro-series-to-iphone-18-pro-converter-with-side-bumper-camera-frame-upgrade-kit": "iPhone 18 Pro style bumper converter",
  "iphone-13-17-pro-series-to-iphone-18-pro-converter-case-camera-ring-upgrade-adapter": "iPhone 18 Pro style camera ring case",
  "iphone-13-16-pro-series-to-iphone-17-pro-converter-with-side-bumper-camera-frame-upgrade-kit": "iPhone 17 Pro style bumper converter",
  "iphone-13-16-pro-series-to-iphone-17-pro-converter-camera-ring-upgrade-adapter": "iPhone 17 Pro style camera rings",
  "njoyny-clear-magsafe-case-for-iphone-18-pro-18-pro-max-design-1": "NJOYNY clear case for iPhone 18 Pro and Pro Max",
  "njoyny-leather-metal-magsafe-case-for-iphone-17-18-pro-series": "NJOYNY leather and metal case",
  "xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max": "Xmart glass for iPhone 18 Pro and Pro Max",
  "dulero-magnetic-transparent-case-for-iphone-17-17-pro-17-pro-max": "Dulero magnetic case for iPhone 17 series",
  "ferrari-silicone-iphone-18-pro-18-pro-max-case": "Ferrari silicone case for iPhone 18 Pro and Pro Max",
  "pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover": "Pitaka aramid fibre case",
  "beats-rugged-case-for-18-pro-iphone-18-pro-max-magsafe-protective-cover": "Beats rugged case for iPhone 18 Pro and Pro Max",
  "luxury-iphone-diamond-camera-ring": "Decorative iPhone camera ring",
  "iphone-6-silicone-case": "iPhone 6 silicone case",
  "iphone-7-silicone-case": "iPhone 7 silicone case"
};
function collectionGuide(slug, products) {
  const base = shortCollectionGuide(slug, products);
  return products.length && Object.hasOwn(collectionAdvice, slug) ? [base, collectionAdvice[slug]].filter(Boolean).join(' ') : base;
}
function shortCollectionGuide(slug, products) {
  const buyerGuides = {
  "browse-nfc-keychains": [
    "What happens when someone taps the keychain? An NFC-enabled phone reads the link on the tag. The recipient may need to unlock the phone and tap a notification to open it. The website or app controls what they can see. A private Instagram profile stays private.",
    "Which design should I pick? Choose Instagram for a profile or Spotify Photo for a favourite track. The Kitten is a single bag or key charm. Dog Quotes comes as a set of six. For a custom design or a different quantity, compare the NFC packs.",
    "How do I link a song? Copy its link from Share in Spotify and check the artist and version. Playback depends on the listener’s app and account.",
    "How do I prepare the order? Open your link in a signed-out browser first. For a set, ask whether each piece can use a different link and label each design clearly. Only share a public URL. You never need to send a password or login code.",
    "Will it work with my phone? Check the exact model for NFC support. On Android, look for NFC in Settings. The reader position varies by device. Hold the tag still near the reader and try without a thick or metal case. Ask SNERA about the exact tag and setup before ordering a batch.",
    "Buying a photo keychain as a surprise? Pick a clear picture with some space around the faces so the crop has room for the edges. Check whether the song opens on someone else’s phone. If the recipient rarely uses Spotify, ask which other public links the selected design can support."
  ],
  "browse-led-car-frames": [
    "Which LED car frame suits your wall? Start with the model and the artwork around it. The Porsche 911 GT2 RS designs offer several colour treatments. Compare the background with the colour of your wall, especially if the frame will sit behind a monitor or above a desk.",
    "What does the lighting look like? Ask for a photo of your chosen design with the light on and off. That helps you see how much of the artwork is visible during the day and how the lighting changes the display in the evening. Check whether the image shows a mounted miniature or printed artwork.",
    "How much space do I need? Mark the outside edges with removable tape using the listed dimensions. Check the depth if the frame will sit on a shelf. For a trio, confirm how many separate pieces arrive and whether the measurements cover one piece or the entire arrangement.",
    "Before ordering, check the power source, cable exit and whether an adapter and mounting hardware are included. Measure the route to your socket along the wall. If the listing leaves any of these details open, send the product link and your available wall dimensions to SNERA."
  ],
  "browse-devotional-3d-frames": [
    "How do I choose a design for a mandir or prayer corner? Start with the image you want to see each day. Compare the Hanuman figure with the Gada design if you prefer a symbolic piece. For Shiva artwork, look at the silhouette and movement in the Shiv Tandav design alongside the darker Black Mahadev composition. The Ganesha design offers another option for a housewarming gift.",
    "Will the frame fit? Measure the clear width and height between shelves, including any trim. For a recessed space, check the depth too. Ask for the outer frame dimensions, since the artwork itself may be smaller. Mark the outline with paper and look from your usual seated or standing position.",
    "How will it look in my room? Check the design preview for lettering, background colour and raised details. A dark background can blend into a dark wall. Try a lighter backing or choose a contrasting spot. Ask for a side view if the depth of the relief matters to you.",
    "Before placing a made-to-order request, confirm the finish, hanging arrangement and dispatch estimate for the specific design. For a gift, share the date you need it by and the delivery PIN code before ordering.",
    "Choosing between two designs for a shared space? Compare the details at the distance from which people will usually see the frame. Small lettering can be hard to read across a room. Ask for a close-up of any text you want to check, especially when ordering a gift for someone else."
  ]
};
  if (Object.hasOwn(buyerGuides,slug)) return buyerGuides[slug].join('\n\n');
  if (!products.length) return '';
  switch (slug) {
    case 'anime':
      return 'Choose a character first, then compare the print placement. If you wear a jacket over your T-shirt, check the front graphic as well as the back. For an oversized fit, lay a favourite tee flat and compare its measurements with the size guide before sizing up.';
    case 'outerwear':
      return 'Shopping for an oversized graphic T-shirt? Compare the print with what you usually wear, then check the fabric weight on the product page. A heavier fabric can feel more structured. For a gift, measure a favourite tee across the chest and from shoulder to hem before choosing the size.';
    case 'browse-personalised-phone-cases':
      return [
        'Start with the camera cutout. For a photo case, choose a picture with space above the faces so the lenses do not cover them. For a couple photo, leave room on both sides for the edges of the case. Send the original photo whenever possible, as screenshots can lose detail.',
        'For a Polaroid collage, preview each photo at thumbnail size. If you cannot tell who is in a group shot, choose a closer portrait for that panel. For a matching pair of cases, check the crop on each phone separately because the cameras may sit in different places.',
        'For a name case, copy the name exactly as you want it printed, including capitals and spaces. A long name may need smaller letters. If the design has a transparent back, compare the lettering with the colour of your phone. White lettering can be hard to read on a pale phone.',
        'Check the full model name on the phone before choosing a case. A Pro and a Pro Max can share a design but need different cutouts. If you are buying a gift, confirm the model with the recipient before sending the design details.'
      ].join('\n\n');
    case 'browse-iphone-converter-kits':
      return [
        'Can an iPhone 13 use an iPhone 18 Pro style converter? Only if the product lists your exact model. A listing for iPhone 13 Pro or Pro Max does not confirm a fit for the standard iPhone 13. Find the model name under Settings → General → About, then match it to the option on the product page.',
        'What changes with a converter? The design changes the appearance of the back or camera surround. Your lenses, zoom, battery and software stay the same. The 17 Pro or 18 Pro name describes the look you want. Use your current phone model when choosing the size.',
        'Which part should I choose? A case covers the back, a side bumper runs around the edges and adhesive rings sit around the camera lenses. Compare the bumper-and-camera-frame kits with the converter cases that have an integrated camera surround. Select the same current iPhone model on each product page to compare its price and listed finishes. Check the included pieces before ordering; stacking a lens protector can block the camera or stop a case sitting flat.',
        'For magnetic charging, check the specific case description and your charger. If you are unsure about fit, share the product link and model name with SNERA before ordering. Keep your serial number and IMEI private.',
      ].join('\n\n');
    case 'browse-bmw-car-frames':
      return 'Looking for a BMW 3D photo frame? Compare the car model and colour in the product photos. A mounted miniature stands out from the backing, while a flat print shows the artwork on one surface. Check the product details for the format, frame dimensions and mounting options before measuring your wall.';
    case 'browse-fortuner-car-frames':
      return 'Compare the Fortuner artwork with the vehicle you want to display. Check the body colour, viewing angle and background in each listing. For a shelf, measure the available depth as well as the width. For a wall, confirm the mounting method and allow space around the outer edge.';
    case 'gifts':
      return 'For a personalised birthday gift, choose a photo book keychain for a story in pictures or a desk album for a larger display. For a music fan, a Spotify NFC keychain pairs a photo with a song link. For keys or a bag, compare the attachment and shape of the charm. For an NFC gift, decide which public link you want to share and check that the recipient has a compatible phone. To print a design yourself, request the STL file separately. A physical purchase does not include a digital model.';
    case '3d-car-frames':
      return 'What makes a frame 3D? A mounted miniature stands out from its backing, so you can see the car from an angle. A flat print shows the artwork on one surface. Check the listing for the format and depth before choosing a shelf. For a devotional frame, compare the pose, lettering and colours in the preview. For a multi-panel print, allow space between the panels when measuring your wall.';
    case 'just-mind-things': {
      const quotes = ['Ek Din Zaroor', 'Ruka Nahi Hoon'].filter(quote =>
        products.some(p => p.isActive !== false && clean(p.name).includes(quote)));
      const example = quotes.length ? ' like ' + quotes.map(q => '“' + q + '”').join(' or ') : '';
      return 'Pick a back print' + example + '. Check the size guide against a T-shirt you like to wear for a relaxed fit.';
    }
    case 'phone-cases-accessories':
      return 'On iPhone, open Settings → General → About and read Model Name. On Samsung Galaxy, open Settings → About phone. Match the full name, including Plus, Pro, Pro Max or Ultra. For a converter case, select the phone you own. The design changes the appearance only.';
    case 'digital-video-invitations':
      return 'Choose a design in the Invitations studio based on the actual occasion and the language you want guests to read. For a celebration with multiple functions, check the date, time and venue of each one. Confirm names, spellings and photographs before opening the preview. Use a clear original photo rather than an image compressed by a messaging app. Play the preview on a phone and check whether guests have enough time to read the event details. The studio lets you preview the personalised design before paying; the current price belongs to the selected design. After payment is verified and rendering is complete, download the HD MP4 from My video orders. Share it on WhatsApp with a short plain-text caption containing the venue, directions and guest contact information. A video invitation is a shareable file; a wedding website is a separate option when you want a page with a schedule, location and online RSVP. If you need to amend a date or name, review the edited preview before ordering again. Only include personal photographs and details you are happy for the invited guests to receive. For guests who prefer another language, include a short translated caption with the video. Send a copy to the host for final approval and check that the file plays with sound before sharing it with the full guest list.';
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
  const name = collection.slug === '3d-car-frames' ? '3D Frames' : collectionLabel(collection.name);
  const path = collectionPath(collection.slug);
  const url = absUrl(path);
  const count = products.length;

  const invitations = collection.slug === 'digital-video-invitations';
  const video = invitations && products.find(p => p.slug === 'personalized-video-invitation' && p.isActive !== false);
  const videoPrice = video && Number(video.price) > 0 ? inr(video.price) : '';
  const designChoices = invitations ? [
    ['royal-vows', 'Wedding', 'Royal Vows', 'Plan the ceremony and venue details.'],
    ['ring-affair', 'Engagement', 'A Ring Affair', 'Introduce the couple and share the ring ceremony time.'],
    ['birthday-dream', 'Birthday', 'Birthday Dream', 'Add a favourite photo and the party address.'],
    ['little-miracle', 'Baby shower', 'Little Miracle', 'Share the celebration date and host details.'],
  ].map(([id, occasion, design, tip]) => ({path:'/invitations/create-' + id + '.html', occasion, design, tip})) : null;
  const hasKeys = collection.slug === 'gifts' && products.some(p => /keychain/i.test(p.name));
  const frames = collection.slug === '3d-car-frames';
  const tees = collection.slug === 'outerwear' && count > 0 && products.every(p => /\b(?:t[ -]?shirts?|tees?)\b/i.test(p.name));
  const oldGiftsCopy = hasKeys && !products.some(p => /\bmugs?\b/i.test(p.name));
  const oldGiftTitle = oldGiftsCopy && clean(s.metaTitle) === 'Custom Gifts Online India | Mugs, Keychains & More | SNERA';
  const oldGiftMeta = oldGiftsCopy && clean(s.metaDescription) === 'Shop personalised gifts online at SNERA — custom photo mugs, keychains, LED lamps, showpieces and gift sets. Free shipping above ₹999 across India.';
  const devotional = frames && products.some(p => p.tags?.includes('devotional'));
  const phones = collection.slug === 'phone-cases-accessories';
  const title = phones && !clean(s.metaTitle) ? 'iPhone & Samsung Cases, Covers and Accessories | SNERA' : devotional ? '3D Frames for Cars, Bikes & Devotional Wall Art | SNERA' : (!oldGiftTitle && clean(s.metaTitle)) || (tees && 'Graphic T-Shirts & Oversized Tees Online in India | SNERA') || (frames && '3D Car Frames & Automotive Wall Art Online in India | SNERA') || (hasKeys && 'Personalised Gifts & Keychains Online in India | SNERA') || (invitations ? `Digital Video Invitations for WhatsApp | ${BRAND}` : `${name} Collection | Buy Online | ${BRAND}`);
  const sample = products.slice(0, 3).map((p) => clean(p.name)).filter(Boolean);
  const generated = tees
    ? 'Shop graphic T-shirts from SNERA. Compare the front and back prints, fit and fabric, then use the size guide to choose your tee.'
    : frames
    ? 'Browse 3D car frames and automotive wall art by model. Compare miniatures, colours and panel sets. Check the dimensions for your wall or desk.'
    : invitations
    ? `Compare wedding, engagement, birthday and baby shower video invitations for WhatsApp. Preview designs free and download a personalised HD MP4${videoPrice ? ' from ' + videoPrice : ''}.`
    : count
    ? `Shop the ${BRAND} ${name} collection — ${count} ${count === 1 ? 'piece' : 'pieces'} including ${sample.join(', ')}. Free standard shipping from ${inr(POLICY.freeShippingThreshold)}.`
    : `The ${BRAND} ${name} collection.`;
  const supplied = clean(collection.description);
  const oldGiftIntro = oldGiftsCopy && supplied === 'Personalised gifts crafted and printed just for you — from custom photo mugs and keychains to LED lamps, showpieces, and curated gift sets. The perfect way to make any occasion memorable.';
  const intro = phones ? 'Shop iPhone and Samsung Galaxy cases in India. Compare MagSafe covers, personalised designs, camera rings and screen protectors by device.' : devotional ? 'Shop 3D car frames, bike frames and devotional wall art in India. Compare miniature displays, LED designs and flat prints by model and price.' : oldGiftIntro ? 'Choose a photo book for a shared memory, a name tag for a bag or a 3D printed keychain for someone’s favourite hobby.'
    : invitations && supplied === 'Personalized digital invitation videos for every celebration.' ? generated : supplied || generated;
  const description = devotional ? intro : (!oldGiftMeta && clean(s.metaDescription)) || (hasKeys
    ? 'Shop personalised gifts online in India. Compare photo books, name keychains and desk gifts for birthdays, anniversaries and friends.'
    : truncate(intro, 158));
  const guide = collectionGuide(collection.slug, products);
  const shoppingLinks = ['phone-cases-accessories', 'browse-iphone-converter-kits'].includes(collection.slug)
    ? products.filter(p => p.isActive !== false && !p.seo?.noIndex && Object.hasOwn(accessoryChoices, p.slug))
      .map(p => ({ path: productPath(p.slug), label: accessoryChoices[p.slug] }))
    : [];
  const comparisons = frames ? [
    ['fortuner-3d-car-frame-design-1', 'Fortuner 3D car frame'],
    ['bmw-m4-3d-car-frame-design-1', 'BMW M4 3D car frame'],
    ['porsche-911-gt2-rs-led-frame-night', 'Porsche 911 LED frame'],
    ['kawasaki-ninja-h2r-3d-bike-frame', 'Kawasaki Ninja H2R bike frame'],
    ['hanuman-gada-3d-frame', 'Hanuman Gada devotional frame'],
  ] : collection.slug === 'gifts' ? [
    ['instagram-profile-nfc-keychain', 'NFC keychain for an Instagram profile'],
    ['personalised-spotify-photo-nfc-keychain', 'Spotify NFC keychain with a photo'],
    ['mini-photo-book-keychain-6-photos', 'Mini book keychain for six photos'],
    ['folding-desk-photo-album-12-photos', 'Desk album for twelve photos'],
    ['wooden-notebook-pen-and-keychain-gift-set-1', 'Notebook, pen and keychain set'],
  ] : [];
  for (const [slug, label] of comparisons) {
    const item = products.find(p => p.slug === slug && p.isActive !== false && !p.seo?.noIndex);
    if (item) shoppingLinks.push({ path: productPath(slug), label });
  }
  const cover = absMedia(s.ogImage || collection.image) || (frames && carFrameCover(products));
  const image = cover || `${SITE_URL}/images/og-share.webp`;
  const indexable = count > 0 && !s.noIndex; // thin/empty collections stay out of the index
  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }, { name, url: path }];

  return {
    slug: collection.slug, path, url, canonical: url, indexable,
    robots: indexable ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    title, description, intro, h1: name, image, count,
    ...(collection.slug === 'gifts' && count ? { giftGuides: [
      ['birthday-gift-ideas-personalised', 'Birthday gifts'],
      ['anniversary-gift-ideas-personalised', 'Anniversary gifts'],
      ['gift-ideas-for-boyfriend', 'For boyfriend'],
      ['gift-ideas-for-girlfriend', 'For girlfriend'],
      ['gift-ideas-for-couples', 'For couples'],
      ['personalised-gifts-for-friends', 'For friends'],
      ['personalised-gifts-for-mom', 'For Mum'],
      ['personalised-gifts-for-dad', 'For Dad'],
    ].map(([slug, label]) => ({ path: '/custom/' + slug, label })) } : {}),
    ...(designChoices ? { designChoices, studioAnswers: [
      {
        q: 'Can I edit a sample film myself?',
        a: 'The sample films are examples. To make your own video, choose a studio template and add your text, photos and music. For a custom film in the sample style, ask SNERA for a separate quote.',
        path: '/custom-greetings', label: 'See custom film samples',
      },
      {
        lang: 'hi', q: 'शादी के वीडियो में नाम हिंदी में कैसे लिखूँ?',
        a: 'शुभ विवाह डिज़ाइन खोलें। फ़ोन के कीबोर्ड में हिंदी चुनें और दोनों के नाम लिखें। भुगतान से पहले प्रीव्यू में नाम और मात्राएँ जाँच लें।',
        path: '/invitations/create-hindi-royal.html', label: 'शुभ विवाह डिज़ाइन खोलें',
      },
    ] } : {}),
    ...(guide ? { guide } : {}),
    ...(shoppingLinks.length ? { shoppingLinks, shoppingHeading: frames ? 'Compare 3D frames' : collection.slug === 'gifts' ? 'Choose a personalised gift' : 'Compare phone accessories' } : {}),
    keywords: unique([name.toLowerCase(), `${name.toLowerCase()} ${BRAND.toLowerCase()}`, ...Array.from(s.keywords || []).map(clean)]).slice(0, 10),
    breadcrumbs: crumbs,
    og: { type: 'website', title: devotional ? title : clean(s.ogTitle) || title, description: devotional ? description : clean(s.ogDescription) || description, image, imageAlt: name },
    jsonLd: {
      breadcrumb: breadcrumbJsonLd(crumbs),
      ...(frames && indexable ? {video:{
        '@context':'https://schema.org', '@type':'VideoObject', name:'SNERA 3D car frames in 20 seconds',
        description:'Compare ten frame designs, including striped backgrounds, a BMW display and illuminated borders.',
        contentUrl:absUrl('/car-frames.mp4'), thumbnailUrl:absUrl('/car-frames.jpg'),
        uploadDate:'2026-12-24T16:00:00+05:30', duration:'PT20S'
      }} : {}),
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
  title: 'Personalised Gifts, Phone Cases & 3D Car Frames | SNERA',
  description: 'Shop personalised gifts online in India. Choose a photo keychain, phone case, 3D car frame or graphic T-shirt, or create a video invitation for WhatsApp.',
};
const SHOP = {
  path: '/shop',
  title: 'Shop Phone Cases, T-Shirts & Personalised Gifts | SNERA',
  description: 'Browse phone cases, graphic tees, car frames, 3D prints and personalised gifts. Compare designs and prices in rupees and order online across India.',
};

module.exports = {
  BRAND, CURRENCY, SITE_URL, ORG_ID, POLICY, ROBOTS_INDEX, ROBOTS_NOINDEX, HOME, SHOP, HERO_IMAGE,
  publicMaterial, clean, truncate, leadingSentences, inr, round2, unique, toSlug,
  absUrl, absMedia, productPath, collectionPath, collectionLabel,
  getColours, getImages, getVariants, variantUrl, variantColour, optionLabel, imageAlt, genderLabel, isApparel, isInvitation, collectionGroup, productDetails,
  productSearchName, buildProductSeo, buildCollectionSeo, breadcrumbJsonLd, productJsonLd, packProductJsonLd, safeSlice, resolveCanonical,
};
