'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { spawnSync } = require('node:child_process');

test('strict prerender rejects missing snapshots and custom renderer, then emits unique legacy rules', t => {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'snera-prerender-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['backend/services', 'frontend/scripts', 'frontend/build', 'frontend/src/utils', 'frontend/src/data']) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  const write = (file, data) => fs.writeFileSync(path.join(root, file), data);
  const read = file => fs.readFileSync(path.join(root, 'frontend/build', file), 'utf8');
  fs.copyFileSync(path.join(__dirname, '../frontend/scripts/prerender.js'), path.join(root, 'frontend/scripts/prerender.js'));
  fs.copyFileSync(path.join(__dirname, '../frontend/src/utils/shopAnalytics.js'), path.join(root, 'frontend/src/utils/shopAnalytics.js'));
  write('frontend/build/.htaccess', '# @@PRERENDER_RULES@@');
  write('frontend/build/index.html', '<head></head><body></body>');
  const page = { path: '/product/new', head: '<link rel="canonical" href="https://example.org/product/new" />', body: '<main>Test $1</main>' };
  const redirect = { from: '/product/old', to: page.path };
  write('manifest.json', JSON.stringify({
    siteUrl: 'https://example.org', pages: [page], redirects: [redirect, redirect], gone: ['/product/gone'],
  }));
  write('mock.cjs', "global.fetch = async (url, opts) => ({ ok: opts.headers['X-Snera-Prerender'] === '1', json: async () => require('./manifest.json') });");
  const run = () => spawnSync(process.execPath, ['--require', './mock.cjs', 'frontend/scripts/prerender.js'], {
    cwd: root, encoding: 'utf8', timeout: 10000,
    env: { ...process.env, PRERENDER_API_URL: 'https://example.org/api', PRERENDER_SKIP: 'false', PRERENDER_STRICT: 'true' },
  });
  const noLoader = run();
  assert.equal(noLoader.status, 1);
  assert.match(noLoader.stderr, /boot loader/);
  write('frontend/build/_shell.html', '<head><title>Default</title></head><div id="root"><div id="boot-loader"></div></div>');
  const noRenderer = run();
  assert.equal(noRenderer.status, 1);
  assert.match(noRenderer.stderr, /Cannot build \/custom pages/);
  write('frontend/src/data/seoPages.js', 'export const SEO_PAGES = [], SEO_GROUPS = [];');
  write('backend/services/seoRender.js', "exports.buildHubPage = () => ({path:'/custom', head:'<title>Custom</title>', body:'Custom', indexable:false});");
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(read('custom.html'), /<title data-prerender="1">Custom/);
  assert.match(read('product/new.html'), /<main>Test \$1<\/main>/);
  assert.doesNotMatch(read('product/new.html'), /Default|id="boot-loader"/);
  assert.match(read('product/new.html'), /class="snera-product-preview"/);
  assert.match(read('product/old.html'), /http-equiv="refresh" content="0;url=\/product\/new"/);
  assert.match(read('product/old.html'), /rel="canonical" href="https:\/\/example\.org\/product\/new"/);
  assert.doesNotMatch(read('sitemap.xml'), /custom|product\/(?:old|gone)/);
  assert.equal(read('.htaccess').match(/R=301/g).length, 1);
  assert.match(read('.htaccess'), /\[G,L\]/);
  for (const [data, error] of [
    [{ images: ['https://other.example/p.jpg'] }, /Unexpected image origin/],
    [{ body: '<a href="/product/casesafe-bag">Bag</a>' }, /Unexpected old supplier/],
  ]) {
    const siteUrl = 'https://snera.in';
    const head = page.head.replace('https://example.org', siteUrl);
    write('manifest.json', JSON.stringify({ siteUrl, pages: [{ ...page, head, ...data }] }));
    const invalid = run();
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, error);
  }
});
