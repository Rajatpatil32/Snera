'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const templates = require('../server/catalog.json');

test('search covers regional names, generic intent and combined queries', () => {
  const js = fs.readFileSync(path.join(__dirname, '../public/app.js'),'utf8');
  const source = js.slice(js.indexOf('const invitationAliases ='),js.indexOf('let catalogCategory='));
  const match = vm.runInNewContext(source+'\ninvitationMatcher');
  const ids = q => templates.filter(match(q)).map(t=>t.id);
  const wedding = ids('wedding');
  assert.ok(wedding.length>0);
  for (const q of ['shaadi','शादी','wedding invitation','wedding invitation video maker']) {
    assert.deepEqual(ids(q),wedding);
  }
  for (const q of ['create invitation online','whatsapp invitation','online invitation creation']) {
    assert.equal(ids(q).length, templates.length);
  }
  assert.deepEqual(ids('griha pravesh'),['house']);
  assert.deepEqual(ids('हिंदी शादी'),templates.filter(t=>t.category.includes('Wedding') && t.language==='Hindi').map(t=>t.id));
  assert.deepEqual(ids('nonexistent-design'),[]);
});
