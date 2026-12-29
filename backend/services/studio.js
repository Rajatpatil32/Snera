const framePreview = require('./devotionalFrames').preview;
const covers = require('./studio.json');

// Replace only the reviewed cover. Admin edits and selected variants win.
function storeCover(product) {
  product = require('./apparelGallery')(require('./photoGifts').preview(framePreview(product)));
  if (!Object.hasOwn(covers, product.slug)) return product;
  const [source, url, mode] = covers[product.slug];
  if (product.images?.[0] !== source) return product;
  // Illustration previews supersede the imported sample gallery. Keep live
  // variant photos for physical cases, and never discard later admin additions.
  const gallery = product.images.slice(1);
  const rest = mode === 'illustration'
    ? gallery.filter(image => !/^https:\/\/cdn\.snera\.in\/images\/snera_import_[a-f0-9]+\.webp$/i.test(image))
    : gallery;
  const result = { ...product, images: [url, ...rest] };
  if (mode && product.description) {
    const note = mode === 'nfc'
      ? 'AI-generated design preview. Confirm the artwork, colours and tap destination with the SNERA tech team before ordering.'
      : mode === 'accessory'
      ? 'Illustrative preview. Confirm the phone model and selected option before ordering. The shape and number of pieces can vary by model.'
      : mode === 'illustration'
      ? 'Design preview. The phone is shown for scale. The artwork position and camera opening depend on your phone model.'
      : 'Illustrative case preview. Camera openings and button positions vary by model. Check the model and colour before ordering.';
    result.description = product.description + '\n\n' + note;
  }
  if (result.homepageImage === source) result.homepageImage = url;
  if (result.seo?.ogImage === source) result.seo = { ...result.seo, ogImage: url };
  return result;
}

const { project } = require('./catalogueMedia');
module.exports = function studio(product) {
  return project(storeCover(product));
};
