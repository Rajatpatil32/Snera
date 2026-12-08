/**
 * seoScore.js — an on-page SEO "health score" (0–100) for a product page.
 *
 * IMPORTANT: this is a checklist of on-page factors Google documents (title/description quality, one H1,
 * canonical, structured data, image alt text, content depth, internal links, crawlable URL …).
 * It is NOT a ranking predictor — ranking also depends on links, brand, competition and user behaviour,
 * which no test can measure. A high score means "nothing on this page is holding it back".
 *
 * Pure: takes the data seo.js produced plus the rendered head/body from seoRender.js.
 */
const wordsIn = (html) => String(html).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').trim().split(/\s+/).filter(Boolean).length;
const decode = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

function jsonLdBlocks(head) {
  const out = [];
  for (const m of String(head).matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) { try { out.push(JSON.parse(m[1])); } catch (_) { /* counted as missing */ } }
  return out;
}

/** @returns {{score:number, max:number, checks:{id:string, points:number, max:number}[]}} */
function scoreProductPage({ product, seo, head, body }) {
  const checks = [];
  const add = (id, max, points) => checks.push({ id, max, points: Math.max(0, Math.min(max, points)) });

  const title = decode((/<title>(.*?)<\/title>/s.exec(head) || [, ''])[1]);
  const desc = decode((/name="description" content="(.*?)"/s.exec(head) || [, ''])[1]);
  const name = String(product.name || '').trim();
  const nameLc = name.toLowerCase();
  const text = (s) => s.toLowerCase();
  const firstWords = nameLc.split(/\s+/).slice(0, 3).join(' ');

  add('title_length', 8, title.length >= 30 && title.length <= 60 ? 8 : title.length >= 20 && title.length <= 65 ? 4 : 0);
  add('title_keyword_front', 6, text(title).startsWith(nameLc.slice(0, 25)) ? 6 : text(title).includes(firstWords) ? 3 : 0);
  add('title_intent', 4, /\b(buy|online|personalised|personalized|custom|customised|customized)\b/i.test(title) || (product.category && text(title).includes(text(product.category))) ? 4 : 0);
  add('desc_length', 8, desc.length >= 70 && desc.length <= 160 ? 8 : desc.length >= 50 && desc.length <= 170 ? 4 : 0);
  add('desc_keyword', 5, text(desc).includes(nameLc.slice(0, 25)) ? 5 : text(desc).includes(firstWords) ? 3 : 0);
  add('desc_commercial', 5, /₹|\b(free shipping|delivery|delivered|order|personalised|printed to order)\b/i.test(desc) ? 5 : 0);
  add('h1', 4, (body.match(/<h1>/g) || []).length === 1 && body.includes(`<h1>${name.replace(/&/g, '&amp;')}`) ? 4 : (body.match(/<h1>/g) || []).length === 1 ? 2 : 0);
  add('canonical', 4, head.includes(`<link rel="canonical" href="${seo.url}" />`) ? 4 : (head.match(/rel="canonical"/g) || []).length === 1 ? 2 : 0);
  add('indexable', 4, seo.indexable && !/noindex/.test(head) ? 4 : 0);

  const ld = jsonLdBlocks(head);
  const prod = ld.find((x) => x['@type'] === 'Product' || x['@type'] === 'ProductGroup');
  const offers = prod ? (prod['@type'] === 'Product' ? [prod.offers] : (prod.hasVariant || []).map((v) => v.offers)) : [];
  const offerOk = (o) => o && Number.isFinite(o.price) && o.priceCurrency === 'INR' && /schema\.org\/(InStock|OutOfStock)/.test(o.availability);
  add('jsonld_core', 8, prod && prod.name && prod.description && prod.brand && (prod.image || []).length && (prod.sku || prod.productGroupID) && offers.length && offers.every(offerOk) ? 8
    : prod && offers.length && offers.every(offerOk) ? 4 : 0);
  add('jsonld_shipping_returns', 4, offers.length && offers.every((o) => o && o.shippingDetails && o.hasMerchantReturnPolicy) ? 4 : 0);
  add('breadcrumb_ld', 3, ld.some((x) => x['@type'] === 'BreadcrumbList' && x.itemListElement.length >= 3) ? 3 : 0);

  const imgs = seo.images || [];
  add('images_present', 4, imgs.length >= 1 ? 4 : 0);
  add('images_gallery', 3, imgs.length >= 3 ? 3 : imgs.length === 2 ? 1 : 0);
  add('alt_unique', 4, imgs.length && imgs.every((i) => i.alt && i.alt.length > 3) && new Set(imgs.map((i) => i.alt)).size === imgs.length ? 4 : 0);
  add('og_twitter', 4, ['og:title', 'og:description', 'og:image"', 'twitter:card'].every((k) => head.includes(k)) ? 4 : 0);

  const words = wordsIn(body);
  add('content_depth', 10, words >= 150 ? 10 : words >= 100 ? 7 : words >= 60 ? 4 : words >= 30 ? 2 : 0);
  const links = (body.match(/<a href="\//g) || []).length;
  add('internal_links', 5, links >= 6 ? 5 : links >= 3 ? 3 : 0);
  add('url_quality', 4, /^[a-z0-9]+(-[a-z0-9]+)*$/.test(product.slug) && product.slug.length <= 60 && product.slug.split('-').length <= 9 ? 4 : 0);
  add('headings', 3, (body.match(/<h2>/g) || []).length >= 3 ? 3 : (body.match(/<h2>/g) || []).length >= 1 ? 1 : 0);

  const max = checks.reduce((s, c) => s + c.max, 0);
  const score = checks.reduce((s, c) => s + c.points, 0);
  return { score, max, checks };
}

module.exports = { scoreProductPage, wordsIn };