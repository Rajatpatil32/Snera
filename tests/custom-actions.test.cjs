'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { buildHubPage, buildLandingPage } = require('../backend/services/seoRender');
const { customActions } = require('../frontend/src/data/customActions');

test('the custom hub and every linked guide offer a design enquiry and shopping links', async () => {
  const source = readFileSync(require.resolve('../frontend/src/data/seoPages.js'), 'base64');
  const { SEO_PAGES: pages, SEO_GROUPS: groups } = await import('data:text/javascript;base64,' + source);
  const hub = buildHubPage(pages, groups);
  const slugs = new Set(pages.map(p => p.slug));
  assert.ok(slugs.size >= 58);
  assert.equal(slugs.size, pages.length);
  const component = readFileSync(require.resolve('../frontend/src/pages/SeoLandingPage.jsx'), 'utf8');
  assert.doesNotMatch(component, /#concept|We print on 220 GSM cotton and dispatch/);
  for (const page of [null, ...pages]) {
    const { body, head, path } = page ? buildLandingPage(page, pages) : hub;
    const { message, links, serviceType } = customActions(page);
    assert.doesNotMatch(body, /#concept|We print on 220 GSM cotton and dispatch/, path);
    const chat = body.match(/href="https:\/\/wa\.me\/919009651839\?text=([^"]+)"/);
    assert.ok(chat, path);
    assert.equal(decodeURIComponent(chat[1]), message, path);
    assert.ok(links.length, path);
    for (const [url, label] of links) {
      assert.match(url, /^\/(?:collection\/[\w-]+(?:\?section=keychains)?|size-guide)$/, path);
      assert.ok(body.includes('href="' + url + '">' + label + '</a>'), path);
    }
    if (!page) continue;
    assert.ok(hub.body.includes('href="' + path + '"'), path);
    assert.ok(message.includes(page.h1), path);
    assert.ok(head.includes('"serviceType":' + JSON.stringify(serviceType)), path);
    for (const related of page.related) assert.ok(slugs.has(related), path + ' → ' + related);
    if (/^custom-(phone-case|mug|keychain|tote-bag)-printing$/.test(page.slug)) {
      assert.doesNotMatch(serviceType, /shirt/i, path);
      assert.doesNotMatch(body.match(/<h2>How it works<\/h2><ol>(.*?)<\/ol>/)[1], /GSM|cotton/i, path);
    }
  }
});
