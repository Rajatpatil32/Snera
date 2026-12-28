import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import NfcLiveDemo from '../components/NfcLiveDemo';
import SEOHead from '../components/SEOHead';
import { buildWhatsAppUrl, NFC_TECH_LABEL } from '../utils/whatsapp';
import { nfcDestinations, nfcEnquiryUrl, nfcFinishes } from '../utils/nfcEnquiry';
import { trackGrowth } from '../utils/growth';
import nfc from '../data/personalisedNfc.json';
import '../styles/personalised-nfc.css';

const multiLink = nfc.products.find(p=>p.id === 'multi-link');
const trackClick = () => trackGrowth('whatsapp');
function pageSchemas(page,canonical) {
  const crumbs = [['Home','/'],['Personalised NFC',nfc.path]];
  if (page !== nfc) crumbs.push([page.h1,page.path]);
  return [
    {'@context':'https://schema.org','@type':'Service','@id':canonical+'#service',name:page.name || 'Personalised NFC products',url:canonical,description:page.description,serviceType:page.serviceType || 'Custom NFC product design and configuration',areaServed:'India',image:'https://snera.in'+page.image,provider:{'@type':'Organization',name:'SNERA','@id':'https://snera.in/#organization'}},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:'https://snera.in'+path}))},
    {'@context':'https://schema.org','@type':'FAQPage',mainEntity:page.questions.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}
  ];
}

export default function PersonalisedNfcPage() {
  const { pathname } = useLocation();
  const path = pathname.toLowerCase().replace(/\/$/, '');
  const page = nfc.products.find(p=>p.examples && p.path===path) || nfc;
  // Reset the demo, print text and quote when switching between product pages.
  return <Studio key={page.path} page={page}/>;
}

function Studio({page}) {
  const { hash } = useLocation();
  const dedicated = page !== nfc;
  const canonical = 'https://snera.in' + page.path;
  const generalEnquiry = buildWhatsAppUrl(dedicated
    ? 'Please share a quote and turnaround for '+page.name+'.'
    : 'I would like help choosing a personalised NFC product. Please share the options and a quote.', page.path);
  // Only known catalogue entries can prefill the form. Keep customer inputs out of URLs.
  const requested = !dedicated && nfc.products.find(p => hash === '#nfc-' + p.id);
  const initial = dedicated ? page : requested || nfc.products[0];
  const [productId,setProductId] = useState(initial.id);
  const [fields,setFields] = useState({quantity:'1',finish:nfcFinishes[0],destination:initial.destination,design:'',link:'',details:''});
  const formHeading = useRef(null);
  const product = nfc.products.find(p=>p.id===productId);
  const set = (name,value)=>setFields(prev=>({...prev,[name]:value}));
  function choose(id,scroll=false) {
    const selected = nfc.products.find(p=>p.id===id);
    if (!selected || (dedicated && id !== page.id)) return;
    setProductId(id);
    setFields(prev=>({...prev,destination:selected.destination,demo:null}));
    if (scroll) {
      formHeading.current?.scrollIntoView({block:'start',behavior:'auto'});
      formHeading.current?.focus({preventScroll:true});
    }
  }
  useEffect(() => {
    if (!requested && hash !== '#nfc-design') return;
    if (requested) {
      setProductId(requested.id);
      setFields(prev=>({...prev,destination:requested.destination,demo:null}));
    }
    const frame = requestAnimationFrame(() => {
      formHeading.current?.scrollIntoView({block:'start'});
      formHeading.current?.focus({preventScroll:true});
    });
    return () => cancelAnimationFrame(frame);
  },[hash,requested]);
  function useDemo(demo) {
    choose(demo.product,true);
    setFields(prev=>({...prev,design:demo.design || prev.design,finish:demo.finish,demo}));
  }
  function submit(event) {
    event.preventDefault();
    const url = nfcEnquiryUrl(product,fields);
    if (!url) return;
    trackClick();
    // A deliberate user action opens a pre-filled chat; it never sends automatically.
    window.open(url,'_blank','noopener,noreferrer');
  }
  return <div className={'nfc-studio ap-wrap'+(dedicated?' nfc-detail':'')}>
    <SEOHead title={page.title} description={page.description} url={canonical} image={'https://snera.in'+page.image} schemas={pageSchemas(page,canonical)}/>
    <nav className="nfc-crumb" aria-label="Breadcrumb">
      <Link to="/">Home</Link><span aria-hidden="true">/</span>
      {dedicated && <><Link to={nfc.path}>Personalised NFC</Link><span aria-hidden="true">/</span></>}
      <span aria-current="page">{dedicated ? page.name : 'Personalised NFC'}</span>
    </nav>
    {dedicated ? <section className="nfc-hero">
      <div className="nfc-hero-copy">
        <p className="nfc-kicker">{page.tag}</p>
        <h1>{page.h1}</h1>
        <p>{page.intro}</p>
        <div className="nfc-actions">
          <Link className="nfc-button" to="#nfc-live">Try the live demo ↓</Link>
          <Link className="nfc-button nfc-outline" to="#nfc-design">Customise &amp; enquire</Link>
        </div>
        <p className="nfc-muted">Price and turnaround by quote. Share your quantity, artwork and delivery PIN code with the SNERA tech team.</p>
      </div>
      <figure className="nfc-hero-photo">
        <img src={page.image} width={page.id==='review'?800:512} height={page.id==='review'?800:512} alt={page.alt} fetchPriority="high"/>
        <figcaption>Design example{page.id==='review'?' · Sample QR':''}</figcaption>
      </figure>
    </section> : <>
    <section className="nfc-hero">
      <div className="nfc-hero-copy">
        <p className="nfc-kicker">SNERA · NFC STUDIO</p>
        <h1>{nfc.h1}</h1>
        <p>{nfc.intro}</p>
        <div className="nfc-actions"><a className="nfc-button" href="#nfc-products">Explore NFC products <span aria-hidden="true">↘</span></a><a className="nfc-button nfc-outline" href={generalEnquiry} onClick={trackClick} target="_blank" rel="noopener noreferrer">Get a WhatsApp quote</a></div>
        <Link to="#nfc-live" className="nfc-live-jump">Try a live demo for your profession <span aria-hidden="true">↓</span></Link>
      </div>
      <figure className="nfc-hero-photo"><img src={nfc.image} width="1200" height="800" alt="SNERA NFC design concepts: cards, keyring, review display, memory frame and phone" fetchPriority="high"/><figcaption>Illustrative market-style designs</figcaption></figure>
    </section>

    <article className="nfc-feature">
      <img src={multiLink.image} alt={multiLink.alt} width="168" height="168"/>
      <div><p className="nfc-kicker">{multiLink.tag}</p><h2>{multiLink.name}</h2><p>{multiLink.description}</p></div>
      <Link className="nfc-button" to={multiLink.path}>Try the card ↗</Link>
    </article>
    </>}

    <NfcLiveDemo onUse={useDemo} item={dedicated ? page : null}/>

    {dedicated ? <section className="nfc-section" aria-labelledby="nfc-examples">
      <div className="nfc-heading"><h2 id="nfc-examples">{page.guide}</h2></div>
      <div className="nfc-steps">{page.examples.map(([title,description,role])=>
        <div key={role}>
          <h3>{title}</h3><p>{description}</p>
          <Link className="nfc-live-jump" to={'#nfc-for-'+role} aria-label={'Try the demo — '+title}>Try this example ↑</Link>
        </div>
      )}</div>
    </section> : <section className="nfc-section" id="nfc-products" aria-labelledby="nfc-products-heading">
      <div className="nfc-heading"><div><h2 id="nfc-products-heading">Choose your NFC product</h2><p>For your shop, team or a personal gift.</p></div><p>Select a product to customise it.</p></div>
      <div className="nfc-grid">{nfc.products.filter(p=>p.id !== multiLink.id).map(p=><article className="nfc-product" key={p.id}>
        <img src={p.image} alt={p.alt} width="512" height="512" loading="lazy" decoding="async"/>
        <div className="nfc-product-copy"><p className="nfc-kicker">{p.tag}</p><h3>{p.name}</h3><p>{p.description}</p>
          {p.path && <Link className="nfc-live-jump" to={p.path}>Explore {p.name} ↗</Link>}
          <button type="button" className="nfc-button nfc-outline" aria-label={'Personalise & enquire about '+p.name} onClick={()=>choose(p.id,true)}>Personalise &amp; enquire <span aria-hidden="true">↗</span></button></div>
      </article>)}</div>
      <p className="nfc-muted">Product images are realistic design examples, not stock photographs. Sample QR codes are illustrative; the tech team will confirm the final design and available finishes.</p>
    </section>}

    <section className="nfc-section nfc-config" aria-labelledby="nfc-design">
      <div className="nfc-config-preview">
        <p className="nfc-kicker">YOUR DESIGN DIRECTION</p>
        <img src={product.image} alt={product.alt} width="512" height="512" loading="lazy" decoding="async"/>
        <div className="nfc-preview-info"><h3>{product.name}</h3><p>{fields.finish} · {fields.quantity || '—'} {Number(fields.quantity)===1?'piece':'pieces'}</p>{fields.design.trim()&&<p className="nfc-preview-name">Print text: {fields.design}</p>}<p>Tap target: {fields.destination}</p></div>
        {product.id===multiLink.id && <Link className="nfc-button nfc-outline" to={product.path}>Choose buttons and preview the card ↗</Link>}
        {!dedicated && product.examples && <Link className="nfc-live-jump" to={product.path}>Explore {product.name} ↗</Link>}
      </div>
      <div className="nfc-config-form">
        <h2 id="nfc-design" ref={formHeading} tabIndex={-1}>Make it yours.</h2>
        <p>Tell our tech team what you have in mind. No payment is required to enquire.</p>
        {fields.demo && <div className="nfc-demo-summary">
          <strong>{fields.demo.role} · {fields.demo.look} preview</strong>
          <p>{fields.demo.goal}</p>
          <button type="button" onClick={()=>set('demo',null)}>Remove preview from quote</button>
        </div>}
        <form onSubmit={submit}>
          <div className="nfc-fields">
            {dedicated ? <label>Product<input value={page.name} readOnly/></label> :
              <label>Product<select value={productId} onChange={e=>choose(e.target.value)}>{nfc.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
            <label>Quantity<input type="number" inputMode="numeric" min="1" max="100000" step="1" required value={fields.quantity} onChange={e=>set('quantity',e.target.value)}/></label>
            <label>Preferred colour<select value={fields.finish} onChange={e=>set('finish',e.target.value)}>{nfcFinishes.map(x=><option key={x}>{x}</option>)}</select></label>
            <label>What should the tap open?<select disabled={dedicated || product.id===multiLink.id} value={fields.destination} onChange={e=>set('destination',e.target.value)}>{nfcDestinations.map(x=><option key={x}>{x}</option>)}</select></label>
            <label className="nfc-full">Name or text to print (optional)<input type="text" maxLength="80" value={fields.design} onChange={e=>set('design',e.target.value)} placeholder="e.g. Your brand name or initials"/></label>
            <label className="nfc-full">Destination link (optional)<input type="url" maxLength="240" value={fields.link} onChange={e=>set('link',e.target.value)} placeholder="https://…"/></label>
            <label className="nfc-full">Other requirements (optional)<textarea rows="3" maxLength="240" value={fields.details} onChange={e=>set('details',e.target.value)} placeholder="Logo, preferred material, QR fallback, deadline or delivery PIN code"/></label>
          </div>
          <button className="nfc-button nfc-send" type="submit">Get a quote on WhatsApp <span aria-hidden="true">↗</span></button>
          <p className="nfc-muted">SNERA Tech Team · {NFC_TECH_LABEL}. Attach your artwork in WhatsApp and press Send to share your enquiry. Opening WhatsApp does not place an order.</p>
        </form>
      </div>
    </section>

    <section className="nfc-section" aria-labelledby="nfc-process"><div className="nfc-heading"><h2 id="nfc-process">From your idea to a tap.</h2></div>
      <div className="nfc-steps"><div><h3>Choose &amp; personalise</h3><p>Pick a product, colour direction and the link you want to share.</p></div><div><h3>Confirm with SNERA</h3><p>Share your artwork; the tech team confirms feasibility, price and timeline.</p></div><div><h3>Approve the design</h3><p>Check the final details and tap destination before confirming your order.</p></div></div>
    </section>
    {dedicated ? <section className="nfc-existing">
      <div><h2>Compare other NFC products</h2>
        <div className="nfc-actions">{nfc.products.filter(p=>p.path && p.id!==page.id).map(p=>
          <Link key={p.id} to={p.path} className="nfc-live-jump">{p.name} ↗</Link>
        )}</div>
      </div>
      <Link className="nfc-button nfc-outline" to={nfc.path}>Explore the NFC studio</Link>
    </section> : <section className="nfc-existing"><div><h2>Looking for our ready-to-order NFC keychains?</h2><p><Link to="/collection/browse-nfc-keychains" style={{textDecoration:'underline'}}>Compare NFC keychain designs</Link> or build a pack.</p></div><Link className="nfc-button nfc-outline" to="/build-your-nfc-pack">Build an NFC keychain pack</Link></section>}
    <section className="nfc-section nfc-faq" aria-labelledby="nfc-faq-heading"><h2 id="nfc-faq-heading">{dedicated ? 'Before you order' : 'Questions about personalised NFC'}</h2>{page.questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
    <section className="nfc-last"><div><h2>Have something else in mind?</h2><p>Tell the SNERA tech team about your idea, whether it is one piece or a bulk request.</p></div><a className="nfc-button" href={generalEnquiry} onClick={trackClick} target="_blank" rel="noopener noreferrer">Chat with the tech team <span aria-hidden="true">↗</span></a></section>
  </div>;
}
