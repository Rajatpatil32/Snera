import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';
import NotFoundPage from './NotFoundPage';
import { SEO_PAGES, SEO_GROUPS } from '../data/seoPages';
import { customActions, giftIdeas } from '../data/customActions';
import { whatsAppLink } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';

function publishedGiftSlugs() {
  try {
    const rows = JSON.parse(document.getElementById('snera-gifts')?.textContent || '[]');
    // Previous releases embedded the published slugs without display prices.
    return new Map((Array.isArray(rows) ? rows : []).map(row => Array.isArray(row) ? row : [row, '']));
  } catch { return new Set(); }
}
const SITE = 'https://snera.in';

// FAQs that are true for every page (match the site FAQ / Shipping Policy)
const SHARED_FAQS = [
  ['How long does delivery take?', 'Allow 24–48 hours for printing and dispatch after approval, then 5–7 business days for standard delivery in India. Confirm the timing for your PIN code before ordering for an event.'],
  ['Can I see a preview before you print?', 'Yes. We share a digital preview on WhatsApp and print only after you approve it.'],
];

export default function SeoLandingPage() {
  const { slug } = useParams();
  const page = slug ? SEO_PAGES.find(p => p.slug === slug) : null;

  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  const url = slug ? `/custom/${slug}` : '/custom';
  const hubTitle = 'Custom Printing Online in India | T-Shirts & Gifts | SNERA';
  const hubDesc = 'Print a single T-shirt or plan a group order. Compare custom clothing, photo gifts and name keychains, then request a design preview on WhatsApp.';
  const name = page ? page.title : hubTitle;
  const desc = page ? page.desc : hubDesc;

  const schemas = useSEO({
    type: 'webpage',
    pageUrl: url,
    pageName: name,
    pageDescription: desc,
    breadcrumbs: [
      { name: 'Home', url: '/' },
      { name: 'Custom Printing', url: '/custom' },
      ...(page ? [{ name: page.h1, url }] : []),
    ],
  });

  if (slug && !page) return <NotFoundPage />;

  const { message, serviceType, links } = customActions(page);
  const picks = giftIdeas(page, publishedGiftSlugs());
  const faqs = page ? [...(page.faqs || []), ...SHARED_FAQS] : [];
  if (page) {
    schemas.push({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    });
    schemas.push({
      '@context': 'https://schema.org', '@type': 'Service',
      name: page.h1, description: page.desc, serviceType,
      provider: { '@id': `${SITE}/#organization` }, areaServed: { '@type': 'Country', name: 'India' },
      url: `${SITE}${url}`,
    });
  }

  const card = { border: '1px solid var(--sand)', background: 'var(--white)', padding: '1.25rem 1.4rem', borderRadius: 'var(--radius)' };

  return (
    <>
      <SEOHead title={name} description={desc} url={`${SITE}${url}`} schemas={schemas} />
      <div style={{ background: 'var(--white)', minHeight: '100vh', paddingTop: 'var(--nav-h)' }}>

        {/* Header */}
        <div style={{ background: 'var(--off)', borderBottom: '1px solid var(--sand)', padding: 'clamp(3rem,6vw,5rem) 0' }}>
          <div className="container" style={{ maxWidth: 900 }}>
            <nav aria-label="Breadcrumb" style={{ fontSize: '.72rem', color: 'var(--stone)', marginBottom: '1rem' }}>
              <Link to="/">Home</Link> / <Link to="/custom">Custom Printing</Link>{page && <> / <span>{page.h1}</span></>}
            </nav>
            <h1 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: 'clamp(1.8rem,4.2vw,3rem)', lineHeight: 1.12, marginBottom: '1rem' }}>
              {page ? page.h1 : 'Custom printing and personalised gifts in India'}
            </h1>
            <p className="speakable" style={{ fontSize: '1rem', color: 'var(--stone2)', lineHeight: 1.8, maxWidth: 720 }}>
              {page ? page.intro : 'Choose a gift by recipient or occasion, or start with the item you want to print. For a quote, send your design, quantity, delivery PIN code and the date you need it.'}
            </p>
            <div style={{ display: 'flex', gap: '.8rem', flexWrap: 'wrap', marginTop: '1.6rem' }}>
              <a onClick={() => trackGrowth('whatsapp')} href={whatsAppLink(message)}
                 target="_blank" rel="noopener noreferrer" className="btn btn-gradient">Start your design on WhatsApp</a>
              {links.map(([to, label]) => <Link key={to} to={to} className="btn btn-outline">{label}</Link>)}
            </div>
          </div>
        </div>

        <div className="container" style={{ maxWidth: 900, padding: 'clamp(2.5rem,5vw,4rem) clamp(1.25rem,4vw,3rem)' }}>

          {picks.length > 0 && <section style={{marginBottom:'2.5rem'}}>
            <h2 style={{fontSize:'1.3rem',marginBottom:'1rem'}}>Gift ideas to compare</h2>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 270px), 1fr))',gap:'1rem'}}>
              {picks.map(([slug, label, tip]) => <Link key={slug} to={'/product/' + slug} style={card}>
                <strong style={{textDecoration:'underline'}}>{label}</strong>
                <p style={{marginTop:8,lineHeight:1.55}}>{tip}</p>
              </Link>)}
            </div>
          </section>}
          {page ? (
            <>
              <h2 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: '1.3rem', marginBottom: '1rem' }}>What you get</h2>
              <ul style={{ display: 'grid', gap: '.7rem', marginBottom: '3rem', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
                {page.points.map(pt => <li key={pt} style={card}>✓ {pt}</li>)}
              </ul>

              <h2 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: '1.3rem', marginBottom: '1rem' }}>How it works</h2>
              <ol style={{ display: 'grid', gap: '.7rem', marginBottom: '3rem', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', counterReset: 'step' }}>
                {['Share your idea, text or artwork', 'Approve the digital preview on WhatsApp', 'We print your design and dispatch in 24–48 hours', 'Allow 5–7 business days in India after dispatch'].map((t, i) => (
                  <li key={t} style={card}><strong style={{ color: 'var(--accent)' }}>{i + 1}.</strong> {t}</li>
                ))}
              </ol>

              <h2 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: '1.3rem', marginBottom: '1rem' }}>Frequently asked questions</h2>
              <div style={{ display: 'grid', gap: '.8rem', marginBottom: '3rem' }}>
                {faqs.map(([q, a]) => (
                  <div key={q} style={card}>
                    <h3 style={{ fontFamily: 'var(--sans)', fontWeight: 600, fontSize: '.95rem', marginBottom: '.4rem' }}>{q}</h3>
                    <p style={{ fontSize: '.86rem', color: 'var(--stone2)', lineHeight: 1.75 }}>{a}</p>
                  </div>
                ))}
              </div>

              <h2 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: '1.3rem', marginBottom: '1rem' }}>Related</h2>
              <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap' }}>
                {page.related.map(r => {
                  const rp = SEO_PAGES.find(p => p.slug === r);
                  return rp && <Link key={r} to={`/custom/${r}`} className="btn btn-outline" style={{ fontSize: '.75rem' }}>{rp.h1}</Link>;
                })}
                <Link to="/custom" className="btn btn-outline" style={{ fontSize: '.75rem' }}>All custom printing</Link>
              </div>
            </>
          ) : (
            SEO_GROUPS.map(([g, label]) => (
              <section key={g} style={{ marginBottom: '2.5rem' }}>
                <h2 style={{ fontFamily: 'var(--sans)', fontWeight: 700, fontSize: '1.3rem', marginBottom: '1rem' }}>{label}</h2>
                <ul style={{ display: 'grid', gap: '.6rem', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}>
                  {SEO_PAGES.filter(p => p.group === g).map(p => (
                    <li key={p.slug}><Link to={`/custom/${p.slug}`} style={{ ...card, display: 'block', fontSize: '.88rem', fontWeight: 500 }}>{p.h1}</Link></li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>
    </>
  );
}
