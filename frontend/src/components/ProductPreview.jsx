import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './ProductPreview.css';

const Preview = createContext(null);

// Retain only the public snapshot for this exact self-canonical detail page.
export function takeProductPreview(root, pathname) {
  const path = pathname.replace(/\/$/, '');
  const kind = path.match(/^\/(product|blog|collection|custom)\/[a-z0-9_-]+$/i)?.[1];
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
  const container = useRef(null);
  useLayoutEffect(() => {
    // Move the original read-only article without parsing HTML again. Buying
    // remains unavailable until live stock, options and prices are confirmed.
    if (preview) container.current.replaceChildren(preview.article);
  }, [preview]);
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
