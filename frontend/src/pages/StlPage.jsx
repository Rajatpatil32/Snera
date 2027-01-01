import cubeKit from '../data/cubeKit.json';
import ChalisaCubeV3 from '../components/ChalisaCubeV3';
import { trackGrowth } from '../utils/growth';
import React, {useState, useRef} from 'react';
import {Link, useLocation} from 'react-router-dom';
import API from '../utils/api';
import {whatsAppLink, WA_LABEL} from '../utils/whatsapp';
import PrintDemos, {PrinterDemo,printVideoSchemas} from '../components/PrintDemos';
import StlKit from '../components/StlKit';
import SEOHead from '../components/SEOHead';
import {examples as everydayExamples, items as dailyItems, categories as dailyCategories, findDesigns, draft as dailyDraft, imageAlt as dailyAlt} from '../data/dailyUse';
import stl from '../data/stl.json';
import gravity from '../data/gravityKit.json';
import './StlPage.css';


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

const models = [
  {...stl.projects[0], id:'gravity', title:'Gravity phone stand', price:gravity.price, format:'STL · V2'},
  {...stl.projects[1], id:'pocket-5', title:'Pocket 5 cable winder', price:300, format:'STL'},
  {...stl.projects[2], id:'chalisa', title:'Chalisa mini book', price:250, format:'STL + 3MF'},
  {...cubeKit.gallery[0], id:'hanuman-photo-cube', title:'Folding photo cube', name:'Photo cube',
    price:cubeKit.price, format:'STL + 3MF · V3', path:cubeKit.path}
];

function selectedModel(hash) {
  return models.find(m=>hash==='#'+m.id)?.id || '';
}

function initialModel(hash) {
  if (hash) return selectedModel(hash);
  // A returning buyer should see the original kit recovery controls immediately.
  try { return window.sessionStorage.getItem('snera_chalisa_stl_v1') ? 'chalisa' : ''; }
  catch { return ''; }
}

function CubePreview({guide=false}) {
  return <article id="hanuman-photo-cube" className="stl-brief stl-cube" aria-labelledby="hanuman-cube-title">
    <ChalisaCubeV3/>
    <div>
      <strong className="stl-kicker">V3 · KEYCHAIN STL &amp; 3MF</strong>
      <h2 id="hanuman-cube-title">Hanuman Chalisa folding photo cube keychain</h2>
      <p>Remove the keyring, lift the attached lid and unfold five photo panels. Choose a folded paper insert for the simpler build or print the 11 hinged pages.</p>
      <p>The V3 ZIP includes 16 STL files, four 3MF plates, printable inserts and an assembly guide. Start with the fit test for a 0.4 mm nozzle. Pins and a metal ring are needed. Physical print testing is pending.</p>
      <div className="stl-actions">
        <Link className="stl-wa" to={cubeKit.path}>Get V3 STL &amp; 3MF · ₹{cubeKit.price}</Link>
        <Link className="stl-link" to={cubeKit.physicalPath}>Pre-order the printed cube · ₹{cubeKit.physicalPrice}</Link>
      </div>
    </div>
    {guide && <PrinterDemo/>}
  </article>;
}

const kitCategories = {gravity:'Tech','pocket-5':'Tech',chalisa:'Keychains','hanuman-photo-cube':'Keychains'};
const kitSearch = {gravity:'gravity self centring phone mobile holder stand desk wall', 'pocket-5':'pocket 5 cable winder usb c sim card organiser organizer',chalisa:'hanuman chalisa mini book sliding plates devotional keychain', 'hanuman-photo-cube':'hanuman chalisa folding photo cube keychain hinged pages devotional'};
function Catalogue({active,onSelect}) {
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('All');
  const [limit,setLimit]=useState(8);
  const [demo,setDemo]=useState(null);
  const filters=[...dailyCategories,'Keychains','Ready downloads'];
  const words=query.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').split(/\s+/).filter(w=>w&&!['stl','3mf','3d','file','files','print','printing','printable','custom','buy','download','for','a','in','india','price','online'].includes(w));
  const visibleKits=models.filter(m=>(category==='All'||category==='Ready downloads'||kitCategories[m.id]===category)&&words.every(w=>kitSearch[m.id].includes(w)));
  const daily=category==='Ready downloads'||category==='Keychains'?[]:findDesigns(query,category);
  const update=(value,kind)=>{
    if(kind==='search')setQuery(value);else setCategory(value);
    setLimit(8);setDemo(null);
    if(active)onSelect('');
  };
  const selected = models.find(m=>m.id===active);
  const close = () => {
    onSelect('');
    document.getElementById('preview-'+active)?.focus();
  };
  return <section id="catalogue" className="studio-collection" aria-labelledby="studio-files">
    <div className="studio-heading">
      <h2 id="studio-files">STL files &amp; everyday designs</h2>
      <a href="#sample" className="studio-text">Free fit-test STL <span aria-hidden="true">↓</span></a>
    </div>
    <p className="studio-catalogue-intro">Explore four digital kits and {dailyItems.length} custom everyday concepts in one collection. Choose a ready download or ask us to create a file for your measurements.</p>
    <div className="studio-filters">
      <label htmlFor="studio-search">Find your next 3D print</label>
      <input id="studio-search" type="search" value={query} maxLength={70} onChange={e=>update(e.target.value,'search')} placeholder="Search phone stands, soap holders, cable clips…"/>
      <div role="group" aria-label="Filter STL catalogue" className="studio-filter-chips">
        {filters.map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>update(c,'category')}>{c==='Tech'?'Tech & mobile':c}</button>)}
      </div>
      <p className="studio-result-count" role="status">{visibleKits.length+daily.length} designs found</p>
    </div>
    <div className="studio-shelf" role="group" aria-label="Choose a 3D design">
      {visibleKits.map(m=><div className="studio-item" key={m.id}>
        <button id={'preview-'+m.id} className="studio-product" type="button"
          aria-label={m.name} aria-describedby={'price-'+m.id} aria-controls="studio-preview"
          aria-pressed={active===m.id} onClick={()=>onSelect(active===m.id?'':m.id)}>
        <span className={'studio-photo studio-photo-'+m.id}>
          <img src={m.src} alt={m.alt} width="400" height="400" decoding="async"/>
          <span aria-hidden="true">{active===m.id?'−':'+'}</span>
        </span>
        </button>
        <a className="studio-title" href={m.path}>{m.title}</a>
        <span className="studio-meta" id={'price-'+m.id}><b>₹{m.price}</b> {m.format}</span>
        <small className="studio-badge">Digital kit · View file details</small>
      </div>)}
      {daily.slice(0,limit).map(row=><article className="studio-item studio-concept" key={row.path}>
        <div className="studio-photo">
          <a href={row.path}><img src={demo===row.id?row.demo:row.images[0]} alt={demo===row.id?row.name+' concept demo: '+row.action:dailyAlt(row)} width="400" height="400" loading="lazy" decoding="async"/></a>
          <button className="studio-play" type="button" aria-label={(demo===row.id?'Stop demo: ':'How it works: ')+row.name} aria-pressed={demo===row.id} onClick={()=>setDemo(demo===row.id?null:row.id)}>{demo===row.id?'■':'▶'} <span>{demo===row.id?'Stop':'Demo'}</span></button>
        </div>
        <a className="studio-concept-title" href={row.path}>{row.name} STL</a>
        <span className="studio-meta">{row.category} · Custom quote</span>
        <small className="studio-badge">AI concept · File on request</small>
        <a className="studio-concept-quote" href={whatsAppLink(dailyDraft(row,false))} target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Request STL on WhatsApp ↗</a>
      </article>)}
    </div>
    {!visibleKits.length&&!daily.length&&<p>No matching designs. <a className="studio-text" href="#quote">Tell us your idea for a custom STL.</a></p>}
    {daily.length>limit&&<div className="studio-load"><button type="button" onClick={()=>setLimit(n=>n+12)}>Show more designs ({daily.length-limit} remaining)</button></div>}
    <div id="studio-preview" hidden={!selected} tabIndex={-1} role="region" aria-label="Model details">
      <button type="button" className="studio-close" aria-label="Close model details" onClick={close}>×</button>
      {selected?.idea && <a href={selected.path} className="studio-idea">{selected.idea}</a>}
      {active==='gravity' && <article id="gravity" className="stl-brief studio-pair" aria-labelledby="gravity-name">
        <img src={gravity.gallery[0].src} width="400" height="400" alt="Gravity V2 model"/>
        <div>
          <strong className="stl-kicker">DIGITAL ZIP · 0.4 MM</strong>
          <h2 id="gravity-name">{gravity.h1} · ₹{gravity.price}</h2>
          <p>Print a desk or wall stand with self-centring arms. Personal licence. Hardware required. Physical testing pending.</p>
          <Link className="stl-wa" to={gravity.path}>View files and motion preview →</Link>
        </div>
      </article>}
      {active==='pocket-5' && <article id="pocket-5" className="stl-brief studio-pair">
        <img src={stl.projects[1].src} width="400" height="400" alt="Pocket 5 with sliding lid, locking key and two external USB-C plugs"/>
        <div>
          <strong className="stl-kicker">DIGITAL ZIP · PERSONAL USE</strong>
          <h2>Pocket 5 snap-fit cable winder &amp; SIM organiser STL</h2>
          <p>Wind a flexible 1 m USB-C cable with both plugs outside. Six PETG parts snap together without screws. Includes two fit-test files for a 0.4 mm nozzle.</p>
          <p>CAD prototype awaiting a physical test. Digital download after payment verification. No physical delivery.</p>
          <a className="stl-wa" href={stl.projects[1].path}>See assembly &amp; buy the STL · ₹300 ↗</a>
        </div>
      </article>}
      {active==='hanuman-photo-cube' && <CubePreview/>}
      {/* Keep checkout mounted when another preview is chosen. */}
      <article id="chalisa" hidden={active!=='chalisa'} className="stl-brief stl-offer" aria-labelledby="chalisa-name">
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
          <a className="stl-link" href="#print-videos" onClick={()=>{
            const videos = document.getElementById('print-videos')?.closest('details');
            if (videos) videos.open = true;
          }}>Watch the customer’s print</a>
          <a className="stl-link" href={whatsAppLink("Hi SNERA! I am interested in the Hanuman Chalisa mini book digital STL file. Please confirm the available nozzle versions, price and licence.")}
            target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event("snera:whatsapp"))}>Enquire about the Hanuman Chalisa STL ↗</a>
        </div>
      </article>
    </div>
  </section>;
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
  const home = page===stl;
  const [active,setActive] = useState(()=>home ? initialModel(hash) : '');
  const [showAll,setShowAll] = useState(false);
  const selectModel = React.useCallback(id => {
    setActive(id);
    if (id) window.requestAnimationFrame(()=>{
      const preview=document.getElementById('studio-preview');
      preview?.focus({preventScroll:true});
      preview?.scrollIntoView?.({block:'start'});
    });
  },[]);
  React.useEffect(()=>{
    const visit = fragment => {
      const id = fragment.slice(1);
      const model = selectedModel(fragment);
      if (home && model) { selectModel(model); return; }
      if (!id) return;
      const answer = Object.values(page.answerIds).includes(id);
      if (answer) setShowAll(true);
      if (!answer && !['design-request','catalogue','scale','sample','print-videos','quote','hanuman-photo-cube'].includes(id)) return;
      window.requestAnimationFrame(()=>{
        const target = document.getElementById(id);
        if (!target) return;
        const disclosure = target.closest('details');
        if (disclosure) disclosure.open = true;
        target.scrollIntoView?.();
      });
    };
    visit(hash);
    const follow = () => visit(window.location.hash);
    window.addEventListener('hashchange',follow);
    return ()=>window.removeEventListener('hashchange',follow);
  },[hash,home,page,selectModel]);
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
  return <div className={home ? 'stl stl-home' : 'ap-wrap stl'}>
    <PageHead page={page}/>
    {home && <section id="design-request" className="studio-banner" aria-label="Custom design service">
      <div className="ap-wrap">
        <img className="studio-art" src="/demos/stl-design-studio.webp" alt="Concept illustration of a spiral vase, half wireframe and half solid model" width="1536" height="1024" fetchpriority="high"/>
        <div className="stl-intro">
          <strong className="studio-eyebrow">{stl.tagline}</strong>
          <h1>Custom <span>STL files</span> <em>for 3D <span>printing</span></em></h1>
          <p>Share your idea, sketch or photo on WhatsApp for a free design quote and delivery estimate.</p>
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
        </div>
      </div>
    </section>}
    <div className={home ? 'ap-wrap studio-body' : ''}>
      {home && <Catalogue active={active} onSelect={selectModel}/>}
      <div className={home ? 'studio-request' : 'stl-grid'} id="quote">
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
      {page.path==='/stl-files/keychains' && <CubePreview guide/>}
      {home && <div className="studio-process">
        <strong className="studio-eyebrow">Custom design</strong>
        <h2>What would you like to make?</h2>
        <ol>{stl.steps.map(([title,tip])=><li key={title}><strong>{title}</strong><p>{tip}</p></li>)}</ol>
        {guides}
      </div>}
      <section className="stl-brief stl-quote-form" aria-label="Request a custom design">
        {!home && <><h2>What would you like to make?</h2><p>Request a free custom quote. We’ll confirm the price, file format and estimated delivery before you decide.</p></>}
        {home && <>
          <h3>Start with an example</h3>
          <div className="studio-chips">
            {stl.examples.map(([name,tip,draft],i)=><button type="button" key={name} disabled={busy} onClick={()=>addToBrief(draft)}
              aria-label={'Use this example: '+name} title={tip}>{['Keychain','Spare part','Car stand','Photo to STL'][i]}</button>)}
          </div>
        </>}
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
      </div>
      {home ? <div className="studio-support">
        <div>
          <h2>Printing resources</h2>
          <article id="sample">
            <h3>Free 5 mm fit-test ring</h3>
            <p>Try a 20 mm ring with a 5 mm opening and 3 mm thickness. Check the fit against your hardware before ordering a file.</p>
            <a className="studio-text" href="/downloads/snera-5mm-fit-test.stl" download onClick={()=>trackGrowth('stl_download')}>Download free STL ↓</a>
            <small>₹0 · No sign-in · Free to print and modify. Digitally checked only. For fit checks only. <a className="stl-link" href="/downloads/snera-5mm-fit-test-license.txt">Free sample licence</a></small>
          </article>
          <details><summary>Scale calculator</summary><ScaleCalculator disabled={busy || details.length>680} onUse={addToBrief}/></details>
          <details><summary>Watch 3D printing demos</summary><PrintDemos/></details>
          <details><summary>Explore everyday designs</summary>
            <ul className="studio-related">
              {everydayExamples.map(row=><li key={row.id}><Link className="stl-link" to={row.path}>{row.phrase}</Link></li>)}
            </ul>
          </details>
          <p className="studio-business"><a className="studio-text" href={whatsAppLink("Hi SNERA! I run a 3D printing or design business. Please discuss STL modelling, commercial print permissions and repeat orders.")} target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Discuss business orders on WhatsApp ↗</a></p>
          <small>No payment or account is needed to enquire.</small>
        </div>
        <Questions page={page} expanded={showAll} onExpand={()=>setShowAll(true)}/>
      </div> : <>
        <p><Link className="stl-link" to="/stl-files#scale">Calculate the scale for a 3D print</Link></p>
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
        <Questions page={page} expanded/>
      </>}
    </div>
  </div>;
}

function Questions({page,expanded,onExpand}) {
  const main = page===stl;
  const priority = ['answer-photo-or-sketch','answer-quote-and-turnaround','answer-digital-delivery','answer-part-fit','answer-photo-to-stl-hindi'];
  const featured = priority.map(id=>page.questions.findIndex(([q])=>page.answerIds[q]===id)).filter(i=>i>=0);
  const order = main ? [...featured,...page.questions.map((_,i)=>i).filter(i=>!featured.includes(i))] : page.questions.map((_,i)=>i);
  return <section className="stl-faq"><h2>{main?'Common questions':'Before you request a file'}</h2>
      {order.map((i,index)=>{
        const [q,a] = page.questions[i];
        const id = page.answerIds[q], hi = /[\u0900-\u097f]/.test(q);
        return <details hidden={!expanded && index>=featured.length} key={id} id={id} lang={hi?'hi':undefined} style={{scrollMarginTop:170}}>
          <summary>{q}</summary><p>{a}</p>
          <a className="stl-link" href={'#'+id}>{hi?'इस जवाब का लिंक':'Link to this answer'}</a>
        </details>;
      })}
      {!expanded && <button className="studio-more" type="button" onClick={onExpand}>Show all {order.length} questions ↓</button>}
      {!main && <p>Looking for a finished product? <Link to="/collection/gifts">Shop gifts and keychains</Link>.</p>}
    </section>;
}
