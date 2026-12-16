import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import API from '../utils/api';
import { matchesPhoneModel } from '../components/phoneModels';
import SneraLoader from '../components/SneraLoader';
import SEOHead from '../components/SEOHead';
import { Card } from '../components/ApprovedCatalogue';

const PAGE_SIZE = 24;

export default function CollectionDetailPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const [c, setC] = useState(null);
  const [status, setStatus] = useState('loading');
  const [sort, setSort] = useState('featured');
  const [price, setPrice] = useState('');
  const [colour, setColour] = useState('');
  const [page, setPage] = useState(1);
  const q = params.get('q') || '';
  const model = params.get('model') || '';
  const kind = params.get('kind') || '';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setStatus('loading');
    setC(null);
    setPage(1);
    setPrice('');
    setColour('');
    API.get('/collections/slug/' + encodeURIComponent(slug), { params: { view: 'card' }, signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        setC(data);
        setStatus('ready');
      })
      .catch(error => {
        if (!signal.aborted) setStatus(error.response?.status === 404 ? 'missing' : 'error');
      });
    return () => controller.abort();
  }, [slug]);

  useEffect(() => setPage(1), [q, model, kind, sort, price, colour]);

  // Normalize once per collection. Model matching can inspect every variant,
  // so only repeat it when the chosen phone or the collection changes.
  const items = useMemo(() => (c?.products || []).map(product => ({
    product,
    colours: (product.colorGroups || []).map(g => g.name).filter(Boolean),
    search: [product.name, ...(product.sizes || []), product.category].join(' ').toLowerCase(),
  })), [c]);
  const colours = useMemo(() => [...new Set(items.flatMap(item => item.colours))], [items]);
  const matches = useMemo(() => model
    ? items.filter(item => matchesPhoneModel(item.product, model, kind))
    : items, [items, model, kind]);

  const filtered = useMemo(() => {
    const term = q.toLowerCase();
    const results = matches.filter(item =>
      item.search.includes(term) &&
      (!price || Number(item.product.price) <= Number(price)) &&
      (!colour || item.colours.includes(colour))
    ).map(item => item.product);
    if (sort === 'low') results.sort((a, b) => a.price - b.price);
    if (sort === 'high') results.sort((a, b) => b.price - a.price);
    if (sort === 'az') results.sort((a, b) => a.name.localeCompare(b.name));
    return results;
  }, [matches, q, price, colour, sort]);

  if (status === 'loading') return <div className="ap-wrap"><SneraLoader label="Loading collection…" skeleton/></div>;
  if (!c) return (
    <div className="ap-wrap ap-status">
      {status === 'missing'
        ? <><SEOHead title="Collection not found | SNERA" noindex/><p>Collection not found.</p></>
        : 'Collection temporarily unavailable.'}
      {' '}<Link to="/shop">Browse shop</Link>
    </div>
  );

  const sm = c.seoMeta;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);

  const updateQuery = value => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };

  return (
    <div className="ap-wrap">
      <SEOHead title={sm?.title || `${c.name} | SNERA`} description={sm?.description || c.description || `Shop ${c.name} at SNERA.`}
        url={`https://snera.in/collection/${c.slug}`} canonical={sm?.canonical} noindex={sm ? !sm.indexable : false}
        image={sm?.og?.image} schemas={sm ? [sm.jsonLd?.collection, sm.jsonLd?.breadcrumb].filter(Boolean) : []}/>
      <nav className="ap-crumb"><Link to="/">Home</Link> / <Link to="/shop">Shop</Link> / {c.name}</nav>
      <div className="ap-head"><h1>{c.name}{model ? ` — ${model}` : null}</h1><p>{c.description || sm?.intro}</p></div>
      <div className="ap-layout">
        <aside className="ap-filter">
          <label>Search / model<input value={q} onChange={e => updateQuery(e.target.value)}/></label>
          <label>Maximum price
            <select value={price} onChange={e => setPrice(e.target.value)}>
              <option value="">Any price</option>
              {[500, 1000, 1500, 2000, 3000].map(n => <option key={n} value={n}>₹{n}</option>)}
            </select>
          </label>
          {colours.length > 0 && <label>Colour
            <select value={colour} onChange={e => setColour(e.target.value)}>
              <option value="">All colours</option>
              {colours.map(n => <option key={n}>{n}</option>)}
            </select>
          </label>}
          <button className="ap-btn" onClick={() => { setParams({}); setPrice(''); setColour(''); setSort('featured'); }}>
            Clear filters
          </button>
        </aside>
        <div>
          <div className="ap-sort">
            <span>{filtered.length} products</span>
            <select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="featured">Featured</option>
              <option value="az">Name A–Z</option>
              <option value="low">Price low to high</option>
              <option value="high">Price high to low</option>
            </select>
          </div>
          <div className="ap-grid">
            {filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map(p => <Card key={p._id || p.slug} p={p}/>)}
          </div>
          {!filtered.length && <p>No matching products.</p>}
          {pages > 1 && (
            <div className="ap-pages">
              <button className="ap-btn" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
              {current} / {pages}
              <button className="ap-btn" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
