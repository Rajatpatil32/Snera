'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { spawnSync } = require('node:child_process');
const seo = require('../backend/services/seo');
const renderer = require('../backend/services/seoRender');
const { plan } = require('../backend/scripts/complete-product-seo');

// Public phone topics require an active department, independent of product visibility.
const phoneDepartment = { isActive: true, name: 'Phone Cases & Accessories', slug: 'phone-cases-accessories' };
const item = i => ({
  _id: String(i), slug: 'iphone-case-' + i, price: 549 + i, isActive: true,
  name: 'Silicone Grip Case for iPhone ' + i, category: 'Phone Cases & Accessories',
  description: 'A fitted case.\n\nCheck your model.', images: ['https://cdn.snera.in/images/photo-' + i + '.webp'],
  sizes: ['Red', 'Blue'], updatedAt: '2026-10-10T01:00:00Z',
});

// The department must have a distinct product set from its iPhone subset.
const otherCases = [21,22].map(i => ({ ...item(i), name: 'Samsung Galaxy S' + i + ' Case', slug: 'galaxy-case-' + i }));

test('refreshes old bulk-generated copy, retaining exact model names and independent edits', () => {
  const p = { ...item(16), name: 'Premium Silicone Case for iPhone 16 Pro Max' };
  const products = [{ ...p, _id: 'p', slug: 'a', name: 'Premium Silicone Case for iPhone 16 Plus' }, p];
  const { after } = plan(products).changes.find(c => c.slug === p.slug);
  const imported = { ...p, ...after };
  const before = JSON.stringify(imported);
  const result = seo.buildProductSeo(imported);
  assert.match(result.title, /iPhone 16 Pro Max/);
  assert.match(result.description, /₹565/);
  assert.equal(result.longDescription, seo.clean(p.description));
  assert.equal(result.og.title, result.title);
  assert.equal(result.manualMetadata, false);
  assert.equal(JSON.stringify(imported), before);
  const edited = { ...imported, seo: { ...after.seo, metaTitle: 'Custom title', ogDescription: 'Custom preview' } };
  const updated = seo.buildProductSeo(edited);
  assert.equal(updated.title, 'Custom title');
  assert.equal(updated.og.description, 'Custom preview');
  edited.seo.metaDescription = 'An editor wrote this.';
  assert.equal(seo.buildProductSeo(edited).description, edited.seo.metaDescription);
});

test('home and shop feature only public topics and all article headings have a single title', () => {
  const products = [11,12,13,14,15,16].map(item).concat(otherCases);
  products[0].seo = { noIndex: true };
  const privateCollection = { isActive: false, name: 'Private draft', slug: 'private' };
  const blog = { slug: 'guide', title: 'Guide', content: '<h1 class="title">Another heading</h1>' };
  const m = renderer.buildManifest(products, [phoneDepartment, privateCollection], [blog]);
  assert.equal(m.snapshotVersion, renderer.SNAPSHOT_VERSION);
  assert.equal(m.discovery.topics.length, 1);
  assert.doesNotMatch(JSON.stringify(m), /Private draft/);
  for (const url of ['/', '/shop']) assert.match(m.pages.find(p => p.path === url).body, /href="\/collection\/browse-iphone-cases"/);
  const listing = m.pages.find(p => p.path === '/collection/browse-iphone-cases');
  assert.doesNotMatch(listing.body, /iphone-case-11/);
  assert.equal(listing.lastmod, '2026-10-10T01:00:00.000Z');
  const detail = m.pages.find(p => p.path === '/product/iphone-case-12');
  assert.match(detail.head, /rel="preload" as="image".*photo-12.webp/);
  assert.match(detail.body, /<p>A fitted case.<\/p><p>Check your model.<\/p>/);
  const entities = [...detail.head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(x => JSON.parse(x[1]));
  assert.equal(entities.find(s => s['@type'] === 'WebPage').mainEntity['@id'], entities.find(s => s['@type'] === 'ProductGroup')['@id']);
  assert.equal(m.pages.find(p => p.path === '/blog/guide').body.match(/<h1\b/g).length, 1);
});

test('first release refreshes old snapshots, preserves redirects and fails closed on incomplete data', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'snera-release-seo-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['backend/services', 'frontend/scripts', 'frontend/build', 'frontend/src/utils', 'frontend/public', 'frontend/src/data']) {
    mkdirSync(path.join(root, dir), { recursive: true });
  }
  const write = (file, data) => writeFileSync(path.join(root, file), data);
  const read = file => readFileSync(path.join(root, 'frontend/build', file), 'utf8');
  copyFileSync(path.join(__dirname, '../frontend/scripts/prerender.js'), path.join(root, 'frontend/scripts/prerender.js'));
  copyFileSync(path.join(__dirname, '../frontend/src/utils/shopAnalytics.js'), path.join(root, 'frontend/src/utils/shopAnalytics.js'));
  write('backend/services/seoRender.js', 'module.exports = require(' + JSON.stringify(require.resolve('../backend/services/seoRender')) + ');');
  write('frontend/build/index.html', '<head></head><div id="root"><div id="boot-loader"></div></div>');
  copyFileSync(path.join(__dirname, '../frontend/public/custom-greetings.html'),path.join(root,'frontend/build/custom-greetings.html'));
  write('frontend/build/.htaccess', '# @@PRERENDER_RULES@@');
  write('frontend/src/data/seoPages.js', 'export const SEO_PAGES = [], SEO_GROUPS = [];');
  copyFileSync(path.join(__dirname, '../frontend/src/data/stl.json'), path.join(root, 'frontend/src/data/stl.json'));
  write('frontend/public/llms.txt', '# SNERA');
  const products = [11,12,13,14].map(item).concat(otherCases);
  const manifest = renderer.buildManifest(products, [], [{ slug: 'guide', title: 'Guide', content: 'Retain this' }]);
  delete manifest.snapshotVersion;
  delete manifest.discovery;
  manifest.pages = manifest.pages.filter(p => !p.path.startsWith('/collection/'));
  for (const page of manifest.pages) if (page.path.startsWith('/product/')) page.head = 'outdated';
  manifest.redirects = [{ from: '/product/old', to: '/product/iphone-case-11' }];
  manifest.gone = ['/product/removed'];
  write('manifest.json', JSON.stringify(manifest));
  write('products.json', JSON.stringify(products));
  write('mock.cjs', `
    global.fetch = async url => ({ok:true, json: async () => {
      if (url.endsWith('/seo/manifest')) return require('./manifest.json');
      if (url.endsWith('/collections')) return {collections: [${JSON.stringify(phoneDepartment)}]};
      if (!url.endsWith('/products?limit=100&page=1')) throw Error('Unexpected URL');
      return { products: require('./products.json'), total: ${products.length}, page: 1 };
    }});
  `);
  const run = () => spawnSync(process.execPath, ['--require', './mock.cjs', 'frontend/scripts/prerender.js'], {
    cwd: root, encoding: 'utf8', timeout: 15000,
    env: { ...process.env, PRERENDER_API_URL: 'https://example.org/api', PRERENDER_SKIP: 'false', PRERENDER_STRICT: 'true' },
  });
  for (let i = 0; i < 2; i++) {
    const out = run();
    assert.equal(out.status, 0, out.stderr);
    assert.equal(read('_shell.html').match(/id="snera-topics"/g).length, 1);
    assert.equal(read('_shell.html').match(/id="snera-related"/g).length, 1);
    const related = JSON.parse(read('_shell.html').match(/id="snera-related" type="application\/json">([^<]*)</)[1]);
    assert.deepEqual(related.find(c => c.slug === 'browse-iphone-cases').related, ['phone-cases-accessories']);
    assert.match(read('product/iphone-case-11.html'), /ProductGroup/);
    assert.match(read('product/iphone-case-11.html'),/href="\/custom-greetings"/);
    assert.equal(read('sitemap.xml').split('<loc>https://snera.in/custom-greetings</loc>').length,2);
    const greeting=read('custom-greetings.html');
    const sampleIds = Array.from(greeting.matchAll(/<option value="([a-z0-9-]+)" data-caption=/g), m=>m[1]);
    const sitemap = read('sitemap.xml');
    const extraClips = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].filter(m=>m[0].includes('/stl-files/') && m[0].includes('<video:video>'));
    const pocket = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].filter(m=>m[0].includes('<loc>https://snera.in/stl-files/pocket-5-cable-winder</loc>'));
    assert.equal(pocket.length, 1);
    assert.ok(pocket[0][0].includes('/demos/pocket5-snap/assembly.gif'));
    assert.doesNotMatch(pocket[0][0], /<video:video>/);
    assert.equal(sitemap.split('<video:video>').length-1,sampleIds.length + extraClips.length);
    const gallery = JSON.parse(greeting.match(/<script id="gallery-schema"[^>]*>(.*?)<\/script>/)[1]);
    assert.equal(gallery.mainEntity.numberOfItems,78);
    assert.deepEqual(gallery.mainEntity.itemListElement.map(item=>item.url),sampleIds.map(id=>'https://snera.in/invitation-samples/'+id));
    assert.ok(greeting.includes('property="og:image" content="https://snera.in/films/newyear.jpg"'));
    assert.ok(greeting.includes('id="copy-sample"'));
    const incoming = new Map(sampleIds.map(id => [id,0]));
    const customFilms = new Set(['newyear','christmas','party','business','memories']);
    const headings = new Set(), titles = new Set(), descriptions = new Set();
    for (const id of sampleIds) {
      const route = '/invitation-samples/' + id;
      const film = read(route.slice(1)+'.html');
      assert.ok(greeting.includes('href="'+route+'"'));
      assert.ok(sitemap.includes('<loc>https://snera.in'+route+'</loc>'));
      assert.ok(sitemap.includes('/films/'+id+'.mp4</video:content_loc>'));
      assert.ok(film.includes('href="/contact?greeting=film-'+id+'#design-request"'));
      assert.ok(film.includes('rel="canonical" href="https://snera.in'+route+'"'));
      assert.ok(film.includes('"duration":"PT25S"'));
      const heading = film.match(/<h1>([^<]+)<\/h1>/)[1];
      const title = film.match(/<title>([^<]+)<\/title>/)[1].replace(/&amp;/g,'&');
      const video = JSON.parse(film.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
      assert.equal(video['@type'], 'VideoObject');
      assert.equal(video.isPartOf['@id'],gallery['@id']);
      assert.match(film,/id="sample-wording">[^<]+\?<\/h2><p id="words">/);
      const snippet = film.match(/name="description" content="([^"]+)"/)[1];
      assert.ok(snippet.replace(/&[a-z]+;/g,'x').length<=160, id);
      assert.ok(snippet.includes('quote'), id);
      assert.equal(snippet.includes('HD MP4 from ₹199'),!customFilms.has(id));
      assert.ok(film.includes('property="og:description" content="'+snippet+'"'));
      assert.ok(film.includes('name="twitter:description" content="'+snippet+'"'));
      assert.ok(film.includes('name="twitter:image" content="'+video.thumbnailUrl+'"'));
      assert.ok(film.includes('property="og:image:alt" content="'));
      assert.equal(video.url, 'https://snera.in'+route);
      assert.ok(video.transcript && video.description.includes('quote'), id);
      assert.ok(title.length <= 60 && video.description.length <= 160, id);
      assert.ok(!headings.has(heading) && !titles.has(title) && !descriptions.has(video.description), id+' has distinct sample copy');
      headings.add(heading);
      titles.add(title);
      descriptions.add(video.description);
      assert.match(film, /href="https:\/\/wa\.me\/919407104122\?text=/);
      const peers = [...film.matchAll(/href="\/invitation-samples\/([a-z0-9-]+)"/g)].map(m => m[1]);
      assert.equal(new Set(peers).size, peers.length, id + ' related links are unique');
      assert.ok(!peers.includes(id), id + ' does not link to itself');
      for (const peer of peers) {
        assert.ok(incoming.has(peer), peer + ' is in the watch-page catalogue');
        incoming.set(peer, incoming.get(peer) + 1);
      }
      const studio = film.match(/href="\/invitations\/create-([a-z0-9-]+)\.html"/);
      if (customFilms.has(id)) {
        assert.equal(studio, null);
        assert.match(film, /Get a free custom quote/);
        assert.match(film, /href="\/invitations\/invitation-templates\.html">browse other editable invitations</);
        assert.doesNotMatch(film, /₹|class="studio-action"/, id + ' is a custom quote only');
        assert.match(film, /Custom films are priced separately/);
      } else {
        assert.equal(studio?.[1], id, 'Matching editor for '+id);
        assert.match(title, /\bsample\b/i, id + ' distinguishes the watch page from the editor in search');
        assert.match(heading, /\bsample\b/i, id + ' identifies the film as a sample');
        const firstAction = film.match(/<article>[\s\S]*?<a (.*?)<\/a>/)?.[1];
        assert.ok(firstAction?.includes('href="/invitations/create-'+id+'.html"'), id + ' offers the matching studio design first');
        assert.match(firstAction, /Personalise &amp; preview free.*Different design · HD MP4 from ₹199/);
        assert.match(film, /Sign in to pay for your HD MP4/);
        assert.doesNotMatch(JSON.stringify(video), /₹|offers/i, 'Bespoke samples have no fixed price');
        assert.ok(greeting.includes('href="/invitations/create-'+id+'.html"'), id + ' has a direct studio link from the gallery');
      }
      if (id === 'sakharpuda') assert.match(film, /What details should I send[\s\S]*Marathi or English wording/);
      if (id === 'announcement') assert.match(film, /No venue or RSVP is needed/);
    }
    assert.ok([...incoming].every(([id,n]) => n >= 2), 'Every watch page has at least two related inbound links');
    assert.match(greeting,/rel="canonical" href="https:\/\/snera.in\/custom-greetings"/);
    assert.equal(JSON.parse(greeting.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@type'],'Service');
    // The separate self-serve service has a published starting price; quote-based films do not.
    const separateStudio = '<a href="/invitations/invitation-templates.html">Studio templates from ₹199</a>';
    assert.ok(greeting.includes(separateStudio));
    assert.doesNotMatch(greeting.replace(separateStudio,''),/₹|razorpay/i);
    assert.match(read('llms.txt'), /collection\/browse-iphone-cases/);
    assert.match(read('llms.txt'), /product\/iphone-case-11\)/);
    assert.match(read('sitemap.xml'), /collection\/browse-iphone-cases/);
    assert.match(read('blog/guide.html'), /Retain this/);
    assert.match(read('.htaccess'), /R=301/);
    assert.match(read('.htaccess'), /\[G,L\]/);
  }
  write('products.json', JSON.stringify(products.slice(1)));
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /incomplete/);
});

test('contact details are available in HTML before the storefront loads', () => {
  const { body } = renderer.buildManifest([], []).pages.find(page => page.path === '/contact');
  assert.ok(body.includes('href="https://wa.me/919407104122">+91 94071 04122</a>'));
  assert.ok(body.includes('href="mailto:contact@snera.in">contact@snera.in</a>'));
});

test('product answers use only orderable device variants and their effective prices', () => {
  const {buildProductSeo} = require('../backend/services/seo');
  const product = {slug:'clear-case',name:'Clear Phone Case',category:'Phone Cases & Accessories',price:500,
    sizes:['Blue / iPhone 15','Black / iPhone 15','iPhone 16 Pro','iPhone 17'],
    sizePricing:[{size:'Black / iPhone 15',extraPrice:50}],soldSizes:['iPhone 17']};
  const meta = buildProductSeo(product);
  const answer = meta.faq.find(x=>x.q.includes('phone models')).a;
  assert.match(answer,/iPhone 15 \(₹500–₹550\)/);
  assert.match(answer,/iPhone 16 Pro/);
  assert.doesNotMatch(answer,/iPhone 17/);
  assert.equal(buildProductSeo({...product,soldSizes:product.sizes}).faq.some(x=>x.q.includes('phone models')),false);
});
test('related links distinguish vehicle models from design numbers',()=>{
  const {relatedProducts} = require('../backend/services/seoRender');
  const rows=['BMW M4 3D Car Frame Design 1','BMW M3 3D Car Frame Design 1','BMW M4 3D Car Frame Design 2']
    .map((name,i)=>({slug:'frame-'+i,category:'3D Car Frames',name}));
  assert.equal(relatedProducts(rows)(rows[0])[0].slug,'frame-2');
});

test('products link only to published matching topics',()=>{
  const catalogue = Array.from({length:6},(_,i)=>item(12+i));
  const page = rows=>renderer.buildManifest(rows,[]).pages.find(p=>p.path==='/product/iphone-case-12');
  assert.match(page(catalogue).body,/href="\/collection\/browse-iphone-cases"/);
  assert.doesNotMatch(page(catalogue.slice(0,2)).body,/href="\/collection\/browse-/);
});

test('Each studio design and seasonal film has a local video, poster, wording and contact choice', () => {
  const root = path.join(__dirname, '../frontend/public');
  const page = readFileSync(path.join(root, 'custom-greetings.html'), 'utf8');
  const contact = readFileSync(path.join(root, '../src/pages/ContactPage.jsx'), 'utf8');
  const catalog = require('../invitations/server/catalog.json');
  const ids = [...page.matchAll(/<option value="([a-z0-9-]+)" data-caption="[^"]+">/g)].map(m=>m[1]);
  assert.deepEqual(ids.slice().sort(), ['christmas','newyear','party','business','memories',
    ...catalog.filter(t=>t.active).map(t=>t.id)].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.match(page, /<video [^>]*controls playsinline muted preload="metadata"/);
  assert.doesNotMatch(page, /<video [^>]*autoplay/);
  for(const id of ids) {
    const file = suffix => readFileSync(path.join(root, 'films', id + suffix));
    assert.equal(file('.mp4').toString('ascii', 4, 8), 'ftyp', id);
    assert.equal(file('.jpg').readUInt16BE(0), 0xffd8, id);
    assert.ok(contact.includes('"film-'+id+'":'), id);
  }
});
