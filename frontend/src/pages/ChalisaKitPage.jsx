import React, {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import PrintDemos, {bookSlug, printVideoSchemas} from '../components/PrintDemos';
import StlKit from '../components/StlKit';
import {whatsAppLink} from '../utils/whatsapp';
import kit from '../data/chalisaKit.json';
import stl from '../data/stl.json';
import './StlPage.css';
import './ChalisaKitPage.css';

const site = 'https://snera.in';
const url = site + kit.path;
const images = kit.gallery.map(item=>site+item.src);
const crumbs = [['Home','/'],[stl.h1,stl.path],[kit.h1,kit.path]];
const schemas = inStock => [
  {'@context':'https://schema.org','@type':'Product','@id':url+'#product',url,name:kit.h1,
    image:images,description:kit.description,category:'Digital 3D printing files',brand:{'@type':'Brand',name:'SNERA'},
    offers:{'@type':'Offer',url,price:kit.price,priceCurrency:'INR',
      ...(typeof inStock==='boolean' ? {availability:'https://schema.org/'+(inStock?'InStock':'OutOfStock')} : {}),
      seller:{'@type':'Organization',name:'SNERA','@id':site+'/#organization'}}},
  {'@context':'https://schema.org','@type':'FAQPage',mainEntity:kit.questions.map(([name,text])=>({
    '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}
  }))},
  {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs.map(([name,path],i)=>
    ({'@type':'ListItem',position:i+1,name,item:site+path}))},
  ...printVideoSchemas(true)
];

function Preview() {
  const [index,select] = useState(0);
  const item = kit.gallery[index];
  return <figure className="ck-gallery">
    <img width="1280" height="720" src={item.src} alt={item.alt}/>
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
  useEffect(()=>{
    const id = window.location.hash.slice(1);
    if (['buy','contents','print-videos'].includes(id)) document.getElementById(id)?.scrollIntoView();
    else window.scrollTo(0,0);
  },[]);
  return <article className="ap-wrap stl ck-page">
    <SEOHead title={kit.title} description={kit.description} url={url} canonical={url} image={images[0]}
      product={{price:kit.price,inStock}} schemas={schemas(inStock)}/>
    <nav aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to={stl.path}>STL files</Link> / <span aria-current="page">Mini book</span></nav>
    <div className="ck-hero">
      <header>
        <h1>{kit.h1}</h1>
        <div className="ck-price"><strong>₹{kit.price}</strong><span>Digital ZIP only · No shipping</span><a href="#buy">{inStock===false ? 'Get download help' : 'Go to checkout'}</a></div>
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
      <section>
        <h2>See how the keychain opens</h2>
        <p>This video shows the finished keychain sold separately. The digital model above still needs a physical print test.</p>
        <PrintDemos bookOnly/>
      </section>
    </div>
    <section className="ck-section stl-faq">
      <h2>Printing, licence and download help</h2>
      {kit.questions.map(([q,a])=><details key={q} lang={/[\u0900-\u097f]/.test(q)?'hi':undefined}>
        <summary>{q}</summary><p>{a}</p>
      </details>)}
      <div className="ck-links"><a href="#buy">Back to the ₹{kit.price} kit</a>
        <a href="mailto:contact@snera.in">Email SNERA</a><Link to="/stl-files#sample">Try the free 5 mm ring STL</Link></div>
    </section>
  </article>;
}
