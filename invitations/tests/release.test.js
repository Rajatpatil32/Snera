'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {readRelease} = require('../server/release');
test('only a valid deployment SHA is exposed', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'snera-invites-test-'));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  const marker = path.join(folder, 'DEPLOYED_COMMIT');
  assert.equal(readRelease(marker), undefined);
  fs.writeFileSync(marker, 'not-a-sha');
  assert.equal(readRelease(marker), undefined);
  fs.writeFileSync(marker, 'dcd7c9834245eeae0afe65bc629d4abac8dc5e4c\n');
  assert.equal(readRelease(marker), 'dcd7c9834245');
});
