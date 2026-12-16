'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const https = require('node:https');
const { Resolver } = require('node:dns').promises;
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const { google } = deps('googleapis');
const { readiness, collect } = deps('./services/growth/connectors');
const { destinations, competitors } = deps('./services/growth/competitors');

const vars = ['GROWTH_GOOGLE_CREDENTIALS','GROWTH_GSC_SITE','GROWTH_GA4_PROPERTY_ID',
  'GROWTH_COMPETITOR_URLS','CREDENTIALS_DIRECTORY'];
test.beforeEach(t => {
  for (const key of vars) {
    const previous = process.env[key];
    delete process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
});

function credentials(t) {
  const path = '/virtual/growth.json';
  process.env.GROWTH_GOOGLE_CREDENTIALS = path;
  const stat = fs.statSync, read = fs.readFileSync;
  t.mock.method(fs, 'statSync', (f, ...args) => f === path ? { isFile: () => true, size: 246 } : stat(f, ...args));
  t.mock.method(fs, 'readFileSync', (f, ...args) => f === path ? JSON.stringify({
    type: 'service_account', client_email: 'reader@growth.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\nmock-value', token_uri: 'https://never-used.invalid',
  }) : read(f, ...args));
}

test('missing sources stay disconnected and invalid settings do not cause ambient OAuth or network access', async t => {
  const request = t.mock.method(https, 'get', () => { throw Error('No network'); });
  const googleRequest = t.mock.method(google, 'searchconsole', () => { throw Error('No Google access'); });
  assert.deepEqual(readiness(), { gsc: false, ga4: false, competitors: false });
  for (const result of Object.values(await collect())) {
    assert.equal(result.status, 'disconnected');
    assert.deepEqual(result.rows, []);
  }
  process.env.GROWTH_GSC_SITE = 'https://example.org/';
  process.env.GROWTH_GA4_PROPERTY_ID = 'not-an-id';
  process.env.GROWTH_COMPETITOR_URLS = '{}';
  credentials(t);
  for (const result of Object.values(await collect())) assert.equal(result.status, 'error');
  assert.equal(request.mock.callCount(), 0);
  assert.equal(googleRequest.mock.callCount(), 0);
});

test('Google reports use independent read scopes, bounded 28-day snapshots, and no private pages or contact searches', async t => {
  credentials(t);
  process.env.GROWTH_GSC_SITE = 'sc-domain:snera.in';
  process.env.GROWTH_GA4_PROPERTY_ID = '123456';
  const row = { clicks: 3, impressions: 30, position: 6.1, ctr: 0.1 };
  const page = 'https://snera.in/product/green-shirt';
  const query = t.mock.fn(async () => ({ data: { rows: [
    { ...row, keys: ['green shirt', page + '?email=private'] },
    { ...row, keys: ['contact@example.com', page] },
    { ...row, keys: ['123 456 7890', page] },
    { ...row, keys: ['private request', 'https://snera.in/admin/mail'] },
    { ...row, keys: ['private request', 'https://other.example/product/test'] },
  ] } }));
  const runReport = t.mock.fn(async () => ({ data: {
    metadata: { timeZone: 'Asia/Kolkata' },
    rows: [{ dimensionValues: [{ value: 'Organic Search' }], metricValues: [{ value: '124' }] }],
  } }));
  const search = t.mock.method(google, 'searchconsole', () => ({ searchanalytics: { query } }));
  const ga = t.mock.method(google, 'analyticsdata', () => ({ properties: { runReport } }));
  assert.deepEqual(readiness(), { gsc: true, ga4: true, competitors: false });
  const [sources] = await Promise.all([collect(), collect()]);
  const { gsc, ga4 } = sources;
  assert.deepEqual(gsc.rows, [{ ...row, query: 'green shirt', page }]);
  assert.deepEqual(ga4.rows, [{ channel: 'Organic Search', sessions: 124 }]);
  assert.equal(query.mock.callCount(), 1);
  assert.equal(runReport.mock.callCount(), 1);
  assert.deepEqual(search.mock.calls[0].arguments[0].auth.scopes, ['https://www.googleapis.com/auth/webmasters.readonly']);
  assert.deepEqual(ga.mock.calls[0].arguments[0].auth.scopes, ['https://www.googleapis.com/auth/analytics.readonly']);
  const param = query.mock.calls[0].arguments[0];
  assert.equal(param.siteUrl, process.env.GROWTH_GSC_SITE);
  assert.deepEqual(param.requestBody.dimensions, ['query','page']);
  assert.equal(param.requestBody.dataState, 'final');
  for (const report of [gsc, ga4]) {
    assert.equal(report.status, 'ok');
    assert.equal(Date.parse(report.endDate) - Date.parse(report.startDate), 27 * 86400000);
    assert.ok(Number.isFinite(Date.parse(report.observedAt)));
  }
  const gaParam = runReport.mock.calls[0].arguments[0];
  assert.equal(gaParam.property, 'properties/123456');
  assert.deepEqual(gaParam.requestBody.dateRanges, [{ startDate: '28daysAgo', endDate: 'yesterday' }]);
  assert.deepEqual(gaParam.requestBody.dimensions, [{ name: 'sessionDefaultChannelGroup' }]);
  assert.deepEqual(gaParam.requestBody.metrics, [{ name: 'sessions' }]);
  assert.doesNotMatch(JSON.stringify(sources), /private|growth\.iam|mock-value|123456|example\.com/);
});

test('a denied source stays separate from a connected empty report', async t => {
  credentials(t);
  process.env.GROWTH_GSC_SITE = 'https://snera.in/';
  process.env.GROWTH_GA4_PROPERTY_ID = '987654';
  t.mock.method(google, 'searchconsole', () => ({ searchanalytics: { query: async () => { throw Error('private API details'); } } }));
  t.mock.method(google, 'analyticsdata', () => ({ properties: { runReport: async () => ({ data: {} }) } }));
  const sources = await collect();
  assert.equal(sources.gsc.status, 'error');
  assert.deepEqual(sources.gsc.rows, []);
  assert.equal(sources.ga4.status, 'ok');
  assert.deepEqual(sources.ga4.rows, []);
  assert.doesNotMatch(JSON.stringify(sources), /private/);
});

test('only explicit operator product URLs are eligible, with one observation per host', () => {
  for (const url of ['http://store.example/products/a', 'https://127.0.0.1/product', 'https://[::1]/product',
    'https://store.local/path', 'https://admin:pw@store.example/foo', 'https://store.example/path?test',
    'https://store.example:8080/path', 'https://store.example/path#token', 'https://store.example/%2e%2e/foo',
    'https://snera.in/product/abc']) {
    process.env.GROWTH_COMPETITOR_URLS = JSON.stringify([url]);
    assert.equal(destinations(), null);
  }
  process.env.GROWTH_COMPETITOR_URLS = JSON.stringify(['https://shop.example/a','https://shop.example/b']);
  assert.equal(destinations(), null);
});

function network(t, addresses, mock) {
  const dns = t.mock.method(Resolver.prototype, 'resolve4', async () => addresses);
  const get = t.mock.method(https, 'get', (options, callback) => {
    const req = new EventEmitter();
    req.destroy = error => req.emit('error', error);
    queueMicrotask(() => {
      const [statusCode, body, mime] = mock(options);
      const response = Readable.from([Buffer.from(body)]);
      response.complete = true;
      response.headers = { 'content-type': mime || (options.path === '/robots.txt' ? 'text/plain' : 'text/html') };
      response.statusCode = statusCode;
      response.on('close', () => req.emit('close'));
      callback(response);
    });
    return req;
  });
  return { dns, get };
}

test('mixed private and public DNS responses prevent even the robots request', async t => {
  const addresses = ['93.184.216.34', ''];
  const { get } = network(t, addresses, () => [403,'']);
  process.env.GROWTH_COMPETITOR_URLS = '["https://public-shop.example/product/day"]';
  for (const privateIP of ['192.168.0.1','127.0.0.1','168.63.129.16','169.254.169.254','10.0.0.1','172.17.1.2','::1','100.64.0.2']) {
    addresses[1] = privateIP;
    assert.equal((await competitors()).status, 'error');
  }
  assert.equal(get.mock.callCount(), 0);
});

test('robots prohibitions, oversized responses, redirects and long crawl delays prevent a product request', async t => {
  process.env.GROWTH_COMPETITOR_URLS = '["https://public-shop.example/product/day"]';
  let robots;
  const { get } = network(t, ['93.184.216.34'], () => robots);
  for (const response of [[200,'User-agent: *\nDisallow: /product/'], [200, 'User-agent: SneraGrowthBot\nDisallow: /*day$'],
    [200,'User-agent: *\nCrawl-delay: 10'], [302,''], [403,''], [200,'x'.repeat(524289)], [200, '<html>', 'text/html']]) {
    robots = response;
    assert.equal((await competitors()).status, 'error');
  }
  assert.equal(get.mock.callCount(), 7);
  assert.ok(get.mock.calls.every(call => call.arguments[0].path === '/robots.txt'));
});

test('public HTTPS pinning, dated Product JSON-LD and price deltas ignore redirects and ambiguous offers', async t => {
  const previous = { title: 'Item', url: 'https://one.example/products/item', currency: 'INR', price: 349,
    observedAt: '2026-01-01T02:00:00.000Z', offerType: 'exact' };
  process.env.GROWTH_COMPETITOR_URLS = JSON.stringify([previous.url, 'https://two.example/sale', 'https://three.example/ambiguous', 'https://four.example/expired']);
  const card = '<script type="application/ld+json">' + JSON.stringify({
    '@graph': [{ '@type': 'Product', name: 'Item', offers: { '@type': 'Offer', priceCurrency: 'INR', price: '299.50',
      availability: 'https://schema.org/InStock' } }],
  }) + '</script>';
  const { dns, get } = network(t, ['93.184.216.34'], ({ path }) => {
    if (path === '/robots.txt') return [200, 'User-agent: *\nDisallow: /account/'];
    if (path === '/sale') return [302, card];
    if (path === '/ambiguous') return [200, card + card];
    if (path === '/expired') return [200, card.replace('"price":', '"priceValidUntil":"2000-01-01","price":')];
    return [200, '<!--' + card + '-->' + card];
  });
  const { competitors: report } = await collect({ competitors: { rows: [previous] } });
  assert.equal(dns.mock.callCount(), 4);
  assert.equal(get.mock.callCount(), 8);
  for (const call of get.mock.calls) {
    const opts = call.arguments[0];
    assert.equal(opts.hostname, '93.184.216.34');
    assert.equal(opts.servername, opts.headers.Host);
    assert.equal(opts.rejectUnauthorized, true);
    assert.equal(opts.agent, false);
    assert.equal(opts.headers.Authorization, undefined);
  }
  assert.equal(report.status, 'partial');
  assert.equal(report.unavailable, 3);
  assert.equal(report.rows.length, 1);
  const row = report.rows[0];
  assert.equal(row.url, previous.url);
  assert.equal(row.price, 299.5);
  assert.equal(row.priceChange, -49.5);
  assert.equal(row.availability, 'InStock');
  assert.ok(Number.isFinite(Date.parse(row.observedAt)));
});
