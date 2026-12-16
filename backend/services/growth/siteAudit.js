'use strict';

const seo = require('../seo');
const { esc } = require('../seoRender');

const HOST = 'https://snera.in';
const SITEMAP = '/sitemap.xml';
const SLUG = /^[a-z0-9][a-z0-9_-]{0,199}$/i;
const LIMIT = 30;

// Only this storefront's sitemap and locally constructed product routes are read.
// Never follow sitemap URLs or redirects. Visitors, analytics and blog views
// are unaffected because the worker only reads static markup without running JS.
async function read(path, max) {
  const response = await fetch(HOST + path, {
    redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'SNERA-SEO-Audit/1.0', 'Cache-Control': 'no-cache' },
  });
  if (response.status !== 200 || response.redirected || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel();
    throw Error('Rejected response');
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > max) throw Error('Response too large');
    chunks.push(chunk);
  }
  return {text: Buffer.concat(chunks).toString('utf8'), robots: response.headers.get('x-robots-tag') || ''};
}

function checkMap(xml, expected, flag) {
  if (!/<urlset\b/i.test(xml) || !/<\/urlset>/i.test(xml)) throw Error('Sitemap unavailable');
  const seen = new Set();
  for (const [,value] of xml.matchAll(/<loc>\s*([^<]{1,2048})<\/loc>/gi)) {
    const page = value.trim();
    if (page !== HOST && !page.startsWith(HOST + '/')) {
      flag(SITEMAP, 'Unexpected host in a sitemap entry.');
      continue;
    }
    const path = page.slice(HOST.length);
    if (!path.startsWith('/product/')) continue;
    if (!SLUG.test(path.slice('/product/'.length))) {
      flag(SITEMAP, 'Unexpected product URL format in sitemap.');
      continue;
    }
    if (seen.has(path)) flag(path, 'Duplicate product URL in sitemap.');
    if (!expected.has(path)) flag(path, 'Sitemap URL is not an eligible canonical product.');
    seen.add(path);
  }
  for (const path of expected.keys()) if (!seen.has(path)) flag(path, 'Product missing from sitemap.');
}

// Compare with this site's own generated markup, not arbitrary HTML. Meta
// attributes can change order. Only the head is searched for metadata.
function attribute(tag, name) {
  return tag.match(new RegExp('\\s' + name + '\\s*=\\s*(["\\x27])([^<>]*?)\\1', 'i'))?.[2] || '';
}
function checkPage({text, robots}, path, item, flag) {
  const head = text.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  if (!head) return flag(path, 'Missing rendered HTML head.');
  const tags = head.match(/<(?:meta|link)\s[^>]*>/gi) || [];
  const expected = seo.buildProductSeo(item);
  const titles = [...head.matchAll(/<title\b[^>]*>([^<]*)<\/title>/gi)];
  const name = (kind, key) => tags.filter(tag => attribute(tag,kind).toLowerCase() === key);
  const canonical = name('rel','canonical');
  const descriptions = name('name','description');
  if (titles.length !== 1 || !expected.title || titles[0][1].trim() !== esc(expected.title)) {
    flag(path, 'Missing, duplicate or stale product title.');
  }
  if (canonical.length !== 1 || attribute(canonical[0],'href') !== HOST + path) {
    flag(path, 'Canonical URL does not uniquely match the product.');
  }
  if (descriptions.length !== 1 || !expected.description ||
      attribute(descriptions[0],'content') !== esc(expected.description)) {
    flag(path, 'Missing, duplicate or stale meta description.');
  }
  const directives = [...name('name','robots'), ...name('name','googlebot')].map(tag=>attribute(tag,'content'));
  if ([robots, ...directives].some(value=>/\b(?:none|noindex)\b/i.test(value))) {
    flag(path, 'Indexing is blocked for an eligible product.');
  }
  if ((text.match(/<h1\b/gi) || []).length !== 1) flag(path, 'Expected a single rendered product heading.');
  let matched = 0;
  for (const [,attrs,json] of head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (attribute(attrs,'type').toLowerCase() !== 'application/ld+json') continue;
    try {
      const obj = JSON.parse(json);
      if (['Product', 'ProductGroup'].includes(obj?.['@type']) && obj.url === HOST + path) matched++;
    } catch {
      flag(path, 'Invalid JSON-LD.');
    }
  }
  if (matched !== 1) flag(path, 'Expected one matching Product or ProductGroup JSON-LD block.');
}

async function auditSite(products, now = new Date()) {
  const result = { status:'disconnected', checked:0, issues:[] };
  if (process.env.GROWTH_SITE_CHECKS !== 'true') return result;
  const issues = new Map();
  const flag = (path, problem) => {
    if (issues.size < LIMIT) issues.set(path + problem, {path,problem});
  };
  const candidates = products.filter(p => p.isActive !== false && !p.seo?.noIndex && SLUG.test(p.slug || '')
    && Number.isFinite(Number(p.price)) && Number(p.price) > 0);
  const activeSlugs = new Set(candidates.map(p => p.slug));
  const expected = new Map();
  for (const product of candidates) {
    const path = seo.productPath(product.slug);
    if (seo.resolveCanonical(product, {activeSlugs}) === seo.absUrl(path)) expected.set(path,product);
  }
  result.status = 'ok';
  try {
    checkMap((await read(SITEMAP, 4 * 1024 * 1024)).text, expected, flag);
    result.checked++;
  } catch {
    result.status = 'partial';
    flag(SITEMAP, 'Could not verify the sitemap. Check availability and format before editing products.');
  }

  const paths = [...expected.keys()].sort();
  const day = Math.floor((+now + 330 * 60000) / 86400000);
  for (let i=0; i<Math.min(3,paths.length); i++) {
    const path = paths[(day * 3 + i) % paths.length];
    try {
      checkPage(await read(path, 512 * 1024), path, expected.get(path), flag);
      result.checked++;
    } catch {
      result.status = 'partial';
      flag(path, 'Product page could not be verified without redirects.');
    }
  }
  result.issues = [...issues.values()];
  return result;
}

module.exports = { auditSite };
