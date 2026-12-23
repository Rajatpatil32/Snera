'use strict';
const { validateProductFields, validateProductUrl } = require('./productUrls');
const category = '3D Car Frames'; // Stable catalogue key, independent of the public label.
const batch = 'devotional-frames-dec26';
const firstEdition = [
  ['hanuman', 'Hanuman', 'Hanuman lifts both arms against rings of gold Ram lettering on a deep red background. A yellow dhoti and flowing sash emphasise the movement of the raised figure.', 'Bajrang Bali'],
  ['ganesha', 'Ganesha', 'A seated amber-toned Ganpati sits alongside the opening words of the Vakratunda prayer. A woven texture contrasts with the ivory panel and its small lotus motif.', 'Ganpati'],
  ['black-mahadev', 'Black Mahadev', 'A dark Shiva portrait stands out against a golden halo. The crescent moon, coiled serpent and textured beads give the monochrome relief its detail.', 'Shiva'],
  ['hanuman-gada', 'Hanuman Gada', 'A golden gada crosses an ivory background beside red Jai Shri Ram lettering. The patterned handle and rounded head make this a symbolic alternative to a Hanuman portrait.', 'Bajrang Bali'],
  ['shiv-tandav', 'Shiv Tandav', 'Shiva dances inside a copper-toned circle on a midnight-blue background. The raised foot, flowing hair and flame capture the movement of the Tandav.', 'Shiva']
];
function catalogue(original = false) {
  const designs = original ? firstEdition : firstEdition.map(([key,subject,_,alias]) => [key,subject,copyByKey[key],alias]);
  return designs.map(([key, subject, copy, alias]) => {
    const slug = key + '-3d-frame';
    const name = subject + ' 3D Art Frame';
    return {
      name, slug, category, price: 1999, sizes: [], isActive: true, isFeatured: false,
      tags: ['devotional', 'made to order', 'wall art', alias, subject, 'mandir decor'],
      images: ['https://snera.in/studio/' + (original ? '' : 'revised-') + slug + '-preview.webp'],
      description: copy + '\n\nMade to order. The image is a design preview. Ask SNERA to confirm dimensions, finish and dispatch timing before ordering.',
      seo: { metaTitle: name + ' | Made to Order | SNERA', focusKeyword: name.toLowerCase(),
        metaDescription: copy.split('. ')[0] + '. Explore this made-to-order devotional frame at SNERA.',
        imageAlt: subject + ' devotional wall frame — SNERA design preview' }
    };
  });
}
// Record each insert separately so later admin edits, archives and deletions stick.
async function publish(Product, Collection, migrations) {
  if (await migrations.findOne({_id:batch})) return refreshPreviews(Product, migrations);
  if (!await Collection.exists({slug:'3d-car-frames', name:category, isActive:true}))
    throw Error('Active frame collection required');
  for (const row of catalogue()) {
    const _id = batch + '-' + row.slug;
    if (await migrations.findOne({_id})) continue;
    validateProductFields(row);
    validateProductUrl(row.slug, row.slug);
    const existing = await Product.exists({$or:[{slug:row.slug}, {slugHistory:row.slug}, {name:row.name}]});
    const item = existing || await Product.create(row);
    await migrations.updateOne({_id}, {$setOnInsert:{product:item._id, skipped:!!existing}}, {upsert:true});
  }
  await migrations.updateOne({_id:batch}, {$setOnInsert:{completedAt:new Date()}}, {upsert:true});
}

const copyByKey = {
  hanuman: 'Hanuman raises both hands against concentric rings of black Ram lettering on red. A flower garland, yellow dhoti and red sash stand out against the deep red backdrop.',
  ganesha: 'A saffron Ganesha sits on a woven panel beside the Vakratunda prayer. Red flowers frame the seated figure, and two lotus motifs bracket the black lettering on ivory.',
  'black-mahadev': 'A full-length black Shiva figure holds a gold trishul beside a prayer in gold lettering. A second trident sits above the verse, which closes with Har Har Mahadev.',
  'hanuman-gada': 'A golden Hanuman gada sits diagonally beside raised red lettering on white. The verse from the Hanuman Chalisa runs down the right, with Jai Shri Ram in black below.',
  'shiv-tandav': 'Shiva dances in a yellow dhoti against a spiral of blue stars. The raised knee and pointing hand give the figure a sense of movement below a gold inscription.'
};
const replacements = new Map(catalogue().map(row => [row.slug, row]));
const originals = new Map(catalogue(true).map(row => [row.slug, row]));

// Static pages build against the previous API before the new release goes live.
function preview(product) {
  const old = originals.get(product.slug);
  if (!old || product.isActive === false || product.images?.[0] !== old.images[0]) return product;
  const next = replacements.get(product.slug);
  const result = {...product, images:[next.images[0], ...product.images.slice(1)]};
  if (product.homepageImage === old.images[0]) result.homepageImage = next.images[0];
  if (product.description === old.description) result.description = next.description;
  if (product.seo?.metaDescription === old.seo.metaDescription)
    result.seo = {...product.seo, metaDescription:next.seo.metaDescription};
  return result;
}

// Only update the five original active records. Preserve later admin changes.
async function refreshPreviews(Product, migrations) {
  const _id = batch + '-reference-previews';
  if (await migrations.findOne({_id})) return;
  for (const old of originals.values()) {
    const entry = await migrations.findOne({_id:batch + '-' + old.slug});
    if (!entry?.product || entry.skipped) continue;
    const next = replacements.get(old.slug);
    const filter = {_id:entry.product, slug:old.slug, category, isActive:true, 'images.0':old.images[0]};
    await Product.updateOne({...filter, description:old.description}, {$set:{description:next.description}});
    await Product.updateOne({...filter, 'seo.metaDescription':old.seo.metaDescription},
      {$set:{'seo.metaDescription':next.seo.metaDescription}});
    await Product.updateOne(filter, {$set:{'images.0':next.images[0]}});
  }
  await migrations.updateOne({_id}, {$setOnInsert:{completedAt:new Date()}}, {upsert:true});
}
module.exports = { catalogue, publish, preview };
