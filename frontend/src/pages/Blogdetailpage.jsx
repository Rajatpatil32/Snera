import { ProductPreview } from '../components/ProductPreview';
import SneraLoader from "../components/SneraLoader";
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import API from '../utils/api';
import { getImageUrl } from '../utils/api';
import { breadcrumbSchema } from '../hooks/useseo';

export default function BlogDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [blog, setBlog]           = useState(null);
  const [related, setRelated]     = useState([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    setBlog(null);
    setRelated([]);
    API.get(`/blog/slug/${encodeURIComponent(slug)}`, { signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        setBlog(data);
        setLoading(false);
        // Show the article immediately. Recommendations are optional.
        API.get('/blog', { params: { category: data.category, limit: 4 }, signal })
          .then(r => {
            if (!signal.aborted) setRelated(r.data.data.filter(b => b.slug !== slug).slice(0, 3));
          })
          .catch(() => {});
      })
      .catch(error => {
        if (signal.aborted) return;
        setFailed(error.response?.status !== 404);
        setLoading(false);
      });
    return () => controller.abort();
  }, [slug]);

  if (loading) return (
    <ProductPreview>
    <div style={{ paddingTop: 'var(--nav-h)', minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <SneraLoader label="Loading…" compact/>
    </div></ProductPreview>
  );
  if (!blog && failed) return <ProductPreview retry={() => window.location.reload()}>
    <p role="alert">Could not load this post. Please try again. <Link to="/blog">Back to Blog</Link></p>
  </ProductPreview>;
  if (!blog) return (
    <div style={{ paddingTop: 'var(--nav-h)', minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
      <Helmet><title>Post not found | SNERA</title><meta name="robots" content="noindex"/></Helmet><p role="alert">Post not found.</p>
      <Link to="/blog" style={{ fontSize: '.66rem', letterSpacing: '.14em', textTransform: 'uppercase', borderBottom: '1px solid var(--ink)' }}>← Back to Blog</Link>
    </div>
  );

  const seo = blog.seo || {};
  const originalTitle = seo.metaTitle?.trim() || blog.title.trim();
  const title = originalTitle === 'SNERA: Premium Oversized T-Shirts That Tell Your Story'
    ? 'Oversized T-Shirts That Tell Your Story | SNERA'
    : /\bSNERA\b/i.test(originalTitle) ? originalTitle : `${originalTitle} | SNERA`;
  const tags = [...new Set((Array.isArray(blog.tags) ? blog.tags : [])
    .filter(tag => typeof tag === 'string' && tag.trim()).map(tag => tag.trim()))];
  const self = `https://snera.in/blog/${blog.slug}`;
  const image = getImageUrl(seo.ogImage || blog.featuredImage) || 'https://snera.in/images/og-share.webp';
  const trail = breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Blog', url: '/blog' }, { name: blog.title, url: self }]);
  const canonical = seo.canonicalUrl?.startsWith('https://snera.in/')
    ? seo.canonicalUrl : `https://snera.in/blog/${blog.slug}`;

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={seo.metaDescription || blog.excerpt} />
        <meta property="og:title" content={seo.ogTitle || blog.title} />
        <meta property="og:description" content={seo.ogDescription || blog.excerpt} />
        <meta property="og:image" content={image} />
        <meta property="og:type" content="article" />
        <link rel="canonical" href={canonical} />
        <meta property="og:url" content={canonical} />
        <meta name="robots" content={seo.noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'}/>
        {trail && <script type="application/ld+json">{JSON.stringify(trail)}</script>}
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org', '@type': 'Article',
          headline: blog.title, description: seo.metaDescription || blog.excerpt,
          image: [image], mainEntityOfPage: self,
          author: { '@type': 'Organization', name: blog.author || 'SNERA' },
          datePublished: blog.publishedAt || blog.createdAt, dateModified: blog.updatedAt || blog.publishedAt,
          publisher: { '@id': 'https://snera.in/#organization' }
        })}</script>
      </Helmet>

      <div style={{ paddingTop: 'var(--nav-h)' }}>
        {/* Hero Image */}
        <div style={{ height: 'clamp(280px,45vw,520px)', overflow: 'hidden', position: 'relative' }}>
          <img src={getImageUrl(blog.featuredImage) || image} alt={blog.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{
            position: 'absolute', inset: 0,
            background: 'linear-gradient(to bottom, transparent 40%, rgba(0,0,0,.55))',
            display: 'flex', alignItems: 'flex-end',
            padding: 'clamp(1.5rem,4vw,3rem)'
          }}>
            <div>
              <p style={{ fontSize: '.6rem', letterSpacing: '.18em', textTransform: 'uppercase', color: 'rgba(255,255,255,.7)', marginBottom: '.5rem' }}>
                {blog.category} · {blog.readTime} min read
              </p>
              <h1 style={{
                fontFamily: 'var(--serif)', fontSize: 'clamp(1.6rem,4vw,2.8rem)',
                fontWeight: 300, color: '#fff', maxWidth: 700, lineHeight: 1.3
              }}>{blog.title}</h1>
              <p style={{ fontSize: '.7rem', color: 'rgba(255,255,255,.6)', marginTop: '.5rem' }}>
                {blog.author} · {new Date(blog.publishedAt).toLocaleDateString('en-IN', { day:'numeric', month:'long', year:'numeric' })}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="blog-detail-grid">
          {/* Article */}
          <article>
            <div
              style={{ lineHeight: 1.9, fontSize: '.9rem', color: 'var(--stone,#555)' }}
              dangerouslySetInnerHTML={{ __html: (blog.content || '').replace(/<(\/?)h1(?=[\s>])/gi, '<$1h2') }}
            />

            {/* Tags */}
            {tags.length > 0 && (
              <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--sand,#e8e3db)' }}>
                {tags.map(tag => (
                  <button type="button" key={tag} aria-label={`Filter posts by ${tag}`}
                    onClick={() => navigate(`/blog?tag=${encodeURIComponent(tag)}`)} style={{
                    display: 'inline-block', marginRight: '.5rem', marginBottom: '.5rem',
                    padding: '.25rem .75rem', border: '1px solid var(--sand,#e8e3db)',
                    fontSize: '.62rem', letterSpacing: '.12em', textTransform: 'uppercase',
                    color: 'var(--ink,#222)', background: 'none', cursor: 'pointer', overflowWrap: 'anywhere'
                  }}>#{tag}</button>
                ))}
              </div>
            )}

            <div style={{ marginTop: '2rem' }}>
              <Link to="/blog" style={{ fontSize: '.66rem', letterSpacing: '.14em', textTransform: 'uppercase', borderBottom: '1px solid var(--ink)' }}>
                ← Back to Blog
              </Link>
            </div>
          </article>

          {/* Sidebar */}
          <aside>
            {/* Share */}
            <div style={{ marginBottom: '2rem' }}>
              <p style={{ fontSize: '.6rem', letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--stone2,#999)', marginBottom: '1rem' }}>Share</p>
              <div style={{ display: 'flex', gap: '.75rem', flexWrap: 'wrap' }}>
                {[
                  ['Twitter / X', `https://twitter.com/intent/tweet?url=${window.location.href}&text=${encodeURIComponent(blog.title)}`],
                  ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${window.location.href}`],
                  ['Pinterest', `https://pinterest.com/pin/create/button/?url=${window.location.href}&description=${encodeURIComponent(blog.excerpt)}`],
                ].map(([label, href]) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer" style={{
                    fontSize: '.6rem', letterSpacing: '.12em', textTransform: 'uppercase',
                    padding: '.4rem .75rem', border: '1px solid var(--sand,#e8e3db)',
                    color: 'var(--ink)', textDecoration: 'none'
                  }}>{label}</a>
                ))}
                <button onClick={() => { navigator.clipboard.writeText(window.location.href); }} style={{
                  fontSize: '.6rem', letterSpacing: '.12em', textTransform: 'uppercase',
                  padding: '.4rem .75rem', border: '1px solid var(--sand,#e8e3db)',
                  color: 'var(--ink)', background: 'none', cursor: 'pointer'
                }}>Copy Link</button>
              </div>
            </div>

            {/* Related Products */}
            {blog.relatedProducts?.length > 0 && (
              <div>
                <p style={{ fontSize: '.6rem', letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--stone2,#999)', marginBottom: '1rem' }}>Featured Products</p>
                {blog.relatedProducts.map(product => (
                  <Link key={product._id} to={`/product/${product.slug}`} style={{
                    display: 'flex', gap: '.75rem', alignItems: 'center',
                    marginBottom: '1rem', textDecoration: 'none', color: 'inherit'
                  }}>
                    <img src={getImageUrl(product.images?.[0])} alt={product.name}
                      style={{ width: 56, height: 56, objectFit: 'cover', flexShrink: 0 }} />
                    <div>
                      <p style={{ fontSize: '.75rem', fontWeight: 500 }}>{product.name}</p>
                      <p style={{ fontSize: '.7rem', color: 'var(--stone2,#999)' }}>₹{product.price?.toLocaleString('en-IN')}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </aside>
        </div>

        {/* Related Posts */}
        {related.length > 0 && (
          <section style={{ borderTop: '1px solid var(--sand,#e8e3db)', padding: 'clamp(2rem,5vw,4rem) clamp(1.25rem,4vw,3rem)', background: 'var(--off,#faf9f7)' }}>
            <div style={{ maxWidth: 1280, margin: '0 auto' }}>
              <p style={{ fontSize: '.6rem', letterSpacing: '.2em', textTransform: 'uppercase', color: 'var(--stone2,#999)', marginBottom: '2rem', textAlign: 'center' }}>More from {blog.category}</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(260px,100%),1fr))', gap: '2rem' }}>
                {related.map(post => (
                  <Link key={post._id} to={`/blog/${post.slug}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                    <img loading="lazy" decoding="async" src={post.featuredImage} alt={post.title} style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', marginBottom: '.75rem' }} />
                    <p style={{ fontSize: '.6rem', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--stone2,#999)', marginBottom: '.4rem' }}>{post.readTime} min read</p>
                    <h3 style={{ fontFamily: 'var(--serif)', fontSize: '1.1rem', fontWeight: 400 }}>{post.title}</h3>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      <style>{`
        .blog-detail-grid {
          max-width: 1100px; margin: 0 auto; padding: clamp(1.5rem,4vw,3rem);
          display: grid; grid-template-columns: minmax(0,1fr); gap: 3rem;
        }
        .blog-detail-grid > * { min-width: 0; overflow-wrap: anywhere; }
        @media (min-width: 769px) {
          .blog-detail-grid { grid-template-columns: minmax(0,1fr) 260px; }
        }
        .blog-detail-grid article img { max-width: 100%; height: auto; }
        .blog-detail-grid article h2,.blog-detail-grid article h3 { font-family: var(--serif); font-weight: 400; }
        .blog-detail-grid article blockquote { border-left: 2px solid var(--ink); padding-left: 1rem; font-style: italic; color: var(--stone2,#999); }
      `}</style>
    </>
  );
}
