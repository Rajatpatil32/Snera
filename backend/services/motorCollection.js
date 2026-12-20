'use strict';
const {validateProductFields,validateProductUrl}=require('./productUrls');
const category='3D Car Frames';
const batch='motor-collection-20261220';
const products=require('../data/motorCollection.json').map(({id,name,copy,price,options,active})=>{
  const slug=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  const product={
    name,slug,category,price,productType:'physical',sizes:options,
    images:active?['https://snera.in/studio/grid-'+id+'.webp']:[],
    isActive:active,isFeatured:false,
    tags:[batch,...(active?[]:['rights-review'])],
    description:copy+(active?'\n\nImage is a design preview. Colours and fine details may vary.':''),
    seo:{metaTitle:name+' | SNERA',focusKeyword:name.split(' – ')[0],metaDescription:copy,imageAlt:name+' design preview',noIndex:!active}
  };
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
    if(product.isActive) ids.push(doc._id);
  }
  const result=await Collection.updateOne({...target,_id:collection._id},{$addToSet:{products:{$each:ids}}});
  if(!result.matchedCount) throw Error('Collection changed');
  await history.insertOne({_id:batch,ids,createdAt:new Date()});
}
module.exports={products,publish};
