import React, { useLayoutEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './order-photos.css';

// Admin API normalises historic paths. Never load third-party order data as a URL.
function photoURL(value) {
  if (typeof value !== 'string') return null;
  return /^https:\/\/cdn\.snera\.in\/images\/[^/?#\\]+[.](?:png|webp|jpe?g|avif|gif)$/i.test(value) ? value : null;
}

function Preview({ src, item, catalogue, close, onError }) {
  const dialog = useRef(null);
  const title = useId();
  useLayoutEffect(() => {
    const el = dialog.current;
    if (el.showModal) el.showModal();
    else el.setAttribute('open', '');
    return () => el.close?.();
  }, []);

  return createPortal(
    <dialog ref={dialog} aria-labelledby={title} className="so-preview"
      onCancel={close} onClick={e => { if (e.target === dialog.current) close(); }}>
      <div>
        <div className="so-preview-head">
          <div>
            <h3 id={title}>{item.name || 'Product'}</h3>
            <p>{[item.colour, item.size, 'Qty ' + (item.qty || 1)].filter(Boolean).join(' · ')}</p>
            {catalogue && <p>Current catalogue photo</p>}
          </div>
          <button type="button" aria-label="Close photo" onClick={close}>×</button>
        </div>
        <img src={src} alt={item.name || 'Product'} referrerPolicy="no-referrer" onError={onError}/>
      </div>
    </dialog>, document.body
  );
}

function Photo({ item, size, primary, urls }) {
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const src = urls[attempt];
  const name = item.name || 'product';
  const catalogue = item.imageSource === 'catalogue' || src !== primary;
  const style = { width: size, height: size };
  if (!src) {
    return <span role="img" className="so-thumb so-missing" style={style} aria-label={'No photo for ' + name}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4 18l5-5 3 3 4-5 5 5"/>
      </svg>
      No photo
    </span>;
  }
  const handleError = () => setAttempt(attempt + 1);
  const label = 'Preview ' + name + (catalogue ? ' (current catalogue photo)' : '');
  return <>
    <button className="so-thumb" type="button" aria-haspopup="dialog" aria-label={label}
      title={label} style={style} onClick={() => setOpen(true)}>
      <img src={src} alt={name} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={handleError}/>
      {catalogue && <span>Catalogue</span>}
    </button>
    {open && <Preview {...{ item, src, catalogue }} close={() => setOpen(false)} onError={handleError}/>}
  </>;
}

export default function OrderPhoto({ item, size = 64 }) {
  const primary = photoURL(item.image);
  const backup = photoURL(item.imageFallback);
  const urls = [...new Set([primary, backup].filter(Boolean))];
  return <Photo key={urls.join('|')} {...{ item, size, primary, urls }}/>;
}
