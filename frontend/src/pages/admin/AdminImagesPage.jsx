import SneraLoader from "../../components/SneraLoader";
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import API, { getImageUrl } from '../../utils/api';

const PAGE_SIZE = 48;
const ACCEPTED = 'image/jpeg,image/png,image/webp,image/avif';

// The default colour is often mirrored in images. Editing just that array
// would leave the product gallery out of sync with the actual variant.
const hasVariants = p => !!(p.designMode || p.colorGroups?.length || p.designColors?.length);

function imageUsage(products, baseUrl) {
  const usage = new Map();
  const key = url => {
    const path = url.split(/[?#]/, 1)[0];
    const name = baseUrl && path.startsWith(baseUrl + '/')
      ? path.slice(baseUrl.length + 1) : path.replace(/^(?:https:\/\/api\.snera\.in)?\/(?:uploads|images)\//, '');
    try { return decodeURIComponent(name); } catch { return name; }
  };
  for (const p of products) {
    const add = (url, label) => {
      if (!url) return;
      const file = key(url);
      if (!usage.has(file)) usage.set(file, new Map());
      const owners = usage.get(file);
      if (!owners.has(p._id)) owners.set(p._id, {
        id: p._id, name: p.name, variants: hasVariants(p), labels: new Set(), gallery: new Set(),
      });
      const owner = owners.get(p._id);
      if (label) owner.labels.add(label);
      else owner.gallery.add(url);
    };
    p.images?.forEach(url => add(url));
    p.colorGroups?.forEach(group => group.images?.forEach(url => add(url, group.name || 'Colour')));
    p.designColors?.forEach(group => add(group.image, group.name ? 'Design · ' + group.name : 'Design'));
    add(p.designUrl, 'Artwork');
    add(p.seo?.ogImage, 'Social preview');
  }
  return url => {
    const owners = usage.get(key(url));
    return owners ? [...owners.values()] : null;
  };
}

export default function AdminImagesPage() {
  const [images,    setImages]    = useState([]);
  const [products,  setProducts]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selected,  setSelected]  = useState(new Set()); // selected filenames
  const [filter,    setFilter]    = useState('all');
  const [search,    setSearch]    = useState('');
  const [preview,   setPreview]   = useState(null); // { url, filename }
  const [msg,       setMsg]       = useState({ text:'', type:'' });
  const [deleting,  setDeleting]  = useState(false);
  const [assigning, setAssigning] = useState(null); // filename being assigned
  const [assignTo,  setAssignTo]  = useState('');
  const [dragOver,  setDragOver]  = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = loading || saving || uploading || deleting;
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState(false);
  const fileInput = useRef();
  const request = useRef();
  const noticeTimer = useRef();

  const notify = (text, type = 'success') => {
    setMsg({ text, type });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setMsg({ text:'', type:'' }), 3000);
  };

  // ── Load images list from backend /uploads directory ──────────────────────
  const loadImages = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setLoading(true);
    setLoadError(false);
    setSelected(new Set());
    try {
      const [imgRes, prodRes] = await Promise.all([
        API.get('/upload/list', { params: { compact: 1 }, signal }),
        API.get('/products/admin/image-usage', { signal }),
      ]);
      if (signal.aborted) return;
      const allProducts  = prodRes.data.products || [];
      setProducts(allProducts.filter(p => !hasVariants(p)));
      const ownersFor = imageUsage(allProducts, imgRes.data.baseUrl);
      const imgs = imgRes.data.images.map(img => {
        const url = img.url || `${imgRes.data.baseUrl}/${encodeURIComponent(img.filename)}`;
        return { ...img, url, assigned: ownersFor(url) };
      });
      setImages(imgs);
    } catch {
      if (!signal.aborted) setLoadError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadImages();
    return () => {
      request.current?.abort();
      clearTimeout(noticeTimer.current);
    };
  }, [loadImages]);

  // ── Upload files ───────────────────────────────────────────────────────────
  const uploadFiles = async (files) => {
    if (busy || !files.length) return;
    if (files.length > 20 || files.some(f => f.size > 8 * 1024 * 1024 || !ACCEPTED.split(',').includes(f.type))) {
      notify('Choose up to 20 JPEG, PNG, WebP or AVIF files, each up to 8 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      files.forEach(f => fd.append('images', f));
      const res = await API.post('/upload/multiple', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      notify(`✓ ${res.data.urls.length} image${res.data.urls.length !== 1 ? 's' : ''} uploaded`);
      setPage(1);
      setAssigning(null);
      await loadImages();
    } catch (err) {
      notify('✗ Upload failed: ' + (err.response?.data?.error || err.message), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleFileInput = (e) => {
    uploadFiles(Array.from(e.target.files));
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    uploadFiles(files);
  };

  // ── Copy URL to clipboard ──────────────────────────────────────────────────
  const copyUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(getImageUrl(url));
      notify('✓ URL copied to clipboard');
    } catch {
      notify('Could not copy the image URL. Check clipboard permissions.', 'error');
    }
  };

  // ── Select / deselect ─────────────────────────────────────────────────────
  const toggleSelect = (filename) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(filename) ? next.delete(filename) : next.add(filename);
      return next;
    });
  };
  const clearSelection = () => setSelected(new Set());
  const showPage = n => {
    clearSelection();
    setAssigning(null);
    setPage(n);
  };

  // Each delete checks references throughout the catalogue. Limit concurrent
  // checks, wait for every result, and leave failed files visible for review.
  const deleteImages = async filenames => {
    if (busy || !filenames.length) return;
    const target = filenames.length === 1 ? `"${filenames[0]}"` : `${filenames.length} selected images`;
    if (!window.confirm(`Delete ${target}?\nThis cannot be undone.`)) return;
    setDeleting(true);
    const removed = new Set();
    const failures = [];
    for (let i = 0; i < filenames.length; i += 2) {
      await Promise.all(filenames.slice(i, i + 2).map(async filename => {
        try {
          await API.delete(`/upload/${encodeURIComponent(filename)}`);
          removed.add(filename);
        } catch (err) {
          failures.push(err.response?.data?.error || 'Please refresh and try again.');
        }
      }));
    }
    setImages(prev => prev.filter(img => !removed.has(img.filename)));
    clearSelection();
    setAssigning(null);
    setDeleting(false);
    if (failures.length) {
      notify(`Deleted ${removed.size} of ${filenames.length}. ${failures[0]}`, 'error');
    } else {
      notify(removed.size === 1 ? '✓ Image deleted' : `✓ ${removed.size} images deleted`);
    }
  };

  // Product updates replace its entire image array. Wait for the fresh list
  // before accepting another edit so rapid clicks cannot lose the first change.
  const updateAssignment = async (url, productId, remove) => {
    const product = products.find(p => p._id === productId);
    if (busy || !product) return;
    setSaving(true);
    try {
      const current = product.images || [];
      const images = remove ? current.filter(i => !remove.has(i)) : [...new Set([...current, url])];
      await API.put(`/products/${productId}`, { images });
      notify(remove ? `✓ Image unassigned from "${product.name}"` : `✓ Image assigned to "${product.name}"`);
      setAssigning(null);
      setAssignTo('');
      await loadImages();
    } catch (err) {
      notify('✗ Could not update product images', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Filter & search ────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    return images.filter(img => {
      if (filter === 'unassigned' && img.assigned) return false;
      if (filter === 'assigned' && !img.assigned) return false;
      return !term || img.filename.toLowerCase().includes(term)
        || img.assigned?.some(owner => owner.name.toLowerCase().includes(term));
    });
  }, [images, filter, search]);
  const assignedCount = useMemo(() => images.filter(i => i.assigned).length, [images]);
  const totalSizeMB = useMemo(() => images.reduce((s, i) => s + (i.size || 0), 0) / (1024 * 1024), [images]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  return (
    <>
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">
            Image Library
            <span style={{ fontSize: '1rem', color: 'var(--stone)', fontFamily: 'var(--sans)', fontWeight: 300, marginLeft: '.75rem' }}>
              ({images.length} images · {totalSizeMB.toFixed(1)} MB)
            </span>
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {selected.size > 0 && (
            <button
              onClick={() => deleteImages([...selected])}
              disabled={busy}
              style={{
                fontSize: '.62rem', letterSpacing: '.14em', textTransform: 'uppercase',
                padding: '.6rem 1.1rem', border: '1px solid #FECACA', cursor: 'pointer',
                fontFamily: 'var(--sans)', fontWeight: 500, background: '#FEF2F2',
                color: '#991B1B', transition: 'all var(--t)', opacity: deleting ? .6 : 1,
              }}
            >
              {deleting ? 'Deleting...' : `Delete ${selected.size} selected`}
            </button>
          )}
          <button
            onClick={() => fileInput.current?.click()}
            className="btn btn-dark"
            style={{ fontSize: '.62rem' }}
            disabled={busy}
          >
            {uploading ? 'Uploading...' : '+ Upload Images'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED}
            multiple
            hidden
            onChange={handleFileInput}
          />
        </div>
      </div>

      {/* Notification */}
      {msg.text && (
        <div style={{
          padding: '.8rem 1.1rem', marginBottom: '1.25rem',
          fontSize: '.78rem', fontWeight: 400,
          background: msg.type === 'error' ? '#FEF2F2' : 'rgba(61,122,86,.08)',
          border: `1px solid ${msg.type === 'error' ? '#FECACA' : 'rgba(61,122,86,.3)'}`,
          color: msg.type === 'error' ? '#991B1B' : 'var(--success)',
        }}>{msg.text}</div>
      )}

      {/* Drag-and-drop upload zone */}
      <div
        onDrop={handleDrop}
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onClick={() => !busy && fileInput.current?.click()}
        style={{
          border: `1.5px dashed ${dragOver ? 'var(--ink)' : 'var(--sand2)'}`,
          padding: '1.5rem',
          textAlign: 'center',
          cursor: busy ? 'not-allowed' : 'pointer',
          background: dragOver ? 'rgba(28,27,24,.03)' : 'transparent',
          marginBottom: '1.5rem',
          transition: 'all var(--t)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem',
        }}
      >
        <svg viewBox="0 0 24 24" style={{ width: 22, height: 22, stroke: 'var(--stone)', fill: 'none', strokeWidth: 1.5, flexShrink: 0 }}>
          <polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>
          <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
        </svg>
        <span style={{ fontSize: '.78rem', color: 'var(--stone2)' }}>
          {uploading
            ? 'Uploading, please wait...'
            : 'Drop images here or click to upload · JPEG, PNG, WebP, AVIF · up to 20 files, 8 MB each'}
        </span>
      </div>

      {/* Filters + search + bulk actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '.75rem' }}>
        {/* Filter tabs */}
        <div style={{ display: 'flex', gap: '.35rem' }}>
          {[['all', 'All'], ['assigned', 'Assigned'], ['unassigned', 'Unassigned']].map(([val, label]) => (
            <button
              key={val}
              onClick={() => { setFilter(val); showPage(1); }}
              style={{
                fontSize: '.58rem', letterSpacing: '.14em', textTransform: 'uppercase',
                padding: '.28rem .8rem', border: '1px solid', cursor: 'pointer',
                fontFamily: 'var(--sans)', fontWeight: 500,
                background:  filter === val ? 'var(--ink)' : 'transparent',
                color:       filter === val ? 'var(--white)' : 'var(--stone2)',
                borderColor: filter === val ? 'var(--ink)' : 'var(--sand)',
                transition: 'all var(--t)',
              }}
            >{label} {val === 'all' ? `(${images.length})` : val === 'assigned' ? `(${assignedCount})` : `(${images.length - assignedCount})`}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Search */}
          <input
            type="text"
            value={search}
            onChange={e => { setSearch(e.target.value); showPage(1); }}
            placeholder="Search by filename..."
            aria-label="Search by filename or product name"
            className="form-input"
            style={{ width: 220, padding: '.5rem .85rem', fontSize: '.75rem' }}
          />

          {!busy && !loadError && visible.length > 0 && (
            selected.size === visible.length
              ? <button onClick={clearSelection} className="btn-ghost btn">Clear selection</button>
              : <button onClick={() => setSelected(new Set(visible.map(img => img.filename)))} className="btn-ghost btn">Select page ({visible.length})</button>
          )}
        </div>
      </div>

      {!busy && !loadError && pages > 1 && (
        <nav aria-label="Image pages" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.75rem', marginBottom: '1rem' }}>
          <button className="btn btn-ghost" disabled={currentPage === 1} onClick={() => showPage(currentPage - 1)}>Previous</button>
          <select aria-label="Go to image page" value={currentPage} onChange={e => showPage(Number(e.target.value))}>
            {Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>Page {i + 1}</option>)}
          </select>
          <span aria-live="polite">{start + 1}–{start + visible.length} of {filtered.length}</span>
          <button className="btn btn-ghost" disabled={currentPage === pages} onClick={() => showPage(currentPage + 1)}>Next</button>
        </nav>
      )}

      {/* Image grid */}
      {busy ? (
        <div className="page-loader" style={{ minHeight: 200 }}><SneraLoader label={deleting ? 'Deleting…' : saving ? 'Saving…' : uploading ? 'Uploading…' : 'Loading…'} compact/></div>
      ) : loadError ? (
        <p role="alert">Could not load the image library. <button onClick={loadImages}>Retry</button></p>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--stone)' }}>
          <svg viewBox="0 0 24 24" style={{ width: 40, height: 40, stroke: 'var(--sand2)', fill: 'none', strokeWidth: 1, margin: '0 auto 1rem' }}>
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
          </svg>
          <p style={{ fontSize: '.85rem' }}>
            {search ? 'No images match your search.' : images.length === 0 ? 'No images uploaded yet.' : 'No images in this filter.'}
          </p>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: '1rem',
        }}>
          {visible.map(img => (
            <ImageCard
              key={img.filename}
              img={img}
              selected={selected.has(img.filename)}
              onToggle={() => toggleSelect(img.filename)}
              onPreview={() => setPreview(img)}
              onCopy={() => copyUrl(img.url)}
              onDelete={() => deleteImages([img.filename])}
              onAssignOpen={() => { setAssigning(img.filename); setAssignTo(''); }}
              onUnassign={owner => updateAssignment(img.url, owner.id, owner.gallery)}
              assigning={assigning === img.filename}
              assignTo={assignTo}
              setAssignTo={setAssignTo}
              products={products}
              onAssignConfirm={() => updateAssignment(img.url, assignTo)}
              onAssignCancel={() => { setAssigning(null); setAssignTo(''); }}
            />
          ))}
        </div>
      )}

      {/* Full preview modal */}
      {preview && (
        <div
          onClick={() => setPreview(null)}
          style={{
            position: 'fixed', inset: 0,
            background: 'rgba(28,27,24,.85)',
            zIndex: 2000,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '2rem',
          }}
        >
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: 700, width: '100%', background: 'var(--white)' }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--sand)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '.75rem', color: 'var(--stone2)', fontFamily: 'monospace' }}>{preview.filename}</span>
              <button
                onClick={() => setPreview(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--stone)', fontSize: '1.2rem', lineHeight: 1 }}
              >×</button>
            </div>
            <img
              src={getImageUrl(preview.url)}
              alt={preview.filename}
              style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', display: 'block', background: 'var(--off)' }}
            />
            <div style={{ padding: '1rem 1.25rem', display: 'flex', gap: '.75rem', flexWrap: 'wrap' }}>
              <button className="btn btn-dark" style={{ fontSize: '.62rem' }} onClick={() => copyUrl(preview.url)}>
                Copy URL
              </button>
              <Assignments owners={preview.assigned} />
              {preview.size && (
                <span style={{ fontSize: '.72rem', color: 'var(--stone)', marginLeft: 'auto' }}>
                  {(preview.size / 1024).toFixed(1)} KB
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Assignments({ owners, onUnassign }) {
  if (!owners) return null;
  return (
    <div style={{ maxHeight: '8rem', overflow: 'auto', fontSize: '.72rem', lineHeight: 1.5 }}>
      {owners.map(owner => (
        <div key={owner.id} style={{ marginBlock: '.3rem', overflowWrap: 'anywhere' }}>
          <Link to={`/admin/products/${owner.id}/edit`} style={{ textDecoration: 'underline' }}>
            {owner.name}
          </Link>
          {owner.labels.size > 0 && <span> · {[...owner.labels].join(', ')}</span>}
          {onUnassign && !owner.variants && !owner.labels.size && (
            <button onClick={() => onUnassign(owner)} aria-label={`Unassign from ${owner.name}`}
              style={{ ...btnStyle('#FEF3C7', '#92400E'), marginLeft: '.35rem' }}>Unassign</button>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Individual image card ─────────────────────────────────────────────────────
function ImageCard({
  img, selected, onToggle, onPreview, onCopy,
  onDelete, onAssignOpen, onUnassign,
  assigning, assignTo, setAssignTo, products,
  onAssignConfirm, onAssignCancel,
}) {
  return (
    <div style={{
      border: `1px solid ${selected ? 'var(--ink)' : 'var(--sand)'}`,
      background: 'var(--white)',
      display: 'flex', flexDirection: 'column',
      transition: 'border-color var(--t)',
      position: 'relative',
    }}>
      {/* Checkbox */}
      <button
        onClick={onToggle}
        title="Select"
        aria-label={`Select ${img.filename}`}
        aria-pressed={selected}
        style={{
          position: 'absolute', top: 8, left: 8, zIndex: 2,
          width: 22, height: 22,
          background: selected ? 'var(--ink)' : 'rgba(255,255,255,.9)',
          border: `1.5px solid ${selected ? 'var(--ink)' : 'var(--sand2)'}`,
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'all var(--t)',
        }}
      >
        {selected && (
          <svg viewBox="0 0 24 24" style={{ width: 12, height: 12, stroke: 'white', fill: 'none', strokeWidth: 2.5 }}>
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        )}
      </button>

      {/* Image thumbnail */}
      <div
        onClick={onPreview}
        style={{ aspectRatio: '1/1', overflow: 'hidden', cursor: 'pointer', background: 'var(--off)', position: 'relative' }}
      >
        <img
          src={getImageUrl(img.url)}
          alt={img.filename}
          loading="lazy"
          decoding="async"
          style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform .3s var(--ease)' }}
          onMouseEnter={e => e.target.style.transform = 'scale(1.04)'}
          onMouseLeave={e => e.target.style.transform = 'scale(1)'}
        />
        {img.assigned && (
          <span style={{
            position: 'absolute', bottom: 6, left: 6,
            background: 'rgba(28,27,24,.75)',
            color: 'white', fontSize: '.48rem', letterSpacing: '.14em',
            textTransform: 'uppercase', padding: '.18rem .45rem',
          }}>Assigned</span>
        )}
      </div>

      {/* Info */}
      <div style={{ padding: '.7rem .8rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '.35rem' }}>
        <div style={{
          fontSize: '.62rem', color: 'var(--stone2)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          fontFamily: 'monospace',
        }} title={img.filename}>
          {img.filename}
        </div>

        {img.size && (
          <div style={{ fontSize: '.58rem', color: 'var(--stone)' }}>
            {(img.size / 1024).toFixed(1)} KB
          </div>
        )}

        <Assignments owners={img.assigned} onUnassign={onUnassign} />

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '.35rem', marginTop: '.25rem', flexWrap: 'wrap' }}>
          <button onClick={onCopy} style={btnStyle('#EDE8E0', 'var(--stone2)')}>Copy URL</button>
          {!img.assigned && <button onClick={onAssignOpen} style={btnStyle('#DBEAFE', '#1E40AF')}>Assign</button>}
          {!img.assigned && <button onClick={onDelete} style={btnStyle('#FEF2F2', '#991B1B')}>Delete</button>}
        </div>

        {/* Assign panel */}
        {assigning && (
          <div style={{ marginTop: '.5rem', display: 'flex', flexDirection: 'column', gap: '.4rem' }}>
            <select
              aria-label="Assign to product"
              value={assignTo}
              onChange={e => setAssignTo(e.target.value)}
              className="form-select"
              style={{ fontSize: '.7rem', padding: '.4rem .6rem' }}
            >
              <option value="">— select product —</option>
              {products.filter(p => p.isActive).map(p => (
                <option key={p._id} value={p._id}>{p.name}</option>
              ))}
            </select>
            <small>Manage colours and designs in <Link to="/admin/products" style={{ textDecoration: 'underline' }}>Products</Link>.</small>
            <div style={{ display: 'flex', gap: '.35rem' }}>
              <button
                onClick={onAssignConfirm}
                disabled={!assignTo}
                style={btnStyle(assignTo ? 'var(--ink)' : 'var(--sand)', assignTo ? 'var(--white)' : 'var(--stone)')}
              >Confirm</button>
              <button onClick={onAssignCancel} style={btnStyle('transparent', 'var(--stone2)')}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const btnStyle = (bg, color) => ({
  fontSize: '.52rem', letterSpacing: '.12em', textTransform: 'uppercase',
  padding: '.22rem .5rem', border: '1px solid rgba(0,0,0,.08)',
  cursor: 'pointer', fontFamily: 'var(--sans)', fontWeight: 600,
  background: bg, color, transition: 'opacity .15s',
});
