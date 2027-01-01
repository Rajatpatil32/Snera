import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import kit from '../data/chalisaKit.json';
import API from '../utils/api';
import './GiftBanner.css';
import { SaleBanner } from '../context/CartContext';
import InvitationFeature, { FilmShowcase, InvitationSpotlight } from '../components/InvitationFeature';
import HomePicks from '../components/HomePicks';
import GiftIcon from '../components/GiftIcon';
import SEOHead from '../components/SEOHead';
import useSEO from '../hooks/useseo';
import { Rail, ShopByInterest, readTopics } from '../components/ApprovedCatalogue';

const title = 'Personalised Gifts, Phone Cases & 3D Car Frames | SNERA';
const description = 'Shop personalised gifts online in India. Choose a photo keychain, phone case, 3D car frame or graphic T-shirt, or create a video invitation for WhatsApp.';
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
  const phonePicks = spotlight.filter(p => ['multi-color-silicone-suction-pads','pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover','xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max'].includes(p.slug));
  const topic = (slug, label) => topics.some(t => t.slug === slug) ? <Link to={`/collection/${slug}`}>{label}</Link> : label;
  const [initial] = useState(readHome);
  const [attempt,retry] = useState(0);
  const [status,setStatus] = useState('loading');
  const [shelves, setShelves] = useState(() => validShelves(initial.shelves));
  const [banner, setBanner] = useState(initial.banner || defaultBanner);
  const [bannerAlt, setBannerAlt] = useState(initial.bannerAlt || defaultAlt);
  const [featured, setFeatured] = useState(initial.featured || []);
  const [latest, setLatest] = useState(initial.latest || []);

  // The separately deployed Digital Store adds its tiles after React mounts.
  useEffect(() => {
    const home = document.querySelector('.sn-home');
    if (!home) return;
    function syncPrices() {
      const panel = home.querySelector('#ds-showcase');
      if (!panel) return;
      const zip = panel.querySelector('a[href="/stl-files/hanuman-chalisa-mini-book"] small');
      const invitations = panel.querySelector('a[href="/digital-store?find=invite#catalogue"] small');
      if (zip && zip.textContent !== '₹' + kit.price + ' · ZIP') zip.textContent = '₹' + kit.price + ' · ZIP';
      if (invitations && invitations.textContent !== 'From ₹249') invitations.textContent = 'From ₹249';
    }
    syncPrices();
    const observer = new MutationObserver(syncPrices);
    observer.observe(home, {childList: true});
    return () => observer.disconnect();
  }, []);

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
      <InvitationSpotlight/>
      <section className="ap-home-hero">
        <h1 className="sn-campaign" aria-label="Personalised gifts, phone cases and 3D car frames from SNERA">
          <Link to="/shop">
            {banner === defaultBanner
              ? <img src="/snera-be-you.webp" alt="SNERA — Be different. Be you. Shop now" width="2172" height="724" fetchpriority="high"/>
              : <img src={banner} alt={bannerAlt} width="1954" height="805" fetchpriority="high"/>}
          </Link>
        </h1>
        <HomePicks/>
      </section>
      {!shelves.length && status === 'loading' && <p role="status">Loading collections…</p>}
      {status === 'error' && <p role="status">
        {shelves.length ? 'Showing saved collections.' : 'Collections could not load.'}{' '}
        <button className="ap-btn" onClick={()=>retry(n=>n+1)}>Retry</button>{' '}
        <Link to="/shop">Shop all products</Link>
      </p>}
      {shelves.length > 0 && <Rail key={shelves[0].c.slug} {...shelves[0]}/>}
      <FilmShowcase/>
      <InvitationFeature/>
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
      <section className="container" style={{maxWidth:820,lineHeight:1.75,paddingBlock:'2rem'}}><h2>STL files for 3D printing</h2>
        <p style={{marginBottom:'2rem'}}>Send a photo, sketch or product link for a <Link style={{textDecoration:'underline'}} to="/stl-files">custom STL file for 3D printing</Link>. <Link style={{textDecoration:'underline'}} to="/stl-files#scale">Calculate STL scale</Link>.</p>
        <p style={{marginBottom:'2rem'}}><Link style={{textDecoration:'underline'}} to="/stl-files/hanuman-chalisa-mini-book">Hanuman Chalisa mini book STL &amp; 3MF download · ₹{kit.price}</Link> · <Link style={{textDecoration:'underline'}} to="/stl-files#sample">Download a free fit-test STL</Link></p>
        <p>Explore <Link to="/stl-files/daily-use">everyday 3D designs</Link> and ask about a printed item or a file for your own printer.</p>
        {spotlight.some(p => p.slug === '3d-printed-hanuman-chalisa-mini-book-keychain') && <p>Want the finished item? See the <Link to="/product/3d-printed-hanuman-chalisa-mini-book-keychain">3D-printed Hanuman Chalisa book keychain</Link>.</p>}
        <h2>Find the right design</h2>
        <p style={{marginBottom:'1rem'}}>Shopping for a driver? Compare {topic('browse-bmw-car-frames', 'BMW 3D car frames')} and {topic('browse-fortuner-car-frames', 'Fortuner frames')} by model, colour and display format.</p>
        <p style={{marginBottom:'1rem'}}>For {topic('browse-iphone-converter-kits', 'iPhone converter cases and kits')}, match the model name in Settings. A converter changes the look of your phone while the camera and internal hardware stay the same.</p>

        {!!phonePicks.length && <p style={{marginBottom:'1rem'}}>Compare phone accessories: {phonePicks.map((p,i)=><React.Fragment key={p.slug}>{i>0 && ' · '}<Link to={'/product/'+p.slug}>{p.name}</Link></React.Fragment>)}. Check your model or surface before ordering.</p>}
        <p style={{marginBottom:'1rem'}}>For a personal gift, explore <Link to="/custom/personalised-gifts-for-men">gifts for him</Link>, <Link to="/custom/personalised-gifts-for-women">gifts for her</Link> or <Link to="/custom/customised-clothing-online-india">custom clothing</Link>. </p><p style={{marginBottom:'1rem'}}>Browse <Link to="/collection/gifts">personalised gifts</Link> by occasion. Compare <Link to="/custom/birthday-gift-ideas-personalised">birthday gifts</Link> and <Link to="/custom/anniversary-gift-ideas-personalised">anniversary gifts</Link>, or see <Link to="/blog/personalised-gift-ideas-for-women">how to choose a gift for her</Link>.</p></section>
      <nav className="sn-services" aria-label="Shopping information">
        <Link to="/shipping-policy"><GiftIcon name="truck"/>Free standard shipping from ₹999</Link>
        <Link to="/about"><GiftIcon name="pen"/>Made to order at SNERA</Link>
        <Link to="/contact"><GiftIcon name="chat"/>Get in touch</Link>
      </nav>
    </div>
  );
}
