'use strict';

// Only operator-supplied public product URLs. No URL from the browser, an
// agent, a redirect, page links or a previous observation becomes a request.
const { Resolver } = require('node:dns').promises;
const https = require('node:https');
const { BlockList, isIPv4 } = require('node:net');
const { setTimeout: pause } = require('node:timers/promises');

const BOT = 'SneraGrowthBot';
const MAX_PAGE = 1024 * 1024;
const MAX_ROBOTS = 512 * 1024;
const denied = new BlockList();
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '168.63.129.16/32', '169.254.0.0/16',
  '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.31.196.0/24',
  '192.52.193.0/24', '192.88.99.0/24', '192.168.0.0/16', '192.175.48.0/24',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
]) {
  const [base, bits] = cidr.split('/');
  denied.addSubnet(base, Number(bits));
}

function destinations() {
  const raw = process.env.GROWTH_COMPETITOR_URLS;
  if (!raw) return [];
  try {
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length > 5) return null;
    const hosts = new Set();
    const urls = [];
    for (const value of entries) {
      if (typeof value !== 'string' || value.length > 500) return null;
      const url = new URL(value);
      const host = url.hostname;
      if (value !== 'https://' + host + url.pathname || url.protocol !== 'https:' ||
          !/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(host) ||
          /(?:^|\.)(?:snera\.in|localhost|internal|local|home|invalid|onion|arpa|test)$/.test(host) ||
          !/^\/[a-z0-9_~-][a-z0-9_~./-]*$/i.test(url.pathname) || hosts.has(host)) return null;
      urls.push(url);
      hosts.add(host);
    }
    return urls;
  } catch { return null; }
}

// Resolve only A records, check every answer and pin one public IP to both
// requests. Keep the original hostname for TLS identity checks and HTTP Host.
async function resolveHost(host) {
  const resolver = new Resolver({ timeout: 1800, tries: 1 });
  const timer = setTimeout(() => resolver.cancel(), 3000);
  try { return await resolver.resolve4(host + '.'); }
  finally { clearTimeout(timer); }
}

function read(url, address, robots) {
  const max = robots ? MAX_ROBOTS : MAX_PAGE;
  return new Promise((resolve, reject) => {
    const request = https.get({
      hostname: address, family: 4, port: 443, servername: url.hostname, rejectUnauthorized: true,
      agent: false, path: robots ? '/robots.txt' : url.pathname, maxHeaderSize: 16384,
      headers: { Host: url.hostname, 'User-Agent': BOT + '/1.0 (+https://snera.in/contact)',
        'Accept-Encoding': 'identity', Accept: robots ? 'text/plain' : 'text/html' },
    }, response => {
      const type = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const encoding = response.headers['content-encoding'] || 'identity';
      const missing = robots && [404, 410].includes(response.statusCode);
      if (missing || response.statusCode !== 200 || encoding !== 'identity' ||
          type !== (robots ? 'text/plain' : 'text/html') || Number(response.headers['content-length']) > max) {
        response.destroy();
        if (missing) resolve('');
        else reject(new Error('Source unavailable'));
        return;
      }
      const chunks = [];
      let bytes = 0;
      response.on('error', reject);
      response.on('aborted', () => reject(new Error('Read interrupted')));
      response.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > max) response.destroy(new Error('Source too large'));
        else chunks.push(chunk);
      });
      response.on('end', () => {
        if (response.complete && bytes <= max) resolve(Buffer.concat(chunks).toString('utf8'));
        else reject(new Error('Incomplete response'));
      });
    });
    const timer = setTimeout(() => request.destroy(new Error('Read timed out')), 5500);
    request.on('error', reject);
    request.on('close', () => clearTimeout(timer));
  });
}

// Conservative: enforce every matching prohibition including wildcard groups.
// Do not rely on Allow exceptions to bypass an applicable prohibition.
function disallowed(pattern, path) {
  const exact = pattern.endsWith('$');
  const parts = (exact ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(parts[0])) return false;
  if (parts.length === 1) return !exact || path === parts[0];
  let offset = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    if (exact && i === parts.length - 1) return path.slice(offset).endsWith(part);
    const index = path.indexOf(part, offset);
    if (index < 0) return false;
    offset = index + part.length;
  }
  return true;
}

function robotsDelay(text, path) {
  let applicable = false, inRules = false, delay = 1000;
  if (text.includes('\uFFFD') || text.includes('\0') || text.trimStart().startsWith('<')) return null;
  for (const line of text.split(/[\r\n]+/)) {
    const clean = line.split('#', 1)[0].trim();
    if (!clean) continue;
    if (!clean.includes(':')) return null;
    const key = clean.slice(0, clean.indexOf(':')).trim().toLowerCase();
    const value = clean.slice(clean.indexOf(':') + 1).trim();
    if (key === 'user-agent') {
      if (inRules) applicable = false;
      inRules = false;
      if (value === '*' || (value && BOT.toLowerCase().includes(value.toLowerCase()))) applicable = true;
      continue;
    }
    inRules = true;
    if (!applicable) continue;
    if (key === 'disallow' && value &&
        (value.length > 2048 || disallowed(decodeURIComponent(value), path))) return null;
    if (key === 'crawl-delay') {
      if (!/^\d+(\.\d+)?$/.test(value) || Number(value) > 3) return null;
      delay = Math.max(delay, Math.ceil(Number(value) * 1000));
    }
    if (key === 'request-rate' || key === 'visit-time') return null;
  }
  return delay;
}

const list = value => Array.isArray(value) ? value : [value];
const typed = (obj, kind) => list(obj?.['@type']).some(t => t === kind || t === 'https://schema.org/' + kind);

function productFromHtml(html, url) {
  // Bounded scan of inert data only. Do not execute scripts, load embedded
  // resources, follow @id references or forward raw page content to a model.
  const products = [];
  const open = /<!--|<script\b([^>]{0,2048})>/ig;
  const close = /<\/script\s*>/ig;
  let match, scripts = 0;
  while ((match = open.exec(html)) && scripts++ < 256) {
    if (match[0] === '<!--') {
      const end = html.indexOf('-->', open.lastIndex);
      if (end < 0) break;
      open.lastIndex = end + 3;
      continue;
    }
    const start = open.lastIndex;
    close.lastIndex = start;
    const end = close.exec(html);
    if (!end) break;
    open.lastIndex = close.lastIndex;
    if (!/\stype\s*=\s*["']application\/ld\+json["']/i.test(match[1]) || end.index - start > 262144) continue;
    let json;
    try { json = JSON.parse(html.slice(start, end.index)); } catch { continue; }
    for (const root of list(json)) {
      for (const product of [root, ...list(root?.['@graph'])]) {
        if (typed(product, 'Product')) products.push(product);
      }
    }
  }
  const candidates = products.filter(p => {
    if (!p.url) return products.length === 1;
    if (typeof p.url !== 'string') return false;
    try { return new URL(p.url, url).href === url.href; } catch { return false; }
  });
  if (candidates.length !== 1) return null;
  const product = candidates[0];
  if (typeof product.name !== 'string' || /[<>@\u0000-\u001F]/.test(product.name)) return null;
  const title = product.name.trim().replace(/\s+/g, ' ').slice(0, 150);
  const offers = list(product.offers);
  if (!title || offers.length !== 1) return null;
  const offer = offers[0];
  const from = typed(offer, 'AggregateOffer');
  if (!from && !typed(offer, 'Offer')) return null;
  // Do not report a stale sale price as a current offer.
  if (offer.priceValidUntil != null) {
    if (typeof offer.priceValidUntil !== 'string') return null;
    const expiry = /^\d{4}-\d\d-\d\d$/.test(offer.priceValidUntil)
      ? offer.priceValidUntil + 'T23:59:59.999Z' : offer.priceValidUntil;
    if (!(Date.parse(expiry) >= Date.now())) return null;
  }
  const value = from ? offer.lowPrice : offer.price;
  const currency = offer.priceCurrency;
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,9}(?:\.\d{1,4})?$/.test(String(value)) ||
      Number(value) <= 0 || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) return null;
  const availability = typeof offer.availability === 'string' ? offer.availability.split('/').pop() : null;
  return { title, price: Number(value), currency, offerType: from ? 'from' : 'exact',
    availability: ['InStock', 'OutOfStock', 'PreOrder', 'BackOrder', 'LimitedAvailability', 'SoldOut'].includes(availability) ? availability : null };
}

async function observe(url, previous) {
  const addresses = await resolveHost(url.hostname);
  if (!addresses.length || addresses.some(ip => !isIPv4(ip) || denied.check(ip))) return null;
  const delay = robotsDelay(await read(url, addresses[0], true), url.pathname);
  if (delay == null) return null;
  await pause(delay);
  const offer = productFromHtml(await read(url, addresses[0], false), url);
  if (!offer) return null;
  const row = { ...offer, url: url.href, observedAt: new Date().toISOString(), source: 'Product JSON-LD' };
  const prior = previous.find(p => p.url === row.url && p.title === row.title && p.currency === row.currency &&
    p.offerType === row.offerType && Number.isFinite(p.price) && p.price > 0 && typeof p.observedAt === 'string' && Date.parse(p.observedAt) < Date.now());
  if (prior) Object.assign(row, { previousPrice: prior.price, previousObservedAt: prior.observedAt,
    priceChange: Math.round((row.price - prior.price) * 10000) / 10000 });
  return row;
}

async function competitors(previous = []) {
  const urls = destinations();
  if (!urls) return { status: 'error', reason: 'Invalid source configuration', rows: [] };
  if (!urls.length) return { status: 'disconnected', rows: [] };
  const rows = (await Promise.all(urls.map(url => observe(url, previous).catch(() => null)))).filter(Boolean);
  const unavailable = urls.length - rows.length;
  return { status: !rows.length ? 'error' : unavailable ? 'partial' : 'ok', rows, unavailable };
}

module.exports = { destinations, competitors };
