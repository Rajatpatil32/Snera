// Reviewed correction for two sibling tees whose catalogue galleries were exchanged.
const prefix = 'https://cdn.snera.in/images/';
const cartoon = ['snera_1784719123833_517975.webp','snera_1784719142443_680809.webp','snera_1784719158638_209581.webp'].map(x => prefix + x);
const stuck = ['snera_1784719566041_614373.webp','snera_1784719581730_471700.webp','snera_1784719601738_386359.webp'].map(x => prefix + x);
const corrections = {
  'my-bodyguard-since-2001-cartoon-raksha-bandhan-oversized-t-shirt': [stuck, cartoon.slice(0, 2)],
  'still-stuck-with-you-raksha-bandhan-oversized-t-shirt': [cartoon, stuck],
};
const same = (a,b) => Array.isArray(a) && a.length === b.length && a.every((x,i) => x === b[i]);

module.exports = function apparelGallery(product) {
  const row = Object.hasOwn(corrections, product.slug) && corrections[product.slug];
  if (!row) return product;
  const [source, replacement] = row;
  if (!same(product.images, source)) return product;
  const groups = product.colorGroups || [];
  // Only correct the verified single-gallery record, never override new admin photos or options.
  if (groups.length > 1 || groups.some(g => (g.name && g.name !== 'White') || !same(g.images, source))) return product;
  const p = product.toObject?.() || product;
  const result = { ...p, images: [...replacement], colorGroups: (p.colorGroups || []).map(g => ({...g, images: [...replacement]})) };
  const mapImage = image => source.includes(image) ? replacement[source.indexOf(image)] || replacement[0] : image;
  if (p.homepageImage) result.homepageImage = mapImage(p.homepageImage);
  if (p.seo?.ogImage) result.seo = {...p.seo, ogImage: mapImage(p.seo.ogImage)};
  return result;
};
