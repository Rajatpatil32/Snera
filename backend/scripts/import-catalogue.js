'use strict';

// The archived catalogue is also a lookup table for historical orders. Never
// reintroduce its old URLs or imported assets as current products.
const { isStoreSlug, validateProductFields } = require('../services/productUrls');
const { previousProductSlugs } = require('../services/establishedUrls');
const sourceBrand = /\b(?:case[\s_-]*safe|wheels[\s_-]*on[\s_-]*frame)\b/i;
const externalLink = /\/\/(?!(?:cdn\.|api\.|www\.)?snera\.in(?:[/?#]|"|$))/i;

function prepareRows(rows) {
  const seen = new Set();
  return rows.map((row, i) => {
    // Never let imported history override the store's redirect ownership.
    const { sourceVariants, sourceOptions, slugHistory, __v, createdAt, updatedAt, ...product } = row;
    const json = JSON.stringify(product);
    if (!isStoreSlug(product.slug) || Object.hasOwn(previousProductSlugs, product.slug) ||
        sourceBrand.test(json) || externalLink.test(json)) {
      throw new Error(`Row ${i + 1} has a legacy slug, seller reference or external URL. Use a clean SNERA catalogue.`);
    }
    validateProductFields(product);
    if (seen.has(product.slug)) throw new Error(`Duplicate catalogue slug on row ${i + 1}.`);
    seen.add(product.slug);
    return product;
  });
}

async function insertNew(Product, product) {
  // Renamed and archived products still own their original paths. Disabling
  // automatic timestamps keeps even updatedAt intact when the filter matches.
  const owners = [{ slug: product.slug }, { slugHistory: product.slug }];
  if (product._id) owners.push({ _id: product._id });
  const now = new Date();
  return Product.updateOne({ $or: owners }, {
    $setOnInsert: { ...product, createdAt: now, updatedAt: now },
  }, { upsert: true, runValidators: true, timestamps: false });
}

async function main() {
  const rows = require('../data/imported-catalogue.json');
  const apply = process.argv.includes('--apply');
  let products;
  try {
    products = prepareRows(rows);
  } catch (error) {
    if (apply) throw error;
    console.log(`Dry run blocked. ${error.message} No database changes.`);
    return;
  }
  if (!apply) {
    console.log(`Dry run. ${products.length} products checked. No database changes.`);
    return;
  }
  require('dotenv').config();
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI explicitly');
  const mongoose = require('mongoose');
  const Product = require('../models/Product');
  const Collection = require('../models/Collection');
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    for (const [name, slug] of [['Phone Cases & Accessories', 'phone-cases-accessories'], ['3D Car Frames', '3d-car-frames']]) {
      if (products.some(p => p.category === name) && !await Collection.exists({ name })) {
        await Collection.create({ name, slug, group: 'gifts', isActive: true, displayOrder: 100 });
      }
    }
    let inserted = 0;
    for (const product of products) inserted += (await insertNew(Product, product)).upsertedCount;
    console.log(`Inserted ${inserted}. Existing products left unchanged.`);
  } finally {
    await mongoose.disconnect();
  }
}

module.exports = { prepareRows, insertNew };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
