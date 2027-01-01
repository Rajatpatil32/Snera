/**
 * prerender.js — runs automatically after `npm run build` (npm "postbuild").
 *
 * The app is a client-side React SPA on static hosting, so crawlers that do not execute
 * JavaScript (and many AI/social bots) would otherwise receive an empty shell. This script:
 *
 *   1. Fetches GET {API}/seo/manifest  (head tags, JSON-LD and a crawlable HTML snapshot for
 *      the home page, /shop, every collection and every active product — generated from the
 *      live database by backend/services/seo*.js).
 *   2. Writes one static HTML file per URL into build/  (e.g. build/product/<slug>.html).
 *      React is unchanged: it replaces the snapshot as soon as it mounts.
 *   3. Saves the pristine, un-prerendered shell as build/_shell.html (fallback for SPA routes).
 *   4. Writes build/sitemap.xml from every indexable pre-rendered page (products, collections,
 *      blog posts, /custom landing pages and static pages).
 *   5. Writes the 301 (renamed slug) and 410 (archived product) rules into build/.htaccess.
 *
 * Config (env):
 *   PRERENDER_API_URL   Backend API base, e.g. https://api.snera.in/api
 *                       (default: REACT_APP_API_URL from .env.production)
 *   PRERENDER_STRICT    Defaults to true. Set to "false" to allow a plain SPA fallback.
 *   PRERENDER_SKIP      "true" = skip entirely in non-strict builds
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BUILD = path.join(ROOT, 'build');
const STRICT = String(process.env.PRERENDER_STRICT).toLowerCase() !== 'false';

const log = (m) => console.log(`[prerender] ${m}`);
function bail(msg) {
  console.warn(`[prerender] ⚠ ${msg}`);
  if (STRICT) process.exit(1);
  console.warn('[prerender] Continuing with the plain SPA build (no pre-rendered pages).');
  relaxHtaccess();
  process.exit(0);
}

function apiBase() {
  if (process.env.PRERENDER_API_URL || process.env.REACT_APP_API_URL) return (process.env.PRERENDER_API_URL || process.env.REACT_APP_API_URL).replace(/\/+$/, '');
  for (const f of ['.env.production.local', '.env.production', '.env']) {
    const file = path.join(ROOT, f);
    if (!fs.existsSync(file)) continue;
    const m = fs.readFileSync(file, 'utf8').match(/^REACT_APP_API_URL\s*=\s*(.+)$/m);
    if (m) return m[1].trim().replace(/\/+$/, '');
  }
  return null;
}

async function fetchManifest(base) {
  // The timeout covers the response body as well as the initial connection.
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const res = await fetch(`${base}/seo/manifest`, { signal: AbortSignal.timeout(70000),
        headers: { Accept: 'application/json', 'X-Snera-Prerender': '1' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // During an atomic release the old API can still advertise the previous share card.
      const snapshot = JSON.stringify(await res.json());
      return JSON.parse(snapshot.replaceAll('https://snera.in/images/og-share.jpg', 'https://snera.in/images/og-share.webp'));
    } catch (err) {
      lastErr = err;
      log(`attempt ${attempt} failed (${err.message})${attempt < 4 ? ' — retrying' : ''}`);
      if (attempt < 4) await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
  throw lastErr;
}

// Tags the page-specific <head> replaces. The shell's generic defaults must go, otherwise every
// page would carry the homepage's title/description/OG tags as well.
const SHELL_DEFAULTS = [
  /<title>[\s\S]*?<\/title>\s*/i,
  /<meta\s+name="description"[^>]*>\s*/gi,
  /<meta\s+name="keywords"[^>]*>\s*/gi,
  /<meta\s+name="robots"[^>]*>\s*/gi,
  /<meta\s+name="googlebot"[^>]*>\s*/gi,
  /<link\s+rel="canonical"[^>]*>\s*/gi,
  /<link\s+rel="alternate"\s+hreflang[^>]*>\s*/gi,
  /<meta\s+property="og:[^"]*"[^>]*>\s*/gi,
  /<meta\s+name="twitter:[^"]*"[^>]*>\s*/gi,
];

/** Marks every injected tag so the app can drop it on boot (Helmet then owns the live <head>). */
const markTags = (head) => head.replace(/<(title|meta|link|script)\b/g, '<$1 data-prerender="1"');

const LOADER = /<div id="root">\s*<div id="boot-loader">[\s\S]*?<\/div>/;

function prepareShell(shell) {
  if (STRICT && (!shell.includes('</head>') || !LOADER.test(shell))) {
    throw Error('Missing head or boot loader in HTML template');
  }
  return SHELL_DEFAULTS.reduce((html, re) => html.replace(re, ''), shell);
}

// Embed only the public listing cards, never the full product records.
async function homeSnapshot(base) {
  const read = async endpoint => {
    const response = await fetch(base + endpoint, {signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}});
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.json();
  };
  const row = async query => {
    try {
      const {products} = await read('/products?view=card&limit=8' + query);
      return Array.isArray(products) ? products.slice(0,8) : [];
    } catch { return []; }
  };
  try {
    const [home, featured, latest] = await Promise.all([read('/homepage?view=card'),row('&featured=true'),row('')]);
    if (!Array.isArray(home.shelves)) throw Error('Missing homepage shelves');
    const {shelves,banner,bannerAlt} = home;
    const payload = JSON.stringify({shelves,banner,bannerAlt,featured,latest}).replace(/</g,'\\u003c');
    return `<script id="snera-home" type="application/json">${payload}</script>`;
  } catch (error) {
    log('Homepage will use live loading: ' + error.message);
    return '';
  }
}

// Draw the same campaign before the application bundle arrives. Keep the
// original catalogue and all navigation usable when scripting is disabled.
function firstHome(html, home, manifest) {
  let banner;
  try { banner = JSON.parse(home.slice(home.indexOf('>') + 1, home.lastIndexOf('<'))).banner; }
  catch { return html; }
  if (banner && banner !== '/snera-banner.webp') return html;
  const links = (manifest.discovery?.collections || []).filter(c =>
    c.slug !== 'digital-video-invitations' && /^[a-z0-9-]+$/.test(c.slug) &&
    manifest.pages.some(p => p.path === '/collection/' + c.slug && p.indexable !== false))
    .map(c => '<a href="/collection/' + c.slug + '">' + xmlEscape(c.name) + '</a>').join('');
  const preview = `<div class="approved-store">
    <div class="ap-bar">Free shipping above ₹999 <span> · Made to order · Delivery options at checkout</span></div>
    <header class="ap-header"><div class="ap-wrap"><div class="ap-top">
    <a class="ap-logo" href="/">SNERA</a>
    <form class="ap-search" action="/shop"><input name="q" type="search" aria-label="Search products" placeholder="Search cases, invites, STL & gifts"><button aria-label="Search">Search</button></form>
    <div class="ap-icons"><a href="/contact">Contact</a><a href="/shop" class="ap-btn">Shop all</a></div></div></div>
    <nav class="ap-nav" aria-label="Collections">${links}<a href="/custom">Custom printing</a><a class="sn-studio-link" href="/invitations/index.html">SNERA Invitations</a><a href="/digital/stl-kit?market=WORLD">International digital shop</a></nav></header>
    <div class="ap-wrap sn-home"><section class="sn-studio-spotlight" aria-label="Personalised video invitations">
    <div><h2>Make a video invitation</h2><p>Add your names, photos and music. Preview for free.</p>
    <div class="sn-studio-choices"><a href="/collection/digital-video-invitations">Choose a design →</a><span>HD MP4 from ₹199</span></div></div>
    <nav aria-label="Video invitations by occasion">
    <a href="/invitations/wedding-invitations.html"><img src="/invitations/covers/rajput-saga.webp" width="414" height="736" decoding="async" alt="">Wedding</a>
    <a href="/invitations/birthday-invitations.html"><img src="/invitations/covers/birthday-dream.webp" width="414" height="736" decoding="async" alt="">Birthday</a>
    <a href="/invitations/baby-shower-invitations.html"><img src="/invitations/covers/godh-bharai.webp" width="414" height="736" decoding="async" alt="">Baby shower</a>
    </nav></section><section class="ap-home-hero">
    <div class="sn-campaign"><a href="/shop"><img src="/snera-be-you.webp" alt="SNERA — Be different. Be you. Shop now" width="2172" height="724" fetchpriority="high"></a></div>
    <nav class="sn-home-picks" aria-label="Personalised products">
    <a href="/personalised-nfc" class="sn-pick-tap"><img src="/images/nfc-studio/keychain.webp" width="124" height="124" alt="SNERA personalised NFC keychain concept"><span>Personalised NFC<small>Cards, keychains &amp; gifts</small></span></a>
    <a href="/invitations/index.html" class="sn-pick-wedding"><img src="/invitations/covers/rajput-saga.webp" width="124" height="124" alt="Rajput Saga wedding invitation cover"><span>SNERA Invitations<small>Video invites &amp; wedding websites</small></span></a>
    </nav></section><nav aria-label="Video greeting samples" style="padding:14px;text-align:center;background:#142d28;color:#ffe2a8;line-height:1.8">
    <a style="color:inherit" href="/invitation-samples/newyear">New Year wishes</a> · <a style="color:inherit" href="/invitation-samples/party">Party invitation</a> · <a style="color:inherit" href="/invitation-samples/business">Business greeting</a> · <a style="color:inherit" href="/custom-greetings">All 78 samples</a></nav></div></div>`;
  // Only inline the small local entry sheet on the landing page. Other
  // routes still share the cacheable CSS file. Keep relative assets intact.
  return html.replace(LOADER, () => '<div id="root">' + preview)
    .replace(/<link\b[^>]*href="\/static\/css\/(main\.[a-f0-9]+\.css)"[^>]*>/i, (link, file) => {
      const cssPath = path.join(BUILD, 'static/css', file);
      if (!fs.existsSync(cssPath) || !/rel="stylesheet"/.test(link)) return link;
      const css = fs.readFileSync(cssPath, 'utf8');
      if (css.length > 120000 || /<\/style|url\(\s*['"]?\.\.?\//i.test(css)) return link;
      return '<style>' + css + '</style>';
    });
}

function inject(shell, page) {
  // Also keep the NFC quote path usable if the application bundle fails to load.
  const nfcPage = ['/personalised-nfc','/personalised-nfc/multi-link-social-card','/personalised-nfc/business-card','/personalised-nfc/google-review-stand','/build-your-nfc-pack','/collection/browse-nfc-keychains'].includes(page.path) ||
    page.body?.includes('data-snera-nfc-product=');
  const source = nfcPage ? shell.replace('<a href="/contact">ask SNERA for ordering help</a>',
    '<a href="https://wa.me/919826992021?text=Hi%20SNERA%20Tech%20Team%2C%20please%20help%20me%20with%20an%20NFC%20product.">ask the NFC tech team on WhatsApp</a>') : shell;
  const html = source.replace('</head>', () => `    ${markTags(page.head)}\n      <noscript><style>#boot-loader{display:none!important}</style></noscript>\n  </head>`);
  // A slow or failed script should never obscure a real product with a
  // full-screen loader. The React app can adopt this same article on boot.
  if (nfcPage || page.path.startsWith('/stl-files/daily-use') || page.path === '/stl-files/hanuman-chalisa-mini-book' || page.path === '/stl-files/hanuman-chalisa-photo-cube' || page.path === '/stl-files/gravity-phone-holder-v2' || /^\/(product|collection|blog|custom)\/[a-z0-9_-]+$/i.test(page.path)) {
    return html.replace(LOADER, () => '<div id="root"><div class="snera-product-preview">' + page.body + '</div>');
  }
  return html.replace(LOADER, (m) => m + page.body);
}

function outFile(pagePath) {
  if (pagePath === '/') return path.join(BUILD, 'index.html');
  return path.join(BUILD, `${pagePath.replace(/^\/+/, '')}.html`);
}

/**
 * /custom hub + every /custom/<slug> landing page. Their content lives in src/data/seoPages.js (frontend),
 * so no API call is needed. Rendering reuses backend/services/seoRender.js (monorepo sibling).
 */
function rendererForBuild() {
  try { return require(path.resolve(ROOT, '../backend/services/seoRender.js')); } catch (err) {
    if (STRICT) throw Error(`Cannot build /custom pages. Install backend dependencies before building the frontend. ${err.message.split('\n')[0]}`);
    log(`⚠ /custom pages skipped — backend/services/seoRender.js could not be loaded (${err.message.split('\n')[0]})`);
    return null;
  }
}

function customPages(renderer, pages) {
  if (!renderer) return [];
  const src = fs.readFileSync(path.join(ROOT, 'src/data/seoPages.js'), 'utf8').replace(/export const/g, 'const') + '\nmodule.exports = { SEO_PAGES, SEO_GROUPS };';
  const mod = { exports: {} };
  new Function('module', src)(mod);
  const { SEO_PAGES, SEO_GROUPS } = mod.exports;
  const allowed = new Map(pages.filter(p => p.indexable && p.path.startsWith('/product/')).map(p => [p.path.slice(9), p.giftPrice]));
  return [renderer.buildHubPage(SEO_PAGES, SEO_GROUPS), ...SEO_PAGES.map((p) => renderer.buildLandingPage(p, SEO_PAGES, allowed))];
}

// On the first deploy the running API can still be one release behind React.
// Re-render the catalogue with the incoming code, keeping server-owned redirects,
// retired slugs, blog pages and other non-catalogue HTML from the live manifest.
async function refreshCatalogue(base, manifest, renderer) {
  const json = async (path) => {
    const response = await fetch(base + path, { signal: AbortSignal.timeout(70000), headers: { Accept: 'application/json' } });
    if (!response.ok) throw Error(`Could not read catalogue ${path} (HTTP ${response.status})`);
    return response.json();
  };
  const products = [];
  let total;
  for (let page = 1; ; page++) {
    const batch = await json(`/products?limit=100&page=${page}`);
    if (page === 1) total = batch.total;
    if (!Number.isSafeInteger(total) || total <= 0 || batch.total !== total || batch.page !== page ||
        !Array.isArray(batch.products) || batch.products.length !== Math.min(100, total - products.length)) {
      throw Error('Catalogue changed during the build or a product page was incomplete. Retry the build.');
    }
    products.push(...batch.products);
    if (products.length === total) break;
  }
  const { collections } = await json('/collections');
  if (!Array.isArray(collections)) throw Error('Incomplete collections response');
  const fresh = renderer.buildManifest(products, collections);
  const catalogue = p => ['/', '/shop', '/about', '/contact', '/stl-files', '/personalised-nfc','/personalised-nfc/multi-link-social-card','/personalised-nfc/business-card','/personalised-nfc/google-review-stand', '/build-your-nfc-pack', '/build-your-bag-charm-pack', '/care-guide', '/privacy-policy', '/refund-policy', '/shipping-policy', '/size-guide', '/terms'].includes(p.path) || /^\/(?:product|collection|stl-files)\//.test(p.path);
  const compare = list => list.filter(p => p.path.startsWith('/product/')).map(p => p.path).sort();
  const refreshed = new Set(fresh.pages.map(p => p.path));
  if (fresh.siteUrl !== manifest.siteUrl ||
      JSON.stringify(compare(fresh.pages)) !== JSON.stringify(compare(manifest.pages)) ||
      manifest.pages.some(p => catalogue(p) && !refreshed.has(p.path))) {
    throw Error('Catalogue paths changed during the build. Retry with a consistent snapshot.');
  }
  log(`Updated catalogue snapshots with the incoming renderer (${products.length} products)`);
  // Old article snapshots can have a second h1 embedded in the rich text.
  const preserved = manifest.pages.filter(p => !catalogue(p)).map(page => {
    if (!page.path.startsWith('/blog/')) return page;
    const end = page.body.indexOf('</h1>') + 5;
    if (end < 5) return page;
    const body = page.body.slice(0, end) + page.body.slice(end).replace(/<(\/?)h1(?=[\s>])/gi, '<$1h2');
    // Older manifests appended a second brand to already branded titles.
    const head = (page.head || '')
      .replace('<title>SNERA: Premium Oversized T-Shirts That Tell Your Story | SNERA</title>', '<title>Oversized T-Shirts That Tell Your Story | SNERA</title>')
      .replace(/<title>([^<]*\bSNERA\b[^<]*) \| SNERA<\/title>/i, '<title>$1</title>');
    return { ...page, head, body };
  });
  return {
    ...manifest, snapshotVersion: fresh.snapshotVersion, discovery: fresh.discovery,
    pages: [...fresh.pages.filter(catalogue), ...preserved],
  };
}

// Supply the same topic links to React, static navigation and the plain text
// directory. Keep them outside the route-specific tags removed on app startup.
function discoveryLinks(manifest) {
  const allowed = new Set(manifest.pages.filter(p => p.indexable !== false).map(p => p.path));
  const links = rows => (rows || []).filter(c => c.name && allowed.has('/collection/' + c.slug))
    .map(c => ({ name: String(c.name).replace(/\s+/g, ' ').trim(), slug: c.slug }));
  const topics = links(manifest.discovery?.topics);
  const groups = [...links(manifest.discovery?.collections), ...links(manifest.discovery?.allTopics ?? manifest.discovery?.topics)];
  // Related links may include a public topic intentionally omitted from menus.
  const related = groups.map(group => ({
    ...group, related: manifest.discovery?.relatedSlugs?.[group.slug],
  }));
  const source = path.join(ROOT, 'public', 'llms.txt');
  if (fs.existsSync(source)) {
    const directory = groups.map(c => `- [${c.name.replace(/[\[\]<>\\]/g, '')}](${manifest.siteUrl}/collection/${c.slug})`);
    const entries = [fs.readFileSync(source, 'utf8').trimEnd(), ...directory];
    for (const [prefix, label] of [['/custom/', 'Custom orders and gift guides'], ['/product/', 'Individual products']]) {
      const rows = manifest.pages.filter(p => p.directoryName && p.path.startsWith(prefix) && allowed.has(p.path))
        .map(p => {
          const name = p.directoryName.replace(/[\[\]<>\\]/g, '').replace(/\s+/g, ' ').trim();
          return `- [${name}](${manifest.siteUrl}${p.path})`;
        }).sort();
      if (rows.length) entries.push('', '## ' + label, '', ...rows);
    }
    fs.writeFileSync(path.join(BUILD, 'llms.txt'), [...entries, ''].join('\n'));
  }
  const embed = (id, rows) => `<script id="snera-${id}" type="application/json">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>`;
  const spotlight = (manifest.discovery?.spotlight || []).filter(p => allowed.has('/product/' + p.slug));
  const picks = new Set(manifest.pages.flatMap(p => p.giftSlugs || []));
  const gifts = manifest.pages.filter(p => p.path.startsWith('/product/') && allowed.has(p.path) && picks.has(p.path.slice(9)))
    .map(p => [p.path.slice(9), p.giftPrice || '']);
  return embed('menu', manifest.discovery?.menu || []) + embed('topics', topics) + embed('related', related) + embed('spotlight', spotlight) + embed('gifts', gifts);
}

/** If pre-rendering could not run, make sure the site is still fully served (never 404 real pages). */
function relaxHtaccess() {
  try {
    const file = path.join(BUILD, '.htaccess');
    if (!fs.existsSync(file) || !fs.existsSync(path.join(BUILD, 'index.html'))) return;
    if (!fs.existsSync(path.join(BUILD, '_shell.html'))) fs.copyFileSync(path.join(BUILD, 'index.html'), path.join(BUILD, '_shell.html'));
    const s = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, s.replace('RewriteRule ^(product|collection|custom|blog)/ - [R=404,L]', 'RewriteRule ^(product|collection|custom|blog)/ /_shell.html [L]'));
    console.warn('[prerender] .htaccess relaxed: product/collection/custom URLs are served by the app (200) until pre-rendering succeeds.');
  } catch (_) { /* best effort */ }
}

const BEGIN = '# BEGIN SNERA PRERENDER (generated — do not edit)';
const END = '# END SNERA PRERENDER';

const xmlEscape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

// Keep watch pages, gallery links and video sitemap entries on the same catalogue.
function watchPages(base) {
  const hub = outFile('/custom-greetings');
  const html = fs.readFileSync(hub, 'utf8');
  const decode = s => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const esc = xmlEscape;
  const films = [];
  const groups = [...html.matchAll(/<optgroup label="([^"]+)">([\s\S]*?)<\/optgroup>/g)];
  const briefs = [
    'Tell us who the message is for and how you want to sign off. Include a photo or your company name if you would like it featured.',
    'Share both names in the order you prefer, the ceremony time, venue and family wording. Include separate times for the reception if needed.',
    'Send the ceremony name, hosts, start time and venue. Tell us whether to include a dress code or a second event.',
    'Share the name or nickname, date, start time and location. You can request a photo-free version or include a favourite family photo.',
    'Tell us the occasion, preferred spelling, prayer or meal times and address. Include any greeting you would like us to keep in your language.',
    'Include the host or business name, time, address, nearest landmark and who guests should contact.'
  ];
  const themes = {
    christmas:'Christmas video greeting', newyear:'Happy New Year 2027 video greeting', party:'New Year 2027 party invitation for 31 December 2026',
    business:'Corporate New Year video greeting', memories:'Family memories video', announcement:'Baby girl announcement video',
    'divine-light':'Ganesh Pooja video invitation', 'festive-glow':'Diwali dinner video invitation',
    'godh-bharai':'Godh Bharai video invitation', 'birthday-dream':'First birthday video invitation', 'birthday-royal':'Birthday dinner video invitation',
    house:'Griha Pravesh video invitation', 'nikah':'Nikah video invitation'
  };
  // These five films are made to order. Only the other samples have a studio editor.
  const customFilms = {
    newyear: 'Preview “Sparklers at midnight”, a 25-second New Year 2027 greeting. Ask SNERA for a quote with your family photo, names and wish.',
    christmas: 'Watch “Home for Christmas”, a 25-second family video greeting. Get a quote for a personal Christmas wish with your own message and sign-off.',
    party: 'Watch “Meet us at Midnight”, a 25-second New Year’s Eve party invite for 31 December 2026. Get a quote with your venue, time and RSVP details.',
    business: 'Thank clients or employees with a New Year 2027 video. Preview “A note of thanks” and request a quote with your logo, colours and message.',
    memories: 'Preview “Our year”, a 25-second family memory film. Share your favourite moments and the names to include for a personalised video quote.'
  };
  const quoteDetails = [
    null,
    'Request a quote with your names, date and venue.',
    'Get a quote with the hosts’ names, time and venue.',
    'Ask for a quote with the name, date and venue.',
    'Share your preferred wording and time for a quote.',
    'Request a quote with your host name, time and address.'
  ];
  const occasionTips = {
    "sakharpuda": "For a Sakharpuda invitation, decide whether the hosts should be named separately and include the engagement time, venue and RSVP contact. Specify whether you want Marathi or English wording.",
    "birthday-dream": "For a first birthday invitation, send the child’s name and the correct age to display. If the party includes a cake-cutting time or a particular theme, include those details with the venue.",
    "chandla": "For a Chandla Vidhi invitation, specify the exact ceremony name and preferred Gujarati spelling. Include the couple’s names, who is hosting and whether guests should arrive before the ritual begins.",
    "naming": "For a naming ceremony invitation, tell us whether the baby’s name should be revealed in the video or kept as a surprise. Give the family name, ceremony time and venue.",
    "gol-dhana": "For a Gol Dhana invitation, include both names and the date of the engagement ritual. Tell us if the wording should be in Gujarati or English and whether there is a meal afterward.",
    "janmashtami": "For a Janmashtami gathering, share the bhajan, pooja or celebration schedule that guests need to know. If you are hosting at home, provide the address and preferred contact details.",
    "south-indian": "For a South Indian wedding invitation, share the couple’s names in the correct order and the actual ceremony or muhurtham time. Specify the language and any separate reception details.",
    "haldi": "For a Haldi invitation, state whose celebration it is and whether guests should follow a colour or clothing theme. If Haldi and another function share a venue, include their separate timings.",
    "tamil-temple": "For a Tamil wedding invitation, provide the names and ceremony time in the exact script you wish to use. Confirm the temple or hall address and whether a reception is part of the invitation.",
    "announcement": "For a birth announcement, send only the details you are comfortable sharing: the baby’s name or nickname, birth date if desired, and the family sign-off. No venue or RSVP is needed unless you are also inviting guests.",
    "moon-and-stars": "For a baby shower, decide whether the invitation is from the expecting parents or the hosts. Share the event time and location, and note if the celebration is a surprise.",
    "cradle": "For a cradle ceremony invitation, provide the baby’s preferred name or family nickname, the hosts and the ceremony schedule. Tell us if another family ritual is planned alongside it.",
    "half-saree": "For a half saree function, include the young person’s name, family hosts and the venue. Specify whether you would like a traditional or contemporary invitation wording style.",
    "inauguration": "For a business inauguration invitation, give the precise business or studio name and opening address. Include the ribbon-cutting or opening time, contact person and a logo if you want it used.",
    "chhathi": "For a Chhathi ceremony invitation, provide the family’s preferred spelling of the occasion and the baby’s name if you want it shown. Include the ceremony and meal timing separately if applicable.",
    "blush-bloom": "For a garden wedding, clarify whether the ceremony and dinner take place outdoors or at separate locations. Include dress guidance only if guests need it.",
    "retirement": "For a retirement celebration, provide the honouree’s preferred title and name, the host and venue. Include any short tribute wording that should appear before the invitation details.",
    "ear-piercing": "For an ear piercing ceremony invitation, share the child’s name, family hosts and the exact ceremony venue. Include a separate gathering or meal time only if there is one.",
    "dhoti": "For a Dhoti ceremony invitation, provide the young person’s name and preferred local-language ceremony wording. Include the host family, date and start time.",
    "kanku": "For Kanku Pagla, tell us the name of the person being welcomed, the family hosting and the actual event time. Confirm the spelling in Gujarati or English before the film is finalised.",
    "christian-garden": "For a Christian wedding invitation, specify the couple’s names and the church or chapel name. Give the ceremony time and any reception address or separate timing.",
    "dhund": "For a Dhund Utsav invitation, share the child’s name or nickname, the host family and the venue. Let us know the wording and language your family prefers.",
    "gujarati-ganesh": "For a Gujarati wedding invitation, include the couple’s names and the Lagna or ceremony timing. Mention any separate Ganesh pooja or reception only if that event is part of your celebration.",
    "annaprashan": "For an Annaprashan invitation, give the child’s preferred name, the host family and the first-feeding ceremony time. Include a meal or gathering time if guests should be informed.",
    "ring-affair": "For an engagement invitation, show both partners’ names clearly and confirm the ring ceremony time. Include the venue and RSVP contact if you need guests to respond.",
    "marathi-mangal": "For a Marathi wedding invitation, provide the names and wedding time in your preferred Marathi or English spelling. If there is a separate reception, share its location and time too.",
    "mehndi": "For a Mehndi night invitation, give the host or bride’s preferred name, the gathering time and venue. Include colour or dress guidance if guests are expected to follow a theme."
  };
  for (const [,group,options] of groups) {
    for (const [,id,caption,label] of options.matchAll(/<option value="([a-z0-9-]+)" data-caption="([^"]+)">([^<]+)<\/option>/g)) {
      const [occasion,design] = decode(label).split(' · ');
      const heading = themes[id] || occasion + ' video invitation';
      const route = '/invitation-samples/' + id;
      const transcript = decode(caption).replace(/ +/g,' ');
      films.push({id, group, heading, design, occasion, transcript, route, url:base+route,
        poster:base+'/films/'+id+'.jpg', file:base+'/films/'+id+'.mp4'});
    }
  }
  if (!films.length || new Set(films.map(f=>f.id)).size !== films.length) throw Error('Invalid invitation film catalogue');
  const link = f => '<a href="'+f.route+'">'+esc(f.heading+' · '+f.design)+'</a>';
  const templateRoute = f => '/invitations/create-'+f.id+'.html';
  const catalogue = {
    '@context':'https://schema.org','@type':'CollectionPage','@id':base+'/custom-greetings#gallery',
    url:base+'/custom-greetings',name:'Custom video greetings and invitations',inLanguage:'en-IN',
    mainEntity:{'@type':'ItemList',numberOfItems:films.length,itemListElement:films.map((f,i)=>({
      '@type':'ListItem',position:i+1,url:f.url,name:f.heading+' · '+f.design
    }))}
  };
  const directory = '<section id="occasion-directory"><h2>Find a sample by occasion</h2>' +
    groups.map(([,group])=>'<details><summary>'+group+'</summary><div class="film-list">'+
      films.filter(f=>f.group===group).map(f=>'<div>'+link(f)+
        (customFilms[f.id]?'':'<a href="'+templateRoute(f)+'">Edit '+esc(f.heading.replace(/ video invitation$/i,''))+' template</a>')+
        '</div>').join('')+'</div></details>').join('')+'</section>';
  const gallerySchema = '<script id="gallery-schema" type="application/ld+json">'+JSON.stringify(catalogue).replace(/</g,'\\u003c')+'</script>';
  fs.writeFileSync(hub,html.replace(/<script id="gallery-schema"[^>]*>[\s\S]*?<\/script>/,'')
    .replace('</head>',()=>gallerySchema+'</head>')
    .replace(/<section id="occasion-directory">[\s\S]*?<\/section>/,'')
    .replace('</main>',()=>directory+'</main>'));
  fs.mkdirSync(path.join(BUILD,'invitation-samples'), {recursive:true});
  return films.map(f=>{
    const {id,group,heading,design,transcript,route,url,poster,file} = f;
    const i=groups.findIndex(g=>g[1]===group);
    const custom = customFilms[id];
    const name = f.occasion === design ? heading + ' sample' : heading + ' – ' + design;
    // Distinguish watching a sample from editing a Studio template for the
    // same occasion. Keep the full design in the video and the visible text.
    const sample = heading + ' sample';
    const sampleName = f.occasion === design ? sample : sample + ' – ' + design;
    const conciseSample = sampleName.replace('video invitation sample', 'invite sample');
    const title = id === 'newyear' ? 'New Year 2027 greeting video – ' + design :
      id === 'party' ? 'New Year 2027 party invite – ' + design :
      custom ? name : sampleName.length <= 52 ? sampleName :
      conciseSample.length <= 52 ? conciseSample : sample;
    const instruction=id==='newyear' ? 'Choose a family photo, tell us whose names to sign and send your New Year wish in your preferred language.' :
      id==='business' ? 'Send your logo, brand colours and a short thank-you for clients or employees.' :
      id==='party' ? 'Send your party date, time, venue, dress code and RSVP deadline.' :
      id==='announcement' ? 'Tell us the baby’s name, birth date and the names you want in the sign-off.' :
      f.occasion==='Anniversary' ? 'Tell us the couple’s names, the anniversary milestone, date, time and venue.' :
      f.occasion==='Save the Date' ? 'Share both names, the wedding date and the city. You can leave out the full address until the invitation is ready.' : briefs[i];
    const preview = f.occasion === design ? 'Watch this 25-second ' + heading + '.' :
      'Watch the 25-second “' + design + '” ' + heading + '.';
    const filmDescription = custom || preview + ' ' + (id === 'announcement' ?
      'Request a quote with your baby’s name and a family message.' : quoteDetails[i]);
    // Page previews may describe both routes. Keep the film itself quote-only.
    const description = custom || preview + ' Get a custom quote or preview a separate template free. HD MP4 from ₹199.';
    const posterAlt = esc(name + ' · film poster');
    const video={'@context':'https://schema.org','@type':'VideoObject','@id':url+'#video',
      isPartOf:{'@id':catalogue['@id'],url:catalogue.url,'@type':'CollectionPage'},
      name,description:filmDescription,thumbnailUrl:poster,
      contentUrl:file,url,mainEntityOfPage:url,uploadDate:'2026-12-24T23:09:41+05:30',duration:'PT25S',
      transcript,inLanguage:'en-IN',publisher:{'@type':'Organization',name:'SNERA',url:base}};
    // Use both adjacent designs within the occasion as well as the closest same-event
    // alternatives. A fixed first-four list previously left later samples with no
    // incoming sample-to-sample links, despite being browseable from the main gallery.
    const peers=films.filter(x=>x.group===group);
    const at=peers.findIndex(x=>x.id===id);
    const adjacent=[peers[(at+peers.length-1)%peers.length],peers[(at+1)%peers.length]];
    const sameEvent=peers.filter(x=>x.id!==id&&x.heading===heading);
    const headline = custom ? heading : sameEvent.length ? sampleName : sample;
    const label = sameEvent.length ? '25 seconds' : design + ' · 25 seconds';
    const related=[...new Map([...adjacent,...sameEvent,...peers]
      .filter(x=>x.id!==id).map(x=>[x.id,x])).values()].slice(0,4);
    const quote='/contact?greeting=film-'+id+'#design-request';
    const wa='https://wa.me/919407104122?text='+encodeURIComponent('Hi SNERA! I like '+name+'. Could you confirm the price and delivery time for a personalised version? '+url);
    // The film is a bespoke sample. Its same-occasion studio design is a separate product.
    const studioAction = custom ? '' : `<a class="studio-action" href="${templateRoute(f)}">Personalise &amp; preview free →<span>Different design · HD MP4 from ₹199</span></a>`;
    const wordingQuestion = id === 'announcement' ? 'How can I announce a baby girl’s arrival?' :
      custom ? 'What does “'+design+'” say?' :
      'What can I write in '+(/^[aeiou]/i.test(heading) ? 'an ' : 'a ')+heading+'?';
    const studioInfo = custom
      ? '<p>We make this film to order. <a href="'+quote+'">Request a free quote for “'+esc(design)+'”</a> or <a href="/invitations/invitation-templates.html">browse other editable invitations</a>. Custom films are priced separately.</p>'
      : '<h2>Can I make my own invitation for WhatsApp?</h2><p>Yes. Choose the separate studio template, add your details and preview it free. An HD MP4 to share on WhatsApp starts at ₹199. Sign in to pay for your HD MP4, then download it when rendering finishes. To commission a film like this sample, ask SNERA for a separate quote.</p>';
    const doc=`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | SNERA</title><link rel="canonical" href="${url}">
<meta name="description" content="${esc(description)}"><meta name="robots" content="index,follow,max-image-preview:large,max-video-preview:-1">
<meta property="og:type" content="video.other"><meta property="og:url" content="${url}"><meta property="og:title" content="${esc(title)} | SNERA">
<meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${poster}"><meta property="og:video" content="${file}"><meta property="og:video:type" content="video/mp4">
<meta property="og:locale" content="en_IN"><meta property="og:site_name" content="SNERA">
<meta property="og:image:width" content="720"><meta property="og:image:height" content="1280"><meta property="og:image:alt" content="${posterAlt}">
<meta property="og:video:width" content="720"><meta property="og:video:height" content="1280">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)} | SNERA">
<meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${poster}"><meta name="twitter:image:alt" content="${posterAlt}">
<script type="application/ld+json">${JSON.stringify(video).replace(/</g,'\\u003c')}</script>
<style>
*{box-sizing:border-box}body{margin:0;background:#f9f5ee;color:#34241f;font:16px/1.55 system-ui}main,header{width:min(1060px,92%);margin:auto}header,nav{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}header{padding:18px 0}header a:first-child{font:22px Georgia;letter-spacing:.22em;text-decoration:none}
a{color:inherit;text-underline-offset:4px}article{display:grid;grid-template-columns:46% 1fr;align-items:center;padding:clamp(16px,3vw,42px);gap:4%;border-radius:22px;color:#fff7ec;background:radial-gradient(circle at 20% 30%,#712642,#321021 70%)}
video{display:block;width:min(100%,41svh);height:auto;margin:auto;border-radius:13px;background:#140811}
h1,h2{font:normal clamp(30px,3.4vw,48px)/1.12 Georgia;margin:12px 0}h2{font-size:28px;margin-top:24px}small{color:#ffdf9d;font-size:16px}nav{justify-content:flex-start;gap:10px;margin-top:14px}nav a{display:inline-block;min-height:44px;background:#ffdfa1;color:#331125;padding:13px 18px;border-radius:30px;font-weight:650;text-decoration:none}nav a+a{background:transparent;color:white;border:1px solid #ffdfa1}
.studio-action{display:block;width:min(100%,390px);margin-top:18px;padding:12px;text-align:center;border-radius:14px;background:#ffdfa1;color:#331125;font-size:18px;font-weight:700;line-height:1.35;text-decoration:none}
.studio-action span{display:block;font-size:14px;font-weight:500;margin-top:3px}.studio-action:hover{background:#ffeac2}
.studio-action+nav{width:min(100%,390px);gap:8px;margin-top:10px}.studio-action+nav a{flex:auto;text-align:center;border:1px solid #ffdfa1;background:transparent;color:#fff7ec;padding:11px 8px;border-radius:12px;font-size:15px}
.studio-action+nav a:hover{background:#ffffff14}
section{max-width:760px;padding-bottom:32px}li{margin:10px 0}.wording{display:inline-flex;align-items:center;min-height:44px;justify-content:center}a:focus-visible{outline:3px solid #da9531;outline-offset:4px}
@media(max-width:700px){header{font-size:14px;padding:12px 0}article{display:flex;flex-direction:column;gap:12px;text-align:center}video{width:min(100%,26svh)}h1{font-size:26px;margin:6px 0}nav{justify-content:center}nav a{padding:11px 13px;font-size:14px}p{margin:10px 0}
.studio-action{margin:12px auto 0;font-size:16px;padding:10px 6px}.studio-action span{font-size:13px}.studio-action+nav{margin:8px auto 0}.studio-action+nav a{font-size:14px;padding:10px 6px}}
@media(max-width:359px){.studio-action+nav a{padding:10px 4px;font-size:13px}video{width:min(100%,24svh)}}
/* Leave the consent choices, player and invitation options visible together. */
@media(max-width:700px) and (max-height:900px) {
 body:has(>aside[aria-label="Optional shop analytics"]) article{display:grid;grid-template-columns:minmax(0,clamp(132px,37vw,180px)) minmax(0,1fr);gap:12px;padding:12px;align-items:center}
 body:has(>aside[aria-label="Optional shop analytics"]) article>div{display:contents}
 body:has(>aside[aria-label="Optional shop analytics"]) video{grid-area:1/1/3/2;width:100%}
 body:has(>aside[aria-label="Optional shop analytics"]) small{grid-area:1/2;align-self:end;font-size:13px;text-align:left}
 body:has(>aside[aria-label="Optional shop analytics"]) h1{grid-area:2/2;align-self:start;text-align:left;font-size:clamp(19px,5.9vw,29px);overflow-wrap:anywhere;margin:0}
 body:has(>aside[aria-label="Optional shop analytics"]) :is(.studio-action,nav,p,.wording){grid-column:1/-1;margin-top:0}
}
</style></head><body><header><a href="/">SNERA</a><a href="/custom-greetings#occasion-directory">Browse all samples</a></header>
<main><article><video src="${file}" poster="${poster}" width="720" height="1280" controls muted playsinline preload="metadata" aria-label="${esc(name)}" aria-describedby="words"></video>
<div><small>${esc(label)}</small><h1>${esc(headline)}</h1>
${studioAction}
<nav aria-label="Request this design"><a href="${quote}">${custom ? 'Get a free custom quote' : 'Get a free quote'}</a><a href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${custom ? 'Ask on WhatsApp ↗' : 'WhatsApp ↗'}</a></nav>
<p>${esc(instruction)}</p>
<p>Silent sample with stock footage and fictional details.</p>
<a class="wording" href="#sample-wording">Read the wording ↓</a></div></article>
<section><h2 id="sample-wording">${esc(wordingQuestion)}</h2><p id="words">“${esc(transcript)}”</p>
${occasionTips[id]?'<h2>What details should I send?</h2><p>'+esc(occasionTips[id])+'</p>':''}<h2>When will my personalised video be ready?</h2><p>Include your preferred language and deadline. SNERA will confirm the price and delivery date before you order.</p>
${studioInfo}<h2>More samples</h2><ul>${related.slice(0,4).map(x=>'<li>'+link(x)+'</li>').join('')}</ul><a href="/custom-greetings">Explore the video gallery</a></section></main><script defer src="/snera-help.js?v=invite28"></script></body></html>`;
    fs.writeFileSync(outFile(route),doc);
    return {path:route,indexable:true,lastmod:custom?'2026-12-28':'2026-12-29',images:[poster],video};
  });
}

function writeSitemap(siteUrl, pages) {
  const base = (siteUrl || 'https://snera.in').replace(/\/+$/, '');
  const seen = new Set();
  const urls = [];
  for (const page of pages) {
    if (page.indexable === false || !page.path || seen.has(page.path)) continue;
    seen.add(page.path);
    const loc = page.path === '/' ? base : `${base}${page.path}`;
    const date = page.lastmod && new Date(page.lastmod);
    const lastmod = date && Number.isFinite(date.getTime()) ? `<lastmod>${date.toISOString().slice(0,10)}</lastmod>` : "";
    const images = (page.images || []).filter(u=>typeof u === "string" && /^https:\/\//i.test(u)).map(u=>`<image:image><image:loc>${xmlEscape(u)}</image:loc></image:image>`).join("");
    const v = page.video;
    const clip = v ? '<video:video><video:thumbnail_loc>'+xmlEscape(v.thumbnailUrl)+'</video:thumbnail_loc>'+
      '<video:title>'+xmlEscape(v.name)+'</video:title><video:description>'+xmlEscape(v.description)+'</video:description>'+
      '<video:content_loc>'+xmlEscape(v.contentUrl)+'</video:content_loc><video:duration>'+(Number.isSafeInteger(v.durationSeconds) && v.durationSeconds>0 ? v.durationSeconds : 25)+'</video:duration>'+
      '<video:publication_date>'+xmlEscape(v.uploadDate)+'</video:publication_date></video:video>' : '';
    const alternates = Object.entries(page.regionalLinks || {}).map(([language,url])=>
      '<xhtml:link rel="alternate" hreflang="'+xmlEscape(language)+'" href="'+xmlEscape(url)+'"/>').join('');
    urls.push(`  <url><loc>${xmlEscape(loc)}</loc>${lastmod}${alternates}${images}${clip}</url>`);
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n${urls.join('\n')}\n</urlset>\n`;
  fs.writeFileSync(path.join(BUILD, 'sitemap.xml'), xml);
  log(`sitemap.xml: ${urls.length} URLs`);
}

// Apache RewriteRule matches the decoded URL path. Accept legacy Unicode
// slugs (including registered trademarks), but never path separators or
// configuration metacharacters. Current destination paths stay strict.
function legacyPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/product/')) throw Error(`Invalid legacy path: ${value}`);
  const slug = decodeURIComponent(value.slice('/product/'.length));
  if (!/^[\p{L}\p{M}\p{N}_®™©-]+$/u.test(slug)) throw Error(`Unsafe legacy path: ${value}`);
  return '/product/' + slug;
}
function validateRedirects(manifest, paths) {
  const seen = new Map();
  for (const r of manifest.redirects || []) {
    const from = legacyPath(r.from);
    if (paths.has(from) || !paths.has(r.to) || !/^\/product\/[a-zA-Z0-9_-]+$/.test(r.to)) throw Error(`Invalid redirect: ${r.from} -> ${r.to}`);
    if (seen.has(from) && seen.get(from) !== r.to) throw Error(`Conflicting redirect: ${from}`);
    seen.set(from, r.to);
  }
  manifest.redirects = Array.from(seen, ([from, to]) => ({ from, to }));
  manifest.gone = [...new Set((manifest.gone || []).map(legacyPath))];
  for (const p of manifest.gone) if (paths.has(p) || seen.has(p)) throw Error(`Conflicting archived path: ${p}`);
}

function writeHtaccess(manifest) {
  const file = path.join(BUILD, '.htaccess');
  if (!fs.existsSync(file)) { log('no build/.htaccess found (public/.htaccess missing?) — 301/410 rules skipped'); return; }
  const esc = (p) => p.replace(/^\//, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const rules = [
    ...(manifest.redirects || []).map((r) => `RewriteRule ^${esc(r.from)}/?$ ${r.to} [R=301,L]`),
    ...(manifest.gone || []).map((p) => `RewriteRule ^${esc(p)}/?$ - [G,L]`),
  ];
  const block = `${BEGIN}\n${rules.join('\n')}\n${END}`;
  let content = fs.readFileSync(file, 'utf8');
  const re = new RegExp(`${BEGIN.replace(/[()]/g, '\\$&')}[\\s\\S]*?${END}`);
  content = re.test(content) ? content.replace(re, block) : content.replace('# @@PRERENDER_RULES@@', block);
  fs.writeFileSync(file, content);
  log(`.htaccess: ${manifest.redirects.length} × 301, ${manifest.gone.length} × 410`);
}

// Nginx serves `$uri.html` when an exact server redirect is absent. An
// immediate refresh also works with scripting disabled, without a second
// copy of the product. Existing server-side 301s take precedence.
function writeRedirectPages(manifest) {
  for (const { from, to } of manifest.redirects) {
    if (/^\/product\/(?:casesafe|carframe)-/i.test(from)) continue;
    // validateRedirects has checked both paths and the destination page.
    const file = outFile(from);
    const canonical = new URL(to, manifest.siteUrl).href;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '<!doctype html><html lang="en-IN"><head><meta charset="utf-8">' +
      '<title>Product moved | SNERA</title><link rel="canonical" href="' + xmlEscape(canonical) + '">' +
      '<script>if(location.search||location.hash)location.replace(' + JSON.stringify(to) + '+location.search+location.hash)</script>' +
      '<meta http-equiv="refresh" content="0;url=' + to + '"></head><body>' +
      '<p>This product has moved. <a href="' + to + '">View product on SNERA</a></p></body></html>');
  }
}

function checkStoreUrls(base, manifest) {
  const site = 'https://snera.in';
  if (base !== 'https://api.snera.in/api' && manifest.siteUrl !== site &&
      process.env.REACT_APP_API_URL !== 'https://api.snera.in/api') return;
  if (manifest.siteUrl !== site) throw Error('Unexpected public store origin');
  for (const page of manifest.pages) {
    if (/^\/product\/(?:casesafe|carframe)-/i.test(page.path) ||
        /casesafe(?:\.in|[-/])|cdn\.shopify\.com|netraa\.co\.in|onrender\.com/i.test(page.head + page.body)) {
      throw Error('Unexpected old supplier reference on ' + page.path);
    }
    for (const image of page.images || []) {
      if (!/^https:\/\/(?:(?:cdn|api|www)\.)?snera\.in\//i.test(image)) {
        throw Error('Unexpected image origin on ' + page.path);
      }
    }
  }
}

// Upgrade the CRA shell before it is copied into any generated page. Keep
// verification tags and the rest of the public template exactly as supplied.
function updateShellImages(file) {
  if (!fs.existsSync(file)) return;
  const html = fs.readFileSync(file, 'utf8');
  const upgraded = html
    .replace(/<link\b[^>]*href=["']?\/favicon\.ico\b[^>]*>/gi, '')
    .replace(/(logo512|favicon-16x16|favicon-32x32|apple-touch-icon)\.png/g, '$1.webp')
    .replace(/\/images\/og-share\.jpg/g, '/images/og-share.webp')
    .replace(/(<link\b[^>]*\btype=["']?)image\/png/gi, '$1image/webp')
    .replace(/(<meta\b[^>]*og:image:type[^>]*content=["']?)image\/jpeg/gi, '$1image/webp');
  if (html !== upgraded) fs.writeFileSync(file, upgraded);
}

(async () => {
  for (const file of ['index.html', '_shell.html']) updateShellImages(path.join(BUILD, file));
  if (String(process.env.PRERENDER_SKIP).toLowerCase() === 'true') return STRICT ? bail('PRERENDER_SKIP conflicts with strict build') : log('skipped (PRERENDER_SKIP=true)');
  if (!fs.existsSync(path.join(BUILD, 'index.html'))) return bail('build/index.html not found — run `npm run build` first');
  // Reuse the shop's consent-gated tag on static, public film pages.
  fs.copyFileSync(path.join(__dirname, '../src/utils/shopAnalytics.js'), path.join(BUILD, 'digital-analytics.js'));
  const base = apiBase();
  if (!base) return bail('no API URL (set PRERENDER_API_URL or REACT_APP_API_URL)');

  log(`fetching ${base}/seo/manifest`);
  let manifest;
  try { manifest = await fetchManifest(base); } catch (err) { return bail(`API unreachable: ${err.message}`); }
  if (!manifest || !Array.isArray(manifest.pages) || !manifest.pages.length) return bail('manifest was empty');

  const shellPath = path.join(BUILD, '_shell.html');
  if (!fs.existsSync(shellPath)) fs.copyFileSync(path.join(BUILD, 'index.html'), shellPath);
  const original = fs.readFileSync(shellPath, 'utf8').replace(/<script id="snera-(?:topics|menu|related|spotlight|gifts)" type="application\/json">[\s\S]*?<\/script>/g, '');
  const template = prepareShell(original);
  const renderer = rendererForBuild();
  if (renderer?.SNAPSHOT_VERSION && manifest.snapshotVersion !== renderer.SNAPSHOT_VERSION &&
      manifest.pages.some(p => p.path.startsWith('/product/'))) {
    manifest = await refreshCatalogue(base, manifest, renderer);
  }

  // Give non-JS visitors the same active designs as the shop gallery.
  // Never replace the directory link or block the store build during studio downtime.
  const videoDesigns = [];
  const gallery = manifest.pages.find(p => p.path === '/collection/digital-video-invitations' && p.indexable);
  if (gallery && manifest.siteUrl.replace(/\/$/,'') === 'https://snera.in') {
    try {
      const studio = 'https://snera.in/invitations/';
      const response = await fetch(studio+'api/templates', {signal:AbortSignal.timeout(6000),redirect:'error'});
      if (!response.ok) throw Error('Studio catalogue HTTP '+response.status);
      const { templates } = await response.json();
      const active = templates.filter(t=>t?.active !== false && typeof t?.id==='string' && typeof t.name==='string' && /^[a-z0-9-]+$/.test(t.id))
        .filter((t,i,rows)=>rows.findIndex(x=>x.id===t.id)===i);
      const items = active.map((t,i)=>({'@type':'ListItem',position:i+1,name:t.name,url:studio+'create-'+t.id+'.html'}));
      for(const [i,t] of active.entries()) videoDesigns.push({
        name:t.name,occasion:t.category,startingLanguage:t.language,url:items[i].url
      });
      if (items.length) {
        const question = 'Can I make a Hindi wedding invitation for WhatsApp?';
        const answer = 'Yes. Search for “Hindi wedding”, open a design and add your names, dates and venue in Hindi. Play the free preview to check spelling and timing. The paid download is an HD MP4.';
        const guide = '<h2>'+question+'</h2><p>'+answer+'</p><a lang="hi" href="/invitations/hindi-invitation-maker.html">हिंदी में शादी का निमंत्रण बनाएं →</a>';
        const list = items.map(t=>'<li><a href="'+t.url+'">'+t.name.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</a></li>').join('');
        gallery.body = gallery.body.replace('</main>',()=>guide+'<details><summary>Browse '+items.length+' video designs</summary><ul>'+list+'</ul></details></main>');
        const schema = {'@context':'https://schema.org','@type':'ItemList',name:'Video invitation designs',subjectOf:{'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}},numberOfItems:items.length,itemListElement:items};
        gallery.head += '<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>';
      }
    } catch (error) { log('Using permanent studio links: '+error.message); }
  }

  // /custom landing pages replace any generic entry of the same path
  const custom = customPages(renderer, manifest.pages);
  const customPaths = new Set(custom.map((c) => c.path));
  manifest.pages = [...manifest.pages.filter((p) => !customPaths.has(p.path)), ...custom];
  // Blog posts come from the previous API release while the new catalogue builds.
  for (const page of manifest.pages) {
    if (page.path === '/blog') page.head = page.head.replaceAll('Fashion & Style Blog | SNERA','Fashion, Gifts & Style Blog | SNERA').replaceAll('Fashion &amp; Style Blog | SNERA','Fashion, Gifts &amp; Style Blog | SNERA');
    if (page.path === '/blog/why-snera-isnt-just-another-clothing-brand') page.head = page.head.replaceAll('SNERA: Premium Oversized T-Shirts That Tell Your Story | SNERA','Oversized T-Shirts That Tell Your Story | SNERA');
  }
  checkStoreUrls(base, manifest);
  if (renderer?.attachProductAliases) manifest = renderer.attachProductAliases(manifest);

  const weddingModule=path.join(__dirname,'wedding-pages.cjs');
  const weddings=fs.existsSync(weddingModule)?require(weddingModule):null;
  const weddingPages=weddings?weddings.render(BUILD,manifest.siteUrl.replace(/\/$/,'')):[];
  // The wording tool is a standalone document with a client-side composer.
  // Keep it out of the SPA shell and validate its path against the catalogue.
  const messageModule=path.join(__dirname,'wedding-message.cjs');
  if(weddings) weddingPages.push(require(messageModule).render(BUILD,manifest.siteUrl.replace(/\/$/,'')));
  // The standalone service page uses real links even before JavaScript loads.
  const hasGreetings = fs.existsSync(outFile('/custom-greetings'));
  if (hasGreetings) weddingPages.push({path:'/custom-greetings',indexable:true,lastmod:'2026-12-28'});
  if (hasGreetings) weddingPages.push(...watchPages(manifest.siteUrl.replace(/\/$/,'')));
  const dailyModule=path.join(__dirname,'daily-use.cjs');
  if(fs.existsSync(dailyModule)) require(dailyModule).add(manifest,BUILD);
  const paths = new Set(weddingPages.map(p=>p.path));
  for (const page of manifest.pages) {
    if (!/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(page.path) || paths.has(page.path)) throw Error(`Invalid or duplicate page path: ${page.path}`);
    paths.add(page.path);
    if (page.indexable !== false) {
      const expected = manifest.siteUrl.replace(/\/+$/, '') + (page.path === '/' ? '' : page.path);
      const canonical = [...page.head.matchAll(/<link rel="canonical" href="([^"]+)"/g)];
      if (canonical.length !== 1 || canonical[0][1] !== expected || /<meta name="robots" content="[^"]*noindex/i.test(page.head)) throw Error(`Noncanonical or noindex sitemap candidate: ${page.path}`);
    }
  }
  validateRedirects(manifest, paths);
  const navigation = discoveryLinks(manifest);
  const catalogue = manifest.pages.filter(p=>p.indexable && p.directoryName && p.path.startsWith('/product/'))
    .map(p=>[p.directoryCategory || 'Other products', p.directoryName, p.path])
    .sort((a,b)=>a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const serialized = JSON.stringify(catalogue).replace(/</g, '\\u003c');
  fs.writeFileSync(path.join(BUILD, 'shop-directory.json'), serialized);
  // Public destinations and questions only. Prices, availability and answers
  // stay on their source pages so a stale directory cannot quote an old offer.
  const sources = manifest.pages.filter(p => p.indexable === true && p.directoryName &&
    /^\/product\/[a-z0-9_-]+$/i.test(p.path)).map(p => {
    const url = manifest.siteUrl.replace(/\/$/,'') + p.path;
    const questions = (p.answerLinks || []).filter(([q, id]) =>
      q && /^answer-[a-z0-9-]+$/.test(id) && p.body.includes('id="' + id + '"'))
      .map(([question,id]) => ({question, url:url + '#' + id}));
    return {name:p.directoryName, category:p.directoryCategory, url, summary:p.sourceSummary, image:p.sourceImage, editorialRevision:p.sourceUpdated, questions};
  });
  const weddingDesigns = weddings ? require('../src/data/weddingSites.json')
    .filter(d=>paths.has('/wedding-websites/'+d.slug))
    .map(d=>({name:d.name, style:d.label, question:d.q, url:manifest.siteUrl.replace(/\/$/,'')+'/wedding-websites/'+d.slug})) : [];
  const digital = fs.existsSync(path.join(__dirname,'digital-market.cjs')) ? require('./digital-market.cjs') : null;
  const origin = (manifest.siteUrl || 'https://snera.in').replace(/\/+$/,'');
  const stlPage = manifest.pages.find(p=>p.indexable && p.path==='/stl-files');
  const kitPath = '/stl-files/hanuman-chalisa-mini-book';
  const kit = manifest.pages.find(p=>p.indexable && p.path===kitPath);
  const stlSource = p=>({
    url:origin + p.path, questions:p.stlQuestions || [],
    linkedQuestions:(p.stlAnswerLinks || []).filter(([q,id])=>
      q && /^answer-[a-z0-9-]+$/.test(id) && p.body.includes('id="'+id+'"'))
      .map(([question,id])=>({question,url:origin+p.path+'#'+id}))
  });
  // Pocket 5 has a standalone canonical page and its own digital checkout.
  const pocket5 = {
    path:'/stl-files/pocket-5-cable-winder', indexable:true, lastmod:'2027-01-01',
    images:['closed.webp','open.webp','inside.webp','dial.webp','assembly.gif'].map(view=>origin+'/demos/pocket5-snap/'+view)
  };
  const cubeKit = manifest.pages.find(p=>p.indexable && p.path==='/stl-files/hanuman-chalisa-photo-cube');
  const gravityKit = manifest.pages.find(p=>p.indexable && p.path==='/stl-files/gravity-phone-holder-v2');
  const stlDesign = stlPage ? {...stlSource(stlPage), ...stlPage.stlService,
    questions:stlPage.stlQuestions || require('../src/data/stl.json').questions.map(([question])=>question),
    guides:manifest.pages.filter(p=>p.indexable && p.path!==kitPath && p!==gravityKit && p!==cubeKit && p.path.startsWith('/stl-files/') && p.stlQuestions)
      .map(stlSource)} : null;
  const internationalDigital = digital && {
    store:'SNERA',language:'en',market:'Outside India',delivery:'Digital only',
    pricing:'Ask SNERA on WhatsApp for a quote in your currency.',products:digital.sourcePages(origin)
  };
  if (internationalDigital) fs.writeFileSync(path.join(BUILD,'digital-sources.json'),JSON.stringify(internationalDigital));
  fs.writeFileSync(path.join(BUILD, 'product-sources.json'), JSON.stringify({
    dailyDesigns:manifest.pages.filter(p=>p.path.startsWith('/stl-files/daily-use-') && p.video)
      .map(p=>({url:origin+p.path, ...p.daily, demo:p.demo, video:p.video.contentUrl,
        status:'Design concept. Enquiries only. File creation and physical testing pending.',delivery:'STL by quote. Printed product enquiries in India only.'})),
    store:'SNERA', language:'en-IN', market:'India', currency:'INR', products:sources, videoDesigns, weddingDesigns, stlDesign,
    photoCube:cubeKit ? {name:'Hanuman Chalisa V3 photo cube keychain STL and 3MF',...stlSource(cubeKit),price:cubeKit.kitPrice,nozzle:'0.4 mm',licence:'Personal',physicalProduct:origin+'/product/jai-shri-ram-hanuman-folding-photo-cube-keychain'} : null,
    gravityKit:gravityKit ? {name:'Gravity phone holder V2 STL and 3MF', ...stlSource(gravityKit), price:gravityKit.kitPrice,
      format:'Personal-use digital ZIP', status:'CAD prototype, hardware and assembly required'} : null,
    cableWinder:{name:'Pocket 5 cable winder and SIM card organiser STL',url:origin+pocket5.path,
      format:'Personal-use ZIP with six STL parts, two fit samples and instructions', price:300, currency:'INR',
      status:'Snap-fit CAD prototype, physical test pending', delivery:'Download after verified payment in India',
      image:pocket5.images[0], images:pocket5.images, animation:pocket5.images[4], nozzle:'0.4 mm', material:'PETG',
      cable:'1 m flexible 3.2 mm USB-C lead. Both plugs stay outside.'},
    digitalKit:kit ? {name:'Hanuman Chalisa Mini Book STL and 3MF files',...stlSource(kit)} : null,
    internationalDigital
  }));
  // Reciprocal en-IN, en and fallback URLs for these pairs live together in the
  // main XML sitemap, including the wedding page run by the separate Studio.
  const regionalPaths = new Set(Object.values(digital?.regions || {}));
  const withTopics = html => html.replace('</head>', () => navigation + '</head>');
  const shell = withTopics(template);
  const home = await homeSnapshot(base);
  // CRA's deferred entry reads these JSON blocks after parsing. Keep the
  // large payload after the visual content, outside the React mount point.
  const homeShell = template.includes('</body>') && !/<script[^>]+async[^>]+main\./.test(template)
    ? template.replace('</body>', () => navigation + home + '</body>')
    : shell.replace('</head>', () => home + '</head>');
  fs.writeFileSync(shellPath, withTopics(original));
  let n = 0;
  for (const page of manifest.pages) {
    const file = outFile(page.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const pageData=page.path==='/'&&weddings?{...page,body:page.body.replace('</main>',weddings.links+'</main>')}:page;
    const pageShell = page.path === '/shop'
      ? shell.replace('</head>', () => '<script id="snera-directory" type="application/json">' + serialized + '</script></head>')
      : page.path === '/' ? homeShell : shell;
    const publicBody = hasGreetings && page.indexable && typeof pageData.body === 'string' && page.path !== '/contact'
      ? pageData.body.replace('</main>','<p><a href="/custom-greetings">Request a custom video greeting or invitation</a></p></main>')
      : pageData.body;
    const head = regionalPaths.has(page.path)
      ? pageData.head.replace(/<link rel="alternate" hreflang="(?:en-IN|x-default)"[^>]*>/gi,'')
      : pageData.head;
    const rendered = inject(pageShell, {...pageData,head,body:publicBody});
    fs.writeFileSync(file, page.path === '/' ? firstHome(rendered, home, manifest) : rendered);
    n += 1;
  }
  writeHtaccess(manifest);
  writeRedirectPages(manifest);
  const filmLinks = weddingPages.filter(p=>p.video).map(p=>'- ['+p.video.name+']('+p.video.url+')');
  const guide = path.join(BUILD, 'llms.txt');
  if (filmLinks.length && fs.existsSync(guide)) {
    const heading = '\n## Watch invitation and greeting samples\n';
    fs.writeFileSync(guide, fs.readFileSync(guide,'utf8').split(heading)[0] + heading + '\n' + filmLinks.join('\n') + '\n');
  }
  const overseas = digital ? digital.render(BUILD,origin) : [];
  const sitemapPages = [...manifest.pages,...weddingPages,...overseas,pocket5];
  if (digital) digital.prepareRegions(sitemapPages,origin);
  writeSitemap(origin, sitemapPages);
  log(`✓ wrote ${n} pre-rendered pages (${manifest.pages.filter((p) => p.path.startsWith('/product/')).length} products)`);
})().catch((err) => bail(err.stack || err.message));

