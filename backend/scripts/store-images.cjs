'use strict';

// Run manually from the active release as snera. No startup or HTTP entry point.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const mongoose = require('mongoose');
const cdn = 'https://cdn.snera.in/images/';
const supported = /^[a-z0-9_-][a-z0-9_.-]*\.(?:webp|png|jpe?g|avif|gif)$/i;
const legacy = /https:\/\/cdn\.snera\.in\/images\/([\w-][\w.-]*\.(?:png|jpe?g|avif|gif))(?=$|[?#\s"'<>),])/gi;
const fields = {
  products: ['images','colorGroups','designColors','designUrl','description','seo'],
  collections: ['image','description','seo'], blogs: ['featuredImage','content','seo'],
  homepagesettings: ['sections','banner'], tshirtmockups: ['image']
};

function rewrite(value, replace) {
  if (typeof value === 'string') return value.replace(legacy, replace);
  if (Array.isArray(value)) return value.map(v => rewrite(v,replace));
  if (value && Object.getPrototypeOf(value) === Object.prototype)
    return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,rewrite(v,replace)]));
  return value;
}

async function migrate(db, root, apply = false) {
  const images = path.join(root,'uploads/images');
  const backups = path.join(root,'backups');
  for (const dir of [root,images,backups]) if (fs.realpathSync(dir) !== dir) throw Error('Unexpected directory');
  if (!await db.collection('products').findOne({images:{$exists:true}}, {projection:{_id:1}}))
    throw Error('Missing catalogue');
  const list = fs.readdirSync(images,{withFileTypes:true}).filter(f => f.isFile() && supported.test(f.name) && !f.name.startsWith('snera_ig_'));
  const files = new Map(list.map(f => [f.name, fs.lstatSync(path.join(images,f.name))]));
  const backup = apply && fs.mkdtempSync(path.join(backups,'webp-'));
  const write = (name, data) => fs.writeFileSync(path.join(backup,name),data,{flag:'wx',mode:0o600});
  const changes = new Map();
  const operations = [];
  // Only rewrite exact public SNERA URLs in editable catalogue fields. Historical
  // orders, admin data and free-standing filenames are protected by the scan below.
  for (const [collection,keys] of Object.entries(fields)) {
    const projection = Object.fromEntries(keys.map(k => [k,1]));
    for await (const doc of db.collection(collection).find({}, {projection})) {
      const before = {}, after = {};
      for (const key of keys) {
        if (!(key in doc)) continue;
        const updated = rewrite(doc[key], (url,file) => {
          if (!files.has(file)) throw Error('Missing original');
          if (!changes.has(file)) {
            const src = fs.readFileSync(path.join(images,file));
            const dest = 'snera_webp_' + crypto.createHash('sha256').update(src).digest('hex').slice(0,32) + '.webp';
            changes.set(file,dest);
          }
          return cdn + changes.get(file);
        });
        if (!require('node:util').isDeepStrictEqual(doc[key],updated)) {
          before[key]=doc[key]; after[key]=updated;
        }
      }
      if (Object.keys(after).length) operations.push({collection,id:doc._id,before,after});
    }
  }
  for (const [src,dest] of changes) {
    const original = fs.readFileSync(path.join(images,src));
    if (!dest.includes(crypto.createHash('sha256').update(original).digest('hex').slice(0,32))) throw Error('File changed');
    const input = sharp(original,{animated:true});
    const info = await input.metadata();
    const bytes = await input.webp({quality:92,effort:5}).toBuffer();
    const check = await sharp(bytes,{animated:true}).metadata();
    if (check.format!=='webp' || check.width!==info.width || check.height!==info.height ||
        (check.pages||1)!==(info.pages||1) || (info.hasAlpha && !check.hasAlpha)) throw Error('Conversion failed');
    if (!apply) continue;
    const output = path.join(images,dest);
    if (!fs.existsSync(output)) {
      const tmp = output+'.'+crypto.randomUUID()+'.tmp';
      try {
        fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o644});
        fs.linkSync(tmp,output);
      } finally { fs.rmSync(tmp,{force:true}); }
    }
    if (!fs.lstatSync(output).isFile() || !bytes.equals(fs.readFileSync(output))) throw Error('Destination mismatch');
  }
  if (apply) {
    write('updates.ejson',mongoose.mongo.BSON.EJSON.stringify(operations,{relaxed:false}));
    for (const op of operations) {
      const result = await db.collection(op.collection).updateOne({_id:op.id,...op.before},{$set:op.after});
      if (result.matchedCount!==1) throw Error('Concurrent edit');
    }
  }
  const used = new Set();
  function scan(data) {
    const text = data.toLowerCase().replaceAll('\\/','/');
    for (const match of text.matchAll(/[\w.-]+\.(?:png|jpe?g|webp|avif|gif)\b/g)) used.add(match[0]);
    if (/%[\da-f]{2}/.test(text)) {
      const decoded = text.replace(/%([\da-f]{2})/g,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
      for (const match of decoded.matchAll(/[\w.-]+\.(?:png|jpe?g|webp|avif|gif)\b/g)) used.add(match[0]);
    }
  }
  for (const {name} of await db.listCollections({}, {nameOnly:true}).toArray()) {
    if (name.startsWith('system.')) continue;
    for await (const row of db.collection(name).find({}).batchSize(25)) scan(JSON.stringify(row));
  }
  function scanTree(dir) {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const file = path.join(dir,entry.name);
      if (entry.isDirectory() && !['node_modules','uploads'].includes(entry.name)) scanTree(file);
      else if (entry.isFile() && /\.(?:html|jsx?|cjs|css|json|xml|txt|svg|webmanifest)$/i.test(file)) scan(fs.readFileSync(file,'utf8'));
    }
  }
  scanTree(path.join(root,'frontend'));
  if (fs.existsSync(path.join(root,'invitations/public'))) scanTree(path.join(root,'invitations/public'));
  scanTree(path.resolve(__dirname,'..'));
  // A wrong DB or a partial inventory must never empty the library.
  const referenced = [...files.keys()].filter(name=>used.has(name.toLowerCase())).length;
  if (files.size > 50 && referenced < files.size / 2) throw Error('Check inventory');
  const unused = [];
  for (const [file,stat] of files) {
    if (used.has(file.toLowerCase()) || Date.now()-stat.mtimeMs < 3600000 || stat.nlink!==1) continue;
    const src = path.join(images,file);
    const now = fs.lstatSync(src);
    if (!now.isFile() || stat.ino!==now.ino || stat.mtimeMs!==now.mtimeMs || stat.size!==now.size) throw Error('Changed upload');
    unused.push(file);
    if (apply) {
      // Move to a private recovery directory on the same filesystem. Never overwrite.
      fs.linkSync(src,path.join(backup,file));
      fs.unlinkSync(src);
    }
  }
  return {mode:apply?'applied':'dry run', checked:files.size, conversions:changes.size, documents:operations.length,
    unreferenced:unused.length, backup:backup||undefined};
}

module.exports = { migrate };
if (require.main === module) (async()=>{
  if (!['--check','--apply'].includes(process.argv[2]) || !process.getuid()) throw Error('Run as snera');
  const root='/var/www/snera';
  if (fs.realpathSync(path.join(__dirname,'../uploads'))!==root+'/uploads/images') throw Error('Wrong upload path');
  const {MONGODB_URI} = require('dotenv').parse(fs.readFileSync(0));
  await mongoose.connect(MONGODB_URI,{autoIndex:false,autoCreate:false});
  console.log(await migrate(mongoose.connection.db,root,process.argv[2]==='--apply'));
})().catch(()=>{console.error('Stopped. Check the release, database, images and private backup before retrying.');process.exitCode=1;})
  .finally(()=>mongoose.disconnect());
