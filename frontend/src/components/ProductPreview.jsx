import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { fmt } from '../utils/api';
import './ProductPreview.css';

const Preview = createContext(null);

// Retain only the public snapshot for this exact self-canonical detail page.
export function takeProductPreview(root, pathname) {
  const path = pathname.replace(/\/$/, '');
  const kind = path === '/stl-files/hanuman-chalisa-mini-book' ? 'kit' : path.match(/^\/(product|blog|collection|custom)\/[a-z0-9_-]+$/i)?.[1];
  if (!kind) return null;
  const canonical = document.head.querySelector('link[data-prerender][rel="canonical"]');
  if (canonical?.href !== 'https://snera.in' + path) return null;
  const article = root.querySelector(['product','blog'].includes(kind) ? '#seo-snapshot > main > article' : '#seo-snapshot > main');
  if (!article?.querySelector('h1')?.textContent.trim()) return null;

  // Adopt the prerendered tags as Helmet's initial server output. Its first
  // commit reconciles these tags in place, including on a confirmed 404.
  const tags = [...document.head.querySelectorAll('[data-prerender]')];
  for (const tag of tags) {
    tag.removeAttribute('data-prerender');
    if (tag.tagName !== 'TITLE') tag.setAttribute('data-rh', 'true');
  }
  return { path, kind, article, tags, title: document.title };
}

// One static article serves the whole group. Match only an exact offer in
// this page's own JSON-LD. Never echo an option or a price from the query.
function showLinkedOffer({ path, article, tags }, search) {
  const params = new URLSearchParams(search);
  const keys = ['colour', 'size'].filter(key => params.has(key));
  if (!keys.length || keys.some(key => params.getAll(key).length !== 1)) return;
  const canonical = 'https://snera.in' + path;
  const url = canonical + '?' + keys.map(key => key + '=' + encodeURIComponent(params.get(key))).join('&');
  const original = article.querySelector(':scope > p > strong:first-child')?.parentElement;
  if (!original?.textContent.startsWith('₹')) return;

  for (const tag of tags) {
    if (tag.tagName !== 'SCRIPT' || tag.type !== 'application/ld+json') continue;
    let group;
    try { group = JSON.parse(tag.textContent); } catch { continue; }
    if (group?.['@type'] !== 'ProductGroup' || group['@id'] !== canonical + '#product' ||
        !Array.isArray(group.hasVariant)) continue;
    const matches = group.hasVariant.filter(item => item?.offers?.url === url);
    if (matches.length !== 1) return;
    const { name, image, offers } = matches[0];
    const prefix = group.name + ' – ';
    if (typeof name !== 'string' || !name.startsWith(prefix) || !name.slice(prefix.length).trim() ||
        offers.priceCurrency !== 'INR' || !Number.isFinite(offers.price) || offers.price <= 0 ||
        !['https://schema.org/InStock', 'https://schema.org/OutOfStock'].includes(offers.availability)) return;

    const line = document.createElement('p');
    const price = document.createElement('strong');
    price.textContent = fmt(offers.price);
    const stock = offers.availability.endsWith('/InStock') ? 'In stock' : 'Out of stock';
    line.append(name.slice(prefix.length) + ' · ', price, ' · ' + stock);
    original.replaceWith(line);

    const cover = article.querySelector('img');
    let selected;
    if (cover && typeof image === 'string' && image !== cover.src &&
        /^https:\/\/(?:snera\.in\/(?:studio|catalogue)|cdn\.snera\.in\/images)\/[\w.-]+\.webp$/.test(image)) {
      selected = cover.cloneNode();
      selected.src = image;
      selected.alt = name;
      cover.replaceWith(selected);
    }
    // The same slug can receive a different option while the API is pending.
    return () => {
      line.replaceWith(original);
      selected?.replaceWith(cover);
    };
  }
}

export function ProductPreviewProvider({ initial, children }) {
  const { pathname } = useLocation();
  const [preview, setPreview] = useState(initial);
  const current = preview && preview.path === pathname.replace(/\/$/, '') ? preview : null;
  useLayoutEffect(() => {
    if (!preview || current) return;
    // A visitor can leave before Helmet (or even the product chunk) mounts.
    // Drop the original nodes only, never the next route's own tags.
    for (const tag of preview.tags) if (tag.tagName !== 'TITLE') tag.remove();
    if (document.title === preview.title) document.title = 'SNERA';
    setPreview(null);
  }, [current, preview]);
  return <Preview.Provider value={current}>{children}</Preview.Provider>;
}

export function ProductPreview({ retry, children }) {
  const preview = useContext(Preview);
  const { search } = useLocation();
  const container = useRef(null);
  useLayoutEffect(() => {
    // Move the original read-only article without parsing HTML again. Buying
    // remains unavailable until live stock, options and prices are confirmed.
    if (!preview) return;
    container.current.replaceChildren(preview.article);
    if (preview.kind === 'product') return showLinkedOffer(preview, search);
  }, [preview, search]);
  if (!preview) return children;
  return (
    <div className="snera-product-preview">
      {retry ? (
        <div role="alert">
          {preview.kind === 'product' ? 'Showing a saved preview. Refresh prices and options before ordering.' : 'Showing the saved page while live data is unavailable.'}{' '}
          <button type="button" className="ap-btn" onClick={retry}>Try again</button>
        </div>
      ) : <p role="status">{preview.kind === 'product' ? 'Checking current prices and options…' : 'Loading the latest details…'}</p>}
      <div ref={container}/>
    </div>
  );
}
