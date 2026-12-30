'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createHash} = require('node:crypto');
const {landing, links, discover, allKeys} = require('../server/landing');
const templates = require('../server/catalog.json');
const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const tag = '<script src="/snera-market.js"></script>';
const digest = text => createHash('sha256').update(text).digest('hex');

test('the first script on every public Studio page selects the market before rendering', () => {
  function check(name, html) {
    assert.equal(html.split('/snera-market.js').length, 2, name);
    const offset = html.indexOf(tag);
    assert.ok(offset > html.indexOf('<head>') && offset < html.indexOf('</head>'), name);
    assert.equal(html.indexOf('<script'), offset, name);
    assert.equal(html.split('/snera-help.js').length, 2, name);
  }
  for (const enabled of [true, false]) {
    for (const key of links) check(key, landing(key, templates, 19900, enabled));
    for (const key of allKeys) check(key, discover(key, templates, 19900, enabled));
  }
  check('weddings', read('public/weddings.html'));
  for (const file of ['guest', 'celebrate']) {
    assert.doesNotMatch(read('public/wedding/' + file + '.html'), /snera-market\.js/);
  }
});

test('the Studio publisher pins both shells and changes only the market script', () => {
  const installer = read('deploy/publish-market.sh');
  for (const name of ['index', 'weddings']) {
    const html = read('public/' + name + '.html');
    assert.ok(installer.includes(digest(html)), name);
    assert.ok(installer.includes(digest(html.replace('\n' + tag, ''))), name);
  }
});
