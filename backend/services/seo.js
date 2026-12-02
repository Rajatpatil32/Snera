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
const slugify = require('slugify');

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
  if (/^https?:\/\//i.test(s)) return s;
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
  let alt = colour ? `${base} – ${colour}` : base;
  if (position > 1) alt += ` – view ${position}`;
  return truncate(alt, 125);
}

/** Ordered, de-duplicated, absolute product images with unique alt text. Default colour first. */
function getImages(product) {
  const colours = getColours(product);
  const out = [];
  const seen = new Set();
  const perColour = {};
  const push = (src, colour) => {
    const url = absMedia(src);
    if (!url || seen.has(url)) return;
    seen.add(url);
    const key = colour || '';
    perColour[key] = (perColour[key] || 0) + 1;
    out.push({ url, colour: colour || null, alt: imageAlt(product, { colour, position: perColour[key] }) });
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
function getVariants(product) {
  const colours = getColours(product);
  const sizes = Array.from(product.sizes || []).filter(Boolean);
  const globalSold = Array.from(product.soldSizes || []);
  const extra = (size) => {
    const row = Array.from(product.sizePricing || []).find((sp) => sp.size === size);
    return (row && Number(row.extraPrice)) || 0;
  };
  const basePrice = Number(product.price);          // imports may deliver "799" — never concatenate
  const baseCompare = Number(product.comparePrice);
  const id = String(product._id || product.slug);
  const onSale = !!(baseCompare && baseCompare > basePrice);
  const variants = [];
  const usedSkus = new Set();
  // Stable, readable variant ids: <productId>-<colour>-<size>, max 50 chars (Merchant Center limit).
  const makeSku = (colour, size) => {
    const sizePart = size ? toSlug(size) : '';
    const room = Math.max(4, 50 - id.length - sizePart.length - 2);
    const colourPart = colour ? toSlug(colour.name).slice(0, room).replace(/-+$/, '') : '';
    let sku = [id, colourPart, sizePart].filter(Boolean).join('-');
    for (let n = 2; usedSkus.has(sku); n += 1) sku = `${[id, colourPart, sizePart].filter(Boolean).join('-').slice(0, 46)}-${n}`;
    usedSkus.add(sku);
    return sku;
  };
  for (const colour of colours.length ? colours : [null]) {
    for (const size of sizes.length ? sizes : [null]) {
      const sold = colour && colour.soldSizes.length ? colour.soldSizes : globalSold;
      variants.push({
        sku: makeSku(colour, size),
        colourIndex: colour ? colours.indexOf(colour) : null,
        colour: colour ? colour.name : null,
        size,
        price: round2(basePrice + (size ? extra(size) : 0)),
        comparePrice: onSale ? round2(baseCompare + (size ? extra(size) : 0)) : null,
        inStock: size ? !sold.includes(size) : true,
        image: colour && colour.images[0] ? absMedia(colour.images[0]) : null,
      });
    }
  }
  return variants;
}

/**
 * Clothing-style attributes (gender / audience / age group) are only emitted for apparel.
 * `gender` defaults to "Unisex" in the Product model, so it is NOT evidence by itself:
 * a product counts as apparel when it has sizes, or is explicitly Men/Women, or looks like a garment.
 */
function isApparel(product) {
  if (Array.from(product.sizes || []).filter(Boolean).length) return true;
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
function buildTitle(product, name, category) {
  const override = clean(product.seo && product.seo.metaTitle);
  if (override) return override;
  const candidates = [
    category ? `${name} – ${category} | Buy Online | ${BRAND}` : null,
    `${name} | Buy Online | ${BRAND}`,
    `${name} | ${BRAND}`,
  ].filter(Boolean);
  return candidates.find((c) => c.length <= 60) || `${truncate(name, 60 - BRAND.length - 3)} | ${BRAND}`;
}

function buildDescription(product, name, category, colours, sizes) {
  const override = clean(product.seo && product.seo.metaDescription);
  if (override) return override;

  const facts = [];
  if (colours.length) facts.push(`Colours: ${colours.map((c) => c.name).join(', ')}.`);
  if (sizes.length) facts.push(`Sizes: ${sizes.join(', ')}.`);
  if (product.fabric) facts.push(`Fabric: ${clean(product.fabric)}.`);
  facts.push(`${inr(product.price)} at ${BRAND}.`);

  const lead = leadingSentences(product.description, 90);
  const intro = lead ? `${name} — ${lead}` : `${name}${category ? ` — ${category}` : ''} from ${BRAND}.`;
  const out = [intro, ...facts];
  // Add facts only while they fit in ~155 chars.
  let text = out[0];
  for (const fact of out.slice(1)) {
    if (`${text} ${fact}`.length > 155) break;
    text = `${text} ${fact}`;
  }
  return truncate(text, 160);
}

function buildKeywords(product, name, category, colours) {
  const seo = product.seo || {};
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
    if (u.host === site.host && m && ctx.activeSlugs.has(m[1])) return absUrl(productPath(m[1]));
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

function returnPolicy(onSale) {
  const base = { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', merchantReturnLink: absUrl('/refund-policy') };
  // RefundPolicyPage: "Sale items … are not eligible for returns."
  if (onSale) return { ...base, returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' };
  return {
    ...base,
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: POLICY.returnDays,
    returnMethod: 'https://schema.org/ReturnByMail',
    // RefundPolicyPage §6: return shipping is borne by the customer (unless damaged/defective).
    returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
  };
}

function offerFor(url, price, inStock, onSale) {
  return {
    '@type': 'Offer',
    url,
    priceCurrency: CURRENCY,
    price,
    itemCondition: 'https://schema.org/NewCondition',
    availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    seller: { '@id': ORG_ID },
    shippingDetails: shippingDetails(price),
    hasMerchantReturnPolicy: returnPolicy(onSale),
  };
}

function productJsonLd(product, seo) {
  const id = String(product._id || product.slug);
  const variants = getVariants(product);
  const onSale = !!(product.comparePrice && product.comparePrice > product.price);
  const hasChoices = getColours(product).length > 0 || (product.sizes || []).filter(Boolean).length > 0;
  const gender = product.gender === 'Men' ? 'male' : product.gender === 'Women' ? 'female' : 'unisex';

  const common = {
    '@context': 'https://schema.org',
    name: clean(product.name),
    description: seo.longDescription,
    url: seo.url,
    brand: { '@type': 'Brand', name: BRAND },
    ...(seo.images.length ? { image: seo.images.slice(0, 10).map((i) => i.url) } : {}),
    ...(product.category ? { category: clean(product.category) } : {}),
    ...(product.fabric ? { material: clean(product.fabric) } : {}),
    ...(isApparel(product) ? { audience: { '@type': 'PeopleAudience', suggestedGender: gender } } : {}),
    // Only emitted when genuine review data exists on the record (no review feature yet).
    ...(product.reviewCount > 0 && product.avgRating
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.avgRating, reviewCount: product.reviewCount, bestRating: 5, worstRating: 1 } }
      : {}),
  };

  if (!hasChoices) {
    const v = variants[0];
    return {
      ...common,
      '@type': 'Product',
      '@id': `${seo.url}#product`,
      sku: id,
      offers: offerFor(seo.url, v.price, v.inStock, onSale),
    };
  }

  const varies = [];
  if (getColours(product).length) varies.push('https://schema.org/color');
  if ((product.sizes || []).filter(Boolean).length) varies.push('https://schema.org/size');
  const fallbackImage = seo.images[0] && seo.images[0].url;
  return {
    ...common,
    '@type': 'ProductGroup',
    '@id': `${seo.url}#product`,
    productGroupID: id,
    variesBy: varies,
    hasVariant: variants.map((v) => ({
      '@type': 'Product',
      sku: v.sku,
      name: [clean(product.name), v.colour, v.size].filter(Boolean).join(' – '),
      ...(v.colour ? { color: v.colour } : {}),
      ...(v.size ? { size: v.size } : {}),
      ...((v.image || fallbackImage) ? { image: v.image || fallbackImage } : {}),
      offers: offerFor(seo.url, v.price, v.inStock, onSale),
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
/**
 * @param {object} product  Product document / lean object
 * @param {object} ctx      { collection?: {name, slug}, activeSlugs?: Set<string> }
 */
function buildProductSeo(product, ctx = {}) {
  const seoFields = product.seo || {};
  const name = clean(product.name);
  const category = clean(product.category);
  const colours = getColours(product);
  const sizes = Array.from(product.sizes || []).filter(Boolean);
  const images = getImages(product);
  const variants = getVariants(product);
  const url = absUrl(productPath(product.slug));
  const canonical = resolveCanonical(product, ctx);
  const indexable = !seoFields.noIndex;

  const title = buildTitle(product, name, category);
  const description = buildDescription(product, name, category, colours, sizes);
  const longDescription = clean(product.description) || description;

  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }];
  if (ctx.collection && ctx.collection.slug) crumbs.push({ name: clean(ctx.collection.name), url: collectionPath(ctx.collection.slug) });
  crumbs.push({ name, url: productPath(product.slug) });

  const seo = {
    slug: product.slug,
    path: productPath(product.slug),
    url,
    canonical,
    indexable,
    robots: indexable ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    title,
    description,
    longDescription,
    h1: name,
    focusKeyword: clean(seoFields.focusKeyword) || name.toLowerCase(),
    keywords: buildKeywords(product, name, category, colours),
    images,
    image: images[0] ? images[0].url : null,
    imageAlt: images[0] ? images[0].alt : name,
    price: round2(product.price),
    comparePrice: product.comparePrice && product.comparePrice > product.price ? round2(product.comparePrice) : null,
    currency: CURRENCY,
    inStock: variants.some((v) => v.inStock),
    colours: colours.map((c) => ({ name: c.name, hex: c.hex })),
    sizes,
    breadcrumbs: crumbs,
    og: {
      type: 'product',
      title: clean(seoFields.ogTitle) || title,
      description: clean(seoFields.ogDescription) || description,
      image: images[0] ? images[0].url : `${SITE_URL}/images/og-share.jpg`,
      imageAlt: images[0] ? images[0].alt : name,
    },
  };
  seo.jsonLd = { product: productJsonLd(product, seo), breadcrumb: breadcrumbJsonLd(crumbs) };
  return seo;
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

  const title = clean(s.metaTitle) || `${name} Collection | Buy Online | ${BRAND}`;
  const sample = products.slice(0, 3).map((p) => clean(p.name)).filter(Boolean);
  const generated = count
    ? `Shop the ${BRAND} ${name} collection — ${count} ${count === 1 ? 'piece' : 'pieces'} including ${sample.join(', ')}. Free shipping above ${inr(POLICY.freeShippingThreshold)}.`
    : `The ${BRAND} ${name} collection.`;
  const description = clean(s.metaDescription) || (clean(collection.description) ? truncate(collection.description, 158) : truncate(generated, 158));
  const intro = clean(collection.description) || generated;
  const image = absMedia(s.ogImage || collection.image) || `${SITE_URL}/images/og-share.jpg`;
  const indexable = count > 0 && !s.noIndex; // thin/empty collections stay out of the index
  const crumbs = [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }, { name, url: path }];

  return {
    slug: collection.slug, path, url, canonical: url, indexable,
    robots: indexable ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    title, description, intro, h1: name, image, count,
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
const HERO_IMAGE = process.env.HERO_IMAGE_URL || 'https://suvidhasetu.netraa.co.in/uploads/landing_page_section.webp';

const HOME = {
  path: '/',
  title: 'Custom T-Shirts & Personalised Gifts in India | SNERA',
  description: 'Design your own custom t-shirts and personalised gifts with SNERA. Printed on demand, no minimum order, delivered across India. Free shipping above ₹999.',
};
const SHOP = {
  path: '/shop',
  title: 'All Products | Custom T-Shirts & Personalised Gifts | SNERA',
  description: "Browse SNERA's custom t-shirts and personalised gifts. Design your own and get it delivered across India. Free shipping above ₹999.",
};

module.exports = {
  BRAND, CURRENCY, SITE_URL, ORG_ID, POLICY, ROBOTS_INDEX, ROBOTS_NOINDEX, HOME, SHOP, HERO_IMAGE,
  clean, truncate, leadingSentences, inr, round2, unique, toSlug,
  absUrl, absMedia, productPath, collectionPath,
  getColours, getImages, getVariants, imageAlt, genderLabel, isApparel, collectionGroup,
  buildProductSeo, buildCollectionSeo, breadcrumbJsonLd, productJsonLd, safeSlice,
};