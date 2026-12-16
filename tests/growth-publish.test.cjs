'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const timers = require('node:timers/promises');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const { Task } = deps('./models/Growth');
const Product = deps('./models/Product');
const { readiness, mode, execute } = deps('./services/growth/publish');
const sharp = deps('sharp');
const cfg = {
  GROWTH_INSTAGRAM_ENABLED: 'true', GROWTH_INSTAGRAM_ID: '17840001234567',
  GROWTH_INSTAGRAM_TOKEN: 'token-fixture', GROWTH_INSTAGRAM_VERSION: 'v27.0',
  GROWTH_SEO_ENABLED: 'true', GROWTH_REBUILD_HOOK_URL: 'https://api.snera.in/hooks/rebuild/test-token-0123456789',
};
const productId = '112233445566778899aabbcc';
const link = 'https://snera.in/product/gift?utm_source=instagram&utm_medium=organic';
const imageUrl = 'https://cdn.snera.in/images/sample.jpg';
const approved = {
  _id: 'abcdef0123456789abcdef01', approvedBy: 'owner', approvedAt: new Date(), approvalHash: 'approval',
  status: 'running',
};
const social = {
  ...approved, target: cfg.GROWTH_INSTAGRAM_ID, kind: 'social', mode: 'instagram',
  payload: { productId, channel: 'instagram', imageUrl, caption: 'Gifts & more\n' + link, script: 'Only for filming.', link },
};
const seo = {
  ...approved, target: productId, kind: 'seo', mode: 'seo',
  payload: { productId, slug: 'gift', title: 'Cases & Gifts', description: 'Shop gifts and select a personalised item.',
    expectedUpdatedAt: new Date(1715000000000).toISOString() },
};

function setup(t) {
  const old = { ...process.env };
  Object.assign(process.env, cfg);
  t.after(() => {
    for (const key in cfg) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
  });
  const state = {
    calls: [], stored: {}, product: {
      _id: productId, isActive: true, name: 'Gift', price: 199, slug: 'gift', images: [imageUrl],
      seo: { metaTitle: 'Gift', keywords: ['seller'] },
    },
    html: '<head><title data-prerender="1">Cases &amp; Gifts</title>' +
      '<meta data-prerender="1" name="description" content="' + seo.payload.description + '" />' +
      '<link data-prerender="1" rel="canonical" href="https://snera.in/product/gift" /></head>',
  };
  t.mock.method(timers, 'setTimeout', async () => undefined);
  t.mock.method(Task.collection, 'updateOne', async (filter, update) => {
    if (filter.rollback && state.stored.rollback) return { modifiedCount: 0 };
    state.calls.push({ task: filter });
    Object.assign(state.stored, update.$set);
    return { modifiedCount: 1 };
  });
  t.mock.method(Product.collection, 'findOne', async () => state.product);
  t.mock.method(Product.collection, 'updateOne', async (filter, update) => {
    state.calls.push({ filter, update });
    return { matchedCount: state.stale ? 0 : 1 };
  });
  t.mock.method(global, 'fetch', async (url, options) => {
    state.calls.push({ url, options });
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    if (url === cfg.GROWTH_REBUILD_HOOK_URL) return new Response(null, { status: 202 });
    if (url === 'https://snera.in/product/gift') return new Response(state.html);
    if (state.directory && url.startsWith('https://cdn.snera.in/images/snera_ig_')) {
      const name = path.basename(url);
      state.jpeg = await fs.readFile(path.join(state.directory, name));
      return new Response(state.jpeg, { headers: { 'content-type': 'image/jpeg' } });
    }
    if (url === imageUrl) {
      const image = await sharp({ create: { width: 320, height: state.height || 320, channels: 3, background: 'white' } })
        .jpeg().toBuffer();
      return new Response(image, { headers: { 'content-type': 'image/jpeg' } });
    }
    assert.ok(url.startsWith('https://graph.instagram.com/v27.0/'));
    assert.equal(options.headers.Authorization, 'Bearer token-fixture');
    if (url.endsWith('/media')) return Response.json({ id: '12345678' });
    if (url.endsWith('/12345678?fields=status_code')) return Response.json({ status_code: state.status || 'FINISHED' });
    if (url.endsWith('/media_publish')) {
      if (state.directory) assert.deepEqual(await fs.readdir(state.directory), [state.filename]);
      if (state.timeout) throw Error('private-token-error');
      return Response.json({ id: '98765432' });
    }
    assert.fail('Unexpected outbound call');
  });
  return state;
}

test('adapters default to manual without opt-in, safe destinations, payload and current approvals', async t => {
  const state = setup(t);
  assert.deepEqual(readiness(), { instagram: true, seo: true });
  for (const url of [imageUrl + '?x', imageUrl + '.webp', imageUrl.replace('sample', '%2f..%2f'),
    'https://cdn.snera.in.example.invalid/images/photo.jpg', 'https://cdn.snera.in@localhost/images/a.jpg']) {
    assert.equal(mode('social', { ...social.payload, imageUrl: url }), 'manual');
  }
  await assert.rejects(execute({ ...social, target: '123456789' }), /destination changed/);
  await assert.rejects(execute({ ...seo, status: 'pending' }));
  await assert.rejects(execute({ ...seo, approvedBy: undefined }));
  for (const url of ['http://api.snera.in/hooks/rebuild/test-token-0123456789', 'https://localhost/',
    'https://api.snera.in@127.0.0.1/', 'https://api.snera.in/orders', 'https://bad.example.com']) {
    process.env.GROWTH_REBUILD_HOOK_URL = url;
    assert.equal(mode('seo', seo.payload), 'manual');
  }
  process.env.GROWTH_INSTAGRAM_ENABLED = 'false';
  assert.deepEqual(readiness(), { instagram: false, seo: false });
  assert.deepEqual(state.calls, []);
});

test('Instagram posts exactly the reviewed JPEG and caption only once, after a finished container', async t => {
  const state = setup(t);
  assert.equal(mode('social', social.payload), 'instagram');
  const result = await execute(social);
  assert.equal(result.mediaId, '98765432');
  const calls = state.calls.filter(c => c.url);
  assert.equal(calls[0].url, imageUrl);
  assert.equal(calls[0].options.headers, undefined);
  assert.deepEqual(Object.fromEntries(calls[1].options.body), { image_url: imageUrl, caption: social.payload.caption });
  assert.equal(calls[3].options.body.get('creation_id'), '12345678');
  for (const call of calls) assert.ok(!call.url.includes(cfg.GROWTH_INSTAGRAM_TOKEN));
  await assert.rejects(execute(social), /execution already started/);
  assert.equal(state.calls.filter(c => c.url?.endsWith('/media_publish')).length, 1);
});

test('mismatching product, unusable JPEG or lost publish response do not silently become successes', async t => {
  const state = setup(t);
  state.product.images = [];
  await assert.rejects(execute(social), /no longer available/);
  assert.equal(state.calls.length, 0);
  state.product.images = [imageUrl];
  state.height = 640;
  await assert.rejects(execute(social), /aspect ratio/);
  state.height = 320;
  state.timeout = true;
  await assert.rejects(execute(social), err => err.uncertain && !err.publicMessage.includes('private'));
  assert.equal(state.stored['rollback.containerId'], '12345678');
});

test('SEO saves old fields before a conditional two-field write and confirms the rendered storefront', async t => {
  const state = setup(t);
  const result = await execute(seo);
  assert.match(result.message, /verified/);
  assert.equal(state.calls[0].task.status, 'running');
  assert.deepEqual(state.stored.rollback.previous, { metaTitle: 'Gift', metaDescription: null });
  const { filter, update } = state.calls[1];
  assert.equal(filter.updatedAt.toISOString(), seo.payload.expectedUpdatedAt);
  assert.equal(filter.slug, 'gift');
  assert.equal(filter.isActive, true);
  assert.equal(update.$set['seo.metaTitle'], seo.payload.title);
  assert.equal(update.$set['seo.metaDescription'], seo.payload.description);
  assert.deepEqual(Object.keys(update.$set).sort(), ['seo.metaDescription','seo.metaTitle','updatedAt']);
  assert.equal(state.calls[2].url, cfg.GROWTH_REBUILD_HOOK_URL);
  assert.equal(state.calls[3].url, 'https://snera.in/product/gift');
  assert.equal(state.calls.length, 4);
});

test('stale products trigger no rebuild, old HTML means uncertain and the rebuild is never retried', async t => {
  const state = setup(t);
  state.stale = true;
  await assert.rejects(execute(seo), /Product changed/);
  assert.equal(state.calls.filter(c => c.url).length, 0);
  state.stale = false;
  state.stored = {};
  state.html = '<head><title>Old title</title></head>';
  await assert.rejects(execute(seo), { uncertain: true });
  assert.equal(state.calls.filter(c => c.url === cfg.GROWTH_REBUILD_HOOK_URL).length, 1);
});

// Only the directory descriptor is redirected to an isolated test directory.
// Exercise the real no-follow open, format validation, conversion and cleanup.
async function localFixture(t, format = 'webp') {
  const state = setup(t);
  const runtime = deps('./services/runtime');
  const original = { ...process.env };
  const before = runtime.isVps;
  runtime.isVps = true;
  process.env.CDN_BASE_URL = 'https://cdn.snera.in/images';
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'growth-photo-'));
  state.directory = path.join(root, 'images');
  await fs.mkdir(state.directory);
  t.after(async () => {
    runtime.isVps = before;
    for (const key of ['CDN_BASE_URL', 'GROWTH_INSTAGRAM_CONVERT_LOCAL']) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
    await fs.rm(root, { recursive: true, force: true });
  });
  const liveDir = '/var/www/snera/uploads/images';
  const realpath = fs.realpath;
  t.mock.method(fs, 'realpath', async filename => {
    if (filename === path.resolve(__dirname, '../backend/uploads') || filename === liveDir) {
      return state.wrongRoot ? root : liveDir;
    }
    return realpath(filename);
  });
  const open = fs.open;
  t.mock.method(fs, 'open', (filename, ...args) => open(filename === liveDir ? state.directory : filename, ...args));
  state.filename = 'sample.' + format;
  state.source = path.join(state.directory, state.filename);
  state.original = await sharp({ create: { width: 320, height: 640, channels: 3, background: 'blue' } })
    .toFormat(format).toBuffer();
  await fs.writeFile(state.source, state.original);
  const url = 'https://cdn.snera.in/images/' + state.filename;
  state.product.images = [url];
  state.task = { ...social, payload: { ...social.payload, imageUrl: url } };
  process.env.GROWTH_INSTAGRAM_CONVERT_LOCAL = 'false';
  assert.equal(mode('social', state.task.payload), 'manual');
  process.env.GROWTH_INSTAGRAM_CONVERT_LOCAL = 'true';
  return state;
}

test('approved VPS WebP is padded to a square and the temporary JPEG is deleted before publishing', async t => {
  const state = await localFixture(t);
  assert.equal(mode('social', state.task.payload), 'instagram');
  assert.equal((await execute(state.task)).mediaId, '98765432');
  const filename = state.stored.rollback.temporary;
  assert.match(filename, /^snera_ig_[a-f0-9]{40}\.jpg$/);
  const post = state.calls.find(c => c.url?.endsWith('/media'));
  assert.equal(post.options.body.get('image_url'), 'https://cdn.snera.in/images/' + filename);
  const { data, info } = await sharp(state.jpeg).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 1080);
  assert.equal(info.height, 1080);
  const pixel = (x, y) => data.slice((y * info.width + x) * 3, (y * info.width + x) * 3 + 3);
  assert.ok(pixel(50, 540).every(n => n >= 240));
  assert.ok(pixel(540, 30)[2] > 230 && pixel(540, 30)[0] < 20);
  assert.deepEqual(await fs.readFile(state.source), state.original);
  assert.deepEqual(await fs.readdir(state.directory), [state.filename]);
});

test('PNG conversion removes its file after a container error and never replaces a conflicting JPEG', async t => {
  const state = await localFixture(t, 'png');
  state.status = 'ERROR';
  await assert.rejects(execute(state.task), /did not finish/);
  assert.deepEqual(await fs.readdir(state.directory), [state.filename]);
  const collision = path.join(state.directory, state.stored.rollback.temporary);
  await fs.writeFile(collision, 'leave this alone');
  state.stored = {};
  await assert.rejects(execute(state.task));
  assert.equal(await fs.readFile(collision, 'utf8'), 'leave this alone');
  assert.deepEqual(await fs.readFile(state.source), state.original);
  assert.equal(state.calls.filter(c => c.url?.endsWith('/media_publish')).length, 0);
});

test('missing, oversized, linked or misdirected originals are refused before any network call', async t => {
  const state = await localFixture(t);
  state.wrongRoot = true;
  await assert.rejects(execute(state.task));
  state.wrongRoot = false;
  const outside = path.join(state.directory, '..', 'elsewhere.webp');
  await fs.rename(state.source, outside);
  await assert.rejects(execute(state.task));
  await fs.symlink(outside, state.source);
  await assert.rejects(execute(state.task));
  await fs.unlink(state.source);
  await fs.link(outside, state.source);
  await assert.rejects(execute(state.task));
  await fs.unlink(state.source);
  await fs.writeFile(state.source, Buffer.alloc(8 * 1024 * 1024 + 1));
  await assert.rejects(execute(state.task));
  assert.deepEqual(await fs.readFile(outside), state.original);
  assert.deepEqual(state.calls, []);
});
