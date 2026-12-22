import React, {useState, useRef} from 'react';
import {Link, useLocation} from 'react-router-dom';
import API from '../utils/api';
import {whatsAppLink, WA_LABEL} from '../utils/whatsapp';
import SEOHead from '../components/SEOHead';
import page from '../data/stl.json';
import './StlPage.css';

const url = 'https://snera.in' + page.path;
const schemas = [
  {'@context':'https://schema.org','@type':'Service',name:page.h1,url,description:page.description,
    '@id':url+'#service',serviceType:'Custom STL file design for 3D printing',areaServed:'India',provider:{'@type':'Organization',name:'SNERA','@id':'https://snera.in/#organization'}},
  {'@context':'https://schema.org','@type':'FAQPage',mainEntity:page.questions.map(([name,text])=>({
    '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}
  }))}
];

export default function StlPage(){
  const {state} = useLocation();
  const slug = state?.product;
  const reference = typeof slug === 'string' && /^[a-z0-9_-]{1,180}$/i.test(slug) ? 'https://snera.in/product/'+slug : '';
  const [details,setDetails] = useState(reference);
  const [status,setStatus] = useState('');
  const lock = useRef(false);
  const busy = status === 'sending';
  const message = [page.message, details.trim()].filter(Boolean).join('\n');
  async function submit(e){
    e.preventDefault();
    if(lock.current) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if(!data.website && (data.name.trim().length<2 || details.trim().length<2)){
      setStatus('invalid'); return;
    }
    lock.current=true;
    setStatus('sending');
    try {
      const result = await API.post('/enquiries',{...data,source:'contact',page:page.path,interest:'STL file request',message},{timeout:20000});
      if(!result.data?.ok) throw Error();
      form.reset(); setDetails(''); setStatus('sent');
    } catch { setStatus('error'); }
    finally { lock.current=false; }
  }
  return <div className="ap-wrap stl">
    <SEOHead title={page.title} description={page.description} url={url} canonical={url} schemas={schemas}/>
    <div className="stl-grid">
      <section>
        <strong className="stl-kicker">SNERA / 3D DESIGN</strong>
        <h1>{page.h1}</h1>
        <p>{page.intro}</p>
        <a className="stl-wa" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer"
          onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Connect on WhatsApp ↗</a>
        <small>{WA_LABEL} · Attach photos in WhatsApp and press Send.</small>
      </section>
      <section className="stl-brief">
        <h2>What would you like to make?</h2>
        <label htmlFor="stl-design">Describe your idea or paste a product link (optional)</label>
        <textarea id="stl-design" maxLength={800} rows={3} readOnly={busy} value={details}
          onChange={e=>{setDetails(e.target.value);setStatus('');}}
          placeholder="A name keychain, 60 mm wide, with a 5 mm hole for the ring…"/>
        <small>Your details will appear in the WhatsApp draft. You can edit it before sending.</small>
        <details><summary>Prefer an email reply?</summary>
        <form onSubmit={submit} onChange={()=>{if(!busy)setStatus('');}}>
        <label>Your name<input required name="name" autoComplete="name" minLength={2} maxLength={80} readOnly={busy}/></label>
        <label>Reply email<input required type="email" name="email" autoComplete="email" maxLength={254} readOnly={busy}/></label>
        <input hidden name="website" autoComplete="off" tabIndex={-1}/>
        <button disabled={busy} type="submit">{busy?'Sending…':'Send STL enquiry'}</button>
        <div role="status">{status==='sent'?'Enquiry sent. We’ll reply by email.':status==='invalid'?'Please enter your name and design details.':status==='error'?'We couldn’t confirm delivery. Your details are still here. Check your email address or try WhatsApp.':''}</div>
        </form></details>
      </section>
    </div>
    <section className="stl-examples">
      <h2>What to send for a custom 3D model</h2>
      <p>Start with a photo, sketch or link. Choose an example below to open an editable WhatsApp request with the measurements to include.</p>
      <div>{page.examples.map(([name,tip,draft])=><article key={name}>
        <h3>{name}</h3><p>{tip}</p>
        <a className="stl-wa" href={whatsAppLink([page.message,details.trim(),draft].filter(Boolean).join('\n'))}
           target="_blank" rel="noopener noreferrer" aria-label={'Request on WhatsApp: '+name}
           onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Request on WhatsApp ↗</a>
      </article>)}</div>
    </section>
    <section className="stl-faq"><h2>Before you request a file</h2>
      {page.questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      <p>Looking for a finished product? <Link to="/collection/gifts">Shop gifts and keychains</Link>.</p>
    </section>
  </div>;
}
