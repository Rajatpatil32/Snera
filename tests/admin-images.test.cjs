'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { createRequire } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const deps = createRequire(path.resolve(__dirname, '../backend/package.json'));
const express = deps('express');
const jwt = deps('jsonwebtoken');

async function uploadFixture(t) {
  const cdn = 'https://cdn.example.org/images';
  const uploads = path.resolve(__dirname, '../backend/uploads');
  const env = process.env;
  process.env = { ...env, FTP_HOST: '', NODE_ENV: 'test', JWT_SECRET: randomBytes(32).toString('hex'), CDN_BASE_URL: cdn + '/' };
  t.after(() => { process.env = env; });

  // Exercise the real router, but never open or modify the developer's uploads.
  const exists = fs.existsSync;
  const check = t.mock.method(fs, 'existsSync', file => file === uploads || exists(file));
  const app = express();
  app.use('/upload', require('../backend/routes/upload'));
  check.mock.restore();
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/upload/';
  const headers = { Authorization: 'Bearer ' + jwt.sign({ adminId: 'test' }, process.env.JWT_SECRET) };
  return { base, headers, cdn, uploads };
}

test('image listing bounds filesystem work and preserves full and compact clients', async t => {
  const { base, headers, cdn, uploads } = await uploadFixture(t);
  let active = 0;
  let peak = 0;
  const count = 2613;
  const file = name => ({ name, isFile: () => true });
  const names = Array.from({ length: count }, (_, i) => file('snera_1797418775501_' + (100000 + i) + '.webp'));
  names[0] = file('my image #1.PNG');
  t.mock.method(fs.promises, 'readdir', async dir => {
    assert.equal(dir, uploads);
    return [...names, file('report.txt'), file('removed.webp'), { name: 'folder.jpg', isFile: () => false }];
  });
  t.mock.method(fs.promises, 'lstat', async filePath => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    const name = path.basename(filePath);
    if (name === 'removed.webp') throw Object.assign(new Error(), { code: 'ENOENT' });
    return { size: 134589, isFile: () => true, birthtime: new Date(name === names[0].name ? 2000 : 1000) };
  });

  const url = base + 'list';
  assert.equal((await fetch(url + '?compact=1')).status, 401);
  const full = await (await fetch(url, { headers })).json();
  const compact = await (await fetch(url + '?compact=1', { headers })).json();
  assert.equal(full.total, count);
  assert.equal(compact.total, count);
  assert.equal(compact.baseUrl, cdn);
  assert.equal(full.images[0].url, cdn + '/my%20image%20%231.PNG');
  assert.equal(full.images[0].localUrl, '/uploads/my image #1.PNG');
  assert.equal(full.images[0].onFTP, false);
  assert.deepEqual(compact.images, full.images.map(({ filename, size }) => ({ filename, size })));
  assert.ok(peak > 0 && peak <= 16);
  const bytes = response => Buffer.byteLength(JSON.stringify(response));
  t.diagnostic(`${count} images, JSON before compression: ${bytes(full)} full, ${bytes(compact)} compact`);
  assert.ok(bytes(compact) < bytes(full) / 2);
});

test('deletion keeps saved order photos after catalogue changes, including legacy links', async t => {
  const { base, headers, cdn, uploads } = await uploadFixture(t);
  const Order = deps('./models/Order');
  const mongoose = deps('mongoose');
  const filename = 'red (2)+.webp';
  const encoded = encodeURIComponent(filename);
  const url = base + encoded;
  const remove = () => fetch(url, { method: 'DELETE', headers });
  const exists = fs.existsSync;
  t.mock.method(fs, 'existsSync', file => file === path.join(uploads, filename) || exists(file));
  const unlink = t.mock.method(fs, 'unlinkSync', () => {});
  const content = {};
  t.mock.method(mongoose.connection, 'collection', name => ({
    find(_, { projection }) {
      assert.notEqual(name, 'orders', 'never load full orders into the content scanner');
      const row = content[name] || {};
      return [Object.fromEntries(Object.entries(row).filter(([k]) => projection[k]))];
    }
  }));
  let image;
  const lookup = t.mock.method(Order.collection, 'findOne', async (filter, { projection }) => {
    assert.deepEqual(projection, { _id: 1 });
    if (image === null) throw new Error('Database unavailable');
    return filter['items.image'].test(image) ? { _id: 'order' } : null;
  });

  assert.equal((await fetch(url, { method: 'DELETE' })).status, 401);
  assert.equal(lookup.mock.callCount(), 0);
  for (image of [filename, '/uploads/' + filename, cdn + '/' + encoded + '?v=1',
    'https://old.example.org/snera/images/red%20%282%29%2b.webp#front']) {
    const response = await remove();
    assert.equal(response.status, 409, image);
    assert.match((await response.json()).error, /saved on an order/);
  }
  image = null;
  assert.equal((await remove()).status, 500);
  image = '/uploads/other-' + encoded;
  content.homepagesettings = { banner: cdn + '/' + encoded };
  assert.equal((await remove()).status, 409);
  delete content.homepagesettings;
  content.tshirtmockups = { image: '/uploads/' + filename };
  assert.equal((await remove()).status, 409);
  delete content.tshirtmockups;
  assert.equal(unlink.mock.callCount(), 0);

  assert.equal((await remove()).status, 200);
  assert.equal(unlink.mock.callCount(), 1);
  assert.equal(unlink.mock.calls[0].arguments[0], path.join(uploads, filename));
});
