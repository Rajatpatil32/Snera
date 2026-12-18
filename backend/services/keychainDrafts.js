'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { validateProductFields, validateProductUrl } = require('./productUrls');
const batch = 'snera-keychains-01';

function catalogue() {
  const rows = require('../data/keychains.json');
  const products = rows.map(([label, price, copy], index) => {
    const id = String(index + 1).padStart(2, '0');
    const name = label + ' Keychain';
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const filename = 'snera_keychain_' + id + '_v1.webp';
    const product = {
      _id: createHash('sha256').update(batch + '-' + id).digest('hex').slice(0,24),
      category: 'Gifts', name, slug, price, isActive: false, isFeatured: false,
      tags: ['keychains', '3D printed', batch], sizes: ['One Size'], weight: 50,
      images: ['https://cdn.snera.in/images/' + filename],
      description: copy + '\n\nOne decorative 3D-printed keychain with a metal ring. The image is a design preview. Fine layer lines and slight colour variations are part of the print.',
      careInstructions: 'Wipe with a soft cloth. Keep away from heat and small children.',
      seo: {metaTitle: name + ' | SNERA', focusKeyword: name.toLowerCase(),
        metaDescription: copy + ' Explore 3D-printed keychains at SNERA.',
        imageAlt: label + ' miniature on a metal keyring, design preview'}
    };
    validateProductFields(product);
    validateProductUrl(slug, slug);
    return { product, filename, id };
  });
  if (products.length !== 84 || new Set(products.map(x => x.product.slug)).size !== 84)
    throw Error('Unexpected keychain catalogue');
  return products;
}

// Atomic installation. Never replace a file that an admin has already changed.
async function installImage(source, dest) {
  const temp = dest + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temp, await fs.readFile(source), { flag: 'wx', mode: 0o644 });
    try { await fs.link(temp, dest); }
    catch (err) {
      if (err.code !== 'EEXIST' || !(await fs.lstat(dest)).isFile() ||
          !(await fs.readFile(dest)).equals(await fs.readFile(temp))) throw err;
    }
  } finally { await fs.unlink(temp).catch(() => {}); }
}

async function seed(Product, Collection, migrations, root = path.resolve(__dirname, '..')) {
  if (await migrations.findOne({_id:batch})) return;
  if (!await Collection.exists({slug:'gifts', name:'Gifts'})) throw Error('Gifts missing');
  const items = catalogue();
  for (const {product, filename, id} of items) {
    if (await Product.exists({_id:product._id})) continue;
    if (await Product.exists({$or:[{slug:product.slug},{slugHistory:product.slug}]}))
      throw Error('Reserved keychain slug ' + id);
    await installImage(path.join(root,'data/keychains',id+'.webp'), path.join(root,'uploads',filename));
    await Product.create(product);
  }
  await migrations.updateOne({_id:batch}, {$setOnInsert:{completedAt:new Date()}}, {upsert:true});
  console.info('SNERA keychain draft import complete');
}
module.exports = { catalogue, seed };
