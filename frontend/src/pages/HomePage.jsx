import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API, { getImageUrl } from '../utils/api';
import './GiftBanner.css';
import InvitationFeature from '../components/InvitationFeature';
import SEOHead from '../components/SEOHead';
import SneraLoader from '../components/SneraLoader';
import useSEO from '../hooks/useseo';
import { Rail, ShopByInterest, thumb, collectionUrl } from '../components/ApprovedCatalogue';

const title = 'Phone Cases, Car Frames, Fashion & Gifts India | SNERA';
const description = 'Shop graphic T-shirts, phone cases, personalised gifts, video invitations, 3D printed creations and car frames online at SNERA.';
const defaultBanner = '/snera-banner.webp';
const defaultAlt = 'Personalised pen holder, heart couple figurines and a photo flipper';
const trending = { name: 'Trending Now', slug: 'trending', url: '/shop' };
const arrivals = { name: 'New Arrivals', slug: 'new-arrivals', url: '/shop' };

export default function HomePage() {
  const [shelves, setShelves] = useState([]);
  const [status, setStatus] = useState('loading');
  const [banner, setBanner] = useState(defaultBanner);
  const [bannerAlt, setBannerAlt] = useState(defaultAlt);
  const [featured, setFeatured] = useState([]);
  const [latest, setLatest] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    API.get('/homepage', { params: { view: 'card' }, signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        setShelves((data.shelves || []).filter(s => s.c?.slug && s.products?.length));
        setBanner(data.banner || defaultBanner);
        setBannerAlt(data.bannerAlt || defaultAlt);
        setStatus('ready');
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
  }, []);

  const schemas = useSEO({
    type: 'home', pageUrl: '/', pageName: title, pageDescription: description, breadcrumbs: [{ name: 'Home', url: '/' }],
  });

  return (
    <div className="ap-wrap">
      <SEOHead title={title} description={description} url="https://snera.in/" schemas={schemas}/>
      <section className="ap-home-hero">
        <div className="ap-hero">
          {banner === defaultBanner ? (
            <Link className="sn-gift" to="/collection/gifts">
              <div className="sn-gift-copy">
                <span className="sn-gift-label">Personalised gifts</span>
                <strong>The best gifts say<br/>
                  <em>“I know you.”<svg aria-hidden="true" viewBox="0 0 270 19" fill="none">
                    <path d="M4 15Q91 -3 266 10Q144 6 26 18" fill="currentColor"/>
                  </svg></em>
                </strong>
                <span className="sn-gift-cta">Shop gifts
                  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 12h17m-7-7 7 7-7 7"/>
                  </svg>
                </span>
              </div>
              <div className="sn-gift-art">
                <img src={banner} alt={bannerAlt === 'Make it yours with SNERA' ? defaultAlt : bannerAlt} width="1280" height="853" fetchpriority="high"/>
                <svg className="sn-gift-sketch" aria-hidden="true" viewBox="0 0 152 76" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5">
                  <path d="M3 64C53 27 85 80 72 44C65 24 49 42 74 49Q99 57 112 31"/>
                  <path d="M117 23C93 2 127 -3 126 17C138 -5 160 10 124 32Z" strokeLinejoin="round"/>
                </svg>
              </div>
            </Link>
          ) : <Link to="/shop" aria-label="Shop all SNERA products"><img src={banner} alt={bannerAlt} width="1954" height="805" fetchpriority="high"/></Link>}
        </div>
        <InvitationFeature/>
        <h1 className="ap-home-title">Find your style. Make it yours.</h1>
        <p className="ap-home-intro">Phone cases, car frames, graphic tees, personalised gifts and 3D printed creations.</p>
      </section>
      <section className="ap-section">
        <div className="ap-sh"><div><h2>Shop by category</h2><p>Jump straight to what you are looking for.</p></div></div>
        <div className="ap-cats">
          {shelves.map(({ c, products, featureImage }) => {
            const photo = getImageUrl(featureImage || c.image) || thumb(products[0]);
            return (
              <Link className="ap-cat" key={c.slug} to={collectionUrl(c)}>
                {photo ? <img src={photo} alt="" loading="lazy" decoding="async"/> : <span className="ap-cat-placeholder">SNERA</span>}
                {c.name}
              </Link>
            );
          })}
        </div>
        {status === 'loading' && <SneraLoader label="Loading collections…" skeleton/>}
        {status === 'error' && <p role="alert">Collections temporarily unavailable.</p>}
      </section>
      {shelves.map(s => <Rail key={s.c.slug} {...s}/>)}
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
