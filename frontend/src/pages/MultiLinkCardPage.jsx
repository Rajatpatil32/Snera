import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import { trackGrowth } from '../utils/growth';
import { NFC_TECH_LABEL } from '../utils/whatsapp';
import { nfcEnquiryUrl, nfcFinishes } from '../utils/nfcEnquiry';
import nfc from '../data/personalisedNfc.json';
import '../styles/personalised-nfc.css';
import '../styles/multi-link-card.css';

const card = nfc.products.find(p => p.id === 'multi-link');
const canonical = 'https://snera.in' + card.path;
const image = 'https://snera.in' + card.image;
const schemas = [
  {
    '@context':'https://schema.org', '@type':'Service', '@id':canonical+'#service',
    name:card.name, url:canonical, description:card.description, image, areaServed:'India',
    serviceType:'Custom NFC and QR social card design and setup',
    provider:{'@type':'Organization', name:'SNERA', '@id':'https://snera.in/#organization'}
  },
  {
    '@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:[
      {'@type':'ListItem', position:1, name:'Home', item:'https://snera.in/'},
      {'@type':'ListItem', position:2, name:'Personalised NFC', item:'https://snera.in'+nfc.path},
      {'@type':'ListItem', position:3, name:card.name, item:canonical}
    ]
  },
  {
    '@context':'https://schema.org', '@type':'FAQPage',
    mainEntity:card.questions.map(([name,text])=>({'@type':'Question', name, acceptedAnswer:{'@type':'Answer',text}}))
  }
];
const labels = card.actions.map(([label]) => label);
const colours = ['Cobalt blue', ...nfcFinishes];

export default function MultiLinkCardPage() {
  const [design, setDesign] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [finish, setFinish] = useState(colours[0]);
  const [buttons, setButtons] = useState(labels);
  const [active, setActive] = useState('');
  const [links, setLinks] = useState('');
  const selected = card.actions.filter(([label]) => buttons.includes(label));
  const action = selected.find(([label]) => label === active);
  function toggle(label) {
    setButtons(prev => prev.includes(label) ? prev.filter(b => b !== label) : [...prev,label]);
    if (label === active) setActive('');
  }
  function submit(event) {
    event.preventDefault();
    if (!selected.length) return;
    const url = nfcEnquiryUrl(card, {
      quantity, design, finish, destination:card.destination, link:'',
      details:'Buttons: '+selected.map(([label])=>label).join(', ')+(links.trim() ? '\nLinks / notes: '+links.trim() : '')
    });
    if (!url) return;
    trackGrowth('whatsapp');
    window.open(url,'_blank','noopener,noreferrer');
  }
  return <div className="nfc-studio ap-wrap ml-card">
    <SEOHead title={card.title} description={card.description} url={canonical} image={image} schemas={schemas}/>
    <nav className="nfc-crumb" aria-label="Breadcrumb">
      <Link to="/">Home</Link> / <Link to={nfc.path}>Personalised NFC</Link> / <span aria-current="page">Multi-Link Card</span>
    </nav>
    <section className="nfc-hero">
      <div className="nfc-hero-copy">
        <p className="nfc-kicker">SNERA · Tap or scan</p>
        <h1>{card.name}</h1>
        <p>{card.intro}</p>
        <p>{card.description}</p>
        <div className="nfc-actions">
          <a className="nfc-button" href="#try-card">Try the demo <span aria-hidden="true">↓</span></a>
          <a className="nfc-button nfc-outline" href="#card-quote">Get a custom quote</a>
        </div>
      </div>
      <figure className="nfc-hero-photo">
        <img src={card.image} width="1024" height="1024" alt={card.alt} fetchPriority="high"/>
        <figcaption>Design example · Sample QR</figcaption>
      </figure>
    </section>
    <section className="nfc-section nfc-config" aria-label="Live card preview and quote">
      <div id="try-card" className="nfc-config-preview">
        <p className="nfc-kicker">What customers see</p>
        <h2>Try a button.</h2>
        <p>Preview the page after a tap or scan. Demo buttons stay here and send nothing.</p>
        <div className="ml-phone" data-colour={finish}>
          <span aria-hidden="true" className="ml-camera"/>
          <strong>{design.trim() || 'Your business'}</strong>
          {selected.map(([label],i)=><button key={label} aria-pressed={active === label} type="button"
            onClick={()=>setActive(label)} aria-controls="ml-result">
            <span><small aria-hidden="true">0{i+1}</small>{label}</span><span aria-hidden="true">↗</span>
          </button>)}
          <div id="ml-result" aria-live="polite">
            {action ? <><b>{action[1]}</b><p>{action[2]}</p></> :
              selected.length ? 'Choose a link to see what happens.' : 'Select at least one button in your design.'}
          </div>
        </div>
      </div>
      <div className="nfc-config-form" id="card-quote">
        <h2>Make it yours.</h2>
        <p>Choose your links and see the preview change. Ask for a quote for one card or a batch.</p>
        <form onSubmit={submit}>
          <div className="nfc-fields">
            <label className="nfc-full">Business name or print text (optional)
              <input maxLength={60} placeholder="Your business" value={design} onChange={e=>setDesign(e.target.value)}/>
            </label>
            <label>Preferred colour
              <select value={finish} onChange={e=>setFinish(e.target.value)}>{colours.map(c=><option key={c}>{c}</option>)}</select>
            </label>
            <label>Quantity
              <input type="number" required min="1" max="100000" inputMode="numeric" value={quantity} onChange={e=>setQuantity(e.target.value)}/>
            </label>
            <fieldset className="nfc-full">
              <legend>Buttons on your page</legend>
              {labels.map(label=><label key={label}>
                <input type="checkbox" checked={buttons.includes(label)} onChange={()=>toggle(label)}/>{label}
              </label>)}
            </fieldset>
            {!selected.length && <p role="alert" className="nfc-full">Choose at least one button to request a quote.</p>}
            <label className="nfc-full">Public links or notes (optional)
              <textarea rows={3} maxLength={160} value={links} onChange={e=>setLinks(e.target.value)}
                placeholder="Add your handle, website or a request for another button. You can share the rest in WhatsApp."/>
            </label>
          </div>
          <button className="nfc-button nfc-send" type="submit" disabled={!selected.length}>Get a quote on WhatsApp ↗</button>
          <p className="nfc-muted">SNERA Tech Team · {NFC_TECH_LABEL}. Attach your logo and press Send to enquire. The team confirms pricing, page setup and timing before you order.</p>
        </form>
      </div>
    </section>
    <section className="nfc-section nfc-faq">
      <h2>Before you order</h2>
      {card.questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
    <section className="nfc-existing">
      <div><h2>Need a different kind of tap?</h2>
        <div className="nfc-actions">{nfc.products.filter(p=>p.path && p.id!==card.id).map(p=>
          <Link className="nfc-live-jump" key={p.id} to={p.path}>{p.name} ↗</Link>
        )}</div>
      </div>
      <Link to={nfc.path} className="nfc-button nfc-outline">Explore the NFC studio</Link>
    </section>
  </div>;
}
