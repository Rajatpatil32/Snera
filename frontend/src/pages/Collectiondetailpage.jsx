import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import API from '../utils/api';
import { getImageUrl, fmt } from '../utils/api';

// First available product image (flat images, colour groups, or baked design colours)
const thumb = (p) =>
  p.images?.[0]
  || (p.colorGroups?.find(g => g.isDefault) || p.colorGroups?.[0])?.images?.[0]
  || (p.designColors?.find(c => c.isDefault) || p.designColors?.[0])?.image
  || null;

export default function CollectionDetailPage() {
  const { slug } = useParams();
  const [collection, setCollection] = useState(null);
  const [loading, setLoading]       = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    API.get(`/collections/slug/${slug}`)
      .then(r => { setCollection(r.data); })
      .catch(() => { setCollection(null); })
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) return (
    <div style={{ paddingTop: 'var(--nav-h)', minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="loader-ring"/>
    </div>
  );
  if (!collection) return (
    <div style={{ paddingTop: 'var(--nav-h)', minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
      <SEOHead title="Collection not found | SNERA" description="This collection could not be found. Browse the SNERA shop." url={`https://snera.in/collection/${slug}`} noindex={true} />
      <p>Collection not found.</p>
      <Link to="/shop" style={{ fontSize: '.66rem', letterSpacing: '.14em', textTransform: 'uppercase', borderBottom: '1px solid var(--ink)' }}>Back to Shop</Link>
    </div>
  );

  const sm    = collection.seoMeta;
  const seo   = collection.seo || {};
  const intro = collection.description || sm?.intro;
  const crumbs = sm?.breadcrumbs || [{ name: 'Home', url: '/' }, { name: 'Shop', url: '/shop' }, { name: collection.name, url: `/collection/${collection.slug}` }];

  return (
    <>
      <SEOHead
        title={sm?.title || `${seo.metaTitle || collection.name} | SNERA`}
        description={sm?.description || seo.metaDescription || collection.description || `Shop the ${collection.name} collection at SNERA.`}
        url={`https://snera.in/collection/${collection.slug}`}
        canonical={sm?.canonical}
        noindex={sm ? !sm.indexable : false}
        image={sm?.og?.image || getImageUrl(seo.ogImage || collection.image) || undefined}
        schemas={sm ? [sm.jsonLd.collection, sm.jsonLd.breadcrumb] : []}
      />

      <div style={{ paddingTop: 'var(--nav-h)' }}>
        {/* Hero */}
        {collection.image ? (
          <div style={{ height: 'clamp(200px,35vw,420px)', overflow: 'hidden', position: 'relative' }}>
            <img src={getImageUrl(collection.image)} alt={`${collection.name} collection`} fetchpriority="high" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div style={{
              position: 'absolute', inset: 0,
              background: 'linear-gradient(to bottom, transparent 40%, rgba(0,0,0,.5))',
              display: 'flex', alignItems: 'flex-end',
              padding: 'clamp(1.5rem,4vw,3rem)'
            }}>
              <div>
                {collection.icon && <span style={{ fontSize: '2rem', display: 'block', marginBottom: '.5rem' }}>{collection.icon}</span>}
                <h1 style={{ fontFamily: 'var(--serif)', fontSize: 'clamp(1.8rem,4vw,3rem)', fontWeight: 300, color: '#fff', letterSpacing: '.04em' }}>{collection.name}</h1>
                {intro && <p style={{ color: 'rgba(255,255,255,.8)', fontSize: '.85rem', marginTop: '.5rem', maxWidth: 500 }}>{intro}</p>}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: 'clamp(3rem,8vw,5rem) clamp(1.25rem,4vw,3rem)', textAlign: 'center', background: 'var(--off,#faf9f7)', borderBottom: '1px solid var(--sand,#e8e3db)' }}>
            {collection.icon && <span style={{ fontSize: '2.5rem', display: 'block', marginBottom: '1rem' }}>{collection.icon}</span>}
            <h1 style={{ fontFamily: 'var(--serif)', fontSize: 'clamp(2rem,5vw,3.5rem)', fontWeight: 300 }}>{collection.name}</h1>
            {intro && <p style={{ color: 'var(--stone2,#999)', maxWidth: 500, margin: '1rem auto 0', fontSize: '.9rem' }}>{intro}</p>}
          </div>
        )}

        {/* Products */}
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: 'clamp(1.5rem,4vw,3rem)' }}>
          <nav className="breadcrumb" aria-label="Breadcrumb" style={{ marginBottom: '1.25rem' }}>
            {crumbs.map((c, i) => (
              <React.Fragment key={c.url + i}>
                {i > 0 && <span>/</span>}
                {i === crumbs.length - 1 ? <span style={{ color: 'var(--ink)' }}>{c.name}</span> : <Link to={c.url}>{c.name}</Link>}
              </React.Fragment>
            ))}
          </nav>
          {!collection.products?.length ? (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--stone2,#999)' }}>
              <p>No products in this collection yet.</p>
              <Link to="/shop" style={{ display: 'inline-block', marginTop: '1rem', fontSize: '.66rem', letterSpacing: '.14em', textTransform: 'uppercase', borderBottom: '1px solid var(--ink)', color: 'var(--ink)' }}>Browse Shop</Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: '1.5rem' }}>
              {collection.products.map(product => (
                <Link key={product._id} to={`/product/${product.slug}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ aspectRatio: '3/4', overflow: 'hidden', marginBottom: '.75rem', background: 'var(--off,#faf9f7)' }}>
                    <img src={getImageUrl(thumb(product))} alt={product.name} width="300" height="400" loading="lazy" decoding="async"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform .4s' }}
                      onMouseOver={e => e.currentTarget.style.transform = 'scale(1.04)'}
                      onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
                    />
                  </div>
                  <p style={{ fontSize: '.78rem', letterSpacing: '.04em', marginBottom: '.25rem' }}>{product.name}</p>
                  <p style={{ fontSize: '.75rem', color: 'var(--stone2,#999)' }}>{fmt(product.price)}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}