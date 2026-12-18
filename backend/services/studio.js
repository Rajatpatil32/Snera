const covers = require('./studio.json');

// Replace only the reviewed cover. Admin edits and selected variants win.
module.exports = function studio(product) {
  if (!Object.hasOwn(covers, product.slug)) return product;
  const [source, url] = covers[product.slug];
  if (product.images?.[0] !== source) return product;
  const result = { ...product, images: [url, ...product.images.slice(1)] };
  if (result.homepageImage === source) result.homepageImage = url;
  if (result.seo?.ogImage === source) result.seo = { ...result.seo, ogImage: url };
  return result;
};
