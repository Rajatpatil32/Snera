'use strict';

const { absUrl, productPath, resolveCanonical } = require('./seo');

const { listingCard } = require('./catalogueCards');
const { reviewed: reviewedGraphicTees, revision: graphicReviewRevision } = require('./reviewedGraphicTees');

const MIN_PRODUCTS = 4;
const PHONE = 'Phone Cases & Accessories';
const CAR = '3D Car Frames';
// The parent department carries bike frames too. Brand pages promise cars.
const BIKE_FRAME = /\b(?:(?:super|motor)[ -]?)?bikes?\b|\bmotor[ -]?cycles?\b/i;
const ANIME = /\b(anime|naruto|one piece|gojo|jujutsu|demon slayer|dragon ball|akatsuki)\b/i;
const ACCESSORY = /\b(airpods?|earbuds?|charger|cable|adapter|ipad|tablet|watch|converter|screen protector)\b/i;

// Use the title and explicit device options. A colour such as "Galaxy Bond"
// or a broad marketing tag is not evidence of model compatibility.
function phoneCase(product) {
  return product.category === PHONE && /\b(cases?|covers?|bumper)\b/i.test(product.name)
    && !ACCESSORY.test(product.name);
}

const namedCase = pattern => p => phoneCase(p) && pattern.test(p.name);
const deviceCase = pattern => p => phoneCase(p) && (pattern.test(p.name)
  || (Array.isArray(p.sizes) && p.sizes.some(size => pattern.test(size))));
const magSafeCase = namedCase(/\bmagsafe\b/i);
const tee = p => /\b(t[ -]?shirts?|tees?)\b/i.test(p.name) && p.category !== PHONE && p.category !== CAR;

function topic(key, name, description, matches) {
  return { slug: 'browse-' + key, name, description, matches };
}

// A finite set of buying decisions, never a page per query, colour or filter.
// Earlier topics take precedence if two would offer almost the same products.
const definitions = [
  topic('iphone-converter-kits', 'iPhone Converter Cases & Kits',
    'Compare iPhone 17 Pro and 18 Pro style converter kit prices, bumper cases and camera rings. Check the exact model you own before choosing a finish.',
    p => p.category === PHONE && /\biphone\b/i.test(p.name) && /\bconverter\b/i.test(p.name)
      && /\b(case|cover|bumper|ring|kit)\b/i.test(p.name) && !/\b(charger|cable|audio)\b/i.test(p.name)),
  topic('iphone-cases', 'iPhone Cases',
    'Find your model under Settings → General → About. Match the full iPhone name, including Plus, Pro or Pro Max, to the case options before ordering.',
    deviceCase(/\biphone\b/i)),
  topic('samsung-cases', 'Samsung Phone Cases',
    'Check the model name in Settings → About phone. Compare the camera cutouts and select your exact Samsung model, including Plus or Ultra where applicable.',
    deviceCase(/\bsamsung\b|\bgalaxy\s+(?:[asfm]\d+|z\s*(?:fold|flip)|note\s*\d+)\b/i)),
  topic('oneplus-cases', 'OnePlus Phone Cases',
    'Match the OnePlus model in your phone settings to the listed case options. Check the camera position and any R, Nord or Pro designation.',
    deviceCase(/\bone\s?plus\b/i)),
  topic('magsafe-cases', 'MagSafe Phone Cases',
    'Compare cases that mention MagSafe. Check your phone model, the ring position and which magnetic accessories the listing says it supports.',
    p => magSafeCase(p) && !/\b(no|without|non|not)[ -]+magsafe\b/i.test(p.name)),
  topic('clear-phone-cases', 'Clear Phone Cases',
    'See which clear cases show the original phone colour. Compare transparent backs, tinted edges and ring designs in the photos for your model.',
    namedCase(/\b(clear|transparent)\b/i)),
  topic('silicone-phone-cases', 'Silicone Phone Cases',
    'Compare silicone case colours and finishes. Check how the case wraps around the buttons and camera on your particular phone model.',
    namedCase(/\bsilicone\b/i)),
  topic('personalised-phone-cases', 'Personalised Phone Cases',
    'Choose a design for your name, photo or message. Check which details the design accepts and confirm the spelling and phone model before ordering.',
    namedCase(/\b(personali[sz]ed|custom)\b/i)),
  topic('anime-phone-cases', 'Anime Phone Cases',
    'Compare the character artwork on each phone case. Check where your camera cutout falls in the design and select your exact device model.',
    namedCase(ANIME)),
  topic('phone-charms', 'Phone Charms',
    'Compare bead patterns and strap styles. Check the attachment loop in the photos and whether your case has a suitable anchor point.',
    p => p.category === PHONE && /\bphone charms?\b/i.test(p.name) && !phoneCase(p)),
  ...['BMW', 'Thar', 'Fortuner', 'Defender', 'Scorpio', 'Ferrari', 'Lamborghini'].map(model => {
    const pattern = new RegExp('\\b' + model + '\\b', 'i');
    return topic(model.toLowerCase() + '-car-frames', model + ' 3D Car Frames',
      `Compare the ${model} model, paint colour and background in each frame. Check the listed dimensions against the space where you plan to display it.`,
      p => p.category === CAR && pattern.test(p.name) && !BIKE_FRAME.test(p.name));
  }),
  topic('nfc-keychains', 'NFC Keychains',
    'Choose an NFC keychain for an Instagram profile, Spotify song or personal link. Compare photo designs and sets, and check phone compatibility before ordering.',
    p => p.category === 'Gifts' && /\bnfc\b/i.test(p.name) && /keychain/i.test(p.name)),
  topic('led-car-frames', 'LED Car Frames',
    'Compare illuminated car frames by model, colour and artwork. Check the power connection and mounting space before choosing your display.',
    p => p.category === CAR && /\bled\b/i.test(p.name) && !BIKE_FRAME.test(p.name) && !p.tags?.includes('devotional')),
  topic('devotional-3d-frames', 'Devotional 3D Frames',
    'Choose a Hanuman, Ganesha or Shiva frame for your prayer space. Compare poses, colours and dimensions, then confirm the finish before ordering.',
    p => p.category === CAR && p.tags?.includes('devotional')),
  topic('personalised-photo-gifts', 'Personalised Photo Gifts',
    'Choose a photo gift by the shape of its print area. Check the crop and file requirements for the item before sending your picture.',
    p => /\b(photo|photograph|picture)\b/i.test(p.name) && /\b(custom|personali[sz]ed)\b/i.test(p.name)
      && /\b(mug|frame|lamp|cushion|keychain)\b/i.test(p.name) && p.category !== PHONE && p.category !== CAR),
  topic('3d-printed-collectibles', '3D Printed Collectibles',
    'Compare the pose, finish and base of each 3D printed collectible. Check the listed dimensions to see how it fits on your shelf.',
    p => /\b3d[ -]print(?:ed|ing)?\b/i.test(p.name) && /\b(figurine|figure|collectible|miniature)\b/i.test(p.name)),
  topic('anime-graphic-tshirts', 'Anime Graphic T-Shirts',
    'Choose your character artwork, then compare its placement on each tee. Match the listed size and fit to a T-shirt you already wear.',
    p => tee(p) && ANIME.test(p.name)),
  topic('oversized-graphic-tshirts', 'Oversized Graphic T-Shirts',
    'Compare the print and fit of each oversized tee. Measure the width and length of a favourite T-shirt and check them against the size guide.',
    p => tee(p) && /\boversized\b/i.test(p.name) && (/\b(graphic|print|printed)\b/i.test(p.name) || (p.category === 'Outerwear' && reviewedGraphicTees.has(p.slug)))),
  // Keep the established department URL when there is a varied public range.
  // Specific case collections take priority if their memberships overlap.
  {slug:'phone-cases-accessories', name:PHONE, minimum:12,
    description:'Compare phone cases, charger covers and accessories by device. Check the full model name and camera layout before choosing a case.',
    matches:p => p.category === PHONE},
];

// The former phone landing address now represents the public department.
// Do not use any archived collection's content, membership or metadata.
function reservesTopic(c) {
  return c.slug !== 'phone-cases-accessories' || c.isActive !== false;
}

const topicSlugs = new Set(definitions.map(d => d.slug));
const isSearchCollectionSlug = slug => topicSlugs.has(slug);

function eligible(p) {
  return p && p.isActive !== false && !p.seo?.noIndex && p.slug
    && Number.isFinite(Number(p.price)) && Number(p.price) > 0;
}

// Mirrors buildManifest: a stale canonical override must not hide a live product.
function discoverableProducts(products) {
  const candidates = products.filter(eligible);
  const activeSlugs = new Set(candidates.map(p => p.slug));
  return candidates.filter(p => !p.seo?.canonicalUrl
    || resolveCanonical(p, { activeSlugs }) === absUrl(productPath(p.slug)));
}

function manualProducts(c, pool) {
  const ids = new Set((c.products || []).map(p => String(p?._id || p)));
  return pool.filter(p => p.category === c.name || (p._id != null && ids.has(String(p._id))));
}

function collectionProducts(c, products) {
  if (c.searchLanding) return c.products;
  return manualProducts(c, discoverableProducts(products));
}

function topicImage(products) {
  for (const p of products) {
    const image = listingCard(p).images[0];
    if (image) return image;
  }
}

function similar(a, b) {
  const intersection = [...a].filter(slug => b.has(slug)).length;
  return intersection >= 0.8 * (a.size + b.size - intersection);
}

function buildSearchCollections(products, existing = []) {
  const pool = [...new Map(discoverableProducts(products)
    .filter(p => /^[a-z0-9][a-z0-9-]*$/i.test(p.slug))
    .map(p => [p.slug, p])).values()]
    .sort((a, b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);

  const occupied = new Set(existing.filter(reservesTopic).map(c => c.slug));
  const live = existing.filter(c => c.isActive !== false);
  const names = new Set(live.map(c => String(c.name).trim().toLowerCase()));
  const groups = live.map(c => new Set(manualProducts(c, pool).map(p => p.slug)));
  const topics = [];
  for (const { slug, name, description: defaultDescription, matches, minimum = MIN_PRODUCTS } of definitions) {
    if (occupied.has(slug) || names.has(name.toLowerCase())) continue;
    const rows = pool.filter(matches);
    if (rows.length < minimum) continue;
    const slugs = new Set(rows.map(p => p.slug));
    if (groups.some(group => similar(slugs, group))) continue;
    groups.push(slugs);
    let updatedAt;
    for (const p of rows) {
      const at = p.updatedAt && new Date(p.updatedAt);
      if (at && Number.isFinite(at.getTime()) && (!updatedAt || at > updatedAt)) updatedAt = at;
    }
    if (slug === 'browse-oversized-graphic-tshirts' && rows.some(p => reviewedGraphicTees.has(p.slug))) {
      const revision = new Date(graphicReviewRevision);
      if (!updatedAt || revision > updatedAt) updatedAt = revision;
    }
    const showMSeries = slug === 'browse-bmw-car-frames' &&
      [/\bBMW M4\b/i, /\bBMW M8\b/i].every(model => rows.some(p => model.test(p.name)));
    const description = showMSeries
      ? 'Looking for a 3D BMW photo frame? Compare BMW M4 and M8 car frames by colour, background and display format. Check sizes and prices for each design.'
      : defaultDescription;
    const metaTitle = showMSeries ? 'BMW M4 & M8 3D Car Photo Frames in India | SNERA'
      : slug === 'browse-iphone-converter-kits' ? 'iPhone Converter Kits – Compare Models & Prices | SNERA'
      : `${name} Online in India | SNERA`;
    topics.push({
      slug, name, description, updatedAt, isActive: true, searchLanding: true, products: rows,
      seo: { metaTitle, metaDescription: description, ogImage: topicImage(rows) },
    });
  }
  return topics;
}

module.exports = {
  buildSearchCollections, collectionProducts, discoverableProducts, eligible, definitions,
  reservesTopic, isSearchCollectionSlug, topicImage, MIN_PRODUCTS,
};
