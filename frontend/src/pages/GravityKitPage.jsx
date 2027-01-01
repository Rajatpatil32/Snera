import {PrinterDemo} from '../components/PrintDemos';
import React, {useEffect, useState} from 'react';
import {Link, useLocation} from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import {GravityCheckout} from '../components/StlKit';
import {whatsAppLink} from '../utils/whatsapp';
import kit from '../data/gravityKit.json';
import stl from '../data/stl.json';
import './StlPage.css';
import './ChalisaKitPage.css';
import './GravityKitPage.css';

const site = 'https://snera.in';
const url = site + kit.path;
const images = kit.gallery.map(item=>site+item.src);
const crumbs = [['Home','/'],[stl.h1,stl.path],[kit.h1,kit.path]];
const schemas = inStock => [
  {'@context':'https://schema.org','@type':'Product','@id':url+'#product',url,name:kit.h1,sku:kit.sku,
    image:images,description:kit.description,category:'Digital 3D printing files',brand:{'@type':'Brand',name:'SNERA'},
    offers:{'@type':'Offer',url,price:kit.price,priceCurrency:'INR',...kit.offerTerms,
      ...(typeof inStock==='boolean' ? {availability:'https://schema.org/'+(inStock?'InStock':'OutOfStock')} : {}),
      seller:{'@type':'Organization',name:'SNERA','@id':site+'/#organization'}}},
  {'@context':'https://schema.org','@type':'FAQPage',mainEntity:kit.questions.map(([name,text])=>({
    '@type':'Question',name,url:url+'#'+kit.answerIds[name],acceptedAnswer:{'@type':'Answer',text}
  }))},
  {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map(([name,path],i)=>
    ({'@type':'ListItem',position:i+1,name,item:site+path}))}
];

function Preview() {
  const [index,select] = useState(0);
  const frame = kit.gallery[index];
  return <figure className="ck-gallery">
    <img width="1680" height="1680" src={frame.src} alt={frame.alt} fetchpriority="high"/>
    <figcaption>
      <div role="group" aria-label="CAD renders">
        {kit.gallery.map(({label,src},i)=><button type="button" key={src} aria-pressed={index===i}
          onClick={()=>select(i)}>{label}</button>)}
      </div>
      <small>Digital render</small>
    </figcaption>
  </figure>;
}

export default function GravityKitPage() {
  const [inStock,setInStock] = useState();
  const {hash} = useLocation();
  useEffect(()=>{
    if (!hash) { window.scrollTo(0,0); return; }
    const el = document.getElementById(hash.slice(1));
    if (el?.tagName==='DETAILS') el.open = true;
    el?.scrollIntoView?.();
  },[hash]);
  return <article className="ap-wrap stl ck-page gravity-page">
    <SEOHead title={kit.title} description={kit.description} url={url} canonical={url} image={images[0]}
      product={{price:kit.price,inStock}} schemas={schemas(inStock)}/>
    <nav aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to={stl.path}>STL files</Link> / <span aria-current="page">Gravity holder V2</span></nav>
    <div className="ck-hero">
      <header>
        <h1>{kit.h1}</h1>
        <div className="ck-price"><strong>₹{kit.price}</strong><span>Digital ZIP · Personal licence</span></div>
        <a className="ck-video-jump" href="#motion">Watch the self-centring simulation ↓</a>
      </header>
      <Preview/>
      <div className="ck-buy" id="buy">
        <p>{kit.intro}</p>
        <p><strong>Bring your own hardware.</strong> You’ll need six bearings, two steel axle pins, screws, nuts and epoxy for the desk base.</p>
        <p className="ck-note">{kit.notice}</p>
        <GravityCheckout onAvailability={setInStock}/>
        <div className="ck-links">
          <a href="#contents">Files and supplies</a>
          <a href={whatsAppLink(kit.message)} target="_blank" rel="noopener noreferrer"
            onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Ask on WhatsApp ↗</a>
        </div>
        <div className="gravity-physical">
          <strong>Prefer a finished stand?</strong>
          <Link to={kit.physicalPath}>Pre-order the assembled holder · ₹{kit.physicalPrice.toLocaleString('en-IN')}</Link>
        </div>
      </div>
    </div>
    <section className="ck-section" id="contents">
      <h2>Inside the 0.4 mm download</h2>
      <div className="ck-files">{kit.contents.map(([title,text])=>
        <div key={title}><h3>{title}</h3><p>{text}</p></div>)}</div>
    </section>
    <div className="ck-section ck-setup">
      <section id="motion">
        <h2>How the arms move</h2>
        <video muted controls playsInline preload="none" poster={kit.gallery[1].src}
          aria-label="Silent simulation of the arms centring and releasing a phone" src="/gravity-v2/preview.mp4"/>
        <p>Simulated motion. Lower a flat, upright test object gently within 4 mm of centre. Release sideways pressure and lift vertically.</p>
      </section>
      <section>
        <h2>What to source separately</h2>
        <ul>
          <li>PLA for the desk stand (about 164 g) or wall version (about 103 g), plus extra for tests and waste.</li>
          <li>Four MR83ZZ wheel bearings, two 694ZZ pivot bearings and two smooth 3 × 25 mm steel axle pins.</li>
          <li>Two M4 × 30 mm countersunk screws and nuts, two M3 × 10 mm screws and one M3 × 12 mm screw.</li>
          <li>For the desk stand, two M4 × 20 mm bolts with nuts and plastic-compatible epoxy. For a wall, use fixings rated for your surface.</li>
        </ul>
        <p>Use upright on a stable surface. Avoid vehicles, overhead mounting and vibration.</p>
      </section>
    </div>
    <PrinterDemo/>
    <section className="ck-section ck-delivery" id="digital-delivery">
      <h2>Download, support and returns</h2>
      <p>{kit.delivery}</p><p>{kit.returns}</p><p>{kit.support}</p>
      <Link to="/refund-policy#digital-kit">Read the digital returns policy</Link>
    </section>
    <section className="stl-faq">
      <h2>Gravity holder questions</h2>
      {kit.questions.map(([question,answer])=><details key={question} id={kit.answerIds[question]}>
        <summary>{question}</summary><p>{answer}</p>
      </details>)}
      <div className="ck-links"><Link to="/stl-files">Browse STL files</Link><a href="#buy">Back to the download</a></div>
    </section>
  </article>;
}
