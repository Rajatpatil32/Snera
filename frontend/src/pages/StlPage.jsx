import { trackGrowth } from '../utils/growth';
import React, {useState, useRef} from 'react';
import {Link, useLocation} from 'react-router-dom';
import API from '../utils/api';
import {whatsAppLink, WA_LABEL} from '../utils/whatsapp';
import PrintDemos, {printVideoSchemas} from '../components/PrintDemos';
import StlKit from '../components/StlKit';
import SEOHead from '../components/SEOHead';
import {examples as everydayExamples} from '../data/dailyUse';
import stl from '../data/stl.json';
import gravity from '../data/gravityKit.json';
import './StlPage.css';
import './GravityKitPage.css';

const pages = [stl, ...stl.guides];

function PageHead({page}) {
  const url = 'https://snera.in' + page.path;
  const schemas = [
    ...(page===stl ? [...printVideoSchemas(), {
      '@context':'https://schema.org','@type':'ItemList',name:'STL design examples',
      itemListElement:stl.projects.map((project,i)=>({
        '@type':'ListItem',position:i+1,name:project.name,url:'https://snera.in'+project.path
      }))
    }] : []),
    {'@context':'https://schema.org','@type':'Service',name:page.h1,url,description:page.description,
      '@id':url+'#service',serviceType:'Custom STL file design for 3D printing',areaServed:'India',provider:{'@type':'Organization',name:'SNERA','@id':'https://snera.in/#organization'}},
    {'@context':'https://schema.org','@type':'FAQPage',mainEntity:page.questions.map(([name,text])=>({
      '@type':'Question',name,url:url+'#'+page.answerIds[name],acceptedAnswer:{'@type':'Answer',text}
    }))},
    {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
      ['Home','/'], ...(page===stl ? [] : [[stl.h1,stl.path]]), [page.h1,page.path]
    ].map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:'https://snera.in'+path}))}
  ];
  return <SEOHead title={page.title} description={page.description} url={url} canonical={url}
    image={page===stl ? 'https://snera.in'+stl.projects[0].src : undefined}
    imageAlt={page===stl ? stl.projects[0].alt : undefined} schemas={schemas}/>;
}

function DesignExamples(){
  const [index,setIndex] = useState(0);
  const project = stl.projects[index];
  return <figure className="stl-showcase" aria-label="STL design examples">
    <div className="stl-views" role="group" aria-label="Choose a 3D design">
      {stl.projects.map((item,i)=><button type="button" key={item.path}
        aria-pressed={i===index} onClick={()=>setIndex(i)}>{item.name}</button>)}
    </div>
    <a href={project.path} className="stl-model" aria-label={'View the '+project.name.toLowerCase()+' STL design'}>
      <img src={project.src} width="400" height="400" alt={project.alt} decoding="async"/>
    </a>
    <figcaption aria-live="polite">
      <a href={project.path}>{project.idea} <span aria-hidden="true">↗</span></a>
    </figcaption>
  </figure>;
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
    const id = hash.slice(1);
    if (Object.values(page.answerIds).includes(id)) {
      const answer = document.getElementById(id);
      if (answer) {
        answer.open = true;
        answer.scrollIntoView?.();
      }
    } else if (['#design-request','#catalogue','#pocket-5','#gravity','#scale','#sample','#chalisa','#hanuman-photo-cube','#print-videos','#quote'].includes(hash)) {
      document.getElementById(id)?.scrollIntoView?.();
    }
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
  const guides = <nav className="stl-links" aria-label="STL design guides">
    {pages.filter(g=>g!==page).map(g=><Link key={g.path} to={g.path} state={reference ? {product:slug} : undefined}>{g.label||'All STL requests'}</Link>)}
  </nav>;
  return <div className="ap-wrap stl">
    <PageHead page={page}/>
    {page===stl && <section id="design-request" className="stl-studio" aria-label="Custom design service">
      <div className="stl-intro">
        <strong className="stl-kicker">{page.tagline}</strong>
        <h1>{page.h1}</h1>
        <p>{page.intro}</p>
        <div className="stl-actions">
          <a className="stl-wa" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer"
             onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>
            <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M3.5 16.5A9.5 9.5 0 1 1 7.5 20.5L2 22z"/>
              <path fill="currentColor" stroke="none" d="M8 6.8c.45-.25 1-.18 1.2.28l1.03 2.15c.28.64-.7 1.1-1 1.75.73 1.58 2.03 2.73 3.66 3.4l1.03-1.18c.22-.23.49-.24.78-.1l2.12 1c.53.27.4 1.04.17 1.62-.41 1.04-1.74 1.8-3.08 1.5-3.55-.78-6.79-4.1-7.36-7.24-.24-1.37.48-2.63 1.45-3.18Z"/>
            </svg>
            Get an STL quote on WhatsApp
          </a>
          <a className="stl-link" href="#catalogue">Browse STL files ↓</a>
        </div>
        <small>{WA_LABEL} · Free quote · No payment or account is needed to enquire.</small>
        {guides}
      </div>
      <DesignExamples/>
    </section>}
    {page===stl && <section id="catalogue" className="stl-directory" aria-label="STL catalogue">
      <h2>STL files and 3D printing ideas</h2>
      <nav className="stl-links stl-jumps" aria-label="STL downloads">
          <Link to="/stl-files/daily-use">45 daily use designs · See how they work</Link>
          <Link to={gravity.path}>Gravity phone holder V2 STL · ₹{gravity.price}</Link>
          <a href="#chalisa">Hanuman Chalisa STL · ₹250</a>
          <a href="#hanuman-photo-cube">Hanuman Chalisa cube STL · Enquire</a>
          <a href="#sample">Free fit-test STL</a>
          <a href="/stl-files/pocket-5-cable-winder">Pocket 5 cable winder STL · ₹300</a>
          <a href="#quote">Custom design</a>
          <a href="#print-videos">Watch demos</a>
        </nav>
    </section>}
    <div className={page===stl ? 'stl-grid stl-catalogue' : 'stl-grid'}>
      {page!==stl && <section className="stl-intro">
        <strong className="stl-kicker">SNERA / 3D DESIGN</strong>
        <h1>{page.h1}</h1>
        <p>{page.intro}</p>
        <a className="stl-wa" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer"
          onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Get an STL quote on WhatsApp ↗</a>
        <small>{WA_LABEL} · No payment or account is needed to enquire. Attach your photos in WhatsApp and press Send.</small>
        {page.path==='/stl-files/keychains' && <p>
          Printing a sliding mini book? <Link className="stl-link" to="/stl-files/hanuman-chalisa-mini-book">See the Hanuman Chalisa STL and 3MF kit · ₹250</Link>
        </p>}
        {guides}
      </section>}
      {page===stl && <article className="stl-brief stl-everyday" aria-labelledby="day-designs">
        <img src="/daily-use/03-life.webp" width="400" height="400" alt="AI concept preview of a milk packet holder with a side handle"/>
        <div>
          <strong className="stl-kicker">45 AI concept previews</strong>
          <h2 id="day-designs">Everyday 3D printing ideas</h2>
          <p>Browse kitchen organisers, cable winders, desk tools and more. Watch an animated demo or explore the 360° view. Ask for an STL file or a printed product on WhatsApp.</p>
          <ul>
            {everydayExamples.map(row=><li key={row.id}><Link className="stl-link" to={row.path}>{row.phrase}</Link></li>)}
          </ul>
          <Link className="stl-link" to="/stl-files/daily-use">Browse all 45 designs →</Link>
        </div>
      </article>}
      {page===stl && <article id="gravity" className="stl-brief gravity-card" aria-labelledby="gravity-name">
        <img src={gravity.gallery[0].src} width="400" height="400" alt={gravity.gallery[0].alt}/>
        <div>
          <strong className="stl-kicker">DIGITAL ZIP · 0.4 MM</strong>
          <h2 id="gravity-name">{gravity.h1} · ₹{gravity.price}</h2>
          <p>Print a desk or wall stand with self-centring arms. Personal licence. Hardware required. Physical testing pending.</p>
          <Link to={gravity.path}>View files and motion preview →</Link>
        </div>
      </article>}
      {(page===stl || page.path==='/stl-files/keychains') && (
          <article id="hanuman-photo-cube" className="stl-brief" aria-labelledby="hanuman-cube-title"
            style={{scrollMarginTop:160,background:'#fff8ee',border:'1px solid #e6d5bd'}}>
            <strong className="stl-kicker">KEYCHAIN STL · PROTOTYPE</strong>
            <h2 id="hanuman-cube-title">Hanuman Chalisa folding photo cube keychain STL</h2>
            <svg viewBox="0 0 340 144" role="img" aria-label="Five picture panels open to the left of the folding Hanuman Chalisa pages"
              style={{display:'block',width:'100%',maxWidth:340,margin:'0 auto'}}>
              <path stroke="#af762c" strokeWidth="7" d="M30 72H190 M118 28V116"/>
              {[[10,52],[54,52],[98,52],[98,8],[98,96]].map(([x,y])=>(
                <g key={x+'-'+y} transform={'translate('+x+' '+y+')'}>
                  <rect width="40" height="40" rx="3" fill="#bc2727"/>
                  <rect x="5" y="5" width="30" height="30" rx="1" fill="#ffd795"/>
                </g>
              ))}
              <rect x="142" y="52" width="40" height="40" rx="3" fill="#bc2727"/>
              {Array.from({length:11},(_,i)=>(
                <g key={i} transform={'translate('+(182+i*13)+' '+(i%2 ? 51 : 56)+') skewY('+(i%2 ? 21 : -21)+')'}>
                  <rect width="13" height="32" fill={i%2 ? '#ede1cc' : '#fffdf8'} stroke="#ad926a"/>
                  <path d="M3 8H10 M3 12H10 M3 16H10 M3 20H10 M3 24H10" stroke="#916947"/>
                </g>
              ))}
            </svg>
            <p>Lift the hinged lid, lower the sides and unfold the 11 connected pages to the right. Five picture panels frame the Hanuman Chalisa. The lid stays attached.</p>
            <p>The prototype includes seven STL designs, hinge test pieces and printable inserts. Pins and a keyring are needed. The side clips and full assembly still need a physical print test.</p>
            <a className="stl-link" href={whatsAppLink('Hi SNERA! Is the Hanuman Chalisa folding photo cube keychain STL available for my printer? Please share the price and licence.')}
              target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Ask about the photo cube STL on WhatsApp ↗</a>
          </article>
        )}
      {page===stl && <article id="chalisa" className="stl-brief stl-offer" aria-labelledby="chalisa-name">
        <div className="stl-offer-head">
          <img src="/demos/chalisa-model-v1.jpg" width="94" height="110" alt="Digital preview of the hinged mini book"/>
          <div>
            <strong className="stl-kicker">DIGITAL ZIP ONLY</strong>
            <h2 id="chalisa-name">Hanuman Chalisa mini book STL · ₹250</h2>
            <Link className="stl-link" to="/product/3d-printed-hanuman-chalisa-mini-book-keychain">Shop the printed keychain</Link>
          </div>
        </div>
        <p>Print a hinged book with five sliding plates. The ZIP includes both 0.4 mm and 0.2 mm nozzle editions and six printable Hindi inserts.</p>
        <p><strong>Test the included rail first.</strong> Check the fit on your printer before printing the whole book.</p>
        <Link className="stl-link stl-kit-info" to="/stl-files/hanuman-chalisa-mini-book">File list, print settings and licence</Link>
        <StlKit/>
        <div className="stl-offer-help">
          <a className="stl-link" href="#print-videos">Watch the customer’s print</a>
          <a className="stl-link" href={whatsAppLink("Hi SNERA! I am interested in the Hanuman Chalisa mini book digital STL file. Please confirm the available nozzle versions, price and licence.")}
            target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event("snera:whatsapp"))}>Enquire about the Hanuman Chalisa STL ↗</a>
        </div>
      </article>}
      <section id="quote" className="stl-brief stl-quote-form">
        <h2>What would you like to make?</h2>
        {page===stl ? <ol className="stl-process">{stl.steps.map(([title,tip])=>
          <li key={title}><strong>{title}</strong> {tip}</li>)}</ol>
          : <p>Request a free custom quote. We’ll confirm the price, file format and estimated delivery before you decide.</p>}
        <label htmlFor="stl-design">Describe your idea or paste a product link</label>
        <textarea id="stl-design" maxLength={800} rows={3} readOnly={busy} value={details}
          onChange={e=>{setDetails(e.target.value);setStatus('');}}
          placeholder={page===stl ? "A name keychain, 60 mm wide, with a 5 mm hole for the ring…" : page.examples[0][2]}/>
        {status==='tooLong' && <small role="alert">Shorten your brief to fit this example within 800 characters. Your original text is still here.</small>}
        {(page===stl || details.trim()) && <a className="stl-wa stl-quote" href={whatsAppLink(message)} target="_blank" rel="noopener noreferrer"
          onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>{details.trim() ? 'Open this brief in WhatsApp ↗' : 'Start a WhatsApp chat ↗'}</a>}
        <small>Attach photos in WhatsApp before you press Send.</small>
        <details open={page!==stl}><summary style={{cursor:'pointer',paddingBlock:12}}>Prefer an email reply? Request a quote by email</summary>
        <p>These contact details are only for the optional email enquiry, not for WhatsApp.</p>
        <form onSubmit={submit} onChange={()=>{if(!busy)setStatus('');}}>
        <label>Your name<input required name="name" autoComplete="name" minLength={2} maxLength={80} readOnly={busy}/></label>
        <label>Reply email<input required type="email" name="email" autoComplete="email" maxLength={254} readOnly={busy}/></label>
        <input hidden name="website" autoComplete="off" tabIndex={-1}/>
        <button disabled={busy} type="submit">{busy?'Sending…':'Send STL enquiry'}</button>
        <div role="status">{status==='sent'?'Enquiry received. We’ll reply by email.':status==='invalid'?'Please enter your name and design details.':status==='error'?'We couldn’t confirm delivery. Your details are still here. Check your email address or try WhatsApp.':''}</div>
        </form></details>
      </section>
      {page===stl && <article id="sample" className="stl-brief stl-sample">
        <h2>Free 5 mm fit-test ring</h2>
        <p>Print a 20 mm ring with a 5 mm nominal opening and a thickness of 3 mm. Check the hole against your own hardware before ordering a custom file.</p>
        <a className="stl-wa" href="/downloads/snera-5mm-fit-test.stl" download onClick={()=>trackGrowth('stl_download')}>Download free STL ↗</a>
        <small>₹0 · No sign-in · Free to print and modify. Digitally checked only. Use this ring for fit checks only. <a className="stl-link" href="/downloads/snera-5mm-fit-test-license.txt">Free sample licence</a></small>
      </article>}
      {page===stl && <PrintDemos/>}
    </div>
    {page===stl && <article id="pocket-5" className="stl-brief" style={{marginBlock:24,display:'flex',alignItems:'center',flexWrap:'wrap',gap:22}}>
      <a href="/stl-files/pocket-5-cable-winder" style={{maxWidth:'100%'}}><img src="/demos/pocket5-snap/closed.webp" width="220" height="220" loading="lazy" decoding="async" style={{borderRadius:16,display:'block',maxWidth:'100%',height:'auto'}} alt="Pocket 5 with sliding lid, printed locking key and two external USB-C plugs"/></a>
      <div style={{flex:'1 1 280px'}}>
        <strong className="stl-kicker">DIGITAL ZIP · PERSONAL USE · ₹300</strong>
        <h2>Pocket 5 snap-fit cable winder &amp; SIM organiser STL</h2>
        <p>Wind a flexible 1 m USB-C cable with both plugs outside. Six PETG parts snap together without screws. Includes two fit-test files for a 0.4 mm nozzle.</p>
        <p>CAD prototype awaiting a physical test. Digital download after payment verification. No physical delivery.</p>
        <a className="stl-wa" href="/stl-files/pocket-5-cable-winder">See assembly &amp; buy the STL · ₹300 ↗</a>
      </div>
    </article>}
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
      {page.questions.map(([q,a])=>{
        const id = page.answerIds[q], hi = /[\u0900-\u097f]/.test(q);
        return <details key={id} id={id} lang={hi?'hi':undefined} style={{scrollMarginTop:170}}>
          <summary>{q}</summary><p>{a}</p>
          <a className="stl-link" href={'#'+id}>{hi?'इस जवाब का लिंक':'Link to this answer'}</a>
        </details>;
      })}
      <p>Looking for a finished product? <Link to="/collection/gifts">Shop gifts and keychains</Link>.</p>
    </section>
  </div>;
}
