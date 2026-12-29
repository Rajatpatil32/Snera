'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const sharp = require('../backend/node_modules/sharp');
const { fileName, project, photo } = require('../backend/services/catalogueMedia');
const { publish, source, digest } = require('../frontend/scripts/publish-catalogue-media.cjs');
const rows = require('../backend/data/catalogueMedia.json');

test('Each approved product and gallery image maps uniquely and retains later edits', async () => {
  const names = new Map(), keys = new Set();
  assert.ok(rows.length >= 163);
  for (const row of rows) {
    assert.match(row.sha,/^[0-9a-f]{64}$/);
    assert.match(row.src,/^https:\/\/(?:snera\.in\/studio|cdn\.snera\.in\/images)\/[\w-]+\.webp$/);
    assert.ok(Math.min(row.width,row.height)>=250);
    const key=fileName(row);
    assert.ok(!names.has(key) || names.get(key)===row.sha);
    names.set(key,row.sha);
    if (row.src.includes('/studio/')) assert.equal(digest(await source(row)),row.sha);
    for (const slug of row.slugs) {
      const id=slug+' '+row.src;
      assert.ok(!keys.has(id));keys.add(id);
      const target='https://snera.in/catalogue/'+key;
      const edited=row.src+'?v=2';
      assert.equal(photo(slug,row.src),target);
      assert.equal(photo(slug,edited),edited);
      assert.equal(photo('unlisted-accessory',row.src),row.src);
      const p={slug,images:[edited,row.src],homepageImage:row.src,seo:{ogImage:row.src},
        colorGroups:[{images:[row.src,edited]}],designColors:[{image:row.src}]};
      const out=project(p);
      assert.deepEqual(out.images,[edited,target]);
      assert.deepEqual(out.colorGroups[0].images,[target,edited]);
      assert.equal(out.designColors[0].image,target);
      assert.equal(out.homepageImage,target);
      assert.equal(out.seo.ogImage,target);
      assert.equal(p.images[1],row.src);
      assert.deepEqual(project(out),out);
    }
  }
});

test('Publishing preserves transparency and source disclosures and rejects unknown inputs',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'snera-media-'));
  t.after(()=>fs.rm(dir,{force:true,recursive:true}));
  const bytes=await sharp({create:{width:260,height:271,channels:4,background:{r:122,g:63,b:14,alpha:0.5}}}).webp().toBuffer();
  const row={width:260,height:271,sha:digest(bytes),slugs:['one'],synthetic:true,src:'https://cdn.snera.in/images/one.webp'};
  const file=path.join(dir,'one.webp');
  await fs.writeFile(file,bytes);
  assert.equal(await publish(dir,dir,[row,row]),1);
  const meta=await sharp(path.join(dir,'catalogue',fileName(row))).metadata();
  assert.deepEqual([meta.width,meta.height,meta.format,meta.hasAlpha],[520,542,'webp',true]);
  assert.match(meta.xmp.toString(),/trainedAlgorithmicMedia/);
  assert.deepEqual(await fs.readFile(file),bytes);
  await assert.rejects(source({...row,src:'https://other.example/images/one.webp'},dir),/Unrecognised/);
  await assert.rejects(source({...row,sha:'0'.repeat(64)},dir),/Unreviewed/);
  await assert.rejects(publish(dir,dir,[{...row,height:272}]),/Unexpected result/);
});
