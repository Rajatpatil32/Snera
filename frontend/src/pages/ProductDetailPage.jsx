import SneraLoader from '../components/SneraLoader';
import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import API, { fmt, getImageUrl } from '../utils/api';
import SEOHead from '../components/SEOHead';
import { isGiftItem } from '../utils/giftItems';
import useSEO from '../hooks/useseo';
import { useCart } from '../context/CartContext';

export default function ProductDetailPage() {
  const { slug }              = useParams();
  const [searchParams]        = useSearchParams();
  const navigate              = useNavigate();
  const location              = useLocation();
  const { dispatch, toast }   = useCart();

  const [product,   setProduct]   = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [loadError,setLoadError]=useState(false);
  const [notFound,  setNotFound]  = useState(false);

  // Colour + image state
  const [activeColour, setActiveColour] = useState(0);
  const [activeImg,    setActiveImg]    = useState(0);

  // Cart state
  const [selSize, setSelSize] = useState('');
  const [qty,     setQty]     = useState(1);
  const [added,   setAdded]   = useState(false);

  // FAQ accordion state
  const [openFaq, setOpenFaq] = useState(null);

  useEffect(() => {
    let live=true;
    setLoading(true); setNotFound(false); setLoadError(false); setProduct(null); setAdded(false);
    API.get(`/products/${slug}`)
      .then(r => {
        if(!live)return;
        const p = r.data;
        // Old URL (slug renamed in Admin): API still returns the product — move to the current URL.
        if (p.slug && p.slug !== slug) {
          navigate(`/product/${p.slug}${location.search}`, { replace: true });
          return;
        }
        // Design-mode products bake one composite image per colour on the
        // server; present them through the same colorGroups shape the rest
        // of this page already knows how to render.
        if (p.designMode && p.designColors?.length && !p.colorGroups?.length) {
          p.colorGroups = p.designColors.map(c => ({
            name: c.name, hex: c.hex, images: c.image ? [c.image] : [],
            soldSizes: c.soldSizes || [], isDefault: c.isDefault,
          }));
        }
        setProduct(p);

        // Pre-select colour from URL param (passed from ProductCard)
        const colourParam = parseInt(searchParams.get('colour') || '0', 10);
        const hasGroups   = p.colorGroups?.length > 0;
        const initColour  = hasGroups ? Math.min(colourParam, p.colorGroups.length - 1) : 0;
        setActiveColour(initColour);
        setActiveImg(0);

        // Pre-select first available size in that colour
        const group     = hasGroups ? p.colorGroups[initColour] : null;
        const soldSizes = group?.soldSizes || p.soldSizes || [];
        const first     = (p.sizes || []).find(s => !soldSizes.includes(s));
        // Variant deep-link (?size=M) — used by Google Shopping feed landing pages
        const sizeParam = searchParams.get('size');
        const wanted    = sizeParam && (p.sizes || []).includes(sizeParam) && !soldSizes.includes(sizeParam) ? sizeParam : null;
        setSelSize(wanted || first || '');
      })
      .catch(err => { if(!live)return; if (err.response?.status === 404) setNotFound(true); else setLoadError(true); })
      .finally(() => {if(live)setLoading(false);});
    return ()=>{live=false};
  }, [slug, searchParams]);

  // When colour changes → reset image + recompute first available size
  const handleColourSwitch = (i) => {
    setActiveColour(i);
    setActiveImg(0);
    if (!product) return;
    const group     = product.colorGroups?.[i];
    const soldSizes = group?.soldSizes || product.soldSizes || [];
    const first     = (product.sizes || []).find(s => !soldSizes.includes(s));
    setSelSize(first || '');
  };

  if (loading) return <div style={{ paddingTop:'var(--nav-h)' }}><SneraLoader label="Loading product…"/></div>;
  if(loadError)return <div role="alert" style={{padding:"5rem 1rem",textAlign:"center"}}>Unable to load this product. <button className="ap-btn" onClick={()=>window.location.reload()}>Try again</button></div>;
  if (notFound || !product) return (
    <div style={{ paddingTop:'var(--nav-h)', textAlign:'center', padding:'8rem 2rem' }}>
      {/* Never let a missing/archived product be indexed (the host answers 404/410 where it can) */}
      <SEOHead title="Product not found | SNERA" description="This product is no longer available. Browse the SNERA collection." url={`https://snera.in/product/${slug}`} noindex={true} />
      <h1 style={{ fontFamily:'var(--serif)', fontSize:'2rem', fontWeight:300, marginBottom:'1rem' }}>Product not found</h1>
      <Link to="/shop" className="btn btn-dark">Back to Shop</Link>
    </div>
  );

  // ── Derive active images & sold-out sizes ──────────────────────────────────
  const hasGroups   = product.colorGroups?.length > 0;
  const activeGroup = hasGroups ? product.colorGroups[activeColour] : null;
  const images      = activeGroup?.images?.length ? activeGroup.images : product.images || [];
  const soldSizes   = activeGroup?.soldSizes?.length ? activeGroup.soldSizes : product.soldSizes || [];

  const isSold = (sz) => soldSizes.includes(sz);
  const requiresSize = (product.sizes || []).length > 0; // some gift items have no size/variant at all

  // ── Size-based price add-on (e.g. XL/XXL cost more than the base price) ────
  const sizeExtra   = (sz) => (product.sizePricing || []).find(sp => sp.size === sz)?.extraPrice || 0;
  const finalPrice  = product.price + sizeExtra(selSize);
  const finalCompare = product.comparePrice ? product.comparePrice + sizeExtra(selSize) : null;

  // ── Add to cart ────────────────────────────────────────────────────────────
  const addToCart = () => {
    if (requiresSize && !selSize) return;
    dispatch({
      type: 'ADD',
      payload: {
        product: {
          ...product,
          images: images.length ? images : product.images,
        },
        size: requiresSize ? selSize : null,
        qty,
        price: finalPrice, // size-adjusted unit price
        // The chosen colour was never passed here, so colour variants merged and the order lost the colour.
        colour: activeGroup ? { name: activeGroup.name, hex: activeGroup.hex, image: images[0] } : undefined,
      },
    });
    dispatch({ type: 'OPEN' });
    toast(`${product.name}${activeGroup ? ` (${activeGroup.name})` : ''} added`);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  // ── SEO ────────────────────────────────────────────────────────────────────
  // The API returns `seoMeta` (generated server-side from the real product data — the same
  // values baked into the prerendered HTML). Fallbacks keep older API versions working.
  const sm = product.seoMeta;

  const crumbs = sm?.breadcrumbs || [
    { name: 'Home', url: '/' },
    { name: 'Shop', url: '/shop' },
    { name: product.category, url: `/shop?category=${encodeURIComponent(product.category)}` },
    { name: product.name, url: `/product/${product.slug}` },
  ];

  const seoTitle = sm?.title || product.seo?.metaTitle
    || `Buy ${product.name} Online | ${product.category} | SNERA`;

  const metaDescription = sm?.description || product.seo?.metaDescription
    || (product.description
      ? `Buy ${product.name} online at SNERA. ${product.description.slice(0, 100)}. ${product.fabric ? `Made from ${product.fabric}. ` : ''}Free shipping above ₹999.`
      : `Buy ${product.name} online at SNERA — premium Indian fashion. ${product.fabric ? `Made from ${product.fabric}. ` : ''}Available in ${(product.sizes || []).join(', ')}. Free shipping above ₹999.`);

  const ogImg = sm?.og?.image || (() => {
    const imgs = (product.colorGroups?.find(g => g.isDefault) || product.colorGroups?.[0])?.images || product.images || [];
    return imgs[0] ? (imgs[0].startsWith('http') ? imgs[0] : `https://snera.in${imgs[0]}`) : 'https://snera.in/images/og-share.jpg';
  })();

  // Alt text: admin override / generated text from the server, with the old text as fallback.
  const altFor = (src, fallback) => sm?.images?.find(i => i.url === getImageUrl(src))?.alt || fallback;

  // SEOHead only receives the values the server already validated (never the raw canonical override).
  const headProduct = sm
    ? { price: product.price, seo: { metaTitle: sm.title, metaDescription: sm.description, keywords: sm.keywords, ogTitle: sm.og.title, ogDescription: sm.og.description } }
    : product;

  // schemas comes from useSEO — this is the ONLY place product JSON-LD is built.
  const schemas = useSEO({
    type: 'product',
    product,
    productJsonLd: sm?.jsonLd?.product,
    faqJsonLd: sm?.jsonLd?.faq,
    breadcrumbs: crumbs,
    pageUrl: `/product/${product.slug}`,
    pageName: seoTitle,
    pageDescription: metaDescription,
    datePublished: product.createdAt ? new Date(product.createdAt).toISOString().split('T')[0] : undefined,
    dateModified: product.updatedAt ? new Date(product.updatedAt).toISOString().split('T')[0] : undefined,
  });

  return (
    <>
      <SEOHead
        title={seoTitle}
        description={metaDescription}
        url={`https://snera.in/product/${product.slug}`}
        canonical={sm?.canonical}
        noindex={sm ? !sm.indexable : false}
        image={ogImg}
        product={headProduct}
        schemas={schemas}
      />

      <div style={{ paddingTop:'var(--nav-h)' }}>
        <div className="container" style={{ paddingTop:'.75rem' }}>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <React.Fragment key={c.url + i}>
                {i > 0 && <span>/</span>}
                {i === crumbs.length - 1
                  ? <span style={{ color:'var(--ink)' }}>{c.name}</span>
                  : <Link to={c.url}>{c.name}</Link>}
              </React.Fragment>
            ))}
          </nav>
        </div>

        <div className="container" style={{ paddingBottom:'5rem' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'clamp(2rem,5vw,5rem)', alignItems:'start' }}>

            {/* ── LEFT: images ── */}
            <div>
              {/* Main image */}
              <div style={{ aspectRatio:'3/4', background:'var(--off)', overflow:'hidden', marginBottom:'.65rem', display:'flex', alignItems:'center', justifyContent:'center', position:'relative' }}>
                {images[activeImg] ? (
                  <img
                    src={getImageUrl(images[activeImg])}
                    alt={altFor(images[activeImg], `${product.name}${activeGroup ? ` — ${activeGroup.name}` : ''} view ${activeImg+1}`)}
                    width="900" height="1200"
                    fetchpriority="high" decoding="async"
                    style={{ width:'100%', height:'100%', objectFit:'cover' }}
                  />
                ) : (
                  <span style={{ fontFamily:'var(--serif)', fontSize:'8rem', fontWeight:300, color:'rgba(28,27,24,.08)' }}>
                    {product.glyph || '◈'}
                  </span>
                )}
                {product.badge && (
                  <span className={`prod-badge prod-badge-${product.badge.toLowerCase()}`} style={{ position:'absolute', top:'1rem', left:'1rem' }}>
                    {product.badge}
                  </span>
                )}

                {/* Colour name label overlay */}
                {activeGroup && (
                  <div style={{ position:'absolute', bottom:'1rem', right:'1rem', display:'flex', alignItems:'center', gap:'.45rem', background:'rgba(255,255,255,.92)', padding:'.35rem .65rem', backdropFilter:'blur(4px)' }}>
                    <span style={{ width:12, height:12, borderRadius:'50%', background:activeGroup.hex, border:'1px solid rgba(0,0,0,.18)', flexShrink:0 }}/>
                    <span style={{ fontSize:'.62rem', letterSpacing:'.1em', color:'var(--ink)', textTransform:'uppercase' }}>{activeGroup.name}</span>
                  </div>
                )}
              </div>

              {/* Thumbnails for active colour */}
              {images.length > 1 && (
                <div style={{ display:'flex', gap:'.5rem', flexWrap:'wrap', marginBottom:'.65rem' }}>
                  {images.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveImg(i)}
                      style={{
                        width:64, height:86, overflow:'hidden', padding:0,
                        border: `1px solid ${i===activeImg ? 'var(--ink)' : 'var(--sand)'}`,
                        cursor:'pointer', background:'none', transition:'border-color var(--t)',
                      }}
                    >
                      <img src={getImageUrl(img)} alt={altFor(img, `${product.name}${activeGroup ? ` ${activeGroup.name}` : ''} — view ${i + 1}`)} width="64" height="86" loading="lazy" decoding="async" style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* ── RIGHT: info ── */}
            <div style={{ display:'flex', flexDirection:'column', gap:'1.15rem', paddingTop:'1rem' }}>
              <div style={{ fontSize:'.58rem', letterSpacing:'.22em', textTransform:'uppercase', color:'var(--stone)' }}>
                {product.category} · {product.gender}
              </div>

              <h1 style={{ fontFamily:'var(--serif)', fontWeight:300, fontSize:'clamp(1.5rem,3vw,2.5rem)', lineHeight:1.15, letterSpacing:'-.01em' }}>
                {product.name}
              </h1>

              {/* Price */}
              <div style={{ display:'flex', alignItems:'center', gap:'.9rem' }}>
                <span style={{ fontSize:'1.2rem', fontWeight:500 }}>{fmt(finalPrice)}</span>
                {finalCompare && (
                  <span style={{ fontSize:'.9rem', color:'var(--stone)', textDecoration:'line-through' }}>{fmt(finalCompare)}</span>
                )}
                {finalCompare && (
                  <span style={{ fontSize:'.58rem', letterSpacing:'.14em', textTransform:'uppercase', fontWeight:600, padding:'.2rem .55rem', background:'var(--accent)', color:'var(--white)' }}>
                    {Math.round((1-finalPrice/finalCompare)*100)}% off
                  </span>
                )}
              </div>
              {sizeExtra(selSize) > 0 && (
                <p style={{ fontSize:'.68rem', color:'var(--stone2)', marginTop:'-.7rem' }}>
                  Includes +{fmt(sizeExtra(selSize))} for size {selSize}
                </p>
              )}

              <div style={{ height:1, background:'var(--sand)' }}/>

              <p style={{ fontSize:'.85rem', color:'var(--stone2)', lineHeight:1.8 }}>{product.description}</p>

              {/* Product details — generated from the product's data and the policy pages (same text as the pre-rendered HTML) */}
              {sm?.facts?.length > 0 && (
                <dl style={{ margin:'1.25rem 0 0', display:'grid', gridTemplateColumns:'max-content 1fr', gap:'.45rem 1.1rem', fontSize:'.78rem', lineHeight:1.6 }}>
                  {sm.facts.map(f => (
                    <React.Fragment key={f.label}>
                      <dt style={{ color:'var(--stone)', textTransform:'uppercase', letterSpacing:'.1em', fontSize:'.62rem', paddingTop:'.15rem' }}>{f.label}</dt>
                      <dd style={{ margin:0, color:'var(--stone2)' }}>{f.value}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              )}

              {/* ── Colour picker ── */}
              {hasGroups && product.colorGroups.length > 0 && (
                <div>
                  <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'.65rem' }}>
                    <span style={{ fontSize:'.6rem', letterSpacing:'.18em', textTransform:'uppercase', color:'var(--stone)' }}>
                      Colour
                    </span>
                    <span style={{ fontSize:'.78rem', fontWeight:500, color:'var(--ink)' }}>
                      {activeGroup?.name || ''}
                    </span>
                  </div>
                  <div style={{ display:'flex', gap:'.6rem', flexWrap:'wrap' }}>
                    {product.colorGroups.map((g, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleColourSwitch(i)}
                        title={g.name}
                        aria-label={`${g.name}${i===activeColour?' (selected)':''}`}
                        style={{
                          display:'flex', flexDirection:'column', alignItems:'center', gap:'.35rem',
                          background:'transparent', border:'none', cursor:'pointer', padding:'.35rem',
                        }}
                      >
                        <span style={{
                          display:'block',
                          width:28, height:28, borderRadius:'50%', background:g.hex,
                          border: i===activeColour ? '2.5px solid var(--ink)' : '1.5px solid rgba(0,0,0,.2)',
                          boxShadow: i===activeColour ? '0 0 0 2px var(--white),0 0 0 3.5px var(--ink)' : 'none',
                          transition:'box-shadow .18s, border .18s, transform .18s',
                          transform: i===activeColour ? 'scale(1.12)' : 'scale(1)',
                        }}/>
                        <span style={{ fontSize:'.56rem', color: i===activeColour ? 'var(--ink)' : 'var(--stone)', letterSpacing:'.06em', whiteSpace:'nowrap' }}>
                          {g.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Size picker (only for products that actually have sizes/variants) ── */}
              {requiresSize && (
              <div>
                <div style={{ fontSize:'.6rem', letterSpacing:'.18em', textTransform:'uppercase', color:'var(--stone)', marginBottom:'.6rem' }}>{["Phone Cases & Accessories", "3D Car Frames"].includes(product.category) ? "Choose option" : "Size"}</div>
                <div style={{ display:'flex', gap:'.45rem', flexWrap:'wrap' }}>
                  {(product.sizes || []).map(sz => {
                    const extra = sizeExtra(sz);
                    return (
                    <div key={sz} style={{ position:'relative' }}>
                      <button
                        type="button"
                        onClick={() => !isSold(sz) && setSelSize(sz)}
                        disabled={isSold(sz)}
                        style={{
                          minWidth:42, height:42, padding:'0 .5rem', border:'1px solid',
                          fontSize:'.7rem', fontWeight:500, letterSpacing:'.04em',
                          display:'flex', alignItems:'center', justifyContent:'center',
                          cursor: isSold(sz) ? 'not-allowed' : 'pointer',
                          fontFamily:'var(--sans)',
                          background:  selSize===sz ? 'var(--ink)' : 'transparent',
                          color:       selSize===sz ? 'var(--white)' : isSold(sz) ? 'var(--sand2)' : 'var(--stone2)',
                          borderColor: selSize===sz ? 'var(--ink)' : 'var(--sand)',
                          opacity:     isSold(sz) ? .4 : 1,
                          textDecoration: isSold(sz) ? 'line-through' : 'none',
                          transition:'all var(--t)',
                        }}
                      >{sz}</button>
                      {extra > 0 && !isSold(sz) && (
                        <span style={{
                          position:'absolute', top:-8, right:-8, background:'var(--accent)', color:'var(--white)',
                          fontSize:'.52rem', fontWeight:600, padding:'.1rem .3rem', lineHeight:1.4, whiteSpace:'nowrap',
                        }}>+{fmt(extra)}</span>
                      )}
                    </div>
                    );
                  })}
                </div>
                {!selSize && <p style={{ fontSize:'.68rem', color:'var(--accent)', marginTop:'.4rem' }}>Please select a size</p>}
              </div>
              )}

              {/* Customised gifts: set expectations before the buyer reaches checkout */}
              {(sm ? sm.customisable : isGiftItem(product)) && (
                <p style={{ fontSize:'.78rem', color:'var(--stone2)', background:'var(--off)', border:'1px solid var(--sand)', padding:'.75rem 1rem', marginBottom:'1rem', lineHeight:1.6 }}>
                  ✏️ <strong>Made just for you.</strong> At checkout you’ll tell us the name, text or photo you want on it, and we’ll confirm a preview before printing.
                </p>
              )}

              {/* ── Qty + Add to cart ── */}
              <div style={{ display:'flex', alignItems:'center', gap:'1rem' }}>
                <div style={{ display:'flex', alignItems:'center', border:'1px solid var(--sand)' }}>
                  <button type="button" onClick={() => qty>1 && setQty(q=>q-1)} style={{ width:36, height:36, display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1rem', color:'var(--stone2)', background:'none', border:'none', cursor:'pointer' }}>−</button>
                  <span style={{ width:42, textAlign:'center', fontSize:'.83rem', fontWeight:500, height:36, display:'flex', alignItems:'center', justifyContent:'center', borderLeft:'1px solid var(--sand)', borderRight:'1px solid var(--sand)' }}>{qty}</span>
                  <button type="button" onClick={() => qty<10 && setQty(q=>q+1)} style={{ width:36, height:36, display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1rem', color:'var(--stone2)', background:'none', border:'none', cursor:'pointer' }}>+</button>
                </div>

                <button
                  type="button"
                  onClick={addToCart}
                  disabled={requiresSize && !selSize}
                  style={{
                    flex:1, padding:'.95rem',
                    background: added ? 'var(--success)' : (!requiresSize || selSize) ? 'var(--ink)' : 'var(--sand)',
                    color:'var(--white)',
                    fontFamily:'var(--sans)', fontSize:'.68rem', fontWeight:500, letterSpacing:'.2em', textTransform:'uppercase',
                    border:`1px solid ${added ? 'var(--success)' : (!requiresSize || selSize) ? 'var(--ink)' : 'var(--sand)'}`,
                    display:'flex', alignItems:'center', justifyContent:'center', gap:'.6rem',
                    cursor: (!requiresSize || selSize) ? 'pointer' : 'not-allowed',
                    transition:'all var(--t)',
                  }}
                >
                  {added ? '✓ Added to Cart' : 'Add to Cart'}
                </button>
              </div>

              {/* Meta */}
              <div style={{ height:1, background:'var(--sand)' }}/>
              <div style={{ display:'flex', gap:'1.75rem', flexWrap:'wrap' }}>
                {[
                  { i:<><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>, t:'Ships in 24 hrs' },
                  { i:<><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></>, t:'2-day return' },
                  { i:<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>, t:'Secure checkout' },
                ].map(({ i, t }) => (
                  <div key={t} style={{ fontSize:'.7rem', color:'var(--stone2)', display:'flex', alignItems:'center', gap:'.38rem' }}>
                    <svg viewBox="0 0 24 24" style={{ width:13, height:13, stroke:'currentColor', fill:'none', strokeWidth:1.5, flexShrink:0 }}>{i}</svg>
                    {t}
                  </div>
                ))}
              </div>

              {/* Fabric / care */}
              {(product.fabric || product.careInstructions) && (
                <>
                  <div style={{ height:1, background:'var(--sand)' }}/>
                  {product.fabric          && <div style={{ fontSize:'.78rem', color:'var(--stone2)' }}><strong style={{ color:'var(--ink)', fontWeight:500 }}>Fabric:</strong> {product.fabric}</div>}
                  {product.careInstructions && <div style={{ fontSize:'.78rem', color:'var(--stone2)' }}><strong style={{ color:'var(--ink)', fontWeight:500 }}>Care:</strong> {product.careInstructions}</div>}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <section style={{ borderTop: '1px solid var(--sand)', padding: 'clamp(3rem,6vw,5rem) 0' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <span className="label" style={{ marginBottom: '.75rem', display: 'block' }}>FAQs</span>
          <h2 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: 'clamp(1.4rem,3vw,2rem)', letterSpacing: '-.01em', marginBottom: '2rem' }}>
            Common questions
          </h2>

          {(sm?.faq || [
            {
              q: `What sizes are available for ${product.name}?`,
              a: product.sizes?.length
                ? `${product.name} is available in sizes: ${product.sizes.join(', ')}. If you're between sizes, we recommend sizing up.`
                : 'Please check the size picker above for available sizes.',
            },
            {
              q: `What is the fabric of ${product.name}?`,
              a: product.fabric
                ? `${product.name} is made from ${product.fabric}. We use premium fabrics for lasting comfort.`
                : 'Fabric details are listed in the product description above.',
            },
            {
              q: 'Can I customize or design my own t-shirt on SNERA?',
              a: 'Yes — SNERA offers customizable t-shirts. You can upload your own design or artwork, choose placement, size, and premium 220 GSM cotton color, and we print and deliver it across India.',
            },
            {
              q: 'What is your return policy?',
              a: 'We accept returns within 7 days of delivery on eligible items in original, unused condition. Refunds are processed within 5–7 business days. Sale and customised items are not eligible.',
            },
            {
              q: 'How long does delivery take?',
              a: 'Orders are dispatched within 24–48 hours. Standard delivery takes 5–7 business days. Express delivery (2–3 days) is available at checkout.',
            },
            {
              q: 'What payment methods are accepted?',
              a: 'We accept all major credit/debit cards, UPI, net banking, and wallets via Razorpay. All transactions are secured.',
            },
            {
              q: 'Can I exchange for a different size?',
              a: 'Yes — exchanges for a different size are accepted within 7 days of delivery. Contact us at contact@snera.in to initiate.',
            },
          ]).map(({ q, a }, i) => (
            <div
              key={i}
              itemScope
              itemType="https://schema.org/Question"
              style={{ borderBottom: '1px solid var(--sand)' }}
            >
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                aria-expanded={openFaq === i}
                style={{
                  width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '1.1rem 0', background: 'none', border: 'none', cursor: 'pointer',
                  textAlign: 'left', gap: '1rem',
                }}
              >
                <span itemProp="name" style={{ fontSize: '.85rem', fontWeight: 500, color: 'var(--ink)', lineHeight: 1.5 }}>{q}</span>
                <svg
                  viewBox="0 0 24 24"
                  style={{
                    width: 16, height: 16, flexShrink: 0, stroke: 'var(--stone)',
                    fill: 'none', strokeWidth: 1.8, transition: 'transform .2s',
                    transform: openFaq === i ? 'rotate(180deg)' : 'none',
                  }}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {openFaq === i && (
                <div
                  itemScope
                  itemType="https://schema.org/Answer"
                  style={{ paddingBottom: '1.1rem' }}
                >
                  <p itemProp="text" style={{ fontSize: '.82rem', color: 'var(--stone2)', lineHeight: 1.8, margin: 0 }}>{a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <style>{`
        @media(max-width:768px){
          .container>div>div[style*="grid-template-columns"]{grid-template-columns:1fr!important}
        }
      `}</style>
    </>
  );
}