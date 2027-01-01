import React, {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import PrintDemos, {bookSlug, printVideoSchemas, PrinterDemo} from '../components/PrintDemos';
import StlKit from '../components/StlKit';
import API from '../utils/api';
import {whatsAppLink} from '../utils/whatsapp';
import kit from '../data/chalisaKit.json';
import stl from '../data/stl.json';
import './StlPage.css';
import './ChalisaKitPage.css';

const site = 'https://snera.in';
const url = site + kit.path;
const images = kit.gallery.map(item=>site+item.src);
const crumbs = [['Home','/'],[stl.h1,stl.path],[kit.h1,kit.path]];
function publicFeedback(data) {
  if (!Number.isSafeInteger(data?.count) || data.count < 1 ||
      !Number.isFinite(data.average) || data.average < 1 || data.average > 5 ||
      !Array.isArray(data.reviews) || data.reviews.length !== Math.min(data.count,10) ||
      !data.reviews.every(r => typeof r?.author === 'string' && r.author.trim().length >= 2 &&
        typeof r.text === 'string' && r.text.trim().length >= 10 &&
        Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5)) return null;
  return data;
}
const schemas = (inStock,feedback) => [
  {'@context':'https://schema.org','@type':'Product','@id':url+'#product',url,name:kit.h1,
    image:images,description:kit.description,category:'Digital 3D printing files',brand:{'@type':'Brand',name:'SNERA'},
    ...(feedback ? {
      review:feedback.reviews.map(({author,text,stars})=>({
        '@type':'Review',author:{'@type':'Person',name:author},reviewBody:text,
        reviewRating:{'@type':'Rating',ratingValue:stars,bestRating:5,worstRating:1}
      }))
    } : {}),
    offers:{'@type':'Offer',url,price:kit.price,priceCurrency:'INR',...kit.offerTerms,
      ...(typeof inStock==='boolean' ? {availability:'https://schema.org/'+(inStock?'InStock':'OutOfStock')} : {}),
      seller:{'@type':'Organization',name:'SNERA','@id':site+'/#organization'}}},
  {'@context':'https://schema.org','@type':'FAQPage',mainEntity:kit.questions.map(([name,text])=>({
    '@type':'Question',name,url:url+'#'+kit.answerIds[name],acceptedAnswer:{'@type':'Answer',text}
  }))},
  {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map(([name,path],i)=>
    ({'@type':'ListItem',position:i+1,name,item:site+path}))},
  ...printVideoSchemas()
];

function Preview() {
  const [index,select] = useState(0);
  const item = kit.gallery[index];
  return <figure className="ck-gallery" id="kit-previews">
    <img width="1280" height="720" src={item.src} alt={item.alt} fetchpriority={index===0?'high':undefined}/>
    <figcaption>
      <div role="group" aria-label="Digital model previews">
        {kit.gallery.map((frame,i)=><button type="button" key={frame.src} aria-pressed={i===index}
          onClick={()=>select(i)}>{frame.label}</button>)}
      </div>
      <small>Digital preview · 0.4 mm edition</small>
    </figcaption>
  </figure>;
}

export default function ChalisaKitPage() {
  const [inStock,setInStock] = useState();
  const [feedback,setFeedback] = useState(null);
  useEffect(()=>{
    const controller = new AbortController();
    API.get('/stl-kit/reviews',{signal:controller.signal,timeout:8000})
      .then(({data})=>{ if (!controller.signal.aborted) setFeedback(publicFeedback(data)); })
      .catch(()=>{ /* Reviews are optional and must never block the download. */ });
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    function revealAnswer() {
      const id = window.location.hash.slice(1);
      if (!Object.values(kit.answerIds).includes(id)) return false;
      const answer = document.getElementById(id);
      if (!answer) return false;
      answer.open = true;
      answer.scrollIntoView?.();
      return true;
    }
    const id = window.location.hash.slice(1);
    if (['buy','contents','print-videos','customer-print','kit-previews','digital-delivery'].includes(id)) document.getElementById(id)?.scrollIntoView?.();
    else if (!revealAnswer()) window.scrollTo(0,0);
    window.addEventListener('hashchange',revealAnswer);
    return ()=>window.removeEventListener('hashchange',revealAnswer);
  },[]);
  return <article className="ap-wrap stl ck-page">
    <SEOHead title={kit.title} description={kit.description} url={url} canonical={url} image={images[0]}
      product={{price:kit.price,inStock}} schemas={schemas(inStock,feedback)}/>
    <nav aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to={stl.path}>STL files</Link> / <span aria-current="page">Mini book</span></nav>
    <div className="ck-hero">
      <header>
        <h1>{kit.h1}</h1>
        <div className="ck-price"><strong>₹{kit.price}</strong><span>Digital ZIP only · No shipping</span><a href="#buy">{inStock===false ? 'Get download help' : 'Go to checkout'}</a></div>
        <a className="ck-video-jump" href="#customer-print" aria-label={'Watch the buyer’s print. This buyer rated the STL kit '+kit.customerPrint.stars+' out of 5.'}>
          <span className="ck-stars" aria-hidden="true">{'★'.repeat(kit.customerPrint.stars)}</span>
          <span>Watch the buyer’s print</span>
        </a>
        {feedback && <a className="ck-score" href="#kit-reviews">Read buyer reviews</a>}
      </header>
      <Preview/>
      <div className="ck-buy">
        <p>{kit.intro}</p>
        <p className="ck-note" id="buy">{kit.notice}</p>
        <StlKit onAvailability={setInStock}/>
        <div className="ck-links">
          <a href={whatsAppLink(kit.message)} target="_blank" rel="noopener noreferrer"
            onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Ask on WhatsApp</a>
          <a href="#contents">What’s in the ZIP?</a>
          <Link to={'/product/'+bookSlug}>Buy the printed keychain</Link>
        </div>
      </div>
    </div>
    <section className="ck-section" id="contents">
      <h2>Inside the download</h2>
      <div className="ck-files">{kit.contents.map(([heading,detail])=>
        <div key={heading}><h3>{heading}</h3><p>{detail}</p></div>)}</div>
    </section>
    <div className="ck-section ck-setup">
      <section>
        <h2>Choose one nozzle edition</h2>
        <table>
          <thead><tr><th scope="col">Nozzle</th><th scope="col">Detail</th><th scope="col">Trial layer height</th></tr></thead>
          <tbody>{kit.editions.map(([size,detail,layer])=><tr key={size}><th scope="row">{size}</th>
            <td>{detail}</td><td>{layer}</td></tr>)}</tbody>
        </table>
        <h3>Test the slide before the full print</h3>
        <p>{kit.test}</p>
      </section>
      <section id="customer-print" aria-labelledby="customer-print-title">
        <h2 id="customer-print-title">{kit.customerPrint.heading}</h2>
        <div className="ck-buyer-rating">
          <span className="ck-stars" aria-hidden="true">{'★'.repeat(kit.customerPrint.stars)}</span>
          <strong>Buyer’s rating for the STL kit · {kit.customerPrint.stars}/5</strong>
        </div>
        <p>{kit.customerPrint.note}</p>
        <div className="ck-links"><a href="#kit-previews">See the ZIP previews</a></div>
        <PrintDemos bookOnly/>
        <PrinterDemo/>
        <div className="ck-links"><a href="#buy">Back to the ₹{kit.price} kit</a></div>
      </section>
    </div>
    <section className="ck-section ck-delivery" id="digital-delivery">
      <h2>Digital delivery and returns</h2>
      <p>{kit.delivery}</p>
      <p>{kit.returns} {kit.support}</p>
      <div className="ck-links"><Link to="/refund-policy#digital-kit">Refund policy</Link>
        <a href="mailto:contact@snera.in">Get help with your ZIP</a></div>
    </section>
    {feedback && <section className="ck-section ck-reviews" id="kit-reviews">
      <h2>Verified digital kit reviews</h2>
      {feedback.reviews.map(({author,stars,text},i)=><article key={i}>
        <h3>{author} · {stars} out of 5</h3>
        <p>{text}</p>
      </article>)}
    </section>}
    <section className="ck-section stl-faq">
      <h2>Printing, licence and download help</h2>
      {kit.questions.map(([q,a])=>{
        const id = kit.answerIds[q], hi = /[\u0900-\u097f]/.test(q);
        return <details key={id} id={id} lang={hi?'hi':undefined} style={{scrollMarginTop:170}}>
          <summary>{q}</summary><p>{a}</p>
          <a className="stl-link" href={'#'+id}>{hi?'इस जवाब का लिंक':'Link to this answer'}</a>
        </details>;
      })}
      <div className="ck-links"><a href="#buy">Back to the ₹{kit.price} kit</a>
        <a href="mailto:contact@snera.in">Email SNERA</a><Link to="/stl-files#sample">Try the free 5 mm ring STL</Link></div>
    </section>
  </article>;
}
