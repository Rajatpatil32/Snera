'use strict';
require('./bootstrap');
const config=require('./config');const {connect,disconnect}=require('./db');const {STORE_PRODUCT_SLUG}=require('./orders');
(async()=>{
 const activate=process.argv.includes('--activate');
 if(activate&&(!process.argv.includes('--confirm-storefront-ready')||!config.enableCheckout||!config.keyId||!config.keySecret||!config.webhookSecret))throw Error('Activation requires confirmed deployed digital-product route and enabled, tested Razorpay checkout.');
 const db=await connect(),products=db.collection('products'),collections=db.collection('collections'),existing=await products.findOne({slug:STORE_PRODUCT_SLUG});
 if(existing&&existing.productType!=='digital-invitation')throw Error('Existing product slug is occupied by another product; no change made.');
 const now=new Date(),category='Digital Video Invitations',collectionSlug='digital-video-invitations',image=config.publicOrigin+config.basePath+'assets/product-cover.webp';
 const oldCollection=await collections.findOne({slug:collectionSlug});if(oldCollection&&oldCollection.name!==category)throw Error('Existing collection slug belongs to another collection; no change made.');
 await products.updateOne({slug:STORE_PRODUCT_SLUG},{$setOnInsert:{name:'Personalized Video Invitation',slug:STORE_PRODUCT_SLUG,productType:'digital-invitation',category,gender:'Unisex',price:config.price/100,description:'Create a personalized animated video invitation for weddings, engagements, birthdays, baby showers, and many other celebrations. Choose an original design, edit your event details, add your photos and music, preview, and receive a shareable HD MP4. Digital delivery only.',sizes:[],soldSizes:[],sizePricing:[],images:[image],designMode:false,colorGroups:[],designColors:[],glyph:'✦',badge:'New',isActive:false,isFeatured:false,weight:0,tags:['digital invitation','video invitation','wedding invitation','editable invitation','digital product'],seo:{metaTitle:'Personalized Video Invitations Online | SNERA',metaDescription:'Customize original video invitation templates for weddings, birthdays and more. Add event details, preview, and download your MP4 invitation online.',focusKeyword:'personalized video invitation',keywords:['video invitation maker','wedding invitation video','digital invitation'],imageAlt:'SNERA personalized video invitation designs'},createdAt:now,updatedAt:now}},{upsert:true});
 const product=await products.findOne({slug:STORE_PRODUCT_SLUG,productType:'digital-invitation'});
 await collections.updateOne({slug:collectionSlug},{$setOnInsert:{name:category,slug:collectionSlug,description:'Personalized digital invitation videos for every celebration.',image,imageAspectRatio:'16:9',group:'gifts',isActive:false,isFeatured:false,displayOrder:999,createdAt:now,updatedAt:now},$addToSet:{products:product._id}},{upsert:true});
 if(activate){
  await products.updateOne({_id:product._id,productType:'digital-invitation'},{$set:{isActive:true,updatedAt:now}});
  await collections.updateOne({slug:collectionSlug,name:category},{$set:{isActive:true,updatedAt:now}});
  console.log('SNERA digital invitation product and collection activated.');
 }else console.log('SNERA digital invitation product and collection prepared inactive. Activate only after frontend, backend and gateway staging checks.');
 await disconnect()
})().catch(e=>{console.error(e.message);process.exit(1)});
