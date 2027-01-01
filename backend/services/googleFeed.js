/**
 * googleFeed.js — Google Merchant Center product feed (RSS 2.0 + g: namespace).
 *
 * Built from live product data: prices (incl. per-size add-ons and compare/sale price),
 * stock (colour/size sold-out flags), images and URLs always match the storefront.
 * One <item> per purchasable variant (colour × size), grouped with <g:item_group_id>.
 * Product-level facts only — shipping and tax are configured in Merchant Center itself.
 *
 * NOT implemented here (and not claimed): Merchant Center approval. That needs an account,
 * domain verification and a scheduled-fetch data source pointing at /api/feed/google.xml.
 */
const seo = require('./seo');
const { photo } = require('./catalogueMedia');

const xmlEscape = (v) =>
  String(v == null ? '' : v)
    // strip characters that are illegal in XML 1.0 (control characters, unpaired surrogates)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const money = (n) => `${Number(n).toFixed(2)} ${seo.CURRENCY}`;
const isHttps = (u) => /^https:\/\//i.test(u || '');

/**
 * Only mapped when it is certain; otherwise omitted so Google classifies the item itself.
 * <g:product_type> (the store's own category) is always sent.
 */
function googleCategory(product) {
  const text = `${product.name} ${product.category} ${(product.tags || []).join(' ')}`.toLowerCase();
  if (/\bt-?shirts?\b|\btees?\b|\btshirts?\b/.test(text)) return 'Apparel & Accessories > Clothing > Shirts & Tops';
  return null;
}

const tag = (name, value) => (value === null || value === undefined || value === '' ? '' : `<g:${name}>${xmlEscape(value)}</g:${name}>`);

function variantOption(name, value) {
  return `<g:variant_option>${tag('name', name)}${tag('value', value)}</g:variant_option>`;
}

// Respect Merchant policy without unpublishing the store's product pages.
const restricted = new Set(['miniature-cigarette-keychain','cigarette-storage-tube-keychain']);
const covers = require('./studio.json');
// Reviewed larger originals from these two single-option galleries. Only
// change the feed order while both the cover and the exact photo still match.
const galleryPhotos = new Map([
  ['barbie-cartoon-charger-cover-20w-18w-iphone-adapter-case-with-cable-protector', [
    'https://cdn.snera.in/images/snera_import_71068d170fb0995492420137b58f51f6.webp',
    'https://cdn.snera.in/images/snera_import_097ee8978d11e0fe905c6b72e32a8945.webp',
  ]],
  ['3d-hammer-proof-iphone-screen-protector', [
    'https://cdn.snera.in/images/snera_import_d08a989a40726d19c51d9f0666da4a5d.webp',
    'https://cdn.snera.in/images/snera_import_d14bb78735ccf19d574f7b42c5b9e66d.webp',
  ]],
]);

function listedMaterial(product, name) {
  const material = seo.clean(product.fabric);
  if (material && !/^(?:n\/a|none|unknown|not specified|standard|default|true|false)$|to be confirmed/i.test(material)) {
    return seo.safeSlice(seo.publicMaterial(material),200);
  }
  if (product.category !== 'Phone Cases & Accessories' ||
      /\b(?:pattern|finish|texture|style|look|effect|print|imitation|faux|vegan|pu|synthetic)\b/i.test(name)) return '';
  // Require explicit material wording on the actual item, never infer it
  // from the phone brand, a colour, a pattern or a different design.
  const match = name.match(/\b(aramid fib(?:er|re)|carbon fib(?:er|re)|silicone|polycarbonate|TPU|glass|leather metal|leather|fabric)(?= (?:military |magsafe |phone |charger |grip |protective )*(?:case|cover|wallet)\b)/i);
  return match ? match[1].replace(/leather metal/i,'Leather and metal') : '';
}

function buildItems(product) {
  product = require('./apparelGallery')(product);
  const base = seo.productDetails(product);
  const { variants, colours, name } = base;
  const id = String(product._id || product.slug);
  const varyingSizes = new Set(base.options.priced.map(v => v.size)).size > 1;
  const varyingColours = new Set(base.options.priced.map(v => v.colour)).size > 1;
  const gender = product.gender === 'Men' ? 'male' : product.gender === 'Women' ? 'female' : 'unisex';
  const material = listedMaterial(product,name);
  const original = seo.clean(require('./apparelSearchCopy').cleanDescription(product, base.original)) || base.description;
  const imported = /^Explore .+? at SNERA\. Choose the available /i.test(original);
  const details = imported ? original.replace(/^Explore .+? at SNERA\. Choose the available [^.]+\.\s*/i,'')
    .replace(/^Available catalogue options: .*?\. Check the selected option before ordering\.\s*/i,'') : original;
  const subject = seo.productSearchName(product,name);
  const fit = /converter/i.test(subject) ? 'Choose the model you own. This cosmetic kit changes the appearance only.'
    : base.category === 'Phone Cases & Accessories' && /\b(case|cover)\b/i.test(subject) && /iphone|samsung/i.test(subject) && !/charger|cable|airpods/i.test(subject)
      ? 'Check the model name and camera layout before ordering.' : '';
  const category = googleCategory(product);
  const apparel = seo.isApparel(product); // gender / age_group only make sense for clothing
  // Keep the identifying design, model and variant ahead of any truncation.
  const listingName = apparel && /\btee$/i.test(subject) && /oversized/i.test(product.description || '')
    ? subject.replace(/\btee$/i, /\boversized\b/i.test(subject) ? 'T-Shirt' : 'Oversized T-Shirt') : subject || name;
  const items = [];
  const problems = [];
  const images = base.images.map(i => i.url).filter(isHttps);
  const galleries = new Map();

  for (const v of variants) {
    if (!Number.isFinite(v.price) || v.price <= 0) { problems.push(`${v.sku}: invalid variant price`); continue; }
    const primary = v.image && seo.absMedia(v.image);
    const key = JSON.stringify([v.colourIndex, primary]);
    if (!galleries.has(key)) {
      const colour = v.colourIndex != null ? colours[v.colourIndex] : null;
      const own = colour ? colour.images.map(seo.absMedia).filter(isHttps) : [];
      const gallery = [...new Set([primary, ...own, ...images].filter(u => u && isHttps(u)))];
      const pair = galleryPhotos.get(product.slug);
      if (pair && variants.length === 1 && !colours.length && gallery[0] === pair[0] &&
          product.images?.[0] === pair[0] && gallery.includes(pair[1])) {
        gallery.splice(gallery.indexOf(pair[1]), 1);
        gallery.unshift(pair[1]);
      }
      // Do this after selecting the exact option and any reviewed original.
      // A small secondary photo can otherwise undo the primary image fix.
      const published = [...new Set(gallery.map(src => photo(product.slug, src)))];
      const tags = published.length ? tag('image_link', published[0]) + '\n      ' +
        published.slice(1, 11).map(u => tag('additional_image_link', u)).join('') : '';
      galleries.set(key, tags);
    }
    const imageTags = galleries.get(key);
    if (!imageTags) { problems.push(`${v.sku}: no https image`); continue; }

    const link = seo.variantUrl(base.url, v, colours.length, variants.length);
    const option = varyingSizes ? seo.clean(v.size) : seo.optionLabel(v.size);
    const shade = /^(default(?: title)?|new colou?r)$/i.test(v.colour || '') ? '' : v.colour;
    const description = xmlEscape(seo.safeSlice([
      imported && subject + '.', material && 'Material: ' + material + '.',
      shade && 'Colour: ' + shade + '.',
      option && (apparel ? 'Size: ' : 'Option: ') + option + '.',
      fit, details
    ].filter(Boolean).join(' '), 5000));
    const suffix = [shade, option].filter(Boolean).map(x => ' – ' + x).join('');
    const title = seo.safeSlice(seo.safeSlice(listingName, Math.max(24,150-suffix.length)) + suffix, 150);

    // Phone models and other selectable options aren't clothing sizes.
    const attributes = [];
    if (varyingColours && shade) attributes.push(variantOption('Color', shade));
    if (varyingSizes && option) attributes.push(variantOption(apparel ? 'Size' : 'Option', option));

    const onSale = v.comparePrice && v.comparePrice > v.price;
    items.push(`
    <item>
      ${tag('id', v.sku)}
      <title>${xmlEscape(title)}</title>
      <description>${description}</description>
      <link>${xmlEscape(link)}</link>
      ${imageTags}
      ${tag('availability', v.inStock ? 'in_stock' : 'out_of_stock')}
      ${tag('price', money(onSale ? v.comparePrice : v.price))}
      ${onSale ? tag('sale_price', money(v.price)) : ''}
      ${tag('brand', seo.BRAND)}
      ${tag('condition', 'new')}
      ${tag('identifier_exists', 'no')}
      ${attributes.length ? tag('item_group_id', id) + tag('item_group_title', seo.safeSlice(listingName, 150)) + attributes.join('') : ''}
      ${tag('color', seo.variantColour(product, v))}
      ${apparel ? tag('size', option) : ''}
      ${apparel ? tag('gender', gender) : ''}
      ${apparel ? tag('age_group', 'adult') : ''}
      ${tag('material', material)}
      ${tag('product_type', base.category)}
      ${tag('google_product_category', category)}
    </item>`);
  }
  return { items, problems };
}

/** @param {object[]} products ACTIVE, indexable products (lean objects) */
function buildGoogleFeed(products) {
  const all = [];
  const skipped = [];
  const activeSlugs = new Set(products.filter(p => p.isActive !== false && !p.seo?.noIndex).map(p => p.slug));
  for (const p of products) {
    if (p.productType === 'digital-invitation' || p.slug === 'personalized-video-invitation') continue;
    if (p.slug === 'self-centring-gravity-phone-holder-v2') {
      skipped.push({id:String(p._id),reason:'Prototype pre-order awaiting a verified availability date'});
      continue;
    }
    if (p.isActive === false || p.seo?.noIndex || !p.slug || !Number.isFinite(Number(p.price)) || !(Number(p.price) > 0)) { skipped.push({ id: String(p._id), reason: 'missing slug or price' }); continue; }
    if (seo.resolveCanonical(p, {activeSlugs}) !== seo.absUrl(seo.productPath(p.slug))) { skipped.push({id:String(p._id),reason:'alternate canonical'}); continue; }
    if (!seo.clean(p.name)) { skipped.push({ id: String(p._id), reason: 'missing name' }); continue; }
    if (restricted.has(p.slug)) {
      skipped.push({id:String(p._id),reason:'Excluded from Google listings by tobacco policy'});
      continue;
    }
    // Use reviewed storefront photographs when the original is unchanged.
    // Keep illustrative previews out of the shopping photo replacement.
    const row = Object.hasOwn(covers,p.slug) && covers[p.slug];
    const photo = row && !row[2] && p.images?.[0] === row[0] ? row[1] : null;
    const { items, problems } = buildItems(photo ? {...p,images:[photo,...p.images.slice(1)]} : p);
    all.push(...items);
    problems.forEach((reason) => skipped.push({ id: String(p._id), reason }));
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>${seo.BRAND}</title>
    <link>${xmlEscape(seo.SITE_URL)}</link>
    <description>${seo.BRAND} product feed</description>${all.join('')}
  </channel>
</rss>`;
  return { xml, count: all.length, skipped };
}

module.exports = { buildGoogleFeed, googleCategory };

