'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const sharp=require('sharp');
const path=require('node:path');
const {duration,scenePlan,rituals}=require('../server/scenes');
const catalog=require('../server/catalog.json');
const asset=key=>path.resolve(__dirname,'../public/assets/'+key+'.webp');
test('All 73 default video plans have three poses, six-second chapters and real artwork',async()=>{
 const seen=new Set(),backgrounds=new Set(),books=new Set();
 for(const t of catalog){
  const events=rituals(t).map(title=>({title}));
  const plan=scenePlan(t,{events});
  assert.equal(plan.length*6,t.duration);
  assert.equal(new Set(plan.map(s=>s.row)).size,3,t.id);
  assert.deepEqual(plan.filter(s=>s.e).map(s=>s.e.title),rituals(t));
  const {book,column}=plan[0];
  seen.add(book+':'+column);
  for(const s of plan){
   assert(s.column>=0&&s.column<4&&s.row>=0&&s.row<3);
   backgrounds.add(s.bg);books.add(s.book);
  }
  for(let n=0;n<=4;n++){
   const p={events:Array.from({length:n},(_,i)=>({title:'Event '+i}))};
   assert.equal(duration(t,p),6*scenePlan(t,p).length);
  }
 }
 assert.equal(seen.size,73);
 for(const k of books){
  const meta=await sharp(asset('pose'+k)).metadata();
  assert.equal(meta.width,1448);assert.equal(meta.height,1086);assert(meta.hasAlpha);
 }
 for(const key of backgrounds)assert((await sharp(asset(key)).metadata()).width>0);
});
