import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {trackGrowth} from '../utils/growth';
import SEOHead from '../components/SEOHead';
import { whatsAppLink } from '../utils/whatsapp';
import { hub, categories, items, views, draft, related, details, questions, findDesigns, hubHeading, imageAlt } from '../data/dailyUse';
import './DailyUsePage.css';

const gallery = [...views,{id:'video',label:'360° video'}];

function Card({row,priority}) {
  return <Link className="day-card" to={row.path}>
    <div><img src={row.images[0]} loading={priority?'eager':'lazy'} decoding="async" width="800" height="800" alt={imageAlt(row)}/>
      <span>▶ Demo + 360°</span></div>
    <small>{row.category} · AI concept preview</small>
    <h3>{row.name}</h3>
    <span className="day-preview">{row.action}.</span>
    <strong>See design &amp; enquire <span aria-hidden="true">→</span></strong>
  </Link>;
}

function Answers({item}) {
  return <div className="day-answers">
    {questions(item).map(([q,a])=><section key={q}><h2>{q}</h2><p>{a}</p></section>)}
  </div>;
}

function Gallery({india,initial}) {
  const [search,change] = useState(initial);
  const [group,choose] = useState('All');
  const visible=findDesigns(search,group);
  const clear=()=>{change('');choose('All');};
  return <div className="day-hub">
    <small>SNERA · Design studio</small>
    <h1>{hubHeading}</h1>
    <p>Explore kitchen organisers, phone stands, desk tools and travel accessories. Tap “How it works” for a short demo, or view the model in 360°.</p>
    <p>Request a quote for {india?'a custom STL file or a printed item in India':'a custom STL file'} on WhatsApp. These concepts still need to be made and tested.</p>
    <div className="day-filter">
      <input type="search" value={search} onChange={e=>change(e.target.value.slice(0,70))} maxLength="70"
        aria-label="Search daily use designs" placeholder="Find a cable winder, soap dish…"/>
      <div role="group" aria-label="Filter by use">
        {categories.map(c=><button key={c} aria-pressed={group===c} onClick={()=>choose(c)}>{c}</button>)}
      </div>
    </div>
    <div className="day-found"><h2 aria-live="polite">{visible.length} {visible.length===1?'design':'designs'}</h2>
      {(search||group!=='All')&&<button onClick={clear}>Clear filters</button>}</div>
    {visible.length?<div className="day-grid">{visible.map((row,i)=><Card key={row.path} row={row} priority={i<4}/>)}</div>:
      <p>Try another name or <a href={india?'/stl-files#quote':'/digital/custom-stl'}>request a custom design</a>.</p>}
    <Answers/>
  </div>;
}

function Views({item}) {
  const [view,select]=useState(0);
  const player=useRef(null);
  const [failed,setFailed]=useState(false);
  const demo=view==='demo';
  const playingVideo=gallery[view]?.id==='video';
  const imageIndex=playingVideo||demo?0:view;
  const set=i=>{
    setFailed(false);
    select(i);
    if (gallery[i]?.id==='video') player.current.play()?.catch(()=>{});
    else player.current.pause();
  };
  return <section className="day-views" aria-label="3D concept gallery">
    <div className="day-media">
      {demo&&<img className="day-demo" src={item.demo} width="420" height="420" alt={item.name+' concept demo. '+item.action+'.'}
        onError={()=>{select(0);setFailed(true);}}/>}
      <img hidden={playingVideo||demo} className="day-main-image" src={item.images[imageIndex]} alt={imageAlt(item,imageIndex)} fetchPriority="high" width="800" height="800"/>
      <video ref={player} hidden={!playingVideo} width="480" height="480" poster={item.poster} src={item.video}
        controls muted loop playsInline preload="none" aria-label={item.name+' silent 360 degree concept video'}/>
    </div>
    <div className="day-demo-controls">
      <button type="button" data-view="demo" aria-pressed={demo} onClick={()=>set(demo?0:'demo')}>
        <span aria-hidden="true">{demo?'■':'▶'}</span> {demo?'Stop demo':'How it works'}
      </button>
      {demo?<a href={item.demo} download={item.path.split('/').pop()+'.gif'}>Save GIF</a>:<span>6 sec · GIF</span>}
    </div>
    <p className="day-action" aria-live="polite">{failed?'The demo could not load. Try again.':item.action+'.'}</p>
    <div className="day-rail" role="group" aria-label="Select a view">
      {gallery.map(({id,label},i)=><button key={id} type="button" data-view={id} onClick={()=>set(i)} aria-pressed={i===view}>
        {id==='video'?<span aria-hidden="true">▶</span>:<img src={item.images[i]} width="50" height="50" alt=""/>}
        {label}</button>)}
    </div>
    <p className="day-caption">The first image is an AI visualisation. The demo simulates the design. We haven’t printed or tested it yet.</p>
  </section>;
}

function Detail({item,india}) {
  return <article className="day-detail">
    <div className="day-two">
      <div className="day-name">
        <small>{item.category} · AI concept preview</small>
        <h1>{item.name}</h1>
      </div>
      <Views item={item}/>
      <div className="day-info">

        <p>{item.use}</p>
        <div className="day-note"><b>Available by enquiry</b>
          <p>This is a design concept. The STL file still needs to be created.</p>
        </div>
        <div className="day-enquire">
          {(india?['stl','print']:['stl']).map(kind=><a key={kind} data-request={kind} href={whatsAppLink(draft(item,kind==='print'))}
            onClick={()=>trackGrowth('whatsapp')} target="_blank" rel="noopener noreferrer">
            {kind==='stl'?'Ask for the STL file':'Ask for the printed product'} <span>WhatsApp ↗</span></a>)}
        </div>
        <p className="day-sub">We’ll confirm feasibility, price and timing before payment. {india?'Printed items are for delivery in India.':'Digital files only in your region.'}</p>
        {india&&item.id===9&&<p className="day-sub">Looking for a file to print now? <a href="/stl-files/pocket-5-cable-winder">Pocket 5 is a separate USB-C cable winder kit with SIM storage.</a></p>}
        {india&&item.id===11&&<p className="day-sub">Prefer a self-centring grip? <Link to="/stl-files/gravity-phone-holder-v2">See the separate Gravity V2 phone holder STL kit.</Link></p>}
        <Answers item={item}/>
        <p className="day-sub">For a file quote, include your printer and nozzle size. Ask about the licence if you plan to sell prints.</p>
      </div>
    </div>
    <h2>Related 3D printing ideas</h2>
    <div className="day-grid day-next">{related(item).map(row=><Card key={row.path} row={row}/>)}</div>
    <Link className="day-back" to={hub}>Browse all 45 designs →</Link>
  </article>;
}

export default function DailyUsePage(){
  const {pathname,state}=useLocation();
  const item=items.find(row=>row.path===pathname.toLowerCase().replace(/\/$/,'')), meta=details(item);
  const india=window.SneraMarket?.isIndia?.()===true;
  useEffect(()=>{window.scrollTo(0,0);},[pathname]);
  return <div className="ap-wrap day-page">
    <SEOHead title={meta.title} description={meta.description} image={meta.image} imageAlt={meta.imageAlt} url={meta.url} canonical={meta.url} schemas={meta.schemas}/>
    <nav aria-label="Breadcrumb"><a href={india?'/stl-files':'/digital/custom-stl'}>STL files</a> / {item?<Link to={hub}>Daily use designs</Link>:'Daily use designs'}</nav>
    {item?<Detail key={item.id} item={item} india={india}/>:<Gallery india={india} initial={typeof state?.daily==='string'?state.daily.slice(0,70):''}/>}
  </div>;
}
