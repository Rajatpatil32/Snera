import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../utils/api';
import SneraLoader from '../../components/SneraLoader';

const control = { padding: '.6rem', border: '1px solid #a6a69b', borderRadius: 4, background: 'transparent', color: 'inherit', maxWidth: '100%' };
const bar = { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '16px 0' };
const labels = { all: 'All items', title: 'Duplicate titles', description: 'Duplicate descriptions', photos: 'Missing photos' };
const normalize = value => (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const pathFor = row => row.slug ? `/${row.type}/${encodeURIComponent(row.slug)}` : '';

function duplicates(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const value = normalize(row[key]);
    if (!value) continue;
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(row);
  }
  return Array.from(groups.values()).filter(group => group.length > 1);
}

function AuditRow({ row, shared }) {
  const preview = pathFor(row);
  const edit = `/admin/${row.type === 'product' ? 'products' : 'collections'}/${row.id}/edit`;
  return (
    <article style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap: 14, padding: '14px 0', borderTop: '1px solid #7775', overflowWrap: 'anywhere' }}>
      <div>
        <div style={{ display: 'flex', gap: 10 }}>
          {row.image && <img src={row.image} alt="" loading="lazy" width="54" height="54" style={{ objectFit: 'contain' }}/>}
          <div>
            <strong>{row.name}</strong>
            <div>{row.category} · {row.score}%</div>
          </div>
        </div>
        <small>{preview || 'Missing slug'}</small>
        <div style={{ ...bar, margin: '6px 0 0', textDecoration: 'underline' }}>
          <Link aria-label={`Edit ${row.name}`} to={edit}>Edit</Link>
          {preview && <a aria-label={`Preview ${row.name}`} href={preview} target="_blank" rel="noopener noreferrer">Preview ↗</a>}
        </div>
      </div>
      <div>
        {shared !== 'title' && <strong>{row.title}</strong>}
        {shared !== 'description' && <p>{row.description}</p>}
        <small>{row.manual ? 'Manual title and description' : 'Automatic / mixed metadata'}</small>
      </div>
      <div>
        {row.issues.length ? row.issues.map(i => (
          <div key={i.label} style={{ marginBottom: 5 }}><strong>{i.label}</strong> — {i.hint}</div>
        )) : 'All checks passed'}
      </div>
    </article>
  );
}

export default function AdminSeoPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState('all');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [only, setOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  function load() {
    setBusy(true);
    setError('');
    API.get('/seo/health')
      .then(r => setData(r.data))
      .catch(() => setError('Unable to load SEO health. Check backend deployment and admin login.'))
      .finally(() => setBusy(false));
  }
  useEffect(load, []);
  useEffect(() => setPage(1), [type, filter, q, only, limit]);

  // Group first so that a search for one slug also reveals its matching pages.
  const groups = useMemo(() => {
    const rows = (data?.rows || []).filter(r => (type === 'all' || type === r.type) && (!only || r.score < 100));
    return {
      all: rows.map(r => [r]),
      title: duplicates(rows, 'title'),
      description: duplicates(rows, 'description'),
      photos: rows.filter(r => !r.image).map(r => [r]),
    };
  }, [data, type, only]);
  const shared = filter === 'title' || filter === 'description';
  const term = normalize(q);
  const results = groups[filter].filter(group => !term || group.some(r =>
    normalize([r.name, r.category, r.slug, pathFor(r), r.title, r.description, ...r.issues.map(i => i.label)].join(' ')).includes(term)
  ));
  const pages = Math.max(1, Math.ceil(results.length / limit));
  const current = Math.min(page, pages);
  const units = shared ? 'groups' : 'items';

  return (
    <div style={{ padding: 'clamp(12px,3vw,32px)', maxWidth: 1400 }}>
      <h1>SEO Health</h1>
      <p>This checklist uses the storefront’s generated metadata. It does not measure Google rankings or check live image availability.</p>
      <button style={control} onClick={load} disabled={busy}>Refresh audit</button>
      {busy && <SneraLoader label="Loading…" compact/>}
      {error && <p role="alert">{error}</p>}
      {data && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12, margin: '20px 0' }}>
          {[[`${data.average}%`, 'Average checklist score'], [`${data.complete} / ${data.total}`, 'All checks passed'],
            [data.total - data.complete, 'Need attention'], [data.excluded, 'Inactive / excluded']].map(([value, label]) =>
            <div className="admin-card" key={label} style={{ padding: 16 }}><strong style={{ fontSize: 24 }}>{value}</strong><div>{label}</div></div>
          )}
        </div>
        <p>Automatic titles and descriptions count. Manual overrides are optional. Missing photos means the catalogue has no usable image URL.</p>
        <div style={bar} role="group" aria-label="SEO issue filters">
          {Object.entries(labels).map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}
              style={{ ...control, ...(filter === key && { background: '#2f4a3a', color: '#fff' }) }}>
              {label} ({groups[key].reduce((n, g) => n + g.length, 0)})
            </button>
          ))}
        </div>
        <div style={bar}>
          <input style={{ ...control, flex: '1 1 230px', minWidth: 0 }} aria-label="Search audit" placeholder="Search name, slug, metadata or issue" value={q} onChange={e => setQ(e.target.value)}/>
          <select style={control} aria-label="Page type" value={type} onChange={e => setType(e.target.value)}>
            <option value="all">All</option><option value="product">Products</option><option value="collection">Collections</option>
          </select>
          <label><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)}/> Needs attention only</label>
          <select style={control} aria-label="Page size" value={limit} onChange={e => setLimit(Number(e.target.value))}>
            {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n} {units} per page</option>)}
          </select>
        </div>
        {results.slice((current - 1) * limit, current * limit).map(group => (
          <section key={`${group[0].type}-${group[0].id}`}>
            {shared && <h2 style={{ padding: 12, fontSize: '1rem', background: '#7771', overflowWrap: 'anywhere' }}>
              Shared {filter} · {group.length} pages — {group[0][filter]}
            </h2>}
            {group.map(row => <AuditRow key={`${row.type}-${row.id}`} row={row} shared={shared ? filter : null}/>)}
          </section>
        ))}
        {!results.length && <p>No matching items.</p>}
        <div style={bar}>
          <button style={control} disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
          <span aria-live="polite">{results.length} {units} · Page {current} of {pages}</span>
          <button style={control} disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
        </div>
      </>}
    </div>
  );
}
