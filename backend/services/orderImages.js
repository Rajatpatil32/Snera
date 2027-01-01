'use strict';

const { frameOption } = require('./frameDetails');
const fs = require('node:fs');
const { getColours } = require('./seo');

const CDN = 'https://cdn.snera.in/images/';
const MAX_PRODUCTS = 250;
const IMAGE_FIELDS = [
  'slug slugHistory images', 'colorGroups.name colorGroups.images colorGroups.isDefault',
  'designMode designColors.name designColors.image designColors.isDefault',
].join(' ');

// Older orders contain browser-supplied URLs. Only extract a single image
// filename from known SNERA paths. Never send a browser to a customer URL.
function safeImage(value) {
  if (typeof value === 'string' && /^https:\/\/snera\.in\/gravity-v2\/(?:holder|phone|mechanism)\.webp$/.test(value)) return value;
  if (typeof value !== 'string' || value.length > 500) return null;
  if (/^https:\/\/snera\.in\/studio\/(?:motor-[0-5]|grid-[0-9]{1,2}|frame-[0-9]{1,2}-[0-9]{1,2})\.webp$/.test(value)) return value;
  const path = value.trim().split(/[?#]/, 1)[0].replace(
    /^https?:\/\/(?:cdn\.snera\.in|api\.snera\.in|(?:www\.)?snera\.in|snera-1\.onrender\.com|suvidhasetu\.netraa\.co\.in)\//i,
    '/'
  );
  const file = path.replace(/^\/?(?:uploads|(?:snera\/)?images)\//i, '');
  let name;
  try { name = decodeURIComponent(file); } catch { return null; }
  if (!/^[\w-][\w.() +,-]{0,249}\.(?:jpe?g|png|webp|gif|avif)$/i.test(name)) return null;
  return CDN + encodeURIComponent(name);
}

// Imported phone models/colours are stored as sizes, without a photo field.
// Keep just the distinct variant mapping once, using the original migration's
// filename algorithm. Never use an import URL or guess based on array position.
let imports;
function importedImages() {
  if (imports) return imports;
  imports = new Map();
  try {
    const { source, filename } = require('../scripts/migrate-imported-images');
    const rows = JSON.parse(fs.readFileSync(require.resolve('../data/imported-catalogue.json'), 'utf8'));
    for (const row of rows) {
      const photos = new Map();
      for (const variant of row.sourceVariants || []) {
        const url = variant.featured_image?.src;
        if (variant.title && url && source(url)) photos.set(variant.title, CDN + filename(url));
      }
      if (new Set(photos.values()).size > 1) imports.set(row.slug, photos);
    }
  } catch {
    console.warn('Imported order photo index unavailable. Using product galleries.');
  }
  return imports;
}

function gallery(product, item, colours = getColours(product)) {
  const frame = frameOption(product, item.size);
  if (frame && !item.colour) return [frame.image];
  const selected = item.colour ? colours.find(c => c.name === item.colour) : null;
  if (item.colour && !selected) return []; // A retired colour has no dependable substitute.
  const group = selected || colours.find(c => c.isDefault) || colours[0];
  if (group?.images.length) return group.images;
  const images = product.images || [];
  if (item.size && images.length > 1 && images.some(url => typeof url === 'string' && url.includes('snera_import_'))) {
    const index = importedImages();
    for (const slug of [product.slug, ...(product.slugHistory || [])]) {
      const target = index.get(slug)?.get(item.size);
      if (!target) continue;
      const match = images.find(url => safeImage(url) === target);
      if (match) return [match];
    }
  }
  return images;
}

function orderImageFor(product, item, colours) {
  for (const image of gallery(product, item, colours)) {
    const url = safeImage(image);
    if (url) return url === CDN + image ? image : url;
  }
}

// Mutate lean response objects only. This does not backfill historical orders.
async function enrichOrderImages(orders, { includeFallbacks = false } = {}) {
  const pending = new Map();
  for (const order of orders) {
    for (const item of order.items || []) {
      const saved = item.image;
      item.image = safeImage(saved);
      delete item.imageSource;
      delete item.imageFallback;
      const checkVariant = item.colour || (item.size && item.image?.includes('snera_import_'));
      if (!includeFallbacks && item.image && saved === item.image && !checkVariant) continue;
      const id = String(item.productId).toLowerCase();
      if (!/^[a-f0-9]{24}$/.test(id)) continue;
      if (!pending.has(id)) {
        if (pending.size >= MAX_PRODUCTS) continue;
        pending.set(id, []);
      }
      pending.get(id).push(item);
    }
  }
  if (!pending.size) return orders;

  let products;
  try {
    const Product = require('../models/Product');
    products = await Product.find({ _id: { $in: [...pending.keys()] } })
      .select(IMAGE_FIELDS).limit(pending.size).maxTimeMS(1500).lean();
  } catch {
    // A catalogue timeout must not prevent the team from fulfilling orders.
    console.warn('Order image lookup failed. Showing saved photos only.');
    return orders;
  }
  for (const product of products) {
    const colours = getColours(product);
    const cover = safeImage(product.images?.[0]);
    for (const item of pending.get(String(product._id)) || []) {
      const photos = gallery(product, item, colours).map(safeImage).filter(Boolean);
      if (!photos.length) continue;
      // Earlier carts saved the product cover even for a different model.
      // Keep every other snapshot, including ones since removed from sale.
      if (!item.image || ((item.colour || item.size) && item.image === cover && !photos.includes(cover))) {
        item.image = photos[0];
        item.imageSource = 'catalogue';
      }
      const backup = photos.find(url => url !== item.image);
      if (backup) item.imageFallback = backup;
    }
  }
  return orders;
}

module.exports = { enrichOrderImages, orderImageFor, safeImage, IMAGE_FIELDS };
