'use strict';
// Static derivatives are written into the pending release only. No change to
// uploads, original previews, stored orders, database rows or running services.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const sharp = require('../../backend/node_modules/sharp');
const { render } = require('./catalogue-resolution.cjs');
const { fileName } = require('../../backend/services/catalogueMedia');
const catalogue = require('../../backend/data/catalogueMedia.json');
const root = path.resolve(__dirname, '..');
const digest = b => createHash('sha256').update(b).digest('hex');
async function source(row, uploads) {
  const local = /^https:\/\/snera\.in\/studio\/([\w-]+\.webp)$/.exec(row.src);
  const cdn = /^https:\/\/cdn\.snera\.in\/images\/([\w-]+\.(?:webp|png|jpe?g))$/.exec(row.src);
  if (!local && !cdn) throw Error('Unrecognised catalogue asset');
  const file = local ? path.join(root,'public/studio',local[1]) : path.join(uploads,cdn[1]);
  let bytes;
  try {
    const stats = await fs.lstat(file);
    if (!stats.isFile() || stats.size > 16000000) throw Error('Invalid media source');
    bytes = await fs.readFile(file);
  } catch (err) {
    if (!cdn || err.code!=='ENOENT') throw err;
    // Development builds normally have no local copy of the shared uploads.
    const res = await fetch(row.src,{redirect:'error',signal:AbortSignal.timeout(15000)});
    if (res.status!==200 || Number(res.headers.get('content-length'))>16000000) throw Error('Missing media '+cdn[1]);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  if (digest(bytes)!==row.sha) throw Error('Unreviewed media revision at '+row.src);
  return bytes;
}
async function publish(build,uploads='/var/www/snera/uploads/images',rows=catalogue) {
  const dir = path.join(build, 'catalogue');
  await fs.mkdir(dir,{recursive:true});
  const seen = new Set();
  for (const row of rows) {
    if (!/^[0-9a-f]{64}$/.test(row.sha) || !row.slugs.length) throw Error('Invalid media entry');
    const name=fileName(row);
    if (seen.has(name)) continue;
    const input=await source(row,uploads);
    const output=await render(input,row.synthetic);
    const meta=await sharp(output).metadata();
    if(meta.format!=='webp'||meta.width!==2*row.width||meta.height!==2*row.height||
       Math.min(meta.width,meta.height)<500||output.length>16000000) throw Error('Unexpected result '+name);
    await fs.writeFile(path.join(dir,name),output);
    seen.add(name);
  }
  return seen.size;
}
module.exports={publish,source,digest};

if (require.main === module) {
  publish(path.join(root,'build')).then(n => console.log('Published %d verified catalogue images',n))
    .catch(err => { console.error(err); process.exitCode = 1; });
}
