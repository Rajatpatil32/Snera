const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const catalogue = require('../frontend/public/snera-digital.js');
const source = readFileSync(require.resolve('../frontend/public/snera-digital.js'), 'utf8');

const slugs = ['stl-kit', 'invitations', 'wedding-websites', 'custom-stl', 'greetings'];
const marketNames = {US: 'USD', CA: 'CAD', WORLD: 'price and currency'};
const route = slug => '/digital/' + slug;
const privateExample = '?access=private-example#private-reference';

// Exercise the production browser branch without a DOM dependency.
function markup(market, slug, url = route) {
  const element = { addEventListener() {}, offsetLeft: 0, clientWidth: 100 };
  const document = {
    createElement: () => ({ querySelector: () => element, querySelectorAll: () => [] }),
    body: { classList: {add() {}}, appendChild(node) { this.root = node; } },
  };
  const window = {};
  runInNewContext(source, {window, document, URL});
  window.SneraDigital.render({market, slug, url, homeUrl: '/digital/'});
  return document.body.root.innerHTML;
}

test('international catalogue limits listings and search data to digital products', () => {
  assert.deepEqual(catalogue.items.map(i => i.slug), slugs);
  assert.doesNotMatch(JSON.stringify(catalogue.items), /phone case|power bank|₹|INR|add to cart/i);
  for (const market of Object.keys(marketNames)) for (const slug of slugs) {
    const html = markup(market, slug);
    assert.doesNotMatch(html, /phone case|power bank|₹|INR|add to cart|razorpay/i);
    assert.ok(html.includes('data-market="' + market + '" aria-pressed="true"'));
    assert.ok(html.includes('data-market="IN" aria-pressed="false"'));
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
    for (const product of slugs) assert.ok(html.includes('href="' + route(product) + '"'));
    for (const link of ['/track-order', '/invitations/#orders', 'mailto:contact@snera.in']) {
      assert.ok(html.includes('href="' + link + '"'));
    }
    const links = [...html.matchAll(/class="snd-quote" href="([^"]+)"/g)];
    assert.equal(links.length, 2);
    assert.equal(links[0][1], links[1][1]);
    assert.equal(html.includes('5/5'), slug === 'stl-kit');
  }
});

test('every quote includes its digital product, variant and public link, excluding private context', () => {
  for (const [market, label] of Object.entries(marketNames)) for (const item of catalogue.items) {
    for (const [optionIndex, option] of (item.options || ['']).entries()) {
      for (const [view, photo] of item.photos.entries()) {
        const href = catalogue.whatsapp(item, catalogue.markets[market], optionIndex, view, route(item.slug) + privateExample);
        const url = new URL(href);
        const draft = url.searchParams.get('text');
        assert.equal(url.origin + url.pathname, 'https://wa.me/919407104122');
        assert.ok(draft.includes(item.title) && draft.includes(option));
        if (item.useStyle) assert.ok(draft.includes(photo[1]));
        assert.ok(draft.includes(label));
        assert.ok(draft.includes('https://snera.in' + route(item.slug)));
        assert.doesNotMatch(draft, /private-|₹|INR|access=/i);
      }
    }
  }
});

test('invalid product navigation destinations are rejected', () => {
  for (const url of ['https://example.org/', 'javascript:void(0)', 'https://snera.in//example.org']) {
    assert.throws(() => markup('US', 'stl-kit', () => url), /Invalid catalogue link/);
  }
});

test('mobile quote shortcut hides at the inline action and releases listeners when switching markets', () => {
  let bottom = 940;
  const events = new EventTarget();
  const window = Object.assign(events, {innerWidth: 390, innerHeight: 844});
  const element = Object.assign(new EventTarget(), {offsetLeft: 0, clientWidth: 100});
  const quote = Object.assign(new EventTarget(), {getBoundingClientRect: () => ({bottom})});
  const document = {
    createElement() {
      return {
        dock: {hidden: true},
        querySelector(selector) {
          if (selector === '.snd-dock') return this.dock;
          if (selector === '.snd-offer .snd-quote') return quote;
          return element;
        },
        querySelectorAll: () => []
      };
    },
    body: {classList: {add() {}}, appendChild(node) { this.root = node; }},
  };
  runInNewContext(source, {window, document, URL});
  const show = market => window.SneraDigital.render({market, slug: 'stl-kit', url: route});
  show('CA');
  const first = document.body.root.dock;
  assert.equal(first.hidden, false);
  bottom = 420;
  window.dispatchEvent(new Event('scroll'));
  assert.equal(first.hidden, true);
  show('US');
  bottom = 940;
  window.dispatchEvent(new Event('scroll'));
  assert.equal(first.hidden, true);
  assert.equal(document.body.root.dock.hidden, false);
  window.innerWidth = 1240;
  window.dispatchEvent(new Event('resize'));
  assert.equal(document.body.root.dock.hidden, true);
});
