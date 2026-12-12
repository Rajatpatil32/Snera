'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const clean=v=>String(v||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/\b(?:case\s*safe|wheels\s*on\s*frame)(?:\.in)?\b/gi,'').replace(/\s+/g,' ').trim();
const clip=(s,n)=>{if(s.length<=n)return s;let t=s.slice(0,n+1).replace(/\s+\S*$/,'').trim();return (t||s.slice(0,n)).slice(0,n).trim();};
const contains=(s,k)=>String(s||'').toLowerCase().includes(k.toLowerCase());
function checks(s){return !!s.focusKeyword&&s.metaTitle.length>=30&&s.metaTitle.length<=60&&contains(s.metaTitle,s.focusKeyword)&&s.metaDescription.length>=100&&s.metaDescription.length<=160&&contains(s.metaDescription,s.focusKeyword)&&s.keywords.length>=3&&!!s.ogTitle;}
function generate(p,usedTitles,usedDescriptions){
 const name=clean(p.name);if(!name)throw Error('Missing product name');
 const category=clean(p.category);const focus=clip(name,42);const old=p.seo||{};
 let title=`${focus} | SNERA`;if(title.length<30)title=`${focus} | Shop Online at SNERA`;
 let n=1;while(usedTitles.has(title.toLowerCase())){const tail=` | ${++n} | SNERA`;title=focus+tail;}
 const options=[`Shop ${focus} at SNERA.`,category?`Explore our ${clip(category,35)} collection.`:'Explore our product collection.', 'View product details and available options before ordering online.'];
 let desc=clip(options.join(' '),160);if(desc.length<100)desc=clip(desc+' Browse the collection and choose your preferred style.',160);
 let i=1;while(usedDescriptions.has(desc.toLowerCase())){const tail=` Ref ${++i}.`;desc=clip(options.join(' '),160-tail.length)+tail;}
 const keywords=[...new Set([focus,category,`${focus} online`,`${focus} India`].filter(Boolean).map(x=>x.toLowerCase()))].slice(0,8);
 const seo={...old,focusKeyword:focus,metaTitle:title,metaDescription:desc,keywords,ogTitle:title,ogDescription:desc,imageAlt:name};
 if(!checks(seo))throw Error('Generated SEO failed checklist');usedTitles.add(title.toLowerCase());usedDescriptions.add(desc.toLowerCase());return seo;
}
async function main(){require('dotenv').config({path:path.join(root,'.env')});const mongoose=require('mongoose'),Product=require('../models/Product');const apply=process.argv.includes('--apply');if(!process.env.MONGODB_URI)throw Error('MONGODB_URI missing');await mongoose.connect(process.env.MONGODB_URI);try{const products=await Product.find({}).sort({_id:1}).lean();const titles=new Set(),descs=new Set(),changes=[],failures=[];for(const p of products){try{const seo=generate(p,titles,descs);changes.push({id:p._id,name:p.name,updatedAt:p.updatedAt,before:p.seo||{},after:seo});}catch(e){failures.push({id:p._id,name:p.name,error:e.message});}}const dir=path.join(root,'migration-reports');fs.mkdirSync(dir,{recursive:true});const report=path.join(dir,'all-product-seo-'+Date.now()+'.json');fs.writeFileSync(report,JSON.stringify({apply,changes,failures},null,2));let updated=0;if(apply){for(const c of changes){try{const filter={_id:c.id};if(c.updatedAt)filter.updatedAt=c.updatedAt;const r=await Product.updateOne(filter,{$set:{seo:c.after}},{runValidators:true});if(!r.matchedCount)throw Error('Concurrent edit');updated+=r.modifiedCount;}catch(e){failures.push({id:c.id,error:e.message});}}}const result={apply,total:products.length,planned:changes.length,updated,failures,report};fs.writeFileSync(report,JSON.stringify({...result,changes},null,2));console.log(JSON.stringify(result,null,2));if(failures.length)process.exitCode=1;}finally{await mongoose.disconnect();}}
module.exports={generate,checks};if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
