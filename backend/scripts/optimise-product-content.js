'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const categories=new Set(['Phone Cases & Accessories','3D Car Frames']);
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/\b(?:case\s*safe(?:\.in)?|wheels\s*on\s*frame(?:\.in)?)\b/gi,'').replace(/\s+/g,' ').trim().replace(/[|–—-]+\s*$/,'').trim();
const slugify=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const clip=(s,n)=>s.length<=n?s:s.slice(0,n+1).replace(/\s+\S*$/,'').slice(0,n).trim();
function nameFor(p){const n=clean(p.name);return n.replace(/\s+[|–—-]\s+(?:premium|luxury|stylish|cute|elegant|durable|ultimate|soft|slim|aesthetic|shockproof|protective|whimsical|sparkling|playful|convenient|bold|classy|strong grip|high quality)\b.*$/i,'').trim()||n;}
function plan(products,catalogue){
 const sources=new Map(catalogue.filter(p=>categories.has(p.category)).map(p=>[p.slug,p]));
 const owners=new Map();for(const p of products)for(const s of [p.slug,...(p.slugHistory||[])]){if(!owners.has(s))owners.set(s,new Set());owners.get(s).add(String(p._id));}
 const candidates=products.flatMap(p=>{const ids=[...new Set([p.slug,...(p.slugHistory||[])].filter(s=>sources.has(s)))];return ids.length===1&&categories.has(p.category)?[{p,source:sources.get(ids[0])}]:[];}).sort((a,b)=>a.source.slug.localeCompare(b.source.slug));
 const groups=new Map();for(const c of candidates){c.name=nameFor(c.source);const k=slugify(c.name);groups.set(k,(groups.get(k)||0)+1);}
 const seen=new Map(),titles=new Set(products.filter(p=>!candidates.some(c=>c.p===p)).map(p=>String(p.seo?.metaTitle||'').toLowerCase()));
 return candidates.map(({p,source,name})=>{
 const base=slugify(name),id=String(p._id),n=(seen.get(base)||0)+1;seen.set(base,n);
 const duplicate=groups.get(base)>1;const edition=duplicate?` – Design ${n}`:'';name+=edition;
 let slug=base+(duplicate?`-design-${n}`:'');let suffix=2;while(owners.has(slug)&&[...owners.get(slug)].some(x=>x!==id))slug=base+(duplicate?`-design-${n}`:'')+'-'+suffix++;
 owners.set(slug,new Set([id]));
 const frame=p.category==='3D Car Frames';const subject=name.replace(/\s+[|–—]\s+/g,', ');const models=(p.sizes||[]).filter(s=>s&&!/^(standard|default title|one size)$/i.test(s));
 const colours=(p.colorGroups||[]).map(g=>clean(g.name)).filter(Boolean);
 const details=[frame?`Discover ${subject} in the SNERA automotive decor collection. Explore this design as a gift for a car enthusiast.`:`Explore ${subject} at SNERA. ${/personaliz|custom name|custom photo/i.test(subject)?'Choose the available personalisation options for your design.':'Choose the available options that suit your device or accessory needs.'}`,models.length?`Available catalogue options: ${models.join(', ')}. Check the selected option before ordering.`:'',colours.length?`Listed colours: ${colours.join(', ')}.`:'',p.fabric?`Listed material: ${clean(p.fabric)}.`:'',p.careInstructions?`Care: ${clean(p.careInstructions)}.`:'', !/case\s*safe|wheels\s*on\s*frame|https?:/i.test(source.description||'') ? clean(source.description) : ''].filter(Boolean).join('\n\n');
 let tail=duplicate?` D${n} | SNERA`:' | SNERA';let title=clip(subject.replace(edition,''),60-tail.length)+tail;let t=2;while(titles.has(title.toLowerCase())){tail=` ${t++} | SNERA`;title=clip(subject,60-tail.length)+tail;}titles.add(title.toLowerCase());
 const meta=clip(`Shop ${subject} at SNERA. ${frame?'Explore automotive wall decor and gifts for car enthusiasts.':'Check available options and product details before ordering online.'}`,158);
 const seo={...p.seo,metaTitle:title,metaDescription:meta,focusKeyword:clip(subject,100),keywords:[clip(subject,100),frame?'3D car frame':'phone accessories'],ogTitle:title,ogDescription:meta,canonicalUrl:'',imageAlt:name};
 const tags=[...new Set((p.tags||[]).map(clean).filter(Boolean))];
 return {p,sourceSlug:source.slug,review:duplicate?'Same catalogue name; design number is an internal distinction, verify actual visual differences':null,after:{name,slug,slugHistory:[...new Set([...(p.slugHistory||[]),p.slug,source.slug])].filter(s=>s!==slug),description:details,seo,tags}};
 });
}
async function main(){require('dotenv').config({path:path.join(root,'.env')});const mongoose=require('mongoose'),Product=require('../models/Product');const catalogue=require('../data/imported-catalogue.json');const apply=process.argv.includes('--apply');if(!process.env.MONGODB_URI)throw Error('MONGODB_URI missing');await mongoose.connect(process.env.MONGODB_URI);try{const products=await Product.find({}).lean();const changes=plan(products,catalogue);const dir=path.join(root,'migration-reports');fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,'brand-content-'+Date.now()+'.json');fs.writeFileSync(file,JSON.stringify(changes.map(({p,...c})=>({...c,id:p._id,before:p})),null,2));let updated=0;const failures=[];if(apply)for(const {p,after} of changes){try{const clash=await Product.exists({_id:{$ne:p._id},$or:[{slug:after.slug},{slugHistory:after.slug}]});if(clash)throw Error('Slug conflict');const filter={_id:p._id,slug:p.slug};if(p.updatedAt)filter.updatedAt=p.updatedAt;const r=await Product.updateOne(filter,{$set:after},{runValidators:true});if(!r.matchedCount)throw Error('Concurrent edit');updated+=r.modifiedCount;}catch(e){failures.push({slug:p.slug,error:e.message});}}console.log(JSON.stringify({apply,matched:changes.length,updated,review:changes.filter(c=>c.review).length,failures,report:file},null,2));if(failures.length)process.exitCode=1;}finally{await mongoose.disconnect();}}
module.exports={plan};if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
