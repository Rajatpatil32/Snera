const studio = require('./studio');
const { storeCanonical } = require('./productUrls');
const LISTING_FIELDS = 'name slug productType category tags price comparePrice images colorGroups.images designColors.image';
const CARD_FIELDS = LISTING_FIELDS + ' colorGroups.isDefault designColors.isDefault designMode';
// Project storefront data explicitly, so raw design uploads, historic slugs
// and importer metadata stay private even on unpaginated/lean responses.
const PUBLIC_FIELDS = '_id name slug productType category gender price comparePrice description fabric careInstructions ' +
  'sizes sizePricing soldSizes colorGroups images designMode designColors glyph badge isActive isFeatured tags weight seo createdAt updatedAt';
const publicKeys = PUBLIC_FIELDS.split(' ').concat('homepageImage');
function projectProduct(product) {
  product = studio(product);
  const result = {};
  for (const key of publicKeys) if (Object.hasOwn(product, key)) result[key] = product[key];
  if (result.seo?.canonicalUrl && !storeCanonical(result.seo.canonicalUrl)) {
    result.seo = { ...result.seo, canonicalUrl: '' };
  }
  return result;
}

// Two imported promotional badges contradict the shipping rate computed
// from the basket. Keep qualified shipping terms and seller edits intact.
function buyerDescription(category, text) {
  if (category !== 'Phone Cases & Accessories' || typeof text !== 'string' ||
      !/^Explore [^\n]+? at SNERA\. Choose the available (?:options that suit your device or accessory needs|personalisation options for your design)\./.test(text)) return text;
  return text.replace(/ \| 🚚 Free Shipping(?=\r?\n|$)/g, '')
    .replace(/🚚 Free (?:Shipping|Delivery) \| /g, '');
}

function withBuyerDescription(result) {
  const description = buyerDescription(result.category, result.description);
  return description === result.description ? result : { ...result, description };
}

function publicProduct(product) {
  return withBuyerDescription(projectProduct(product));
}

// Just Mind Things and tagged anime tees use a back print first and its matching chest view second.
// Never mix colours or send the rest of the gallery to listing pages.
function cardImages(p, primary) {
  if (!primary) return [];
  if (p.category === 'Just Mind Things' || (p.category === 'Anime' && p.tags?.includes('back-print-pair'))) {
    const pair = [p.images, ...(p.colorGroups || []).map(group => group.images)]
      .find(images => images?.[0] === primary && images[1] && images[1] !== primary);
    if (pair) return pair.slice(0, 2);
  }
  return [primary];
}

// The shop uses the product's default variant.
function card(p) {
  p = studio(p);
  const { _id, name, slug, price, comparePrice, designMode, images = [], colorGroups = [], designColors = [] } = p;
  const group = colorGroups.find(x => x.isDefault) || colorGroups[0];
  const design = designColors.find(x => x.isDefault) || designColors[0];
  const primary = (p.designMode && design?.image) || group?.images?.[0] || images[0] || design?.image;
  return { _id, name, slug, productType: p.productType, price, comparePrice, designMode, images: cardImages(p, primary), colorGroups: [], designColors: [] };
}

// Match ApprovedCatalogue.thumb on shelves and collection pages, including
// hand-picked homepage images. Keep only the fields selected for this view.
function listingCard(p) {
  p = studio(p);
  const { _id, name, slug, price, comparePrice, homepageImage } = p;
  const primary = homepageImage || p.images?.[0] || p.colorGroups?.[0]?.images?.[0] || p.designColors?.[0]?.image;
  return { _id, name, slug, productType: p.productType, price, comparePrice, homepageImage, images: cardImages(p, primary) };
}

function collectionCard(p) {
  const { category, sizes, tags, sourceOptions, sourceVariants } = p;
  return {
    ...listingCard(p),
    category, sizes, tags, sourceOptions, sourceVariants,
    colorGroups: (p.colorGroups || []).map(({ name }) => ({ name })),
  };
}

module.exports = { CARD_FIELDS, card, LISTING_FIELDS, listingCard, collectionCard, PUBLIC_FIELDS, publicProduct, projectProduct, withBuyerDescription, buyerDescription };

