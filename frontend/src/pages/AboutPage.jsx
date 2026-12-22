import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';

const title = 'About SNERA | Personalised Gifts, Phone Cases & Apparel';
const description = 'SNERA is an Indian online store for phone cases, 3D car frames, graphic T-shirts and personalised gifts. Order at snera.in for delivery across India.';

export default function AboutPage() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const schemas = useSEO({
    type: 'webpage',
    webPageType: 'AboutPage',
    pageUrl: '/about',
    pageName: title,
    pageDescription: description,
    breadcrumbs: [
      { name: 'Home', url: '/' },
      { name: 'About SNERA', url: '/about' },
    ],
  });

  return (
    <>
      <SEOHead
        title={title}
        description={description}
        url="https://snera.in/about"
        schemas={schemas}
      />

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section style={{
        paddingTop: 'calc(var(--nav-h) + clamp(3rem,6vw,5rem))',
        paddingBottom: 'clamp(3rem,6vw,5rem)',
        borderBottom: '1px solid var(--sand)',
      }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <span className="label" style={{ marginBottom: '.75rem', display: 'block' }}>About Us</span>
          <h1 style={{
            fontFamily: 'var(--serif)', fontWeight: 300,
            fontSize: 'clamp(2rem,5vw,3.5rem)', lineHeight: 1.1,
            letterSpacing: '-.02em', marginBottom: '1.5rem',
          }}>
            About SNERA
          </h1>
          <p style={{ fontSize: '.9rem', color: 'var(--stone2)', lineHeight: 1.85, maxWidth: '55ch' }}>
            {description}
          </p>
        </div>
      </section>

      {/* ── WHAT IS SNERA ────────────────────────────────────────────────── */}
      <section style={{ padding: 'clamp(3rem,6vw,5rem) 0', borderBottom: '1px solid var(--sand)' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <h2 style={{
            fontFamily: 'var(--serif)', fontWeight: 300,
            fontSize: 'clamp(1.5rem,3.5vw,2.4rem)', letterSpacing: '-.01em',
            marginBottom: '1.25rem',
          }}>
            What can you personalise?
          </h2>
          <p style={{ fontSize: '.88rem', color: 'var(--stone2)', lineHeight: 1.85, marginBottom: '1rem' }}>
            Some designs let you add a name, a photograph or your own artwork. Open the
            product to check which details you can change, or explore <Link to="/custom">custom printing</Link>.
          </p>
          <p style={{ fontSize: '.88rem', color: 'var(--stone2)', lineHeight: 1.85, marginBottom: '1rem' }}>
            For a phone case, check the exact model in your phone settings before choosing the case.
            For a T-shirt, compare a garment you already own with our <Link to="/size-guide">size guide</Link>.
          </p>
          <p style={{ fontSize: '.88rem', color: 'var(--stone2)', lineHeight: 1.85 }}>
            Follow SNERA on Instagram{' '}
            <a
              href="https://www.instagram.com/snera.store/"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--ink)', fontWeight: 500 }}
            >
              @snera.store
            </a>
          </p>
        </div>
      </section>

      {/* ── THE BRAND ────────────────────────────────────────────────────── */}
      <section style={{ padding: 'clamp(3rem,6vw,5rem) 0', borderBottom: '1px solid var(--sand)' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <h2 style={{
            fontFamily: 'var(--serif)', fontWeight: 300,
            fontSize: 'clamp(1.5rem,3.5vw,2.4rem)', letterSpacing: '-.01em',
            marginBottom: '1.25rem',
          }}>
            Delivery and help with an order
          </h2>
          <p style={{ fontSize: '.88rem', color: 'var(--stone2)', lineHeight: 1.85, marginBottom: '1rem' }}>
            Prices are listed in Indian rupees. Check our <Link to="/shipping-policy">shipping policy</Link> for
            delivery estimates and the <Link to="/refund-policy">return policy</Link> for exclusions on personalised items.
          </p>
          <p style={{ fontSize: '.88rem', color: 'var(--stone2)', lineHeight: 1.85 }}>
            Email <a href="mailto:contact@snera.in">contact@snera.in</a> with the product link or your order number so we can help.
          </p>
        </div>
      </section>

      {/* ── QUICK FACTS ──────────────────────────────────────────────────── */}
      <section style={{ padding: 'clamp(3rem,6vw,5rem) 0', borderBottom: '1px solid var(--sand)' }}>
        <div className="container" style={{ maxWidth: 760 }}>
          <h2 style={{
            fontFamily: 'var(--serif)', fontWeight: 300,
            fontSize: 'clamp(1.5rem,3.5vw,2.4rem)', letterSpacing: '-.01em',
            marginBottom: '2rem',
          }}>
            SNERA at a glance
          </h2>
          <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }} className="about-dl">
            {[
              ['Brand name', 'SNERA'],
              ['Type', 'Online store'],
              ['Founded', '2026'],
              ['Country', 'India'],
              ['Official website', 'snera.in'],
              ['Instagram', '@snera.store'],
              ['Products', 'Phone cases, 3D car frames, graphic tees and gifts'],
              ['Ships to', 'All of India'],
            ].map(([k, v]) => (
              <div key={k} style={{ padding: '1.25rem', border: '1px solid var(--sand)' }}>
                <dt style={{ fontSize: '.68rem', letterSpacing: '.18em', textTransform: 'uppercase', color: 'var(--stone)', marginBottom: '.4rem', fontWeight: 500 }}>{k}</dt>
                <dd style={{ fontSize: '.88rem', color: 'var(--ink)', fontWeight: 500, margin: 0 }}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section style={{ padding: 'clamp(3rem,6vw,5rem) 0' }}>
        <div className="container" style={{ maxWidth: 760, display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <Link to="/shop" className="btn btn-dark">Shop SNERA Collection</Link>
          <Link to="/contact" className="btn btn-outline">Contact SNERA</Link>
        </div>
      </section>

      <section className="container" style={{maxWidth:820,lineHeight:1.75,paddingBlock:'2rem'}}><h2>How to shop with SNERA</h2><p style={{marginBottom:'1rem'}}>Start with the item you want to use. If you are replacing a phone cover, look up the full model name and compare the camera layout with the selected option. Some designs appear on several handsets. The pictured phone is an example, so use the option list to check whether your device is available.</p><p style={{marginBottom:'1rem'}}>For wall art, compare the vehicle in the photograph with the model you have in mind. A flat print, a mounted miniature and a set of panels take up different amounts of space. Measure the whole arrangement, including any gaps. Ask us about a specific finish or fitting before ordering if it matters to your display.</p><h2>Personal projects and celebrations</h2><p style={{marginBottom:'1rem'}}>For custom clothing, bring the original artwork or tell us the idea, the number of pieces and the sizes you need. If you are ordering for a group, send a separate spelling list for names. For a keychain that opens a page with a tap, check the public link from another phone first.</p><p style={{marginBottom:'1rem'}}>Our digital invitations work differently from a parcel. You can choose a design, review the names and event details in the preview and download the finished video after payment verification and rendering. For a guest list that needs replies and directions, explore our wedding websites. Send us the relevant product or design link if you need help choosing.</p></section>
      <style>{`
        @media (max-width:600px) { .about-dl { grid-template-columns: 1fr !important; } }
      `}</style>
    </>
  );
}
