import { useNfcEnquiryRoute } from '../utils/nfcRoute';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { trackGrowth } from '../utils/growth';
import { collectionLabel } from '../utils/collectionLabel';
import GiftIcon from './GiftIcon';
import React,{useState,useEffect,useRef} from 'react';
import {Link,useNavigate,useLocation} from 'react-router-dom';
import {useCart} from '../context/CartContext';
import {useCollections,collectionUrl,keychainsUrl,nfcUrl} from './ApprovedCatalogue';
import {phoneGroups} from './phoneModels';
import './phone-menu.css';
function GiftsMenu({collection, open, setMenu, menuRef}) {
  const toggle = useRef(null);
  const close = () => setMenu(null);
  return (
    <div className="ap-phone sn-gifts" ref={open ? menuRef : null}
      onBlur={e => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }}
      onKeyDown={e => {
        if (e.key === 'Escape' && open) {
          close();
          toggle.current.focus();
        }
      }}>
      <Link to={collectionUrl(collection)} onClick={close}><GiftIcon name="gift"/>{collectionLabel(collection.name)}</Link>
      <button type="button" ref={toggle} aria-label="Gift categories" aria-expanded={open}
        aria-controls={open ? 'snera-gift-menu' : undefined}
        onClick={() => setMenu(open ? null : 'gifts')}>
        <GiftIcon name="chevron"/>
      </button>
      {open && <div id="snera-gift-menu" className="sn-gift-menu">
        <Link to={keychainsUrl} onClick={close}><GiftIcon name="keychain"/>Keychains</Link>
        <Link to="/build-your-bag-charm-pack" onClick={close}><GiftIcon name="bag"/>Bag charm packs</Link>
        <Link to="/personalised-nfc" onClick={close}><GiftIcon name="tap"/>Personalised NFC studio</Link>
        <Link to="/personalised-nfc/multi-link-social-card" onClick={close}><GiftIcon name="tap"/>Multi-Link Social NFC Card</Link>
        <Link to={nfcUrl} onClick={close}><GiftIcon name="tap"/>NFC gifts &amp; keychains</Link>
        <Link to={collectionUrl(collection)} onClick={close}><GiftIcon name="gift"/>All gifts</Link>
        <Link to="/stl-files" onClick={close}><GiftIcon name="model"/>Request an STL file</Link>
      </div>}
    </div>
  );
}

function celebration(now) {
  if (now < Date.parse('2026-12-24T00:00:00+05:30') || now >= Date.parse('2027-01-08T00:00:00+05:30')) return '';
  return 'New Year 2027';
}
function ShoppingCountry() {
  return <select aria-label="Shopping country" value="IN"
    style={{font:'inherit',background:'transparent',color:'inherit',border:0,padding:'3px 0',cursor:'pointer',maxWidth:'5.6em'}}
    onChange={event => window.SneraMarket?.setMarket(event.target.value)}>
    {Object.entries({IN:'India',US:'USA',CA:'Canada',WORLD:'Worldwide'}).map(([key,name]) =>
      <option key={key} value={key} style={{background:'white',color:'#163d30'}}>{name}</option>)}
  </select>;
}
const regionBar = {display:'flex',alignItems:'center',justifyContent:'center',gap:'min(3vw,20px)'};
function Announcement({path}) {
  const [season,setSeason] = useState(()=>celebration(Date.now()));
  useEffect(()=>{
    const timer = setInterval(()=>setSeason(celebration(Date.now())),60000);
    return ()=>clearInterval(timer);
  },[]);
  if (!season || /^\/(checkout|order-success|track-order|contact|admin)(\/|$)/.test(path)) return <div className="ap-bar" style={regionBar}><div>Free standard shipping from ₹999 <span> · Standard shipping ₹99 below ₹999</span></div><ShoppingCountry/></div>;
  return <div className="ap-bar" style={{...regionBar,background:'#123e34',color:'#fff8e7',letterSpacing:0,textTransform:'none',fontSize:'clamp(11px,2.8vw,14px)'}}>
    <a style={{color:'inherit',display:'block',textDecoration:'none'}} href="/custom-greetings">✦ {season} video greetings · Watch & enquire →</a>
    <ShoppingCountry/>
  </div>;
}

export default function Navbar(){const cols=useCollections(),{count,dispatch}=useCart(),navigate=useNavigate();const [q,setQ]=useState(''),[menu,setMenu]=useState(null);const open=menu==="phone";const setOpen=value=>setMenu(value?"phone":null);const [active,setActive]=useState(0);const menuRef=useRef(null);const location=useLocation();const nfcRoute=useNfcEnquiryRoute();useEffect(()=>{setMenu(null)},[location.pathname,location.search]);useEffect(()=>{if(!menu)return;const close=e=>{if(!menuRef.current?.contains(e.target))setMenu(null)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[menu]);const phone=cols.find(c=>c.slug==='phone-cases-accessories'||/phone cases/i.test(c.name));return <>
    <Announcement path={location.pathname}/>
    <header className="ap-header">
      <div className="ap-wrap">
        <div className="ap-top">
          <Link className="ap-logo" to="/">SNERA</Link>
          <form className="ap-search" role="search" onSubmit={e=>{e.preventDefault();navigate('/shop?q='+encodeURIComponent(q.trim()))}}>
            <input type="search" aria-label="Search products" placeholder="Search cases, invites, STL & gifts" value={q} onChange={e=>setQ(e.target.value)}/>
            <button aria-label="Search"><GiftIcon name="search"/><span>Search</span></button>
          </form>
          <div className="ap-icons">
            {nfcRoute.tech ? <a href={buildWhatsAppUrl("I need help with a personalised NFC product.", location.pathname,nfcRoute)} target="_blank" rel="noopener noreferrer" onClick={()=>trackGrowth("whatsapp")}><GiftIcon name="envelope"/>Tech team</a> : <Link to="/contact"><GiftIcon name="envelope"/>Contact</Link>}
            {location.pathname === '/' && (
              <button type="button" className="sn-header-chat" aria-haspopup="dialog"
                aria-label="Tell us what you need — open chat"
                onClick={() => window.dispatchEvent(new CustomEvent('snera:open-chat'))}>
                <GiftIcon name="chat"/>Chat
              </button>
            )}
            <button className="ap-btn" onClick={()=>dispatch({type:'OPEN'})}><GiftIcon name="bag"/>Bag ({count})</button>
          </div>
        </div>
      </div>
      <nav className="ap-nav" aria-label="Collections">{phone&&<div className="ap-phone" ref={open ? menuRef : null} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}><Link to={collectionUrl(phone)}>Phone cases</Link><button aria-label="Phone case models" aria-expanded={open} aria-controls="snera-phone-menu" onClick={()=>{setActive(0);setOpen(!open)}}><GiftIcon name="chevron"/></button>{open&&<div className="sn-phone-menu" id="snera-phone-menu">{phoneGroups.map((g,i)=><div className={'sn-phone-group'+(active===i?' active':'')} key={g.title}><button type="button" className="sn-phone-heading" aria-expanded={active===i} onMouseEnter={()=>{if(window.matchMedia('(min-width: 901px) and (hover: hover)').matches)setActive(i)}} onClick={()=>setActive(active===i && window.matchMedia('(max-width: 900px)').matches ? -1 : i)}>{g.title}<span aria-hidden="true">›</span></button><div className="sn-phone-links">{g.links.map(m=><Link key={m.model} to={collectionUrl(phone)+'?'+new URLSearchParams({model:m.model,...(m.kind?{kind:m.kind}:{})}).toString()} onClick={()=>setOpen(false)}>{m.label}</Link>)}</div></div>)}<div className="sn-phone-feature"><svg aria-hidden="true" viewBox="0 0 196 94">
  {['#343638','#a7adae','#f3bccb','#ad94da'].map((colour,i)=>(
    <g key={colour} transform={`translate(${12+i*42} ${i===0||i===3?11:5}) rotate(${i*6-9} 22 39)`}>
      <rect y="3" width="44" height="78" rx="10" fill="#10271e" opacity=".55"/>
      <rect width="44" height="78" rx="10" fill={colour} stroke="#fff" strokeOpacity=".38"/>
      <rect x="3" y="3" width="20" height="23" rx="6" fill="#fff" fillOpacity=".22"/>
      <circle cx="9" cy="9" r="4" fill="#172320"/>
      <circle cx="16" cy="19" r="4" fill="#172320"/>
      <circle cx="17" cy="9" r="1.6" fill="#fff6cf"/>
      <path d="M12 75h20" stroke="#fff" opacity=".35" strokeLinecap="round"/>
    </g>
  ))}
</svg><b>Solid colours</b><p>Black, grey, baby pink or purple silicone.</p><Link to={collectionUrl(phone)} onClick={()=>setOpen(false)}>Shop phone cases <span aria-hidden="true">→</span></Link></div><div className="sn-phone-note">Can’t see your model? <a href="mailto:contact@snera.in?subject=Phone%20case%20query">Email us</a> and we’ll check.</div></div>}</div>}{cols.filter(c=>c!==phone && c.slug!=='digital-video-invitations').sort((a,b)=>Number(!/car frame/i.test(a.name))-Number(!/car frame/i.test(b.name))).map(c=>c.slug==='gifts'?<GiftsMenu key={c.slug} collection={c} open={menu==='gifts'} setMenu={setMenu} menuRef={menuRef}/>:<Link key={c.slug} to={collectionUrl(c)}>{collectionLabel(c.name)}</Link>)}<Link to="/custom">Custom printing</Link><Link to="/stl-files">STL Files</Link><a href="/invitations/index.html" className="sn-studio-link"><GiftIcon name="envelope"/>SNERA Invitations</a></nav></header></>}

