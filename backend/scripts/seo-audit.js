/**
 * Prints an on-page SEO audit of your real, active products.
 *
 *   node scripts/seo-audit.js
 *
 * Shows the average score, the weakest products with exactly what to fix, and any duplicate titles /
 * descriptions. Needs MONGODB_URI in backend/.env (same as the server).
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const { auditCatalogue } = require('../services/seoAudit');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/snera');
  const [products, collections] = await Promise.all([Product.find({}).lean(), Collection.find({ isActive: true }).lean()]);
  const a = auditCatalogue(products, collections);
  console.log(`\nSNERA on-page SEO audit — ${a.pages} active products, average score ${a.meanScore}/100`);
  console.log('Distribution:', JSON.stringify(a.distribution));
  console.log('\nWeakest products (fix these first):');
  a.weakest.forEach((p) => {
    console.log(`\n  ${p.score}/100  ${p.name}  (/product/${p.slug})`);
    p.issues.forEach((i) => console.log(`     - ${i}`));
  });
  if (a.duplicateTitles.length) { console.log('\nDuplicate titles:'); a.duplicateTitles.forEach((d) => console.log(`  "${d.title}" -> ${d.slugs.join(', ')}`)); }
  if (a.duplicateDescriptions.length) { console.log('\nDuplicate descriptions:'); a.duplicateDescriptions.forEach((d) => console.log(`  "${d.description.slice(0, 70)}…" -> ${d.slugs.join(', ')}`)); }
  console.log('\nScores measure on-page health only; rankings also depend on links, competition and time.\n');
  await mongoose.disconnect();
})().catch((err) => { console.error(err.message); process.exit(1); });