'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { validateProductFields, validateProductUrl } = require('./productUrls');
const batch = 'snera-keychains-01';

const migration = 'keychains-source-v2';
const previous = require('../data/previousKeychains.json');
const objectId = id => createHash('sha256').update(batch + '-' + id).digest('hex').slice(0,24);

function catalogue() {
  const rows = require('../data/keychains.json');
  const products = rows.map(({label, price, copy, options, personalisation, review}, index) => {
    const id = String(index + 1).padStart(2, '0');
    const name = id === '26' ? label : label + ' Keychain';
    const details = Object.entries(options).map(([field, values]) =>
      field.replace('Color','Colour') + ' — ' + values.join(', '));
    if (personalisation.length) details.push('Personalisation — ' + personalisation.join(', ').replace(/Color/g,'Colour'));
    const description = [copy, ...details].join('\n\n');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const filename = 'snera_keychain_' + id + '_v2.webp';
    const product = {
      _id: objectId(id),
      category: 'Gifts', name, slug, price, isActive: false, isFeatured: false,
      tags: ['keychains', '3D printed', batch, migration, ...(review ? ['rights-review'] : [])], sizes: options.Size || ['One Size'],
      images: ['https://cdn.snera.in/images/' + filename],
      description,
      seo: {metaTitle: name + ' | SNERA', focusKeyword: name.toLowerCase(),
        metaDescription: copy + ' Explore gifts at SNERA.',
        imageAlt: label + ' — 3D print preview'}
    };
    validateProductFields(product);
    validateProductUrl(slug, slug);
    return { product, filename, id };
  });
  if (products.length !== 83 || new Set(products.map(x => x.product.slug)).size !== 83)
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

// A timestamp check also protects changes made while the import is running.
function untouched(id) {
  const [label, price] = previous[Number(id)-1];
  return { _id: objectId(id), category:'Gifts', isActive:false, isFeatured:false,
    name:label+' Keychain', price, tags:['keychains','3D printed',batch],
    images:['https://cdn.snera.in/images/snera_keychain_'+id+'_v1.webp'],
    $expr:{$eq:['$createdAt','$updatedAt']} };
}

async function seed(Product, Collection, migrations, root = path.resolve(__dirname, '..')) {
  if (await migrations.findOne({_id:migration})) {
    const patch = 'keychains-source-v2-toad-image';
    if (await migrations.findOne({_id:patch})) return;
    const { product, filename } = catalogue().find(row => row.id === '48');
    const filter = { _id:product._id, tags:migration, slug:product.slug, isActive:false, images:{$size:0} };
    if (await Product.exists(filter)) {
      await installImage(path.join(root,'data/keychains/48.webp'), path.join(root,'uploads',filename));
      await Product.updateOne(filter, {$set:{images:product.images}}, {runValidators:true});
    }
    await migrations.updateOne({_id:patch}, {$setOnInsert:{completedAt:new Date()}}, {upsert:true});
    return;
  }
  if (!await Collection.exists({slug:'gifts', name:'Gifts'})) throw Error('Gifts missing');
  const initial = !await migrations.findOne({_id:batch});
  let skipped = 0;
  for (const {product, filename, id} of catalogue()) {
    const exists = await Product.exists({_id:product._id});
    if (exists && await Product.exists({_id:product._id,tags:migration})) continue;
    if ((!exists && !initial) || (exists && !await Product.exists(untouched(id))) ||
        await Product.exists({_id:{$ne:product._id},$or:[{slug:product.slug},{slugHistory:product.slug}]})) {
      skipped++;
      continue;
    }
    if (product.images.length)
      await installImage(path.join(root,'data/keychains',id+'.webp'), path.join(root,'uploads',filename));
    if (!exists) await Product.create(product);
    else {
      const changes = {...product};
      delete changes._id;
      const result = await Product.updateOne(untouched(id), {$set:changes,$unset:{careInstructions:1,weight:1}}, {runValidators:true});
      if (!result.matchedCount) skipped++;
    }
  }
  // Keep the unmatched draft recoverable outside Gifts, never delete user data.
  await Product.updateOne(untouched('84'),{$set:{tags:['retired-concept'],category:'Archived drafts'}});
  await migrations.updateOne({_id:migration}, {$setOnInsert:{completedAt:new Date(),skipped}}, {upsert:true});
  console.info('Keychain catalogue corrected. Skipped:', skipped);
}
module.exports = { catalogue, seed, untouched };

// One-time release of the matched catalogue. Later admin unpublishes must stick.
async function publish(Product, Collection, migrations, root = path.resolve(__dirname, '..')) {
  await seed(Product, Collection, migrations, root);
  const key = 'publish-source-keychains-20261218';
  if (await migrations.findOne({_id:key})) return;
  if (!await Collection.exists({slug:'gifts',name:'Gifts',isActive:true}))
    throw Error('Active Gifts collection required');
  const rows = catalogue();
  for (const {id, filename} of rows) {
    await installImage(path.join(root,'data/keychains',id+'.webp'), path.join(root,'uploads',filename));
  }
  const filter = {
    category:'Gifts', tags:{$all:[migration,'keychains']}, price:{$gt:0},
    'seo.noIndex':{$ne:true},
    $or:rows.map(({product:p})=>({_id:p._id,slug:p.slug,images:p.images}))
  };
  const matched = await Product.countDocuments(filter);
  if (matched !== rows.length) console.warn('Unmatched keychains skipped:', rows.length-matched);
  const result = await Product.updateMany({...filter,isActive:false},{$set:{isActive:true}});
  await migrations.updateOne({_id:key},{$setOnInsert:{completedAt:new Date(),matched,activated:result.modifiedCount}},{upsert:true});
  console.info('Keychains activated:',result.modifiedCount);
}
module.exports.publish = publish;
