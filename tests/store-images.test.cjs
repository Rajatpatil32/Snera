'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const deps=require('node:module').createRequire(require.resolve('../backend/package.json'));
const sharp=deps('sharp');
const {migrate}=deps('./scripts/store-images.cjs');

test('deployed icons and social preview use WebP', async () => {
  const publicDir=path.resolve(__dirname,'../frontend/public');
  for (const file of ['manifest.json','admin-manifest.json']) {
    const manifest=JSON.parse(fs.readFileSync(path.join(publicDir,file)));
    for (const icon of [...manifest.icons,...manifest.shortcuts.flatMap(s=>s.icons||[])]) {
      const meta=await sharp(path.join(publicDir,icon.src)).metadata();
      assert.equal(meta.format,'webp');
      assert.equal(meta.width+'x'+meta.height,icon.sizes);
    }
  }
  assert.equal((await sharp(path.join(publicDir,'images/og-share.webp')).metadata()).width,1200);
});

test('VPS migration checks before applying, protects inactive, order and static images and archives orphans', {
  skip:process.env.SNERA_LOCAL_MONGO_TESTS!=='true'
}, async t=>{
  const mongoose=deps('mongoose');
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'store-images-'));
  const dir=path.join(root,'uploads/images');
  const cdn='https://cdn.snera.in/images/';
  const dbName='snera_test_images_'+require('node:crypto').randomBytes(8).toString('hex');
  await mongoose.connect('mongodb://127.0.0.1:28947/'+dbName,{directConnection:true});
  const db=mongoose.connection.db;
  t.after(async()=>{await db.dropDatabase();await mongoose.disconnect();fs.rmSync(root,{recursive:true,force:true});});
  for(const folder of [dir,root+'/backups',root+'/frontend']) fs.mkdirSync(folder,{recursive:true});
  const create=()=>sharp({create:{width:14,height:20,channels:4,background:'#11223388'}});
  for(const file of ['convert.png','inactive.webp','order.webp','page.webp','old.webp','recent.webp']){
    const target=path.join(dir,file);
    await create().toFile(target);
    if(file!=='recent.webp') fs.utimesSync(target,1,1);
  }
  fs.symlinkSync(path.join(dir,'old.webp'),path.join(dir,'skip.webp'));
  fs.writeFileSync(root+'/frontend/index.html',cdn+'page.webp');
  const products=db.collection('products');
  await products.insertOne({isActive:false,images:[cdn+'convert.png',cdn+'inactive.webp']});
  await db.collection('orders').insertOne({items:[{image:'order.webp'}]});
  assert.equal((await migrate(db,root)).conversions,1);
  assert.equal((await products.findOne()).images[0],cdn+'convert.png');
  assert.equal(fs.readdirSync(dir).length,7);
  const result=await migrate(db,root,true);
  assert.equal(result.documents,1);
  const [first,second]=(await products.findOne()).images;
  assert.equal(second,cdn+'inactive.webp');
  assert.match(first,/snera_webp_[a-f0-9]{32}\.webp$/);
  assert.equal((await sharp(path.join(dir,path.basename(first))).metadata()).format,'webp');
  for(const f of ['order.webp','inactive.webp','page.webp','recent.webp']) assert.ok(fs.existsSync(path.join(dir,f)));
  for(const f of ['old.webp','convert.png']){
    assert.ok(!fs.existsSync(path.join(dir,f)));
    assert.ok(fs.existsSync(path.join(result.backup,f)));
  }
  assert.equal((await migrate(db,root,true)).conversions,0);
});
