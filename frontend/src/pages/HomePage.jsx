import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../utils/api';
import './GiftBanner.css';
import { SaleBanner } from '../context/CartContext';
import InvitationFeature from '../components/InvitationFeature';
import HomePicks from '../components/HomePicks';
import GiftIcon from '../components/GiftIcon';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';
import { Rail, ShopByInterest, readTopics } from '../components/ApprovedCatalogue';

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
  const topics = readTopics();
  const spotlight = readTopics('snera-spotlight');
  const topic = (slug, label) => topics.some(t => t.slug === slug) ? <Link to={`/collection/${slug}`}>{label}</Link> : label;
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
    <div className="ap-wrap sn-home">
      <SEOHead title={title} description={description} url="https://snera.in/" schemas={schemas}/>
      <SaleBanner />
      <section aria-label="Personalised video greetings" style={{display:'flex',gap:'12px 24px',alignItems:'center',flexWrap:'wrap',margin:'12px 0 18px',borderRadius:16,background:'radial-gradient(ellipse at top right,#763246,transparent 58%),#2c111c',padding:'clamp(18px,3vw,36px)',color:'#fff9e9'}}>
        <div style={{display:'flex',gap:7}}>
          {[['christmas','Christmas wishes'],['party','New Year’s Eve party'],['royal-vows','Wedding invitation']].map(([id,label])=>
            <a key={id} href={'/custom-greetings?occasion='+id} aria-label={'Watch '+label+' sample'}>
              <img src={'/films/'+id+'.jpg'} alt={label+' sample'} width="72" height="128" style={{display:'block',width:'clamp(48px,16vw,72px)',height:'auto',borderRadius:9}}/>
            </a>)}
        </div>
        <div style={{flex:'1 1 350px'}}>
          <p style={{color:'#f2d195',fontSize:12,letterSpacing:2,marginBottom:8}}>✦ &nbsp; SNERA INVITATIONS</p>
          <h2 style={{fontFamily:'Georgia,serif',fontSize:'clamp(25px,3vw,40px)',lineHeight:1.1,color:'inherit',marginBottom:10}}>Send a wish only you could write.</h2>
          <p style={{fontSize:15,lineHeight:1.55}}>Turn your photos, a party date or your business logo into a personalised video greeting or invitation.</p>
        </div>
        <a href="/custom-greetings" style={{display:'inline-block',background:'#f9e4b8',color:'#17362c',borderRadius:30,padding:'14px 22px',fontSize:15,fontWeight:600}}>Watch 78 samples →</a>
      </section>
      <section className="ap-home-hero">
        <h1 className="sn-campaign">
          <Link to="/shop">
            {banner === defaultBanner
              ? <img src="/snera-be-you.webp" alt="SNERA — Be different. Be you. Shop now" width="2172" height="724" fetchpriority="high"/>
              : <img src={banner} alt={bannerAlt} width="1954" height="805" fetchpriority="high"/>}
          </Link>
        </h1>
        <HomePicks/>
      </section>
      <div id="home-analytics-choice"/>
      {!shelves.length && status === 'loading' && <p role="status">Loading collections…</p>}
      {status === 'error' && <p role="status">
        {shelves.length ? 'Showing saved collections.' : 'Collections could not load.'}{' '}
        <button className="ap-btn" onClick={()=>retry(n=>n+1)}>Retry</button>{' '}
        <Link to="/shop">Shop all products</Link>
      </p>}
      {shelves.length > 0 && <Rail key={shelves[0].c.slug} {...shelves[0]}/>}
      <InvitationFeature/>
      {spotlight.length > 0 && <section className="container" style={{paddingBlock:'1.5rem'}}>
        <h2 style={{marginBottom:12}}>Explore individual designs</h2>
        <p style={{display:'flex',flexWrap:'wrap',gap:'8px 20px',lineHeight:2,marginBottom:'1rem'}}>
          {spotlight.map(p => <Link key={p.slug} style={{textDecoration:'underline'}} to={`/product/${p.slug}`}>{p.name}</Link>)}
        </p>
      </section>}
      {shelves.slice(1).map(s => <Rail key={s.c.slug} {...s}/>)}
      <ShopByInterest framesShown={shelves.some(s => s.c.slug === '3d-car-frames')}/>
      {featured.length > 0 && <Rail c={trending} products={featured}/>}
      {latest.length > 0 && <Rail c={arrivals} products={latest}/>}
      <section className="sn-personal">
        <div>
          <h2>Make it yours.</h2>
          <p>Share a name, a photo or an idea for a custom print.</p>
        </div>
        <Link to="/custom">Explore custom printing <GiftIcon name="forward"/></Link>
        <Link to="/shop">Shop all products</Link>
      </section>
      <section className="container" style={{maxWidth:820,lineHeight:1.75,paddingBlock:'2rem'}}><h2>Need a custom STL file?</h2>
        <p style={{marginBottom:'2rem'}}>Send a photo, sketch or product link for a <Link style={{textDecoration:'underline'}} to="/stl-files">custom STL file for 3D printing</Link>. <Link style={{textDecoration:'underline'}} to="/stl-files#scale">Calculate STL scale</Link>.</p>
        <h2>Find the right design</h2>
        <p style={{marginBottom:'1rem'}}>Shopping for a driver? Compare {topic('browse-bmw-car-frames', 'BMW 3D car frames')} and {topic('browse-fortuner-car-frames', 'Fortuner frames')} by model, colour and display format.</p>
        <p style={{marginBottom:'1rem'}}>For {topic('browse-iphone-converter-kits', 'iPhone converter cases and kits')}, match the model name in Settings. A converter changes the look of your phone while the camera and internal hardware stay the same.</p>

        <p style={{marginBottom:'1rem'}}>For a personal gift, explore <Link to="/custom/personalised-gifts-for-men">gifts for him</Link>, <Link to="/custom/personalised-gifts-for-women">gifts for her</Link> or <Link to="/custom/customised-clothing-online-india">custom clothing</Link>. For an event, choose a video to send in a chat or a wedding website where guests can reply.</p></section>
      <nav className="sn-services" aria-label="Shopping information">
        <Link to="/shipping-policy"><GiftIcon name="truck"/>Free shipping above ₹999</Link>
        <Link to="/about"><GiftIcon name="pen"/>Made to order at SNERA</Link>
        <Link to="/contact"><GiftIcon name="chat"/>Get in touch</Link>
      </nav>
    </div>
  );
}
