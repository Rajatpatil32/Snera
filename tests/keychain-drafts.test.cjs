const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { seed, catalogue } = require('../backend/services/keychainDrafts');

test('keychains are unique, hidden and resumable without resetting admin changes', async t => {
  const root = await fs.mkdtemp(path.join(require('node:os').tmpdir(),'key-test-'));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'uploads'));
  await fs.symlink(path.resolve(__dirname,'../backend/data'),path.join(root,'data'));
  const rows = new Map();
  let done = false, interrupt = true;
  const run = () => seed({
    exists: q => rows.has(q._id),
    create: p => {
      assert.equal(p.isActive,false);
      assert.equal(p.category,'Gifts');
      assert.ok(p.tags.includes('keychains'));
      if (interrupt && rows.size===8) throw Error('interrupted');
      rows.set(p._id,p);
    }
  }, {exists:()=>true}, {findOne:()=>done,updateOne:()=>{done=true;}},root);
  await assert.rejects(run,/interrupted/);
  interrupt = false;
  const first = catalogue()[0].product._id;
  rows.get(first).price = 333;
  await run();
  assert.equal(rows.size,84);
  assert.equal(rows.get(first).price,333);
  assert.equal(new Set([...rows.values()].map(p=>p.slug)).size,84);
  assert.equal((await fs.readdir(path.join(root,'uploads'))).length,84);
  rows.delete(first);
  await run();
  assert.equal(rows.size,83);
});
