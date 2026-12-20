'use strict';
const {validateProductFields,validateProductUrl}=require('./productUrls');
const category='3D Car Frames';
const batch='motor-frames-20261220';
const rows=[
  ['Bugatti Chiron 3D Car Frame – Black & Gold',1999,
    'Twin gold stripes trace the black Bugatti Chiron miniature. A printed smoke trail curls up the dark backing behind the raised car.',
    'One portrait frame with a mounted Chiron miniature.'],
  ['Ferrari 488 3D Car Frame – Racing Red',1999,
    'A red Ferrari 488 miniature sits above an ivory print with a racing stripe. The overhead view brings the roofline and rear vents into focus.',
    'One portrait frame with a mounted Ferrari 488 miniature.'],
  ['Porsche 911 Wall Art – Three Panel Set',2499,
    'A black Porsche 911 spans three framed prints. Hang the panels at the same height with narrow, even gaps to line up the roof and wheels.',
    'Includes three flat prints in separate frames. No miniature car is included.'],
  ['Performance Car Wall Art – Seven Frame Set',4999,
    'Build a gallery around a large Porsche print and six smaller sports car portraits. Arrange three on each side for a balanced display.',
    'Seven individually framed flat prints. No miniature cars are included.'],
  ['BMW M1000RR 3D Bike Frame',2499,
    'A black BMW M1000RR miniature stands out against a racing graphic. The side view shows the exhaust, fairing and wheel detail inside the deep frame.',
    'One landscape display with a single mounted motorcycle.'],
  ['Superbike Trio 3D Bike Frame – LED Display',5999,
    'Warm LEDs light three miniature bikes in one vertical display. The BMW S1000RR sits above a Ducati Corse and a Kawasaki Ninja H2R.',
    'One illuminated frame containing three mounted motorcycles.']
];
const products=rows.map(([name,price,copy,details],i)=>{
  const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const product={name,slug,category,price,productType:'physical',sizes:['Standard'],
    images:['https://snera.in/studio/motor-'+i+'.webp'],isActive:true,isFeatured:false,
    tags:[batch,i>=4?'bike frame':i>=2?'car wall art':'3D car frame'],
    description:[copy,details,'Image is a design preview. Colours and fine details may vary.'].join('\n\n'),
    seo:{metaTitle:name+' | SNERA',focusKeyword:name.split(' – ')[0],metaDescription:copy,imageAlt:name+' design preview'}};
  validateProductFields(product);
  validateProductUrl(slug,slug);
  return product;
});
async function publish(Product,Collection,history){
  if(await history.findOne({_id:batch})) return;
  const target={slug:'3d-car-frames',name:category,isActive:true};
  const collection=await Collection.findOne(target);
  if(!collection) throw Error('Collection missing');
  const ids=[];
  for(const product of products){
    let doc=await Product.findOne({slug:product.slug});
    if(!doc) doc=await Product.create(product);
    if(!doc.tags.includes(batch)||doc.category!==category) throw Error('Conflicting product');
    ids.push(doc._id);
  }
  const result=await Collection.updateOne({...target,_id:collection._id},{$addToSet:{products:{$each:ids}}});
  if(!result.matchedCount) throw Error('Collection changed');
  await history.insertOne({_id:batch,ids,createdAt:new Date()});
}
module.exports={products,publish};
