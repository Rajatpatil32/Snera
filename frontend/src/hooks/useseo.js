// The store and WebSite identities live in public/index.html. Keep those stable
// across SPA navigations. Only page-specific markup is managed by Helmet.
const SITE = 'https://snera.in';

function pathFor(raw) {
  const url = new URL(raw || '/', SITE);
  const page = url.searchParams.get('page');
  const list = url.pathname === '/shop' || url.pathname.startsWith('/collection/');
  return url.pathname + (list && /^[1-9]\d*$/.test(page) && Number(page) > 1 ? '?page=' + page : '');
}

export function breadcrumbSchema(crumbs = []) {
  if (crumbs.length < 2 || !crumbs.every(c => c.name && c.url)) return null;
  const items = crumbs.map((c, i) => ({
    '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + pathFor(c.url),
  }));
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    '@id': items[items.length - 1].item + '#breadcrumb',
    itemListElement: items,
  };
}

export default function useSEO({
  type = 'webpage', productJsonLd = null, primaryImage = null, breadcrumbs = [], pageUrl = '/',
  pageName = 'SNERA', pageDescription = '', datePublished, dateModified, webPageType = 'WebPage',
}) {
  const trail = breadcrumbSchema(breadcrumbs);
  const url = SITE + pathFor(pageUrl);
  const isProduct = type === 'product' && productJsonLd;
  const page = {
    '@context': 'https://schema.org',
    '@type': pageUrl === '/contact' ? 'ContactPage' : pageUrl === '/about' ? 'AboutPage' : webPageType,
    '@id': url + '#webpage',
    url, name: pageName, description: pageDescription, inLanguage: 'en-IN',
    isPartOf: { '@id': SITE + '/#website' },
    publisher: { '@id': SITE + '/#organization' },
    ...(pageUrl === '/about' && { mainEntity: { '@id': SITE + '/#organization' } }),
    ...(trail && { breadcrumb: { '@id': trail['@id'] } }),
    ...(isProduct && productJsonLd['@id'] && { mainEntity: { '@id': productJsonLd['@id'] } }),
    ...(isProduct && primaryImage?.url && { primaryImageOfPage: {
      '@type':'ImageObject', url:primaryImage.url, contentUrl:primaryImage.url, caption:primaryImage.alt,
    } }),
    ...(isProduct && datePublished && { datePublished }),
    ...(isProduct && dateModified && { dateModified }),
  };
  // Prices, variant URLs and availability are owned by the same server code
  // as the static HTML. Never invent an offer when that data isn't available.
  return [page, trail, isProduct && productJsonLd].filter(Boolean);
}
