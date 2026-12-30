import React, { createContext, useContext, useReducer, useEffect, useRef, useState, useCallback } from 'react';
import { trackGrowth } from '../utils/growth';

import { fmt } from '../utils/api';

const NEW_YEAR = {
  code: 'NEWYEAR10', percent: 10,
  start: Date.parse('2026-12-25T00:00:00+05:30'),
  end: Date.parse('2027-01-06T00:00:00+05:30'),
};

// Test each configured unit before multiplying by quantity. Round once in paise.
function percentageSaving(items, offer) {
  const minimum = offer.minimumUnitPrice ?? 1000;
  const eligible = items.reduce((sum, item) => {
    const unit = Math.round(Number(item.price) * 100);
    return unit >= minimum * 100 ? sum + unit * item.qty : sum;
  }, 0);
  return Math.round(eligible * offer.percent / 100) / 100;
}

const isActive = () => Date.now() >= NEW_YEAR.start && Date.now() < NEW_YEAR.end;
const storageKey = 'snera_coupon_2027';

export function SaleBanner() {
  const { saleActive } = useCart();
  if (!saleActive) return null;
  return <aside aria-label="New Year offer" style={{display:'flex',gap:'6px 18px',justifyContent:'center',alignItems:'center',flexWrap:'wrap',background:'#12392f',color:'#fff7e5',padding:'12px 16px',textAlign:'center',borderRadius:12,lineHeight:1.5,marginTop:12}}>
    <strong style={{color:'#ffdf94'}}>New Year 2027 · 10% off</strong>
    <span><b>NEWYEAR10</b> is automatically applied to eligible store items priced ₹1,000 or more each.</span>
    <small>Through 5 Jan 2027, 11:59 pm IST · Excludes Invitation Studio</small>
    <a style={{color:'#ffdf94',textDecoration:'underline'}} href="/shop">Shop now →</a>
  </aside>;
}

export function UnitOffer({price}) {
  const { saleActive } = useCart();
  const saving = percentageSaving([{price,qty:1}], NEW_YEAR);
  if (!saleActive || !saving) return null;
  return <p style={{color:'#14563d',fontSize:14,lineHeight:1.5,margin:'8px 0'}}>
    <strong>{fmt(price-saving)} with NEWYEAR10</strong> · Save 10% through 5 Jan 2027, 11:59 pm IST.
  </p>;
}

export function CouponPanel({disabled=false}) {
  const {saleActive, saving, applied, toggleCoupon, discount} = useCart();
  const [draft,setDraft] = useState(NEW_YEAR.code);
  const [error,setError] = useState('');
  if (!saleActive && !applied) return null;
  const apply = () => {
    if (draft.trim().toUpperCase() !== NEW_YEAR.code) return setError('Check the code. Use NEWYEAR10.');
    if (!isActive()) return setError('This offer has ended.');
    if (saving) { toggleCoupon(true); setError(''); }
  };
  const button = {background:'#154432',color:'white',borderRadius:8,padding:'8px 13px',border:0,minHeight:42,cursor:'pointer',fontSize:14};
  return <div style={{padding:12,borderRadius:10,background:'#eef5ed',color:'#174630',fontSize:14,lineHeight:1.45}}>
    <div role="status" aria-live="polite">
      {applied ? discount ? <strong>NEWYEAR10 auto-applied · −{fmt(discount)}</strong> :
        'NEWYEAR10 no longer applies. Remove it to review your total.' :
        <strong>NEWYEAR10 · 10% off items priced ₹1,000+ each</strong>}
    </div>
    {saleActive && <small>Through 5 Jan 2027, 11:59 pm IST. Items under ₹1,000 stay at their listed price.</small>}
    <div style={{display:'flex',gap:8,alignItems:'center',marginTop:6}}>
      {applied ? <button disabled={disabled} type="button" style={button} onClick={()=>{toggleCoupon(false);setDraft(NEW_YEAR.code);}}>Remove code</button>
        : saving ? <>
          <input aria-label="Coupon code" maxLength={32} disabled={disabled} value={draft} style={{width:0,flex:1,minWidth:0,fontSize:16,padding:8,border:'1px solid #647c69',borderRadius:8,color:'#15392c',background:'white'}}
            onChange={e=>{setDraft(e.target.value);setError('');}}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();apply();}}}/>
          <button type="button" style={button} disabled={disabled} onClick={apply}>Apply</button>
        </> : <span>No eligible items in your cart.</span>}
    </div>
    {error && !applied && <div role="alert" style={{color:'#932b20'}}>{error}</div>}
  </div>;
}

const CartContext = createContext();
const initialState = { items: [], isOpen: false };

// Restore before the first render so checkout never sees an empty cart during
// startup and Strict Mode cannot overwrite a saved cart with the empty default.
function restoreCart(state) {
  try {
    const items = JSON.parse(localStorage.getItem('snera_cart'));
    if (Array.isArray(items)) {
      const valid = items.filter(item => item?.key && item.id && Number.isFinite(item.price)
        && Number.isInteger(item.qty) && item.qty > 0);
      return { ...state, items: valid };
    }
  } catch { /* Storage may be unavailable or contain invalid JSON. */ }
  return state;
}

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD': {
      const { product, size, qty = 1, colour, price } = action.payload;
      if (product.productType === 'digital-invitation' || product.slug === 'personalized-video-invitation') return state; // digital purchase has its own fulfillment flow
      // Key includes colour so same product in different colours = separate line items
      const colourKey = colour?.name || '';
      const pack = action.payload.pack;
      const key = `${product._id}_${size}_${colourKey}` + (pack ? "_"+crypto.randomUUID() : "");
      const exists = state.items.find(i => i.key === key);

      // Use the explicit per-unit price if passed (accounts for size price add-ons),
      // otherwise fall back to the product's base price.
      const unitPrice = price != null ? price : product.price;

      if (exists) {
        return {
          ...state,
          items: state.items.map(i => i.key === key ? { ...i, qty: i.qty + qty } : i),
        };
      }
      return {
        ...state,
        items: [...state.items, {
          key,
          id:         product._id,
          name:       product.name,
          category:   product.category || '',     // lets checkout recognise customised gifts
          price:      unitPrice,
          size,
          qty,
          // Colour info (null for products without colour groups)
          colour:     colour?.name  || null,
          colourHex:  colour?.hex   || null,
          // Image: use the active colour's first image, fall back to product primary
          image:      colour?.image || product.images?.[0] || null,
          glyph:      product.glyph || '◈',
          // Measurements entered at checkout (filled later, stored here for order payload)
          measurements: null,
          // Customised gifts: instructions typed at checkout
          pack,
          customisation: action.payload.summary || '',
          customisationLater: !!pack?.later,
        }],
      };
    }

    case 'REMOVE':
      return { ...state, items: state.items.filter(i => i.key !== action.payload) };

    case 'CHANGE_QTY': {
      const { key, delta } = action.payload;
      return {
        ...state,
        items: state.items
          .map(i => i.key === key ? { ...i, qty: i.qty + delta } : i)
          .filter(i => i.qty > 0),
      };
    }

    case 'SET_MEASUREMENTS': {
      const { key, measurements } = action.payload;
      return {
        ...state,
        items: state.items.map(i => i.key === key ? { ...i, measurements } : i),
      };
    }

    case 'SET_CUSTOMISATION': {
      const { key, customisation, customisationLater } = action.payload;
      return {
        ...state,
        items: state.items.map(i => i.key === key ? { ...i, customisation, customisationLater } : i),
      };
    }

    case 'CLEAR':
      return { ...state, items: [] };

    case 'OPEN':
      return { ...state, isOpen: true };

    case 'CLOSE':
      return { ...state, isOpen: false };

    default:
      return state;
  }
}

export function CartProvider({ children }) {
  const [state, reduce] = useReducer(cartReducer, initialState, restoreCart);
  const dispatch = useCallback(action => {
    reduce(action);
    if (action.type === 'ADD') trackGrowth('cart', action.payload.product._id, action.payload.product.slug);
  }, []);
  const savedItems = useRef(state.items);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    if (savedItems.current === state.items) return;
    try {
      localStorage.setItem('snera_cart', JSON.stringify(state.items));
      savedItems.current = state.items;
    } catch { /* Keep the in-memory cart usable if storage is full or blocked. */ }
  }, [state.items]);

  const toast = useCallback((msg) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 2800);
  }, []);

  const [saleActive,setSaleActive] = useState(isActive);
  const [optedOut,setOptedOut] = useState(()=>{
    try { return isActive() && window.sessionStorage.getItem(storageKey) === 'removed'; }
    catch { return false; }
  });
  const toggleCoupon = useCallback(value => setOptedOut(!value), []);
  useEffect(()=>{
    const update = () => setSaleActive(isActive());
    const timer=setInterval(update,15000);
    window.addEventListener('focus',update);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',update);};
  },[]);
  useEffect(()=>{
    if (!state.items.length || !saleActive) setOptedOut(false);
    try {
      if (optedOut && state.items.length && saleActive) window.sessionStorage.setItem(storageKey,'removed');
      else window.sessionStorage.removeItem(storageKey);
    } catch { /* Keep the selection in memory. */ }
  },[optedOut,state.items.length,saleActive]);
  const saving = saleActive ? percentageSaving(state.items, NEW_YEAR) : 0;
  const applied = saving > 0 && !optedOut;
  const discount = applied ? saving : 0;
  const couponCode = applied ? NEW_YEAR.code : '';
  const total = state.items.reduce((s, i) => s + i.price * i.qty, 0);
  const count = state.items.reduce((s, i) => s + i.qty, 0);

  return (
    <CartContext.Provider value={{ ...state, total, count, saleActive, saving, applied, toggleCoupon, couponCode, discount, dispatch, toast, toasts }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);

