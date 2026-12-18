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
    serviceType:'STL file enquiries for 3D printing',provider:{'@type':'Organization',name:'SNERA','@id':'https://snera.in/#organization'}},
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
  const message = 'Hi SNERA, I’d like to request an STL file for 3D printing. '+details.trim();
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
        <Link to="/collection/gifts">Gifts &amp; keychains</Link>
        <h1>{page.h1}</h1>
        <p>{page.description}</p>
        <p>For a custom fit, include dimensions in mm. For a photo or sketch, attach it in WhatsApp after opening the chat.</p>
        <a className="stl-wa" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer">Ask on WhatsApp ↗</a>
        <small>{WA_LABEL} · Press Send in WhatsApp to finish.</small>
      </section>
      <form onSubmit={submit} onChange={()=>{if(!busy)setStatus('');}}>
        <h2>Enquire by email</h2>
        <label>Model, product link or design idea<textarea required minLength={2} maxLength={900} rows={5} disabled={busy} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Example: A keychain with the name AARAV, 60 mm wide, for personal use."/></label>
        <small>WhatsApp also uses the design details above.</small>
        <label>Your name<input required name="name" autoComplete="name" minLength={2} maxLength={80} readOnly={busy}/></label>
        <label>Reply email<input required type="email" name="email" autoComplete="email" maxLength={254} readOnly={busy}/></label>
        <input hidden name="website" autoComplete="off" tabIndex={-1}/>
        <button disabled={busy} type="submit">{busy?'Sending…':'Send STL enquiry'}</button>
        <div role="status">{status==='sent'?'Enquiry sent. We’ll reply by email.':status==='invalid'?'Please enter your name and design details.':status==='error'?'We couldn’t confirm delivery. Your details are still here. Check your email address or try WhatsApp.':''}</div>
      </form>
    </div>
    <section className="stl-faq"><h2>Before you request a file</h2>
      {page.questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
  </div>;
}
