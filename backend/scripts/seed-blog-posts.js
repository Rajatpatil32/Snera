/**
 * Creates the SNERA starter blog posts (data/blogPosts.js) as DRAFTS.
 *
 *   node scripts/seed-blog-posts.js            create any missing posts as drafts (isPublished: false)
 *   node scripts/seed-blog-posts.js --publish  create any missing posts and publish them immediately
 *
 * Safe to re-run: posts whose slug already exists are skipped, never overwritten.
 * Before publishing, open each draft in Admin -> Blog and replace the featured image with a real photo
 * (the placeholder is the SNERA social image).
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Blog = require('../models/Blog');
const posts = require('../data/blogPosts');

const PLACEHOLDER_IMAGE = '/images/og-image.webp';

async function seed({ publish = false, model = Blog } = {}) {
  const result = { created: [], skipped: [] };
  for (const post of posts) {
    if (await model.findOne({ slug: post.slug }).select('_id')) { result.skipped.push(post.slug); continue; }
    await model.create({
      ...post,
      author: 'SNERA Team',
      featuredImage: PLACEHOLDER_IMAGE,
      isPublished: !!publish,
      publishedAt: publish ? new Date() : undefined,
    });
    result.created.push(post.slug);
  }
  return result;
}

module.exports = { seed, PLACEHOLDER_IMAGE };

if (require.main === module) {
  (async () => {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/snera');
    const out = await seed({ publish: process.argv.includes('--publish') });
    console.log(`Created: ${out.created.length ? out.created.join(', ') : '-'}`);
    console.log(`Skipped (already exist): ${out.skipped.length ? out.skipped.join(', ') : '-'}`);
    await mongoose.disconnect();
  })().catch((err) => { console.error(err.message); process.exit(1); });
}