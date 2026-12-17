'use strict';
// Run from backend. Dry run by default. Only authorized Shopify source stores.
const fs=require('fs'); const path=require('path'); const crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..');
const allowed=['/s/files/1/0626/0975/2202/','/s/files/1/0810/8307/2739/'];
function source(u){try{const x=new URL(u);return x.protocol==='https:'&&x.hostname==='cdn.shopify.com'&&!x.port&&!x.username&&!x.password&&allowed.some(p=>x.pathname.startsWith(p));}catch{return false;}}
function embedded(v){return [...v.matchAll(/https:\/\/cdn\.shopify\.com\/[^\s<>\"']+/gi)].map(m=>m[0].replace(/&amp;/g,'&')).filter(source);}
function replaceDeep(v,map){if(typeof v==='string'){if(map[v])return map[v];return v.replace(/https:\/\/cdn\.shopify\.com\/[^\s<>\"']+/gi,u=>map[u.replace(/&amp;/g,'&')]||u);}if(Array.isArray(v))return v.map(x=>replaceDeep(x,map));if(v&&Object.getPrototypeOf(v)===Object.prototype)return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,replaceDeep(x,map)]));return v;}
function urls(v,out=new Set()){if(typeof v==='string'){if(source(v))out.add(v);else embedded(v).forEach(u=>out.add(u));}else if(Array.isArray(v))v.forEach(x=>urls(x,out));else if(v&&Object.getPrototypeOf(v)===Object.prototype)Object.values(v).forEach(x=>urls(x,out));return out;}
function fields(p){return Object.fromEntries(['images','colorGroups','designColors','designUrl','seo','description','sourceVariants','sourceOptions'].filter(k=>p[k]!==undefined).map(k=>[k,p[k]]));}
function filename(u){return 'snera_import_'+crypto.createHash('sha256').update(u).digest('hex').slice(0,32)+'.webp';}
async function fetchImage(u){if(!source(u))throw Error('Unapproved source');const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error('Source HTTP '+r.status);const max=30*1024*1024; if(Number(r.headers.get('content-length'))>max)throw Error('Image exceeds 30 MB');const chunks=[];let n=0;for await(const c of r.body){n+=c.length;if(n>max)throw Error('Image exceeds 30 MB');chunks.push(Buffer.from(c));}return Buffer.concat(chunks);}
async function verify(u){const r=await fetch(u,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000)});try{if(!r.ok||!/^image\//i.test(r.headers.get('content-type')||''))throw Error('Uploaded image not publicly accessible: HTTP '+r.status);}finally{if(r.body)await r.body.cancel();}}
async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply'), local = args.includes('--local'), insert = args.includes('--import-missing');
  const { prepareRows, insertNew } = require('./import-catalogue');
  const rows = require('../data/imported-catalogue.json');
  // Validate the entire import before connecting, transferring images or writing anything.
  const incoming = insert ? prepareRows(rows) : rows;
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const mongoose = require('mongoose');
  const Product = require('../models/Product');
  const Collection = require('../models/Collection');
  const ftp = require('../services/ftp');
  const sharp = require('sharp');
  const configuredBase = (process.env.CDN_BASE_URL || '').replace(/\/+$/, '');
  if (apply && configuredBase !== 'https://cdn.snera.in/images') throw Error('Expected the SNERA image CDN.');
  if (!process.env.MONGODB_URI) throw Error('MONGODB_URI missing');
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const products = await Product.find({}).lean();
    const owned = new Set(products.flatMap(p => [p.slug, ...(p.slugHistory || [])]));
    const ids = new Set(products.map(p => String(p._id)));
    const missing = incoming.filter(p => !owned.has(p.slug) && !ids.has(String(p._id)));
    const candidates = products.concat(insert ? missing : []);
    const all = new Set();
    candidates.forEach(p => urls(fields(p), all));
    const home = mongoose.connection.collection('homepagesettings');
    const homes = await home.find({}).toArray();
    const collections = await Collection.find({}).lean();
    for (const p of [...homes, ...collections]) urls(p, all);
    console.log(JSON.stringify({
      apply, existing: products.length, missing: missing.length, uniqueImages: all.size,
      importMissing: insert, storage: all.size ? 'FTP' : 'No image uploads',
    }, null, 2));
    if (!apply) return;
    if (local) throw Error('Local mode disabled. Use the configured CDN.');
    if (all.size && !ftp.isFTPConfigured()) throw Error('Image migration requires FTP for the SNERA CDN.');
const dir=path.join(ROOT,'uploads');fs.mkdirSync(dir,{recursive:true});const reportDir=path.join(ROOT,'migration-reports');fs.mkdirSync(reportDir,{recursive:true});const manifest=path.join(reportDir,local?'images-local.json':'images-ftp.json');const map=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest,'utf8')):{};const base=(local?process.env.BACKEND_URL.replace(/\/+$/,'')+'/uploads':process.env.CDN_BASE_URL).replace(/\/+$/,'');const save=()=>{fs.writeFileSync(manifest+'.tmp',JSON.stringify(map,null,2));fs.renameSync(manifest+'.tmp',manifest);};const backup=path.join(reportDir,'before-'+Date.now()+'.json');fs.writeFileSync(backup,JSON.stringify({products,homes,collections},null,2));let failures=[];let done=0;
for(const u of all){const name=filename(u), dest=path.join(dir,name), expected=base+'/'+name;try{let verified=false;if(map[u]===expected&&fs.existsSync(dest)){try{await verify(expected);verified=true;}catch{}}if(!verified){let last;for(let attempt=0;attempt<3;attempt++){try{const raw=await fetchImage(u);const buf=await sharp(raw,{limitInputPixels:60000000}).rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();if(!local){const actual=await ftp.uploadToFTP(buf,name);if(actual!==expected)throw Error('Unexpected CDN URL');}if(!local){await verify(expected);}fs.writeFileSync(dest,buf);map[u]=expected;save();last=null;break;}catch(e){last=e;await new Promise(r=>setTimeout(r,1000*(attempt+1)));}}if(last)throw last;}done++;if(done%25===0)console.log(`Images ready ${done}/${all.size}`);}catch(e){delete map[u];failures.push({url:u,error:e.message});}}
save();let updated=0,inserted=0,skipped=0;function patch(p){const before=fields(p),after=replaceDeep(before,map);if([...urls(before)].some(u=>!map[u]))return null;return after;}
for(const p of products){const after=patch(p);if(!after){skipped++;continue;}if(JSON.stringify(fields(p))===JSON.stringify(after))continue;const filter={_id:p._id};if(p.updatedAt)filter.updatedAt=p.updatedAt;const r=await Product.updateOne(filter,{$set:Object.fromEntries(Object.entries(after).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(p[k])))},{runValidators:true});if(r.matchedCount)updated++;else{skipped++;failures.push({slug:p.slug,error:'Concurrent edit; rerun'});}}
if (insert) {
  for (const product of missing) {
    const after = patch(product);
    if (!after) { skipped++; continue; }
    const now = new Date();
    await Collection.updateOne({ name: product.category }, { $setOnInsert: {
      name: product.category, slug: product.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''),
      group: 'gifts', isActive: true, createdAt: now, updatedAt: now,
    } }, { upsert: true, timestamps: false });
    inserted += (await insertNew(Product, { ...product, ...after })).upsertedCount;
  }
}
// Update homepage image overrides and collection image fields only after successful upload.
for(const p of homes){const sections=replaceDeep(p.sections,map);if(JSON.stringify(sections)!==JSON.stringify(p.sections))await home.updateOne({_id:p._id,updatedAt:p.updatedAt},{$set:{sections,updatedAt:new Date()}});}
for(const p of collections){const before={image:p.image,seo:p.seo},after=replaceDeep(before,map);if(JSON.stringify(before)!==JSON.stringify(after))await Collection.updateOne({_id:p._id,updatedAt:p.updatedAt},{$set:after});}
const remaining=new Set();for(const p of await Product.find({}).lean())urls(fields(p),remaining);for(const p of await home.find({}).toArray())urls(p,remaining);for(const p of await Collection.find({}).lean())urls(p,remaining);const result={updated,inserted,skipped,imagesReady:done,remainingExternalImages:remaining.size,remainingUrls:[...remaining],failures,backup};fs.writeFileSync(path.join(reportDir,'result-'+Date.now()+'.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(failures.length||skipped||remaining.size)process.exitCode=1;
}finally{await mongoose.disconnect();}}
module.exports={source,replaceDeep,urls,filename,fields};if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
