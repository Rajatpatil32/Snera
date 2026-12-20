'use strict';
const catalogue = require('../data/frameDetails.json');

// An admin replacing the cover or creating new colour groups takes precedence.
function frameDetails(product) {
  const entry = catalogue[product.slug];
  if (!entry?.cover || product.images?.[0] !== entry.cover ||
      product.designMode || product.colorGroups?.length) return null;
  return entry;
}
function frameOption(product, size) {
  const options = frameDetails(product)?.options;
  return options && Object.hasOwn(options, size) ? options[size] : null;
}
module.exports = { frameDetails, frameOption };
