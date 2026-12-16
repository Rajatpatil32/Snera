const LISTING_FIELDS = 'name slug price comparePrice images colorGroups.images designColors.image';
const CARD_FIELDS = LISTING_FIELDS + ' colorGroups.isDefault designColors.isDefault designMode';

// The shop uses the product's default variant.
function card(p) {
  const { images = [], colorGroups = [], designColors = [], ...rest } = p;
  const group = colorGroups.find(x => x.isDefault) || colorGroups[0];
  const design = designColors.find(x => x.isDefault) || designColors[0];
  const primary = (p.designMode && design?.image) || group?.images?.[0] || images[0] || design?.image;
  return { ...rest, images: primary ? [primary] : [], colorGroups: [], designColors: [] };
}

// Match ApprovedCatalogue.thumb on shelves and collection pages, including
// hand-picked homepage images. Keep only the fields selected for this view.
function listingCard(p) {
  const { _id, name, slug, price, comparePrice, homepageImage } = p;
  const primary = homepageImage || p.images?.[0] || p.colorGroups?.[0]?.images?.[0] || p.designColors?.[0]?.image;
  return { _id, name, slug, price, comparePrice, homepageImage, images: primary ? [primary] : [] };
}

function collectionCard(p) {
  const { category, sizes, tags, sourceOptions, sourceVariants } = p;
  return {
    ...listingCard(p),
    category, sizes, tags, sourceOptions, sourceVariants,
    colorGroups: (p.colorGroups || []).map(({ name }) => ({ name })),
  };
}

module.exports = { CARD_FIELDS, card, LISTING_FIELDS, listingCard, collectionCard };
