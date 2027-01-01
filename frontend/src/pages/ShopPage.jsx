import { collectionLabel } from '../utils/collectionLabel';
import {items as everyday,hub as dailyHub,matches as matchDaily} from '../data/dailyUse';
import SneraLoader from '../components/SneraLoader';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import API from '../utils/api';
import SEOHead from '../components/SEOHead';
import InvitationFeature, { InvitationGallery } from '../components/InvitationFeature';
import useSEO from '../hooks/useseo';
import { Card, ShopByInterest, collectionUrl, PAGE_SIZE, pageNumber, pageUrl, productList, useCollections, readTopics } from '../components/ApprovedCatalogue';
import { shoppingGuide } from '../data/shoppingGuide';
import { nfcWhatsAppLink, whatsAppLink } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';
import { useReveal } from '../hooks/useReveal';

import packs from '../data/packs.json';
const GENDERS = ['All', 'Men', 'Women', 'Unisex'];
const SITE = 'https://snera.in';
// A legacy search template was crawled literally, sometimes encoded twice.
const templateQuery = /^(?:\{search_term_string\}|%7Bsearch_term_string%7D)$/i;

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hash, state } = useLocation();
  if (searchParams.getAll('q').some(value => templateQuery.test(value.trim()))) {
    const clean = new URLSearchParams([...searchParams].filter(([key, value]) =>
      key !== 'q' || !templateQuery.test(value.trim())));
    return <Navigate replace to={{ pathname: '/shop', search: clean.toString(), hash }} state={state}/>;
  }
  return <ShopCatalogue searchParams={searchParams} setSearchParams={setSearchParams}/>;
}

function ShopCatalogue({ searchParams, setSearchParams }) {
  const request = useRef(null);
  const [error,setError]=useState(false);
  const [products, setProducts] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [total,    setTotal]    = useState(0);
  const [budget,setBudget] = useState(null);
  const [suggested, setSuggested] = useState(false);
  const page = pageNumber(searchParams);
  const [pages,    setPages]    = useState(1);
  const collections = useCollections();
  const categories = ['All', ...collections.map(c => c.name)];

  const catParam    = searchParams.get('category') || 'All';
  const query = searchParams.get('q') || '';
  const guide = query && page === 1 && shoppingGuide(query, readTopics('snera-related'), readTopics('snera-spotlight'));
  const nfcSearch = guide && (guide[0] === '/build-your-nfc-pack' || guide[0].startsWith('/personalised-nfc'));
  const stlSearch = guide && guide[0].startsWith('/stl-files');
  const genderParam = searchParams.get('gender')   || 'All';
  useReveal();

  const fetchProducts = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setLoading(true); setError(false);
    try {
      const params = { page, limit: PAGE_SIZE, q: query, view: 'card' };
      if (catParam !== 'All')    params.category = catParam;
      if (genderParam !== 'All') params.gender   = genderParam;

      const r = await API.get('/products', { params, signal });
      if (signal.aborted) return;
      setBudget(r.data.budget || null);
      const extra = !r.data.budget && query.trim() && genderParam === 'All' && ['All','Gifts'].includes(catParam)
        ? packs.filter(p => query.toLowerCase().trim().split(/\s+/).every(word =>
          [p.name, ...p.tags, ...p.designs].join(' ').toLowerCase().includes(word.replace(/s$/, '')))) : [];
      setProducts([...(page === 1 ? extra : []), ...(r.data.products || [])]);
      setTotal((r.data.total || 0) + extra.length);
      setSuggested(r.data.suggested === true);
      setPages(r.data.pages || 1);
    } catch {
      if (signal.aborted) return;
      setProducts([]);
      setTotal(0);
      setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [catParam, genderParam, query, page]);

  useEffect(() => {
    fetchProducts();
    return () => request.current?.abort();
  }, [fetchProducts]);

  const setFilter = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val === 'All') next.delete(key);
    else next.set(key, val);
    next.delete('page');
    setSearchParams(next);
  };

  const filtered = catParam !== 'All' || genderParam !== 'All' || Boolean(query);
  const collection = collections.find(c => c.name === catParam && c.slug);
  // Use the same destination for the primary result and the shopping guide.
  const dailyMatches = page===1 && genderParam==='All' && !budget && ['All','Gifts'].includes(catParam) && query.trim().length>1
    ? everyday.filter(item=>matchDaily(item,query)) : [];
  const digitalMatch = stlSearch ? guide : !nfcSearch && page === 1 && query && [
    [/3d model(?:ling)?\b|3d print(?:able)? files?/i, '/stl-files','Request a custom STL file from a photo or sketch'],
    [/rsvp|wedding (?:web)?site|wedding link/i,'/invitations/weddings.html','Preview wedding websites with RSVP'],
    [/birthday|जन्मदिन/i,'/invitations/birthday-invitations.html','Birthday invitation videos'],
    [/baby shower|godh bharai|गोद भराई/i,'/invitations/baby-shower-invitations.html','Baby shower and Godh Bharai invitations'],
    [/haldi|meh[n]?di|हल्दी/i,'/invitations/haldi-mehndi-invitations.html','Haldi and mehndi invitations'],
    [/engagement|roka|sagai|सगाई/i,'/invitations/engagement-invitations.html','Engagement and roka invitation videos'],
    [/save the date/i,'/invitations/save-the-date.html','Save the date videos'],
    [/hindi.*(?:invitation|wedding)|हिंदी/i,'/invitations/hindi-invitation-maker.html','हिंदी में निमंत्रण बनाएं'],
    [/wedding|shaadi|shadi|vivah|marriage|nikah|शादी|विवाह/i,'/invitations/wedding-invitations.html','Wedding invitation videos'],
    [/invitation|invite|digital products?|\be[ -]?cards?\b|निमंत्रण/i,'/collection/digital-video-invitations','Choose a video invitation by occasion and language']
  ].find(([pattern]) => pattern.test(query))?.slice(1);
  const searchDesigns = !stlSearch && !nfcSearch && page === 1 && !/rsvp|website|\bstl\b|gift|frame|case|keychain|t-shirt/i.test(query) &&
    /invitations?|invites?|\be[ -]?cards?\b|shaadi|shadi|\bvivah\b|(?:wedding|marriage|birthday|anniversary|engagement|baby shower) (?:cards?|videos?)|निमंत्रण|शादी|विवाह|लग्न|લગ્ન|திருமணம்|పెళ్లి|বিয়ে/i.test(query);
  const showInvitations = !stlSearch && !nfcSearch && page === 1 && (!filtered || collection?.slug === 'digital-video-invitations' ||
    /\b(?:weddings?|invitations?|invites?|shaadi|shadi|vivah|nikah|haldi|mehndi|sangeet|rsvp)\b|शादी|विवाह|लग्न|निमंत्रण/i.test(query));
  const path = pageUrl('/shop', filtered ? 1 : page);
  const canonicalUrl = SITE + path;
  const categoryLabel = catParam !== 'All' ? collectionLabel(catParam) : 'All products';
  const pageLabel = page > 1 ? ` | Page ${page}` : '';
  const shopTitle = `Shop Phone Cases, T-Shirts & Personalised Gifts${pageLabel} | SNERA`;
  const shopDesc = 'Browse phone cases, graphic tees, car frames, 3D prints and personalised gifts. Compare designs and prices in rupees and order online across India.';

  const schemas = useSEO({
    type: 'shop',
    breadcrumbs: [{ name: 'Home', url: '/' }, { name: 'Shop', url: path }],
    pageUrl: path,
    pageName: shopTitle,
    pageDescription: shopDesc,
    webPageType: 'CollectionPage',
  });
  const list = !filtered && !loading && !error && products.length > 0 ? {
    '@context': 'https://schema.org',
    name: categoryLabel, url: canonicalUrl,
    ...productList(products, total, page),
  } : null;

  return (
    <>
      <SEOHead
        title={shopTitle}
        description={shopDesc}
        url={canonicalUrl}
        noindex={filtered || (!loading && !error && page > pages)}
        schemas={list ? [...schemas, list] : schemas}
      />

      <div style={{ paddingTop:'var(--nav-h)', background: 'var(--white)' }}>
        {/* Page header */}
        <div style={{
          borderBottom:'1px solid var(--sand)',
          padding:'clamp(2.5rem,4vw,4rem) 0',
          background:'var(--gradient-subtle)'
        }}>
          <div className="container">
            <div className="breadcrumb" style={{marginBottom:'1.25rem'}}>
              <Link to="/">Home</Link><span>/</span><span style={{color:'var(--ink)', fontWeight:600}}>Shop</span>
            </div>
            <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',flexWrap:'wrap',gap:'1.5rem'}}>
              <div>
                <span className="label">SNERA shop</span>
                <h1 style={{
                  fontFamily:'var(--sans)',fontWeight:700,
                  fontSize:'clamp(2.2rem,4vw,3.2rem)',letterSpacing:'-.02em'
                }}>
                  {categoryLabel}{page > 1 ? ` · Page ${page}` : ''}
                </h1>
                {!loading && !error && ((!searchDesigns && !stlSearch) || total>0) && <p style={{fontSize:'.82rem',color:'var(--stone2)',marginTop:'.35rem',fontWeight:500}}>{total} {total === 1 ? 'product' : 'products'}</p>}
                {collection && <Link to={collectionUrl(collection)} style={{ textDecoration: 'underline' }}>Browse the full {collectionLabel(collection.name)} collection</Link>}
              </div>

              {/* Filters */}
              <div style={{display:'flex',gap:'1.5rem',flexWrap:'wrap'}}>
                {/* Category filter */}
                <div>
                  <span style={{fontSize:'.62rem',letterSpacing:'.18em',textTransform:'uppercase',color:'var(--accent)',display:'block',marginBottom:'.4rem',fontWeight:700}}>Category</span>
                  <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
                    {categories.map(c => (
                      <button key={c} aria-pressed={catParam === c} onClick={() => setFilter('category', c)} style={{
                        fontSize:'.68rem',letterSpacing:'.08em',textTransform:'uppercase',
                        padding:'.35rem .9rem',borderRadius:'var(--radius-sm)',border:'1px solid',cursor:'pointer',
                        fontFamily:'var(--sans)',fontWeight:600,
                        background: catParam === c ? 'var(--gradient)' : 'var(--white)',
                        color:      catParam === c ? 'var(--white)' : 'var(--stone2)',
                        borderColor:catParam === c ? 'transparent' : 'var(--sand)',
                        transition:'all var(--t)',
                        boxShadow:  catParam === c ? '0 4px 15px rgba(108,92,231,.25)' : 'none'
                      }}>{collectionLabel(c)}</button>
                    ))}
                  </div>
                </div>

                {/* Gender filter */}
                <div>
                  <span style={{fontSize:'.62rem',letterSpacing:'.18em',textTransform:'uppercase',color:'var(--accent)',display:'block',marginBottom:'.4rem',fontWeight:700}}>Fit</span>
                  <div style={{display:'flex',gap:'.4rem',flexWrap:'wrap'}}>
                    {GENDERS.map(g => (
                      <button key={g} aria-pressed={genderParam === g} onClick={() => setFilter('gender', g)} style={{
                        fontSize:'.68rem',letterSpacing:'.08em',textTransform:'uppercase',
                        padding:'.35rem .9rem',borderRadius:'var(--radius-sm)',border:'1px solid',cursor:'pointer',
                        fontFamily:'var(--sans)',fontWeight:600,
                        background: genderParam === g ? 'var(--gradient)' : 'var(--white)',
                        color:      genderParam === g ? 'var(--white)' : 'var(--stone2)',
                        borderColor:genderParam === g ? 'transparent' : 'var(--sand)',
                        transition:'all var(--t)',
                        boxShadow:  genderParam === g ? '0 4px 15px rgba(108,92,231,.25)' : 'none'
                      }}>{g}</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Products grid */}
        <div className="container sect">
          {page === 1 && (!filtered || dailyMatches.length>0 || (!query && !budget && catParam==='Gifts')) &&
            <aside style={{marginBottom:20,padding:14,borderRadius:14,background:'#f3efe5'}}>
              <Link to={dailyHub} state={{daily:query}} style={{display:'flex',alignItems:'center',gap:16,color:'#163f33'}}>
                <img alt="" width="72" height="72" style={{borderRadius:10}} src={(dailyMatches[0]||everyday[8]).images[0]}/>
                <div><strong>{dailyMatches.length?dailyMatches.length+' matching daily use '+(dailyMatches.length===1?'design':'designs'):'45 daily use 3D designs'}</strong>
                  <div>Watch how each concept works or explore it in 360°. Ask about STL files or printed items →</div></div>
              </Link>
              {dailyMatches.slice(0,5).map(row=><Link key={row.path} to={row.path} style={{display:'inline-block',padding:'9px 15px 3px 0',textDecoration:'underline'}}>{row.name}</Link>)}
            </aside>}
          {digitalMatch && <a className="ap-btn" style={{display:'inline-flex',maxWidth:'100%',whiteSpace:'normal',marginBottom:16}} href={digitalMatch[0]}>{digitalMatch[1]} →</a>}
          {searchDesigns ? <>
            {digitalMatch?.[0] !== '/collection/digital-video-invitations' &&
              <a href="/collection/digital-video-invitations" style={{display:'block',width:'fit-content',textDecoration:'underline',marginBottom:16}}>All digital invitations →</a>}
            <InvitationGallery key={query} initialTerm={query}/>
          </> : showInvitations && <InvitationFeature compact/>}
          {budget && !loading && !error && <p role="status" style={{marginBottom:16}}>
            Listed base prices {budget.inclusive ? 'up to' : 'under'} ₹{budget.amount.toLocaleString('en-IN')}. Check stock, option charges and delivery on the product page.
          </p>}
          {guide && !stlSearch && !loading && (!budget || nfcSearch) && <Link to={guide[0]} style={{display:'block',padding:'1rem',marginBottom:'1.25rem',background:'var(--sand)',borderRadius:8,textDecoration:'underline'}}>
            {guide[1]} <span aria-hidden="true">→</span>
          </Link>}
          {loading ? (
            <SneraLoader skeleton/>
          ) : error ? (<div role="alert" style={{textAlign:"center",padding:32}}>Unable to load products. <button className="ap-btn" onClick={fetchProducts}>Try again</button></div>) : products.length === 0 && nfcSearch ? (
            <div style={{textAlign:'center',padding:'2rem 0'}}>
              <p>No ready-made match. Ask our tech team about a custom NFC design and price.</p>
              <a className="ap-btn" style={{marginTop:18,whiteSpace:'normal'}}
                href={nfcWhatsAppLink('Hi SNERA Tech Team! Can you help me choose a personalised NFC product and share a quote?')}
                onClick={() => trackGrowth('whatsapp')} target="_blank" rel="noopener noreferrer">Ask the NFC team on WhatsApp</a>
            </div>
          ) : products.length === 0 ? (
            <div style={{textAlign:'center',padding:'2rem 0',color:'var(--stone2)'}}>
              <p style={{fontFamily:'var(--sans)',fontSize:'1.5rem',fontWeight:600,marginBottom:'1rem'}}>{dailyMatches.length ? 'No products match for immediate checkout. See the designs above to request a quote.' : digitalMatch || searchDesigns ? 'Explore the digital options above.' : page > pages ? 'This page is no longer available.' : 'No products match your filters.'}</p>
              <p style={{fontSize:'.88rem'}}>Try adjusting your filters or <Link to="/shop" style={{ textDecoration: 'underline' }}>browse all products</Link>.</p>
              {query.trim() && page === 1 && <a className="ap-btn" style={{marginTop:18}}
                href={whatsAppLink('Hi SNERA, can you help me find a product or discuss a custom design?')}
                onClick={() => trackGrowth('whatsapp')} target="_blank" rel="noopener noreferrer">Ask SNERA on WhatsApp</a>}
            </div>
          ) : (
            <>
              {suggested && <p role="status" style={{marginBottom:'1rem'}}>Related matches for “{query.slice(0,100)}”. Check the exact model or size on the product page.</p>}
              <div className="ap-grid">
                {products.map((p,i) => <Card priority={i<2} key={p._id || p.slug} p={p} />)}
              </div>

              {/* Pagination */}
              {pages > 1 && (
                <nav aria-label="Product pages" style={{display:'flex',flexWrap:'wrap',justifyContent:'center',gap:'.5rem',marginTop:'3.5rem'}}>
                  {Array.from({length:pages},(_,i)=>i+1).map(n => (
                    <Link key={n} to={pageUrl('/shop', n, searchParams)} aria-label={`Page ${n}`}
                      aria-current={n === page ? 'page' : undefined} style={{
                      display:'grid',placeItems:'center',
                      width:40,height:40,borderRadius:'var(--radius-sm)',border:'1px solid',cursor:'pointer',
                      fontFamily:'var(--sans)',fontSize:'.8rem',fontWeight:700,
                      background: n === page ? 'var(--gradient)' : 'var(--white)',
                      color:      n === page ? 'var(--white)' : 'var(--stone2)',
                      borderColor:n === page ? 'transparent' : 'var(--sand)',
                      transition:'all var(--t)'
                    }}>{n}</Link>
                  ))}
                </nav>
              )}
            </>
          )}
          <ShopByInterest/>
          {!filtered && page===1 && <CatalogueDirectory/>}
        </div>
      </div>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <ShopFAQ />
    </>
  );
}

function CatalogueDirectory() {
  const [rows, setRows] = useState(() => {
    try { return JSON.parse(document.getElementById('snera-directory')?.textContent || 'null'); }
    catch { return null; }
  });
  useEffect(() => {
    if (rows) return;
    const controller = new AbortController();
    fetch('/shop-directory.json', {signal:controller.signal})
      .then(r=>r.ok ? r.json() : []).then(data=>{ if (!controller.signal.aborted) setRows(data); })
      .catch(()=>{}); // Keep the product grid usable even during a release.
    return () => controller.abort();
  }, [rows]);
  if (!Array.isArray(rows) || !rows.length) return null;
  const sections = new Map();
  for (const row of rows) {
    if (!Array.isArray(row) || !/^\/product\/[a-z0-9_-]+$/i.test(row[2])) continue;
    if (!sections.has(row[0])) sections.set(row[0], []);
    sections.get(row[0]).push(row);
  }
  return <nav aria-label="Products by category" style={{marginTop:'2rem'}}>
    <h2 style={{fontSize:'1.3rem',marginBottom:12}}>Find a product by name</h2>
    {Array.from(sections, ([category,items])=><details key={category} style={{borderBottom:'1px solid var(--sand)'}}>
      <summary style={{cursor:'pointer',paddingBlock:15,fontWeight:600}}>{collectionLabel(category)} ({items.length})</summary>
      <ul style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,270px),1fr))',gap:'0 1.2rem',listStyle:'none',padding:'0 0 1rem'}}>
        {items.map(([,name,path])=><li key={path}><Link style={{display:'block',paddingBlock:12,fontSize:'.9rem',lineHeight:1.5,textDecoration:'underline'}} to={path}>{name}</Link></li>)}
      </ul>
    </details>)}
  </nav>;
}

const SHOP_FAQS = [
  { q: 'How do I choose a phone case?', a: 'Check the exact phone model in your device settings, then match it to the model listed on the product page before ordering.' },
  { q: 'Which T-shirt size should I order?', a: <>Compare the measurements of a T-shirt that fits you with our <Link to="/size-guide">size guide</Link>.</> },
  { q: 'Can I personalise a gift?', a: <>Look for personalisation options on the product page. For a specific design, explore <Link to="/custom">custom printing</Link>.</> },
  { q: 'Where can I check delivery and returns?', a: <>Read the <Link to="/shipping-policy">shipping policy</Link> for delivery information and the <Link to="/refund-policy">refund policy</Link> for return conditions.</> },
];

function ShopFAQ() {
  const [open, setOpen] = useState(null);
  return (
    <section style={{ borderTop: '1px solid var(--sand)', padding: 'clamp(2.5rem,5vw,4rem) 0', background: 'var(--off)' }}>
      <div className="container" style={{ maxWidth: 780 }}>
        <span className="label" style={{ marginBottom: '.65rem', display: 'block' }}>Shopping guide</span>
        <h2 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: 'clamp(1.5rem,3vw,2.2rem)', letterSpacing: '-.02em', marginBottom: '1.75rem' }}>
          Before you order
        </h2>
        <div>
          {SHOP_FAQS.map(({ q, a }, i) => (
            <div key={i} style={{ borderBottom: '1px solid var(--sand)' }}>
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.1rem 0', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', gap: '1rem' }}
              >
                <span style={{ fontSize: '.88rem', fontWeight: 600, color: 'var(--ink)', lineHeight: 1.5 }}>{q}</span>
                <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, flexShrink: 0, stroke: 'var(--accent)', fill: 'none', strokeWidth: 2, transition: 'transform .2s', transform: open === i ? 'rotate(180deg)' : 'none' }} aria-hidden="true">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              <div hidden={open !== i} style={{ paddingBottom: '1.1rem' }}>
                  <p style={{ fontSize: '.84rem', color: 'var(--stone2)', lineHeight: 1.8, margin: 0 }}>{a}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
