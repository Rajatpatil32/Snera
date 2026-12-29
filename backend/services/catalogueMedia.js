'use strict';

// Only resolve exact, reviewed (product, image) pairs. An edit to the
// catalogue or a replacement from an admin must always win.
const index = new Map();
const fileName = row => row.sha.slice(0,24) + '-r1.webp';
for (const row of require('../data/catalogueMedia.json')) {
  const target = 'https://snera.in/catalogue/' + fileName(row);
  for (const slug of row.slugs) {
    if (!index.has(slug)) index.set(slug, new Map());
    index.get(slug).set(row.src, target);
  }
}
function photo(slug, src) {
  if (typeof src !== 'string') return src;
  return index.get(slug)?.get(src) || src;
}
function project(p) {
  if (!index.has(p.slug)) return p;
  const resolve = src => photo(p.slug, src);
  const updated = {...p};
  if (p.images) updated.images = p.images.map(resolve);
  if (p.homepageImage) updated.homepageImage = resolve(p.homepageImage);
  if (p.seo?.ogImage) updated.seo = {...p.seo, ogImage:resolve(p.seo.ogImage)};
  if (p.colorGroups) updated.colorGroups = p.colorGroups.map(group =>
    group.images ? {...group,images:group.images.map(resolve)} : group);
  if (p.designColors) updated.designColors = p.designColors.map(d =>
    d.image ? {...d,image:resolve(d.image)} : d);
  return updated;
}
module.exports = { fileName, photo, project };
