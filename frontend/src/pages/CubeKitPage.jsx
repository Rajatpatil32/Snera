import React, {useEffect, useState} from 'react';
import {Link, useLocation} from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import {CubeCheckout} from '../components/StlKit';
import {whatsAppLink} from '../utils/whatsapp';
import kit from '../data/cubeKit.json';
import stl from '../data/stl.json';
import './StlPage.css';
import './ChalisaKitPage.css';
import ChalisaCubeV3 from '../components/ChalisaCubeV3';
import {PrinterDemo,printVideoSchemas} from '../components/PrintDemos';

const site = 'https://snera.in';
const url = site + kit.path;
const images = kit.gallery.map(item=>site+item.src);
const crumbs = [['Home','/'],[stl.h1,stl.path],[kit.h1,kit.path]];
const schemas = inStock => [
  printVideoSchemas()[1],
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

export default function CubeKitPage() {
  const [inStock,setInStock] = useState();
  const {hash} = useLocation();
  useEffect(()=>{
    if (!hash) { window.scrollTo(0,0); return; }
    const el = document.getElementById(hash.slice(1));
    if (el?.tagName==='DETAILS') el.open = true;
    el?.scrollIntoView?.();
  },[hash]);
  return <article className="ap-wrap stl ck-page">
    <SEOHead title={kit.title} description={kit.description} url={url} canonical={url} image={images[0]}
      product={{price:kit.price,inStock}} schemas={schemas(inStock)}/>
    <nav aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to={stl.path}>STL files</Link> / <span aria-current="page">Photo cube V3</span></nav>
    <div className="ck-hero">
      <header>
        <h1>{kit.h1}</h1>
        <div className="ck-price"><strong>₹{kit.price}</strong><span>Digital ZIP · Personal licence</span></div>
      </header>
      <div className="ck-gallery">
        <ChalisaCubeV3/>
        <p>Remove the ring, lift the lid and unfold the panels. The animation shows the mechanical build.</p>
      </div>
      <div className="ck-buy" id="buy">
        <p>{kit.intro}</p>
        <p className="ck-note">{kit.notice}</p>
        <CubeCheckout onAvailability={setInStock}/>
        <div className="ck-links">
          <a href="#contents">Compare both builds</a>
          <a href={whatsAppLink(kit.message)} target="_blank" rel="noopener noreferrer"
            onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Ask about printer fit ↗</a>
        </div>
        <p>Want the finished keychain? <Link to={kit.physicalPath}>Pre-order the physical cube · ₹{kit.physicalPrice}</Link></p>
      </div>
    </div>
    <section className="ck-section" id="contents">
      <h2>Inside the 0.4 mm print kit</h2>
      <div className="ck-files">{kit.contents.map(([title,text])=>
        <div key={title}><h3>{title}</h3><p>{text}</p></div>)}</div>
    </section>
    <div className="ck-section ck-setup">
      <PrinterDemo/>
      <section>
        <h2>Before you print</h2>
        <p>{kit.questions[1][1]}</p>
        <p>Use the separate STL parts if a complete plate is too large for your bed. Keep the original scale to preserve the fit of the pins.</p>
        <p>Assembled size before the ring is approximately 51 × 49 × 43 mm. Keep small parts away from children.</p>
      </section>
    </div>
    <section className="ck-section ck-delivery" id="digital-delivery">
      <h2>Download, support and returns</h2>
      <p>{kit.delivery}</p><p>{kit.returns}</p><p>{kit.support}</p>
      <Link to="/refund-policy#digital-kit">Read the digital returns policy</Link>
    </section>
    <section className="stl-faq">
      <h2>Photo cube questions</h2>
      {kit.questions.map(([question,answer])=><details lang={question.startsWith('क्या')?'hi':undefined} key={question} id={kit.answerIds[question]}>
        <summary>{question}</summary><p>{answer}</p>
      </details>)}
      <div className="ck-links"><Link to="/stl-files">Browse STL files</Link><a href="#buy">Back to the download</a></div>
    </section>
  </article>;
}
