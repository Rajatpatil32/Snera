'use strict';
const { validateProductFields, validateProductUrl } = require('./productUrls');
const category = '3D Car Frames'; // Stable catalogue key, independent of the public label.
const batch = 'devotional-frames-dec26';
const designs = [
  ['hanuman', 'Hanuman', 'Hanuman lifts both arms against rings of gold Ram lettering on a deep red background. A yellow dhoti and flowing sash emphasise the movement of the raised figure.', 'Bajrang Bali'],
  ['ganesha', 'Ganesha', 'A seated amber-toned Ganpati sits alongside the opening words of the Vakratunda prayer. A woven texture contrasts with the ivory panel and its small lotus motif.', 'Ganpati'],
  ['black-mahadev', 'Black Mahadev', 'A dark Shiva portrait stands out against a golden halo. The crescent moon, coiled serpent and textured beads give the monochrome relief its detail.', 'Shiva'],
  ['hanuman-gada', 'Hanuman Gada', 'A golden gada crosses an ivory background beside red Jai Shri Ram lettering. The patterned handle and rounded head make this a symbolic alternative to a Hanuman portrait.', 'Bajrang Bali'],
  ['shiv-tandav', 'Shiv Tandav', 'Shiva dances inside a copper-toned circle on a midnight-blue background. The raised foot, flowing hair and flame capture the movement of the Tandav.', 'Shiva']
];
function catalogue() {
  return designs.map(([key, subject, copy, alias]) => {
    const slug = key + '-3d-frame';
    const name = subject + ' 3D Art Frame';
    return {
      name, slug, category, price: 1999, sizes: [], isActive: true, isFeatured: false,
      tags: ['devotional', 'made to order', 'wall art', alias, subject, 'mandir decor'],
      images: ['https://snera.in/studio/' + slug + '-preview.webp'],
      description: copy + '\n\nMade to order. The image is a design preview. Ask SNERA to confirm dimensions, finish and dispatch timing before ordering.',
      seo: { metaTitle: name + ' | Made to Order | SNERA', focusKeyword: name.toLowerCase(),
        metaDescription: copy.split('. ')[0] + '. Explore this made-to-order devotional frame at SNERA.',
        imageAlt: subject + ' devotional wall frame — SNERA design preview' }
    };
  });
}
// Record each insert separately so later admin edits, archives and deletions stick.
async function publish(Product, Collection, migrations) {
  if (await migrations.findOne({_id:batch})) return;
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
module.exports = { catalogue, publish };
