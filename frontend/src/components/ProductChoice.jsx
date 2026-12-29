import React, { useRef, useState } from 'react';
import { fmt } from '../utils/api';

// Match the product feed. Never copy referral codes, fragments or user input.
export function offerLink(product, colour, size) {
  const root = 'https://snera.in/product/' + product.slug;
  const multiple = product.colorGroups?.length > 1;
  if (!multiple && !(product.sizes?.length > 1)) return root;
  const params = [];
  if (multiple && product.colorGroups[colour]) params.push('colour=' + colour);
  if (size && product.sizes?.includes(size)) params.push('size=' + encodeURIComponent(size));
  return params.length ? root + '?' + params.join('&') : root;
}

export function CopyChoice({url}) {
  const [status, setStatus] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch { setStatus('manual'); }
  };
  return <div style={{fontSize:14}}>
    <button type="button" onClick={copy} style={{minHeight:44,textDecoration:'underline'}}>
      {url.includes('?') ? 'Copy link to this option' : 'Copy product link'}
    </button>
    <span role="status">{status === 'copied' ? ' · Link copied' : ''}</span>
    {status === 'manual' && <label style={{display:'block'}}>Select and copy this link
      <input readOnly value={url} onFocus={e=>e.target.select()} style={{width:'100%',fontSize:16,padding:10}}/>
    </label>}
  </div>;
}

const normalise = s => s.toLowerCase().replace(/[^a-z0-9]+/g,'');
export function OptionFinder({sizes, selected, onChoose, sold, price}) {
  const [query, setQuery] = useState('');
  const summary = useRef(null);
  const tokens = query.trim().split(/\s+/).map(normalise).filter(Boolean);
  const matches = sizes.filter(s=>tokens.every(t=>normalise(s).includes(t)));
  return <details style={{marginTop:6,fontSize:14}}>
    <summary ref={summary} style={{cursor:'pointer',paddingBlock:12}}>Search {sizes.length} options</summary>
    <label>Find a model, colour or size
      <input type="search" autoComplete="off" maxLength={80} value={query}
        onChange={e=>setQuery(e.target.value)} placeholder={'Try ' + sizes[0]}
        style={{display:'block',width:'100%',marginBlock:6,minHeight:44,fontSize:16,padding:10,border:'1px solid var(--stone)'}}/>
    </label>
    <p role="status" style={{marginBlock:6}}>{matches.length ? matches.length + ' matches · Choose to update your selection' : 'No match. Try a shorter name or check the full list above.'}</p>
    <div style={{maxHeight:240,overflowY:'auto'}}>
      {matches.map(size=><button type="button" key={size} aria-pressed={selected===size}
        disabled={sold(size)} onClick={()=>{
          onChoose(size);
          setQuery('');
          summary.current.parentElement.open = false;
          summary.current.focus();
        }} style={{display:'flex',gap:8,justifyContent:'space-between',alignItems:'center',
          textAlign:'left',width:'100%',minHeight:46,padding:10,borderBottom:'1px solid var(--sand)',
          background:selected===size?'var(--off)':'transparent',fontWeight:selected===size?600:400}}>
        <span style={{overflowWrap:'anywhere'}}>{size}</span>
        <span>{sold(size) ? 'Out of stock' : fmt(price(size))}</span>
      </button>)}
    </div>
  </details>;
}
