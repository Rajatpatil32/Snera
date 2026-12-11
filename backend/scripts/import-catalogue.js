require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Collection = require('../models/Collection');
const rows = require('../data/imported-catalogue.json');
async function main(){
 if(!process.argv.includes('--apply')) { console.log(`Dry run: ${rows.length} products; no database changes. Use --apply after backup.`); return; }
 if(!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI explicitly');
 await mongoose.connect(process.env.MONGODB_URI);
 try {
 for(const [name,slug] of [['Phone Cases & Accessories','phone-cases-accessories'],['3D Car Frames','3d-car-frames']]){
 const existing=await Collection.findOne({name});
 if(!existing) await Collection.create({name,slug,group:'gifts',isActive:true,displayOrder:100});
 }
 let inserted=0;
 for(const row of rows){const {sourceVariants,sourceOptions,...product}=row; const result=await Product.updateOne({slug:product.slug},{$setOnInsert:product},{upsert:true,runValidators:true}); inserted+=result.upsertedCount;}
 console.log(`Inserted ${inserted}; existing products left unchanged.`);
 } finally {await mongoose.disconnect();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
