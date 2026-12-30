import { trackGrowth } from '../utils/growth';
import React, {useState, useRef} from 'react';
import {Link, useLocation} from 'react-router-dom';
import API from '../utils/api';
import {whatsAppLink, WA_LABEL} from '../utils/whatsapp';
import PrintDemos, {printVideoSchemas} from '../components/PrintDemos';
import StlKit from '../components/StlKit';
import SEOHead from '../components/SEOHead';
import stl from '../data/stl.json';
import './StlPage.css';

const pages = [stl, ...stl.guides];

function PageHead({page}) {
  const url = 'https://snera.in' + page.path;
  const schemas = [
    ...(page===stl ? printVideoSchemas() : []),
    {'@context':'https://schema.org','@type':'Service',name:page.h1,url,description:page.description,
      '@id':url+'#service',serviceType:'Custom STL file design for 3D printing',areaServed:'India',provider:{'@type':'Organization',name:'SNERA','@id':'https://snera.in/#organization'}},
    {'@context':'https://schema.org','@type':'FAQPage',mainEntity:page.questions.map(([name,text])=>({
      '@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}
    }))},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
      ['Home','/'], ...(page===stl ? [] : [[stl.h1,stl.path]]), [page.h1,page.path]
    ].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:'https://snera.in'+path}))}
  ];
  return <SEOHead title={page.title} description={page.description} url={url} canonical={url} schemas={schemas}/>;
}

function ScaleCalculator({onUse,disabled}) {
  const [current,setCurrent] = useState('');
  const [target,setTarget] = useState('');
  const ratio = Number(target) / Number(current);
  const valid = Number(current)>0 && Number(target)>0 && current.length<=24 && target.length<=24 && Number.isFinite(ratio) && ratio>=0.0001 && ratio<=10000;
  const scale = valid ? Number((ratio*100).toFixed(4)) : null;
  return <section className="stl-brief" id="scale" style={{marginBlock:24,scrollMarginTop:170}}>
    <h2>STL scale calculator</h2>
    <p>Measure the same edge in your slicer and on the part you want to make. Divide the desired length by the current length and multiply by 100. For example, going from 40 mm to 60 mm takes 150% scale.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(190px,100%),1fr))',gap:16}}>
      <label>Current length (mm)<input type="number" min="0" step="any" inputMode="decimal" placeholder="40" value={current} onChange={e=>setCurrent(e.target.value)}/></label>
      <label>Desired length (mm)<input type="number" min="0" step="any" inputMode="decimal" placeholder="60" value={target} onChange={e=>setTarget(e.target.value)}/></label>
    </div>
    <p aria-live="polite">{valid ? 'Set uniform scale to '+scale+'% from the measured size.' : 'Enter two positive lengths to calculate the scale.'}</p>
    <p>Uniform scaling also changes holes and wall thickness. If a screw or connector needs to fit, tell us which dimensions must stay fixed.</p>
    {valid && <button type="button" disabled={disabled} onClick={()=>onUse('Resize from '+current+' mm to '+target+' mm ('+scale+'% uniform scale).')}>Add dimensions to my brief</button>}
  </section>;
}

export default function StlPage(){
  const {state,hash,pathname} = useLocation();
  const page = pages.find(g=>g.path===pathname.toLowerCase().replace(/\/$/,'')) || stl;
  React.useEffect(()=>{
    if (['#scale','#sample','#chalisa','#print-videos'].includes(hash)) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  },[hash,page]);
  const slug = state?.product;
  const reference = typeof slug === 'string' && /^[a-z0-9_-]{1,180}$/i.test(slug) ? 'https://snera.in/product/'+slug : '';
  const [details,setDetails] = useState(reference);
  const [status,setStatus] = useState('');
  const lock = useRef(false);
  const busy = status === 'sending';
  const message = [page.message, details.trim()].filter(Boolean).join('\n');
  const addToBrief = line => {
    if (busy) return;
    const field = document.getElementById('stl-design');
    const draft = details.includes(line) ? details : [details.trim(),line].filter(Boolean).join('\n');
    if (draft.length > 800) {
      setStatus('tooLong');
      field?.focus();
      return;
    }
    setDetails(draft);
    setStatus('');
    field?.focus();
    window.requestAnimationFrame(()=>{
      const start = draft.indexOf('…',draft.indexOf(line));
      if (field?.isConnected && field.value===draft && start>=0) field.setSelectionRange(start,start+1);
    });
  };
  async function submit(e){
    e.preventDefault();
    if(lock.current) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if(!data.website && (data.name.trim().length<2 || details.trim().length<2)){
      setStatus('invalid');
      if(details.trim().length<2) document.getElementById('stl-design')?.focus();
      return;
    }
    lock.current=true;
    setStatus('sending');
    try {
      const result = await API.post('/enquiries',{...data,source:'contact',page:page.path,interest:page.label?'STL file request · '+page.label:'STL file request',message},{timeout:20000});
      if(!result.data?.ok) throw Error();
      trackGrowth('enquiry');
      form.reset(); setDetails(''); setStatus('sent');
    } catch { setStatus('error'); trackGrowth('enquiry_failed'); }
    finally { lock.current=false; }
  }
  return <div className="ap-wrap stl">
    <PageHead page={page}/>
    <div className="stl-grid">
      <section>
        <strong className="stl-kicker">SNERA / 3D DESIGN</strong>
        <h1>{page.h1}</h1>
        <p>{page.intro}</p>
        {page===stl && <nav className="stl-links" aria-label="STL downloads">
          <a href="#chalisa">Hanuman Chalisa STL · ₹150</a>
          <a href="#sample">Free fit-test STL</a>
          <a href="#print-videos">Watch the mini book and printer</a>
        </nav>}
        <p><strong>Request a free quote.</strong> No payment or account is needed to enquire. Tell us your printer, size and design; we will confirm the price, file format and estimated delivery before you decide.</p>
        <a className="stl-wa" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer"
          onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Get an STL quote on WhatsApp ↗</a>
        <small>{WA_LABEL} · No name, email, form, login or payment needed for WhatsApp. Attach photos in WhatsApp and press Send.</small>
        <nav className="stl-links" aria-label="STL design guides">
          {pages.filter(g=>g!==page).map(g=><Link key={g.path} to={g.path} state={reference ? {product:slug} : undefined}>{g.label||'All STL requests'}</Link>)}
        </nav>
        {page===stl && <section aria-label="STL model requests" className="stl-brief" style={{marginTop:24}}>
          <h2>STL model catalogue</h2><article id="sample" style={{scrollMarginTop:150}}><h3>Free 5 mm fit-test ring</h3><p>Free 20 mm fit-test ring · 5 mm nominal opening · 3 mm thick. Check the printed hole against your own hardware before ordering a custom file. Dimensions are in millimetres; this mesh is digitally checked, not physically print-tested.</p><a className="stl-wa" href="/downloads/snera-5mm-fit-test.stl" download onClick={()=>trackGrowth('stl_download')}>Download free STL ↗</a><small>₹0 · No sign-in · Free to print and modify. Not a load-bearing part. <a className="stl-link" href="/downloads/snera-5mm-fit-test-license.txt">Free sample licence</a></small></article><hr style={{marginBlock:24,border:0,borderTop:'1px solid #ccc'}}/><article id="chalisa" style={{scrollMarginTop:150}}>
          <h3>Hanuman Chalisa mini book STL · ₹150</h3>
          <p>The digital ZIP includes 0.4 mm and 0.2 mm nozzle editions. Each comes with 13 STL files, four 3MF layouts and an assembly guide. Two digital demos show how the cover and five sliding plates move. Supply your own paper inserts.</p>
          <p>We haven’t tested a physical print of this ZIP. Start with the included test rail. <a className="stl-link" href="#print-videos">Watch the finished keychain open</a>.</p>
          <p>Files only. For a finished item, <Link className="stl-link" to="/product/3d-printed-hanuman-chalisa-mini-book-keychain">see the printed keychain</Link>.</p>
          <StlKit/>
          <a className="stl-wa" href={whatsAppLink("Hi SNERA! I am interested in the Hanuman Chalisa mini book digital STL file. Please confirm the available nozzle versions, price and licence.")} target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event("snera:whatsapp"))}>Enquire about the Hanuman Chalisa STL ↗</a></article>
        </section>}
        {page===stl && <PrintDemos/>}
      </section>
      <section className="stl-brief">
        <h2>What would you like to make?</h2>
        <label htmlFor="stl-design">Describe your idea or paste a product link</label>
        <textarea id="stl-design" maxLength={800} rows={3} readOnly={busy} value={details}
          onChange={e=>{setDetails(e.target.value);setStatus('');}}
          placeholder={page===stl ? "A name keychain, 60 mm wide, with a 5 mm hole for the ring…" : page.examples[0][2]}/>
        {status==='tooLong' && <small role="alert">Shorten your brief to fit this example within 800 characters. Your original text is still here.</small>}
        {details.trim() && <a className="stl-wa stl-quote" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer"
          onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Open this brief in WhatsApp ↗</a>}
        <small>Required for email enquiries. For WhatsApp, you can add details and photos in the chat.</small>
        <details open><summary style={{cursor:'pointer',paddingBlock:12}}>Prefer an email reply? Request a quote by email</summary>
        <p>These contact details are only for the optional email enquiry, not for WhatsApp.</p>
        <form onSubmit={submit} onChange={()=>{if(!busy)setStatus('');}}>
        <label>Your name<input required name="name" autoComplete="name" minLength={2} maxLength={80} readOnly={busy}/></label>
        <label>Reply email<input required type="email" name="email" autoComplete="email" maxLength={254} readOnly={busy}/></label>
        <input hidden name="website" autoComplete="off" tabIndex={-1}/>
        <button disabled={busy} type="submit">{busy?'Sending…':'Send STL enquiry'}</button>
        <div role="status">{status==='sent'?'Enquiry received. We’ll reply by email.':status==='invalid'?'Please enter your name and design details.':status==='error'?'We couldn’t confirm delivery. Your details are still here. Check your email address or try WhatsApp.':''}</div>
        </form></details>
      </section>
    </div>
    {page===stl ? <ScaleCalculator disabled={busy || details.length>680} onUse={addToBrief}/> :
      <p><Link className="stl-link" to="/stl-files#scale">Calculate the scale for a 3D print</Link></p>}
    <section className="stl-examples">
      <h2>{page.heading}</h2>
      <p>{page.guide}</p>
      <div>{page.examples.map(([name,tip,draft])=><article key={name}>
        <h3>{name}</h3><p>{tip}</p>
        <button type="button" className="stl-use" disabled={busy} onClick={()=>addToBrief(draft)} aria-label={'Use this example: '+name}>Use this example</button>
        <a className="stl-wa" href={whatsAppLink([page.message,details.trim(),details.includes(draft)?'':draft].filter(Boolean).join('\n'))}
           target="_blank" rel="noopener noreferrer" aria-label={'Request on WhatsApp: '+name}
           onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Request on WhatsApp ↗</a>
      </article>)}</div>
    </section>
    {page===stl && <section className="stl-brief" style={{marginTop:32}}><h2>STL design for print businesses</h2><p>3D printing shops, makers and resellers: ask for a quote for repeated designs, commercial print permissions or quantity-based modelling work.</p><a className="stl-wa" href={whatsAppLink("Hi SNERA! I run a 3D printing or design business. Please discuss STL modelling, commercial print permissions and repeat orders.")} target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Discuss business orders on WhatsApp ↗</a></section>}
    <section className="stl-faq"><h2>Before you request a file</h2>
      {page.questions.map(([q,a])=><details key={q} lang={/[\u0900-\u097f]/.test(q)?'hi':undefined}><summary>{q}</summary><p>{a}</p></details>)}
      <p>Looking for a finished product? <Link to="/collection/gifts">Shop gifts and keychains</Link>.</p>
    </section>
  </div>;
}
