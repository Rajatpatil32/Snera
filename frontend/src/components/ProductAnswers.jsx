import React, {useEffect, useState} from 'react';
import {useLocation} from 'react-router-dom';
import {matchingAnswers} from '../data/answerSearch';
import {whatsAppLink,nfcWhatsAppLink,isNfcProduct} from '../utils/whatsapp';
import {trackGrowth} from '../utils/growth';

export default function ProductAnswers({product, rows, link}) {
  const {hash} = useLocation();
  const [query,setQuery] = useState('');
  const active = !!query.trim();
  const tip = product.seoMeta?.buyerTip;
  const items = active && tip?.a && !rows.some(r=>r.a===tip.a) ? [...rows,tip] : rows;
  const matches = matchingAnswers(items,query);
  const examples = [
    ['Price','price'], ['Delivery cost','shipping cost'], ['Size','size'], ['NFC setup','nfc'], ['Fabric','fabric'], ['Returns','refund'], ['WhatsApp','whatsapp']
  ].filter(([,term])=>matchingAnswers(tip?.a ? [...rows,tip] : rows,term).length);
  useEffect(()=>{
    if (!/^#(?:product-faq|buyer-advice|answer-[a-z0-9-]+)$/.test(hash)) return;
    setQuery('');
    const frame = requestAnimationFrame(()=>{
      const el = document.getElementById(hash.slice(1));
      if (el?.tagName === 'DETAILS') el.open=true;
      el?.scrollIntoView({block:'start'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[hash]);
  const tech = isNfcProduct(product);
  const ask = (tech ? nfcWhatsAppLink : whatsAppLink)((tech ? 'Hi SNERA Tech Team, ' : 'Hi SNERA, ')+'I have a question about '+product.name+'\n'+(link || 'https://snera.in/product/'+product.slug));
  return <section className="snera-product-info" aria-labelledby="product-faq"
    style={{maxWidth:800,margin:'2rem auto',lineHeight:1.6,overflowWrap:'anywhere'}}>
    <h2 id="product-faq" style={{scrollMarginTop:200}}>Frequently asked questions</h2>
    <label htmlFor="find-answer" style={{display:'block',fontWeight:500}}>Find an answer about {product.name}</label>
    <input type="search" id="find-answer" value={query} maxLength={120} autoComplete="off"
      onChange={e=>setQuery(e.target.value)} placeholder="Type or dictate a question"
      style={{background:'white',border:'1px solid #968b79',fontSize:16,width:'100%',minHeight:46,borderRadius:8,padding:'10px 14px',margin:'8px 0'}}/>
    {!active && examples.length > 0 && <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{examples.map(([label,term])=>
      <button type="button" key={term} onClick={()=>setQuery(term)} style={{minHeight:44,border:'1px solid var(--sand)',padding:'6px 12px',borderRadius:20,fontSize:14}}>{label}</button>)}</div>}
    <div role="status" style={{fontSize:14,color:'#4d4a42'}}>
      {active && (matches.length ? 'Related questions from this listing' : 'No matching answer here. Ask SNERA to confirm before ordering.')}
    </div>
    {active && <button type="button" onClick={()=>setQuery('')} style={{minHeight:44,textDecoration:'underline'}}>Show all questions</button>}
    {items.map((r,i)=><details key={r.anchor || i} id={r===tip ? undefined : r.anchor} hidden={!matches.includes(r)}
        open={active ? matches.includes(r) : Boolean(r.anchor && hash==='#'+r.anchor)}
        style={{scrollMarginTop:200,borderBottom:'1px solid var(--sand)'}}>
      <summary style={{cursor:'pointer',paddingBlock:13,fontWeight:500}}>{r.q}</summary>
      <p style={{marginBottom:10}}>{r.a}</p>
      {r.anchor && <a href={'#'+r.anchor} aria-label={'Link to answer about '+r.q}
        style={{display:'inline-block',textDecoration:'underline',fontSize:14,paddingBottom:12}}>Link to this answer</a>}
    </details>)}
    {active && <a href={ask} target="_blank" rel="noopener noreferrer" onClick={()=>trackGrowth('whatsapp')}
      style={{display:'inline-block',marginTop:12,padding:'11px 16px',borderRadius:8,color:'white',background:'#214235'}}>
      Ask about this item on WhatsApp</a>}
  </section>;
}
