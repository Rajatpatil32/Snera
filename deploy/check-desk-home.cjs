// Run with Node 20+ after a storefront build. Pass the build directory as argument.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const build = process.argv[2] || 'frontend/build';
const read = name => fs.readFileSync(path.join(build, name), 'utf8');
const sitemap = read('sitemap.xml');
const products = [
  "panda-spectacle-holder-tray",
  "perpetual-flip-desk-calendar",
  "minimalist-deer-figurine",
  "mushroom-storage-jar-with-lift-off-lid",
  "jai-shri-ram-hanuman-wall-frame-in-burgundy",
  "personalised-name-piggy-bank",
  "personalised-pencil-shaped-pen-stand",
  "instax-mini-desk-photo-frame"
];
for (const slug of products) {
  const url = 'https://snera.in/product/' + slug;
  assert(sitemap.includes('<loc>' + url + '</loc>'), 'Missing sitemap entry ' + slug);
  const html = read('product/' + slug + '.html');
  assert(html.includes('href="' + url + '"'), 'Missing product URL ' + slug);
  assert(!/<meta[^>]*name="robots"[^>]*noindex/i.test(html), 'Blocked product ' + slug);
  console.log('Verified', url);
}
