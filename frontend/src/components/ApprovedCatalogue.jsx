import React, { memo, useRef, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import API, { fmt, getImageUrl } from '../utils/api';

export const thumb = p => getImageUrl(
  p?.homepageImage || p?.images?.[0] || p?.colorGroups?.[0]?.images?.[0] || p?.designColors?.[0]?.image
);
export const collectionUrl = c => `/collection/${c.slug}`;

// Navbar, footer and filters share the same public list, even when a page
// loads asynchronously. A later mount can refresh every copy in one request.
const listeners = new Set();
let collections = [];
let freshUntil = 0;
let pending;

function subscribe(listener) {
  listeners.add(listener);
  if (!pending && Date.now() >= freshUntil) {
    const controller = new AbortController();
    pending = controller;
    API.get('/collections', { params: { view: 'nav' }, signal: controller.signal })
      .then(({ data }) => {
        const rows = data?.collections ?? data;
        if (controller.signal.aborted || !Array.isArray(rows)) return;
        collections = rows;
        freshUntil = Date.now() + 60_000;
        listeners.forEach(notify => notify());
      })
      .catch(() => { /* Preserve the last good navigation list. Retry on the next mount. */ })
      .finally(() => {
        if (pending === controller) pending = undefined;
      });
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    // Allow a same-turn remount (including React Strict Mode) to reuse the request.
    Promise.resolve().then(() => {
      if (listeners.size) return;
      pending?.abort();
      pending = undefined;
      collections = [];
      freshUntil = 0;
    });
  };
}

const snapshot = () => collections;
export function useCollections() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export const Card = memo(function Card({ p }) {
  const url = `/product/${p.slug}`;
  const photo = thumb(p);
  return (
    <article className="ap-card">
      <Link className="ap-photo" to={url}>
        {photo ? <img src={photo} alt={p.name} loading="lazy" decoding="async" width="250" height="250"/> : <span>Image unavailable</span>}
      </Link>
      <div className="ap-in">
        <h3><Link to={url}>{p.name}</Link></h3>
        <div className="ap-price"><b>{fmt(p.price)}</b>{p.comparePrice > p.price && <s>{fmt(p.comparePrice)}</s>}</div>
        <Link className="ap-add" to={url}>View &amp; order</Link>
      </div>
    </article>
  );
});

export const Rail = memo(function Rail({ c, products }) {
  const ref = useRef(null);
  const url = c.url || collectionUrl(c);
  return (
    <section className="ap-section">
      <div className="ap-sh">
        <div><h2>{c.name}</h2><p>{c.description || `Explore our ${c.name.toLowerCase()} collection.`}</p></div>
        <Link to={url}>View all →</Link>
        <div className="ap-arrows">
          {[-1, 1].map(n => (
            <button key={n} aria-label={n < 0 ? 'Previous products' : 'Next products'}
              onClick={() => ref.current?.scrollBy({ left: n * ref.current.clientWidth, behavior: 'smooth' })}>
              {n < 0 ? '‹' : '›'}
            </button>
          ))}
        </div>
      </div>
      <div className="ap-track" ref={ref} tabIndex={0}>
        {products.map(p => <Card key={p._id || p.slug} p={p}/>)}
        <Link className="ap-more" to={url}>View more →</Link>
      </div>
    </section>
  );
});
