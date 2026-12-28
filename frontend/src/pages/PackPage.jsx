import React, {useState} from 'react';
import { trackGrowth } from '../utils/growth';
import {useCart} from '../context/CartContext';
import {Link,useNavigate} from 'react-router-dom';
import SEOHead from '../components/SEOHead';
import {whatsAppLink,nfcWhatsAppLink} from '../utils/whatsapp';
import pages from '../data/packs.json';
import packSchema from '../data/packSchema';
import './PackPage.css';

function Preview({index,nfc}){
  const n=nfc?6:5;
  const x=nfc?[16,225,428,630,835,1038,1254]:[0,263,506,753,997,1254];
  const y=nfc?[0,233,456,680,890,1071,1254]:[0,257,497,745,978,1254];
  const i=index%n,j=Math.floor(index/n);
  return <svg aria-hidden="true" viewBox={[x[i],y[j],x[i+1]-x[i],y[j+1]-y[j]].join(' ')}
    style={{aspectRatio:(x[i+1]-x[i])/(y[j+1]-y[j]),background:nfc?'#faf1e5':'#dcc0fd'}} preserveAspectRatio="xMidYMid meet">
    <image href={nfc?'/nfc-choices.webp':'/charm-choices.webp'} width="1254" height="1254"/>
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
  const displayed=rows.filter(r=>r.name.toLowerCase().includes(search.toLowerCase().trim()));
  const total=mix?size:picks.length;
  function remove(index){
    const position=picks.lastIndexOf(index);
    setPicks(picks.filter((_,i)=>i!==position));
    setLinks(Array.from({length:size},(_,i)=>links[i]||'').filter((_,i)=>i!==position));
  }
  const assigned=Array.from({length:size},(_,i)=>same?shared.trim():(links[i]||'').trim());
  const ready=total===size && (!nfc || later || assigned.every(v=>v.length>=2 && !/[<>]/.test(v)));
  const list=rows.filter(r=>r.count).map(r=>r.count+' × '+r.name).join(', ');
  function add(buy){
    if(!ready)return;
    const pack={count:size,finish:style,surprise:mix,designs:mix?[]:picks,later,links:nfc&&!later?assigned:[]};
    const summary=[mix?'Surprise mix':list, !nfc && style, later && 'Links to follow via WhatsApp',
      ...pack.links.map((link,i)=>(i+1)+'. '+(mix?'Surprise':rows[picks[i]].name)+' — '+link)].filter(Boolean).join('\n');
    dispatch({type:'ADD',payload:{product:page,size:'Pack of '+size,price,pack,summary}});
    if(buy)navigate('/checkout');
    else dispatch({type:'OPEN'});
  }
  const chooseSize=n=>{
    if(picks.length>n && !mix && !window.confirm('Keep the first '+n+' picks and remove the rest?'))return;
    setSize(n);setPicks(picks.slice(0,n));setLinks(links.slice(0,n));
  };
  return <div className="ap-wrap packpage">
    <SEOHead title={page.title} description={page.description} url={url} canonical={url} image={'https://snera.in'+page.image}
      schemas={[packSchema(page)]}/>
    <nav><Link to={nfc?"/collection/gifts?section=nfc":"/collection/gifts?section=keychains"}>← {nfc?"NFC Gifts":"Keychains"}</Link><Link to={other.path}>{nfc?'Bag charms':'NFC keychains'} →</Link></nav>
    <div className="pack-grid">
      <div>
        <header className={nfc?'pack-gold':'pack-lilac'}>
          <div><h1>{page.h1}</h1><p>{page.description}</p></div>
          <img src={page.image} alt="" width="800" height="800"/>
        </header>
        <p aria-live="polite"><strong style={{fontSize:24}}>₹{price.toLocaleString('en-IN')}</strong> · Pack of {size} {size>1 && <span> · ₹{(price/size).toFixed(2)} each · Save ₹{size*page.price-page.prices[size]}</span>}</p>
        <h2>1. Choose a pack size</h2>
        <div className="pack-options">{[1,3,5,10,20].map(n=>
          <button key={n} aria-pressed={size===n} onClick={()=>chooseSize(n)}>{n}</button>)}</div>
        {!nfc && <><h2>Choose a finish</h2><div className="pack-options">{['Keychain','Pink band','Black band'].map(v=>
          <button key={v} aria-pressed={style===v} onClick={()=>setStyle(v)}>{v}{v!=='Keychain'?' +₹89 each':''}</button>)}</div></>}
        <h2>2. Pick your designs</h2>
        <div className="pack-options">{['I’ll choose','Surprise me'].map((label,i)=>
          <button key={label} aria-pressed={mix===!!i} onClick={()=>setMix(!!i)}>{label}</button>)}</div>
        {mix?<p>We’ll suggest {size} {size===1?'design':'different designs'} for you.</p>:<>
          <div className="pack-search"><input type="search" aria-label="Search designs" placeholder={nfc?'Search Instagram, paw…':'Search fox, bunny…'} value={search} onChange={e=>setSearch(e.target.value)}/>
            <b aria-live="polite">{total} / {size} picked</b></div>
          <p>Design previews. Pick the same one more than once if you like.</p>
          {!displayed.length && <button onClick={()=>setSearch('')}>No matches · Clear search</button>}
          <div className="pack-designs">{displayed.map(({name,index,count})=>
            <article key={index} className={count?'chosen':''}>
              <button className="pack-art" disabled={total>=size} aria-label={'Pick '+name} onClick={()=>setPicks([...picks,index])}>
                <Preview index={index} nfc={nfc}/><strong>{name}</strong>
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
        <small><a onClick={() => trackGrowth('whatsapp')} href={(nfc?nfcWhatsAppLink:whatsAppLink)((nfc?'Hi SNERA Tech Team, ':'Hi SNERA, ')+'I have a question about '+page.name+' (pack of '+size+', '+style+').')} target="_blank" rel="noopener noreferrer">Ask on WhatsApp ↗</a></small>
      </aside>
    </div>
    {nfc && <section><h2>More NFC keychains in Gifts</h2>
      <p>Need a <Link to="/personalised-nfc/business-card">business card</Link>, <Link to="/personalised-nfc/google-review-stand">Google review stand</Link> or your own NFC design? <Link to="/personalised-nfc">Explore the SNERA NFC studio</Link>.</p>
      <ul style={{lineHeight: 1.8}}>
        <li><Link to="/product/dog-quotes-nfc-set-of-six-keychain">Dog Quotes NFC keychains (set of six)</Link></li>
        <li><Link to="/product/instagram-profile-nfc-keychain">Instagram profile NFC keychain</Link></li>
        <li><Link to="/product/kitten-nfc-keychain">Kitten NFC keychain</Link></li>
        <li><Link to="/product/personalised-spotify-photo-nfc-keychain">Personalised Spotify photo NFC keychain</Link></li>
      </ul>
    </section>}
    <section><h2>Product details</h2>
      <p>Standard shipping in India costs ₹99 and is free on orders of ₹999 or more. Customised packs are excluded from standard returns. See our <Link to="/shipping-policy">shipping policy</Link> and <Link to="/refund-policy">refund policy</Link> for details, including damaged or incorrect items.</p>
      {page.faq.map(([question,answer])=><details key={question} style={{padding:'16px 0',borderBottom:'1px solid var(--sand)'}}>
        <summary style={{cursor:'pointer'}}>{question}</summary><p>{answer}</p>
      </details>)}
    </section>
    {!mix && <a className="pack-mobile" href="#pack-review">Review pack · {total}/{size} ↓</a>}
  </div>;
}

