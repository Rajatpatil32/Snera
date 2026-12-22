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
    "Xmart 8K Borderless Glass for iPhone 18 Pro & Pro Max"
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
  const fabric = publicMaterial(product.fabric);
  if (fabric) facts.push({ label: 'Material', value: fabric });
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
      (colour ? colour + ': ' : '') + [...sizes].join(', '));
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
const reviewedBuyerGuides = Object.freeze({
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

  if (Object.hasOwn(reviewedBuyerGuides, product.slug)) {
    longDescription = [longDescription, reviewedBuyerGuides[product.slug]].filter(Boolean).join('\n\n');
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
    ...(Object.hasOwn(reviewedBuyerGuides, product.slug) ? { editorialRevision: '2026-12-22T00:00:00Z' } : {}),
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
    case 'browse-bmw-car-frames':
      return 'Looking for a BMW 3D photo frame? Compare the car model and colour in the product photos. A mounted miniature stands out from the backing, while a flat print shows the artwork on one surface. Check the product details for the format, frame dimensions and mounting options before measuring your wall.';
    case 'browse-fortuner-car-frames':
      return 'Compare the Fortuner artwork with the vehicle you want to display. Check the body colour, viewing angle and background in each listing. For a shelf, measure the available depth as well as the width. For a wall, confirm the mounting method and allow space around the outer edge.';
    case 'gifts':
      return 'For keys or a bag, compare the attachment and shape of the charm. For an NFC gift, decide which public link you want to share and check that the recipient has a compatible phone. To print a design yourself, request the STL file separately. A physical purchase does not include a digital model.';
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
    ? 'Shop 3D printed keychains and personalised gifts in India. Compare name tags, miniatures and bag charms, or request an STL file for your own print.'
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
