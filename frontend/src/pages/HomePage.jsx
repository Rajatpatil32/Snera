import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../utils/api';
import './GiftBanner.css';
import InvitationFeature from '../components/InvitationFeature';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';
import { Rail, ShopByInterest } from '../components/ApprovedCatalogue';

const title = 'Phone Cases, Car Frames, Fashion & Gifts India | SNERA';
const description = 'Shop graphic T-shirts, phone cases, personalised gifts, video invitations, 3D printed creations and car frames online at SNERA.';
const defaultBanner = '/snera-banner.webp';
const defaultAlt = 'Shop the SNERA collection';
const trending = { name: 'Trending Now', slug: 'trending', url: '/shop' };
const arrivals = { name: 'New Arrivals', slug: 'new-arrivals', url: '/shop' };

function validShelves(rows) {
  return Array.isArray(rows) ? rows.filter(s => s?.c?.slug && s.c.isActive !== false && Array.isArray(s.products) && s.products.length) : [];
}
function readHome() {
  try { return JSON.parse(document.getElementById('snera-home')?.textContent || '{}') || {}; }
  catch { return {}; }
}

export default function HomePage() {
  const [initial] = useState(readHome);
  const [attempt,retry] = useState(0);
  const [status,setStatus] = useState('loading');
  const [shelves, setShelves] = useState(() => validShelves(initial.shelves));
  const [banner, setBanner] = useState(initial.banner || defaultBanner);
  const [bannerAlt, setBannerAlt] = useState(initial.bannerAlt || defaultAlt);
  const [featured, setFeatured] = useState(initial.featured || []);
  const [latest, setLatest] = useState(initial.latest || []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setStatus('loading');
    API.get('/homepage', { params: { view: 'card' }, signal, timeout: 15000 })
      .then(({ data }) => {
        if (signal.aborted) return;
        if (!Array.isArray(data.shelves)) throw Error('Missing shelves');
        setShelves(validShelves(data.shelves));
        setStatus('ready');
        setBanner(data.banner || defaultBanner);
        setBannerAlt(data.bannerAlt || defaultAlt);
      })
      .catch(() => {
        if (!signal.aborted) setStatus('error');
      });

    // Render either optional row as soon as it arrives, even if the other fails.
    function loadRow(filters, setProducts) {
      API.get('/products', { params: { ...filters, limit: 8, view: 'card' }, signal })
        .then(({ data }) => {
          if (!signal.aborted) setProducts(data.products || []);
        })
        .catch(() => { /* Omit unavailable rows without hiding the main catalogue. */ });
    }
    loadRow({ featured: true }, setFeatured);
    loadRow({}, setLatest);
    return () => controller.abort();
  }, [attempt]);

  const schemas = useSEO({
    type: 'home', pageUrl: '/', pageName: title, pageDescription: description, breadcrumbs: [{ name: 'Home', url: '/' }],
  });

  return (
    <div className="ap-wrap">
      <SEOHead title={title} description={description} url="https://snera.in/" schemas={schemas}/>
      <nav className="sn-home-picks" aria-label="Personalised products">
        <Link to="/build-your-nfc-pack">
          <img src="/nfc-pack.webp" width="54" height="54" alt=""/>
          <span>Personalised NFC<small>Build a keychain pack →</small></span>
        </Link>
        <a href="/invitations/index.html">
          <img src="/invitations/covers/birthday-dream.webp" width="54" height="54" alt=""/>
          <span>Video invitations<small>Choose a design →</small></span>
        </a>
        <a href="/invitations/weddings.html">
          <img src="/invitations/covers/rajput-saga.webp" width="54" height="54" alt=""/>
          <span>Wedding websites<small>Explore wedding designs →</small></span>
        </a>
      </nav>
      <section className="ap-home-hero">
        <h1 className="sn-campaign">
          <Link to="/shop">
            {banner === defaultBanner ? (
              <>
                <img className="sn-campaign-main" src="/snera-be-you.webp" alt="SNERA — Be different. Be you. Shop now" width="2172" height="724" fetchpriority="high"/>
                <img className="sn-campaign-products" src="/snera-be-you.webp" alt="" width="2172" height="724"/>
              </>
            ) : <img src={banner} alt={bannerAlt} width="1954" height="805" fetchpriority="high"/>}
          </Link>
        </h1>
      </section>
      {!shelves.length && status === 'loading' && <p role="status">Loading collections…</p>}
      {status === 'error' && <p role="status">
        {shelves.length ? 'Showing saved collections.' : 'Collections could not load.'}{' '}
        <button className="ap-btn" onClick={()=>retry(n=>n+1)}>Retry</button>{' '}
        <Link to="/shop">Shop all products</Link>
      </p>}
      {shelves.map(s => <Rail key={s.c.slug} {...s}/>)}
      <InvitationFeature/>
      <ShopByInterest/>
      {featured.length > 0 && <Rail c={trending} products={featured}/>}
      {latest.length > 0 && <Rail c={arrivals} products={latest}/>}
      <section className="ap-section ap-promos">
        <div className="ap-promo">
          <h3>Explore the full shop</h3><p>Compare phone cases, graphic tees, car frames and personalised gifts.</p>
          <Link className="ap-btn" to="/shop">Shop all products</Link>
        </div>
        <div className="ap-promo">
          <h3>Make gifting personal</h3><p>Thoughtful combinations, personalised with names and details.</p>
          <Link className="ap-btn" to="/custom">Explore custom gifts</Link>
        </div>
      </section>
      <section className="ap-section ap-trust">
        {['Free shipping above ₹999', 'Printed on demand', 'Delivery options at checkout', 'Contact us for support'].map(t => <div key={t}>{t}</div>)}
      </section>
      <section className="ap-section ap-about">
        <h2>Personal things should feel personal.</h2>
        <p>From designer phone cases and miniature car frames to graphic tees, personalised gifts and 3D printed collectibles, find something that feels like you. <Link to="/about">About us →</Link></p>
      </section>
      <section className="ap-section ap-news">
        <h2>Have an idea in mind?</h2><p>Tell us what you want to personalise.</p>
        <Link to="/custom" style={{ color: 'inherit', textDecoration: 'underline' }}>Explore custom printing →</Link>
      </section>
    </div>
  );
}
