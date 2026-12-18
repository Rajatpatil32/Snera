import React, {useState} from 'react';
import {useCart} from '../context/CartContext';
import {Link,useNavigate} from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import {whatsAppLink} from '../utils/whatsapp';
import pages from '../data/packs.json';
import './PackPage.css';

function Preview({index,nfc,style}){
  const cord=!nfc && style!=='Keychain';
  const n=nfc?6:cord?4:5;
  const pos=nfc?index:(cord?pages[1].cordOrder:pages[1].ringOrder).indexOf(index);
  const x=nfc?[16,225,428,630,835,1038,1254]:cord?[0,311,624,938,1254]:[0,251,502,752,1003,1254];
  const y=nfc?[0,233,456,680,890,1071,1254]:cord?[0,312,626,939,1254]:[0,250,501,753,1003,1254];
  const i=pos%n,j=Math.floor(pos/n);
  const src=nfc?'/nfc-choices.webp':cord?'/charm-cords.webp':'/charm-rings.webp';
  return <svg aria-hidden="true" viewBox={[x[i],y[j],x[i+1]-x[i],y[j+1]-y[j]].join(' ')}
    style={{aspectRatio:(x[i+1]-x[i])/(y[j+1]-y[j])}} preserveAspectRatio="xMidYMid meet">
    <image href={src} width="1254" height="1254"/>
  </svg>;
}

export default function PackPage({nfc=false}){
  const page=pages[nfc?0:1], other=pages[nfc?1:0];
  const [size,setSize]=useState(1);
  const [style,setStyle]=useState('Keychain');
  const [mix,setMix]=useState(false);
  const [picks,setPicks]=useState([]);
  const [search,setSearch]=useState('');
  const [same,setSame]=useState(true);
  const [shared,setShared]=useState('');
  const [links,setLinks]=useState([]);
  const [later,setLater]=useState(false);
  const navigate=useNavigate();
  const {dispatch}=useCart();
  const price=page.prices[size]+(style==='Keychain'?0:size*page.bandPrice);
  const url='https://snera.in'+page.path;
  const rows=page.designs.map((name,index)=>({name,index,count:picks.filter(p=>p===index).length}));
  const options=nfc?rows:page.finishes[style].map(i=>rows[i]);
  function changeFinish(next){
    if(next===style)return;
    const keep=picks.filter(i=>page.finishes[next].includes(i));
    if(keep.length<picks.length && !mix && !window.confirm('Some picks are unavailable in this finish. Remove those picks and switch?'))return;
    setPicks(keep);setSearch('');setStyle(next);
  }
  const displayed=options.filter(r=>r.name.toLowerCase().includes(search.toLowerCase().trim()));
  const total=mix?size:picks.length;
  function remove(index){
    const position=picks.lastIndexOf(index);
    setPicks(picks.filter((_,i)=>i!==position));
    setLinks(Array.from({length:size},(_,i)=>links[i]||'').filter((_,i)=>i!==position));
  }
  const assigned=Array.from({length:size},(_,i)=>same?shared.trim():(links[i]||'').trim());
  const ready=total===size && (!nfc || later || assigned.every(v=>v.length>=2 && !/[<>]/.test(v)));
  const list=options.filter(r=>r.count).map(r=>r.count+' × '+r.name).join(', ');
  function add(buy){
    if(!ready)return;
    const pack={count:size,finish:style,surprise:mix,designs:mix?[]:picks,later,links:nfc&&!later?assigned:[]};
    const summary=[mix?'Surprise mix':list, !nfc && style, later && 'Links to follow via WhatsApp',
      ...pack.links.map((link,i)=>(i+1)+'. '+(mix?'Surprise':rows[picks[i]].name)+' — '+link)].filter(Boolean).join('\n');
    dispatch({type:'ADD',payload:{product:nfc || style==='Keychain'?page:{...page,images:[page.images[1]]},size:'Pack of '+size,price,pack,summary}});
    if(buy)navigate('/checkout');
    else dispatch({type:'OPEN'});
  }
  const chooseSize=n=>{
    if(picks.length>n && !mix && !window.confirm('Keep the first '+n+' picks and remove the rest?'))return;
    setSize(n);setPicks(picks.slice(0,n));setLinks(links.slice(0,n));
  };
  return <div className="ap-wrap packpage">
    <SEOHead title={page.title} description={page.description} url={url} canonical={url} image={'https://snera.in'+page.image}
      schemas={[{'@context':'https://schema.org','@type':'Product',url,name:page.name,description:page.description,image:page.images,
        brand:{'@type':'Brand',name:'SNERA'},offers:Object.entries(page.prices).map(([n,value])=>({
          '@type':'Offer',name:'Pack of '+n,url,priceCurrency:'INR',price:value
        }))}]}/>
    <nav><Link to={nfc?"/collection/gifts?section=nfc":"/collection/gifts?section=keychains"}>← {nfc?"NFC Gifts":"Keychains"}</Link><Link to={other.path}>{nfc?'Bag charms':'NFC keychains'} →</Link></nav>
    <div className="pack-grid">
      <div>
        <header className={nfc?'pack-gold':'pack-lilac'}>
          <div><h1>{page.h1}</h1><p>{page.description}</p></div>
          {nfc?<img src={page.image} alt="" width="800" height="800"/>:
            <span className="charm-focus"><Preview index={!mix && picks.length?picks[picks.length-1]:options[0].index} nfc={false} style={style}/></span>}
        </header>
        <p aria-live="polite"><strong style={{fontSize:24}}>₹{price.toLocaleString('en-IN')}</strong> · Pack of {size} {size>1 && <span> · ₹{(price/size).toFixed(2)} each · Save ₹{size*page.price-page.prices[size]}</span>}</p>
        <h2>1. Choose a pack size</h2>
        <div className="pack-options">{[1,3,5,10,20].map(n=>
          <button key={n} aria-pressed={size===n} onClick={()=>chooseSize(n)}>{n}</button>)}</div>
        {!nfc && <><h2>Choose a finish</h2><div className="pack-options">{['Keychain','Pink band','Black band'].map(v=>
          <button key={v} aria-pressed={style===v} onClick={()=>changeFinish(v)}>{v}{v!=='Keychain'?' +₹89 each':''}</button>)}</div></>}
        <h2>2. Pick your designs</h2>
        <div className="pack-options">{['I’ll choose','Surprise me'].map((label,i)=>
          <button key={label} aria-pressed={mix===!!i} onClick={()=>setMix(!!i)}>{label}</button>)}</div>
        {mix?<p>We’ll choose {size} {size===1?'design':'designs'} for you.{size>options.length?' Some designs will repeat.':''}</p>:<>
          <div className="pack-search"><input type="search" aria-label="Search designs" placeholder={nfc?'Search Instagram, paw…':'Search this finish…'} value={search} onChange={e=>setSearch(e.target.value)}/>
            <b aria-live="polite">{total} / {size} picked</b></div>
          <p>{options.length} design previews. You can repeat a favourite.</p>
          {!displayed.length && <button onClick={()=>setSearch('')}>No matches · Clear search</button>}
          <div className="pack-designs">{displayed.map(({name,index,count})=>
            <article key={index} className={count?'chosen':''}>
              <button className="pack-art" disabled={total>=size} aria-label={'Pick '+name} onClick={()=>setPicks([...picks,index])}>
                <Preview index={index} nfc={nfc} style={style}/><strong>{name}</strong>
              </button>
              <div><button aria-label={'Remove '+name} disabled={!count} onClick={()=>remove(index)}>−</button>
                <b>{count}</b><button aria-label={'Add '+name} disabled={total>=size} onClick={()=>setPicks([...picks,index])}>+</button></div>
            </article>)}</div>
        </>}
      </div>
      <aside id="pack-review">
        <h2>Your pack · {total}/{size}</h2>
        <p>{mix?'Surprise mix':list||'Your picks will appear here.'}</p>
        {!nfc && <p>Finish · {style}</p>}
        {nfc && <><h3>3. What should a tap open?</h3>
          <p>Use a public link or username. Requires an NFC-enabled phone.</p>
          <label><input type="checkbox" checked={later} onChange={e=>setLater(e.target.checked)}/> I’ll share links in the chat</label>
          {!later && <>
            {size>1 && <label><input type="checkbox" checked={same} onChange={e=>setSame(e.target.checked)}/> Same link for every keychain</label>}
            {same?<input aria-label="Link for all" placeholder="https://… or @username" maxLength={350} value={shared} onChange={e=>setShared(e.target.value)}/>:
              assigned.map((_,i)=><label key={i}>{i+1}. {mix?'Surprise':rows[picks[i]]?.name||'Keychain'}
                <input maxLength={350} placeholder="Link or username" value={links[i]||''} onChange={e=>{const next=links.slice();next[i]=e.target.value;setLinks(next);}}/></label>)}
          </>}
        </>}
        <h3>Pack total · ₹{price.toLocaleString('en-IN')}</h3>
        {!ready && <p role="status">{total<size?'Pick '+(size-total)+' more':'Enter a link or username, or share it later.'}</p>}
        <button className="ap-btn pack-submit" disabled={!ready} onClick={()=>add(false)}>Add to Cart</button>
        <button className="ap-btn" disabled={!ready} onClick={()=>add(true)}>Buy Now</button>
        <small><a href={whatsAppLink('Hi SNERA, I have a question about '+page.name+' (pack of '+size+', '+style+').')} target="_blank" rel="noopener noreferrer">Ask on WhatsApp ↗</a></small>
      </aside>
    </div>
    <section><h2>Product details</h2>
      {page.faq.map(([question,answer])=><details key={question} style={{padding:'16px 0',borderBottom:'1px solid var(--sand)'}}>
        <summary style={{cursor:'pointer'}}>{question}</summary><p>{answer}</p>
      </details>)}
    </section>
    {!mix && <a className="pack-mobile" href="#pack-review">Review pack · {total}/{size} ↓</a>}
  </div>;
}
