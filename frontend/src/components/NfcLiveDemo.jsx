import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import allRoles from '../data/nfcProfessions.json';
import nfc from '../data/personalisedNfc.json';
import '../styles/nfc-demo.css';

const looks = [
  {name:'Forest', color:'#204737', paper:'#f9faf4', finish:'Forest green'},
  {name:'Ink', color:'#283048', paper:'#f7f8fd', finish:'Custom colours'},
  {name:'Rose', color:'#873e4f', paper:'#fff7f4', finish:'Custom colours'},
  {name:'Onyx', color:'#242424', paper:'#fcfaf6', finish:'Black'},
];

function Phone({role, display, enlarged = false, open}) {
  const [action,setAction] = useState(null);
  const initials = display.trim().split(/\s+/u).filter(word=>/^[\p{L}\p{N}]/u.test(word)).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase() || 'S';
  return <div className={'nfc-device'+(enlarged?' nfc-device-large':'')}>
    <div className="nfc-screen">
      <div className="nfc-screen-header">
        <img width="480" height="240" loading={enlarged?'eager':'lazy'} alt="" src={'/images/nfc-studio/live/'+role.scene+'.webp'}/>
        <span className="nfc-initials" aria-hidden="true">{initials}</span>
      </div>
      <div className="nfc-identity">
        <strong dir="auto">{display}</strong><span>{role.role}</span>
      </div>
      <div className="nfc-live-actions">
        {role.actions.map((choice,i)=><React.Fragment key={choice.label}>
          <button type="button" aria-expanded={action===i} onClick={()=>setAction(action===i?null:i)}>
            {choice.label}<span aria-hidden="true">{action===i?'−':'+'}</span>
          </button>
          {action===i && <div className="nfc-action-result">{choice.detail}</div>}
        </React.Fragment>)}
      </div>
      {enlarged ? <small>Sample experience · SNERA</small> :
        <button type="button" className="nfc-open-demo" onClick={open} aria-haspopup="dialog">Full screen <span aria-hidden="true">⤢</span></button>}
    </div>
  </div>;
}

export default function NfcLiveDemo({onUse, item}) {
  const roles=item ? allRoles.filter(r=>r.product===item.id) : allRoles;
  const {hash}=useLocation();
  const linked=roles.find(r=>hash==='#nfc-for-'+r.id);
  const [role,setRole]=useState(linked||roles[0]);
  const [look,setLook]=useState(looks[0]);
  const [name,setName]=useState('');
  const [expanded,setExpanded]=useState(false);
  const section=useRef(null), dialog=useRef(null);
  const display=name.trim()||role.sample;
  const product=nfc.products.find(p=>p.id===role.product);
  useEffect(()=>{
    if(!linked && hash!=='#nfc-live') return;
    if(linked) setRole(linked);
    const frame=requestAnimationFrame(()=>section.current?.scrollIntoView({block:'start',behavior:'instant'}));
    return ()=>cancelAnimationFrame(frame);
  },[hash,linked]);
  function openPreview(){
    setExpanded(true);
    dialog.current.showModal();
    dialog.current.scrollTop=0;
  }
  function useDesign(){
    if(dialog.current?.open) dialog.current.close();
    onUse({role:role.role,goal:role.goal,look:look.name,finish:look.finish,product:role.product,design:name.trim()});
  }
  return <section id="nfc-live" className="nfc-section" aria-labelledby="nfc-live-title" ref={section}
    style={{'--demo-accent':look.color,'--demo-paper':look.paper}}>
    <div className="nfc-demo-controls">
      <p className="nfc-kicker">LIVE NFC DEMO</p>
      <h2 id="nfc-live-title">What will your customers see?</h2>
      <p>{item?.demoIntro || 'Choose your profession, then try the buttons on the phone.'}</p>
      <div className="nfc-demo-fields">
        <label htmlFor="nfc-profession">Profession or occasion
          <select id="nfc-profession" value={role.id} onChange={e=>setRole(roles.find(r=>r.id===e.target.value))}>
            {roles.map(r=><option key={r.id} value={r.id} data-product={r.product}>{r.role}</option>)}
          </select>
        </label>
        <label htmlFor="nfc-preview-name">Your name or business
          <input id="nfc-preview-name" value={name} placeholder={role.sample} maxLength={64} onChange={e=>setName(e.target.value)} autoComplete="off"/>
        </label>
      </div>
      <div className="nfc-demo-looks" role="group" aria-label="Preview colour">
        {looks.map(l=><button key={l.name} type="button" aria-pressed={l===look} onClick={()=>setLook(l)}>
          <span style={{background:l.color}}/>{l.name}</button>)}
      </div>
      <button type="button" className="nfc-show-phone nfc-button nfc-outline" onClick={openPreview} aria-haspopup="dialog">View full-screen demo</button>
      <div className="nfc-demo-recommend" aria-live="polite" aria-atomic="true">
        <img src={product.image} alt="" width="82" height="82" loading="lazy"/>
        <div><strong>{product.name}</strong><p>{role.description}</p>
          {!item && product.path && <Link className="nfc-live-jump" to={product.path+'#nfc-for-'+role.id}>Explore {product.name} ↗</Link>}
        </div>
      </div>
    </div>
    <div className="nfc-demo-stage">
      <Phone key={role.id} role={role} display={display} open={openPreview}/>
    </div>
    <div className="nfc-demo-next">
      <button type="button" className="nfc-button nfc-use-design" onClick={useDesign}>Use this design for my quote <span aria-hidden="true">↘</span></button>
      <p>Sample only. Your tap can open an existing link. Ask the tech team about a custom page and pricing.</p>
    </div>
    <details className="nfc-demo-directory">
      <summary>Explore NFC uses by profession</summary>
      <ul>{roles.map(r=><li key={r.id}><Link to={'#nfc-for-'+r.id}>{r.role}</Link> · {r.goal}</li>)}</ul>
    </details>
    <dialog className="nfc-full-demo" ref={dialog} aria-label="Full-screen NFC demo" onClose={()=>setExpanded(false)}>
      <div className="nfc-full-inner">
        <div className="nfc-full-nav"><span>Live preview</span><button type="button" className="nfc-demo-close" onClick={()=>dialog.current.close()}>Close ×</button></div>
        {expanded && <Phone role={role} display={display} enlarged/>}
        <button type="button" className="nfc-button" onClick={useDesign}>Use this design for my quote</button>
      </div>
    </dialog>
  </section>;
}
