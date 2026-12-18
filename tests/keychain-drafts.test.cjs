const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { seed, catalogue, untouched } = require('../backend/services/keychainDrafts');
const batch = 'snera-keychains-01';
const migration = 'keychains-source-v2';
test('one inactive draft per reference, with unique names, ids and no substitute photos', () => {
  const rows = require('../backend/data/keychains.json');
  const products = catalogue().map(x=>x.product);
  assert.equal(products.length,83);
  assert.equal(new Set(rows.map(x=>x.ref)).size,83);
  assert.equal(new Set(products.map(x=>x.slug)).size,83);
  assert.deepEqual(products.filter(x=>!x.images.length).map(x=>x.name),[]);
  products.forEach((p,i)=>{
    assert.equal(p.isActive,false);
    assert.equal(p.category,'Gifts');
    assert.equal(p.price,rows[i].price);
    assert.ok(p.tags.includes(migration));
    assert.ok(!p.description.includes('3dprintshop'));
  });
});
for (const upgrade of [true,false]) test('resumable seed, existing import = '+upgrade,async t=>{
  const root=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'keys-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'uploads'));
  await fs.symlink(path.resolve(__dirname,'../backend/data'),path.join(root,'data'));
  const docs=new Map(), done=new Set();
  if (upgrade) {
    done.add(batch);
    for(let i=1;i<=84;i++){
      const p=untouched(String(i).padStart(2,'0'));
      docs.set(p._id,p);
    }
    docs.get(untouched('01')._id).isActive=true;
    docs.get(untouched('02')._id).price=999;
    docs.delete(untouched('03')._id);
  }
  let interrupt=true;
  const check=q=>{
    const p=docs.get(q._id);
    if(!p)return false;
    if(q.images?.$size===0)return !p.images.length && !p.isActive && p.tags.includes(q.tags);
    if(q.$expr)return q.price===p.price && q.isActive===p.isActive && !p.tags.includes(migration);
    return !q.tags || p.tags.includes(q.tags);
  };
  const run=()=>seed({
    exists:q=>{if(interrupt && q._id===untouched('10')._id)throw Error('stop');return check(q);},
    create:p=>{assert.ok(!docs.has(p._id));docs.set(p._id,p);},
    updateOne:(q,u)=>{if(!docs.has(q._id))return {matchedCount:0};assert.ok(check(q));Object.assign(docs.get(q._id),u.$set);return {matchedCount:1};}
  },{exists:()=>true},{findOne:q=>done.has(q._id),updateOne:q=>done.add(q._id)},root);
  await assert.rejects(run,/stop/);
  interrupt=false;
  await run();
  const toad=docs.get(untouched('48')._id);
  const expected=toad.images;
  toad.images=[];
  await run();
  assert.deepEqual(toad.images,expected);
  await run();
  if(upgrade){
    assert.equal(docs.get(untouched('01')._id).isActive,true);
    assert.equal(docs.get(untouched('02')._id).price,999);
    assert.ok(!docs.has(untouched('03')._id));
  }
  assert.equal([...docs.values()].filter(p=>p.tags.includes(migration)).length,upgrade?80:83);
  assert.equal((await fs.readdir(path.join(root,'uploads'))).length,upgrade?80:83);
});

test('release is scoped to matched Gifts and does not undo subsequent admin changes',async t=>{
  const {publish}=require('../backend/services/keychainDrafts');
  const root=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'release-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'uploads'));
  await fs.symlink(path.resolve(__dirname,'../backend/data'),path.join(root,'data'));
  let writes=0,done=false;
  const run=()=>publish({
    countDocuments:()=>83,
    updateMany:(q,u)=>{
      assert.equal(q.category,'Gifts');
      assert.equal(q.isActive,false);
      assert.equal(q.$or.length,83);
      assert.ok(q.tags.$all.includes(migration));
      assert.ok(!q.$or.some(r=>r._id===untouched('84')._id));
      assert.equal(u.$set.isActive,true);
      writes++;
      return {modifiedCount:83};
    }
  },{exists:()=>true},{findOne:q=>!q._id.startsWith('publish-')||done,updateOne:()=>{done=true;}},root);
  await run(); await run();
  assert.equal(writes,1);
  assert.equal((await fs.readdir(path.join(root,'uploads'))).length,83);
});
