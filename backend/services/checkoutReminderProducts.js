'use strict';
const Product = require('../models/Product');
const { MAX_ITEMS, MAX_QTY } = require('./orderPricing');
const { orderImageFor, safeImage, IMAGE_FIELDS } = require('./orderImages');
const { isStoreSlug } = require('./productUrls');

// WhatsApp is an enquiry, so the only durable cart data is a short-lived list
// of references. Do not copy customer instructions, URLs or prices into it.
function references(items) {
  if (!Array.isArray(items)) return [];
  const refs = [];
  for (const line of items.slice(0, MAX_ITEMS)) {
    if (typeof line?.productId !== 'string' || !/^[a-f0-9]{24}$/i.test(line.productId) ||
        !Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY) continue;
    const ref = { productId: line.productId.toLowerCase(), qty: line.qty };
    for (const key of ['size', 'colour']) {
      const value = line[key];
      if (typeof value === 'string' && value.length && value.length <= 128) ref[key] = value;
    }
    refs.push(ref);
  }
  return refs;
}

function enquiryReferences(raw) {
  if (typeof raw !== 'string' || raw.length > 24000) return [];
  try { return references(JSON.parse(raw)); } catch { return []; }
}

async function reminderProducts(items) {
  const refs = references((items || []).map(item => ({ ...item, productId: String(item.productId) })));
  if (!refs.length) return [];
  // Resolve once at send time so renamed products use the current link, and
  // products taken off sale during the wait never get an outdated link.
  const ids = [...new Set(refs.map(ref => ref.productId))];
  const products = await Product.find({ _id: { $in: ids }, isActive: true, productType: { $ne: 'digital-invitation' } })
    .select('name ' + IMAGE_FIELDS).limit(ids.length).maxTimeMS(2000).lean();
  const lookup = new Map(products.map(p => [String(p._id), p]));
  const rows = [];
  for (const ref of refs) {
    const product = lookup.get(ref.productId);
    if (!product?.name || !isStoreSlug(product.slug) || product.slug === 'personalized-video-invitation') continue;
    rows.push({
      name: product.name, qty: ref.qty, url: 'https://snera.in/product/' + product.slug,
      image: safeImage(orderImageFor(product, ref)),
    });
  }
  return rows;
}

module.exports = { enquiryReferences, reminderProducts };
