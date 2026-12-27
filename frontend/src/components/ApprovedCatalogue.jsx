import { collectionLabel } from '../utils/collectionLabel';
import './TeePreview.css';
import GiftIcon from './GiftIcon';
import React, { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import API, { fmt, getImageUrl } from '../utils/api';

export const thumb = p => getImageUrl(
  p?.homepageImage || p?.images?.[0] || p?.colorGroups?.[0]?.images?.[0] || p?.designColors?.[0]?.image
);
export const collectionUrl = c => `/collection/${c.slug}`;
export const nfcUrl = '/collection/gifts?section=nfc';
export const keychainsUrl = '/collection/gifts?section=keychains';
export const PAGE_SIZE = 24;

// Keep navigation usable without JS and give each unfiltered page one URL.
export function pageNumber(params) {
  const value = Number(params.get('page'));
  return Number.isInteger(value) && value > 0 && value <= 10000 ? value : 1;
}

export function pageUrl(path, page, params) {
  const next = new URLSearchParams(params);
  if (page > 1) next.set('page', String(page));
  else next.delete('page');
  const query = next.toString();
  return query ? `${path}?${query}` : path;
}

export function productList(products, total, page) {
  return {
    '@type': 'ItemList',
    numberOfItems: total,
    itemListElement: products.map((p, index) => ({
      '@type': 'ListItem',
      position: (page - 1) * PAGE_SIZE + index + 1,
      url: p.prices ? `https://snera.in${p.path}` : `https://snera.in/product/${p.slug}`,
      name: p.name,
    })),
  };
}

// The build embeds only the available topic collections. A missing or old
// snapshot should still render the normal catalogue without a second request.
const parsedTopics = new WeakMap();
export function readTopics(id = 'snera-topics') {
  const source = typeof document !== 'undefined' && document.getElementById(id);
  if (!source) return [];
  if (parsedTopics.has(source)) return parsedTopics.get(source);
  const topics = [];
  try {
    const rows = JSON.parse(source.textContent);
    if (!Array.isArray(rows)) return topics;
    const seen = new Set();
    for (const row of rows) {
      const { slug, name } = row || {};
      if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
          typeof name !== 'string' || !name.trim() || seen.has(slug)) continue;
      seen.add(slug);
      const topic = { slug, name: name.trim() };
      if (id === 'snera-related' && Array.isArray(row.related)) topic.related = row.related;
      topics.push(topic);
    }
  } catch { /* Ignore invalid embedded data. */ }
  parsedTopics.set(source, topics);
  return topics;
}

const isFrameTopic = topic => /^browse-[a-z0-9-]+-car-frames$/.test(topic.slug);

export function FrameShortcuts({ showDevotional = false } = {}) {
  const frames = readTopics().filter(isFrameTopic);
  if (!frames.length && !showDevotional) return null;
  return (
    <nav className="sn-gift-shortcuts" aria-label={showDevotional ? 'Browse frames' : 'Browse car frames'}>
      {showDevotional && <Link to="/collection/3d-car-frames?section=devotional">Devotional frames</Link>}
      {frames.map(topic => <Link key={topic.slug} to={collectionUrl(topic)}>{topic.name}</Link>)}
    </nav>
  );
}

export function CollectionShortcuts({ slug, destination = path => path }) {
  const groups = readTopics('snera-related');
  const current = groups.find(group => group.slug === slug);
  const frames = '3d-car-frames';
  const department = groups.find(group =>
    [frames, 'phone-cases-accessories'].includes(group.slug) &&
    (group.slug === slug || group.related?.includes(slug)));
  const parent = department?.slug;
  const matches = department?.related || current?.related || [];
  const links = groups.filter(group => matches.includes(group.slug));
  const child = parent && parent !== slug;
  if (!links.length && !child && slug !== frames) return null;
  const car = parent === frames || slug === frames;
  const options = car && !links.length ? readTopics().filter(isFrameTopic) : links;
  if (!child && !options.length) return null;
  return (
    <nav className="sn-gift-shortcuts" aria-label={car ? 'Browse car frames' : 'Related collections'}>
      {child && <Link to={destination(collectionUrl(department))}>{car ? 'All frames' : collectionLabel(department.name)}</Link>}
      {child && car && <Link to={destination(collectionUrl(department), 'devotional')}>Devotional frames</Link>}
      {options.map(group => <Link key={group.slug} to={destination(collectionUrl(group))}
        aria-current={group.slug === slug ? 'page' : undefined}
        style={group.slug === slug ? {fontWeight:700,textDecoration:'underline'} : undefined}>
        {collectionLabel(group.name)}
      </Link>)}
    </nav>
  );
}

export function ShopByInterest({ matches, framesShown = false } = {}) {
  const related = matches && readTopics('snera-related');
  const links = (related?.length ? related : readTopics()).filter(topic => (!matches || matches.includes(topic.slug)) &&
    (!framesShown || !isFrameTopic(topic)));
  if (!links.length) return null;
  return (
    <nav aria-labelledby="interest-heading" style={{ margin: '2rem 0' }}>
      <div className="ap-sh" style={{ marginBottom: 0 }}>
        <h2 id="interest-heading" style={{ fontSize: 'clamp(24px, 3vw, 32px)' }}>{matches ? 'Related collections' : 'Shop by interest'}</h2>
      </div>
      <div className="ap-links" style={{ margin: '12px 0' }}>
        {links.map(topic => (
          <Link key={topic.slug} to={collectionUrl(topic)}
            style={{ padding: '9px 14px', background: 'var(--sand)', borderRadius: 6, color: 'var(--accent)' }}>
            {topic.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}

// Navbar, footer and filters share the same public list, even when a page
// loads asynchronously. A later mount can refresh every copy in one request.
const listeners = new Set();
// Paint the published menu immediately, then refresh it from the active collection API.
function initialMenu() {
  try {
    const rows = JSON.parse(document.getElementById('snera-menu')?.textContent || '[]');
    return Array.isArray(rows) ? rows.filter(c => c?.name && c.slug && c.isActive !== false) : [];
  } catch { return []; }
}
let collections = initialMenu();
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
        collections = rows.filter(c => c.isActive !== false);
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
      collections = initialMenu();
      freshUntil = 0;
    });
  };
}

const snapshot = () => collections;
export function useCollections() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

// Remount the same image once after a transient failure. A changed photo
// gets a new component so it cannot inherit another product's error.
function CardPhoto({ photo, name, priority }) {
  const [phase, setPhase] = useState('initial');
  useEffect(() => {
    if (phase !== 'waiting') return;
    const timer = setTimeout(() => setPhase('retry'), 1500);
    return () => clearTimeout(timer);
  }, [phase]);
  if (phase === 'waiting') return <span>Loading image…</span>;
  if (phase === 'failed') return <span>Image unavailable</span>;
  return <img src={photo} style={{objectFit:'contain'}} alt={name} loading={priority?'eager':'lazy'} fetchpriority={priority?'high':'auto'} decoding="async" width="250" height="250"
    onError={() => setPhase(phase === 'initial' ? 'waiting' : 'failed')}/>;
}

export const Card = memo(function Card({ p, priority=false }) {
  const url = p.prices ? p.path : `/product/${p.slug}`;
  const photo = thumb(p);
  const action = p.slug==='personalized-video-invitation' ? 'Preview free'
    : /converter|cover|phone case/i.test(p.name) ? 'Check fit'
    : /\btee\b|t-shirt/i.test(p.name) ? 'View sizes' : 'View & order';
  // Compact cards only include a second image for the tee preview.
  const second = p.images?.[1];
  const front = second && (!p.category || p.category === 'Just Mind Things' || p.category === 'Anime') &&
    photo === getImageUrl(p.images[0]) && second !== p.images[0] ? getImageUrl(second) : null;
  const [loaded, setLoaded] = useState(null);
  const [held, setHeld] = useState(false);
  const [hover, setHover] = useState(false);
  const touch = useRef(null);
  const ignoreClickUntil = useRef(0);
  const ready = front && loaded === front;

  function release(cancelled) {
    const press = touch.current;
    if (!press) return;
    if (!cancelled && press.preview && performance.now() - press.start >= 240) {
      ignoreClickUntil.current = performance.now() + 650;
    }
    touch.current = null;
    setHeld(false);
  }
  const previewEvents = front ? {
    onPointerEnter: e => { if (e.pointerType === 'mouse') setHover(true); },
    onPointerLeave: () => { setHover(false); release(true); },
    onPointerDown: e => {
      ignoreClickUntil.current = 0;
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      touch.current = { x: e.clientX, y: e.clientY, start: performance.now(), preview: ready };
      setHeld(true);
    },
    onPointerMove: e => {
      const press = touch.current;
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) release(true);
    },
    onPointerUp: () => release(false),
    onPointerCancel: () => release(true),
    onContextMenu: e => { if (touch.current && ready) e.preventDefault(); },
    onClick: e => {
      if (e.detail && performance.now() < ignoreClickUntil.current) e.preventDefault();
      ignoreClickUntil.current = 0;
    },
  } : {};
  return (
    <Link className="ap-card" {...previewEvents} to={url} aria-label={`${action} · ${p.name}`}>
      <span className="ap-photo">
        {front ? (
          <span className={'tee-view' + (ready ? ' ready' : '') + (ready && (held || hover) ? ' turned' : '')}>
            <span className="tee-sides">
              <span className="tee-back"><CardPhoto key={photo} photo={photo} name={p.name + ' — back view'}/></span>
              <img key={front} className="tee-front" src={front} alt={p.name + ' — front view'}
                width="250" height="250" loading={priority?'eager':'lazy'} fetchpriority={priority?'high':'auto'} decoding="async" draggable={false}
                onLoad={() => { setLoaded(front); if (touch.current) touch.current.preview = true; }}
                onError={() => setLoaded(null)}/>
            </span>
          </span>
        ) : photo ? <CardPhoto key={photo} photo={photo} name={p.name} priority={priority}/> : <span>Image unavailable</span>}
      </span>
      <div className="ap-in">
        <h3>{p.name}</h3>
        {photo?.endsWith('-3d-frame-preview.webp') && <small>Design preview · Made to order</small>}
        <div className="ap-price"><b>{(p.prices || p.slug === "personalized-video-invitation") && "From "}{fmt(p.price)}</b>{p.comparePrice > p.price && <s>{fmt(p.comparePrice)}</s>}</div>
        <span className="ap-add">{action}</span>
      </div>
    </Link>
  );
});

export const Rail = memo(function Rail({ c, products }) {
  const ref = useRef(null);
  const url = c.url || collectionUrl(c);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const track = ref.current;
    function update() {
      const start = track.scrollLeft <= 1;
      const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end });
    }
    update();
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    resize?.observe(track);
    track.addEventListener('scroll', update, { passive: true });
    return () => {
      resize?.disconnect();
      track.removeEventListener('scroll', update);
    };
  }, [products.length]);
  return (
    <section className="ap-section" data-shelf={c.slug} aria-label={collectionLabel(c.name)}>
      <div className="ap-sh">
        <h2><Link to={url}>{collectionLabel(c.name)}</Link></h2>
        <Link className="sn-view" to={url} aria-label={`View all ${collectionLabel(c.name)} products`}>View all <GiftIcon name="forward"/></Link>
        <div className="ap-arrows">
          {[-1, 1].map(n => (
            <button key={n} type="button" disabled={n < 0 ? edges.start : edges.end}
              aria-label={n < 0 ? 'Previous products' : 'Next products'}
              onClick={() => ref.current?.scrollBy({ left: n * ref.current.clientWidth })}>
              <GiftIcon name="forward"/>
            </button>
          ))}
        </div>
      </div>
      {c.slug === 'gifts' && <nav className="sn-gift-shortcuts" aria-label="Gift shortcuts">
        <Link to={keychainsUrl}><GiftIcon name="keychain"/>Keychains</Link>
        <Link to="/personalised-nfc"><GiftIcon name="tap"/>Personalised NFC studio</Link>
        <Link to={nfcUrl}><GiftIcon name="tap"/>NFC gifts</Link>
        <Link to="/build-your-bag-charm-pack"><GiftIcon name="bag"/>Bag charms</Link>
        <Link to="/stl-files"><GiftIcon name="model"/>Request an STL file</Link>
      </nav>}
      {c.slug === '3d-car-frames' && <FrameShortcuts showDevotional/>}
      <div className="ap-track" ref={ref} tabIndex={0} role="group" aria-label={`${collectionLabel(c.name)} products`}>
        {products.map(p => <Card key={p._id || p.slug} p={p}/>)}
        <Link className="ap-more" to={url} aria-label={`View more ${collectionLabel(c.name)} products`}>View more →</Link>
      </div>
    </section>
  );
});

