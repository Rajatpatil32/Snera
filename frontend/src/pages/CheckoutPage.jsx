import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import API, { fmt, getImageUrl } from '../utils/api';
import { loadRazorpay, readPendingOrder, rememberPendingOrder, forgetPendingOrder, paymentAdvice, reportPaymentActivity } from '../utils/onlinePayment';
import SEOHead from '../components/SEOHead';
import { useCart, CouponPanel } from '../context/CartContext';
import { useCollections } from '../components/ApprovedCatalogue';
import { isGiftItem, hasInstructions, instructionLine } from '../utils/giftItems';
import { rememberCheckoutActivity, clearCheckoutActivity, cancelCheckoutReminder } from '../utils/checkoutActivity';
import { submitEnquiry } from '../utils/enquiry';
import { whatsAppLink, isNfcCart, nfcWhatsAppLink, NFC_TECH_LABEL } from '../utils/whatsapp';
import { growthOrderFields, storefrontConfig, trackGrowth, useGrowthExposure } from '../utils/growth';

const FREE_THRESHOLD = 999;
const SHIPPING_FEE   = 99;

// The server resolves product names, links and images from the catalogue.
// Keep the form small enough for a keepalive request when switching to WhatsApp.
function reminderCart(items) {
  const refs = items.slice(0, 50).map(({ id, qty, size, colour }) => ({
    productId: id, qty, size, colour,
  }));
  const json = JSON.stringify(refs);
  return new URLSearchParams({ cartItems: json }).toString().length <= 24000
    ? json : JSON.stringify(refs.map(({ productId, qty }) => ({ productId, qty })));
}

// Only catalogue labels and quantities belong in the no-form draft. Keep
// editable notes, private NFC links and all contact/address fields out of it.
function directCartChat(items, nfcBag) {
  const sendTo = nfcBag ? nfcWhatsAppLink : whatsAppLink;
  let draft = nfcBag ? 'Hi SNERA Tech, I have a question about my bag:' :
    'Hi SNERA, I have a question about my bag:';
  for (const {name, qty} of items) {
    const label = String(name || '').replace(/[\uD800-\uDFFF]/gu, '').replace(/\s+/g, ' ').trim();
    if (!label || !Number.isInteger(qty) || qty < 1) continue;
    const next = draft + '\n' + Array.from(label).slice(0,100).join('') + ' × ' + qty;
    if (encodeURIComponent(next).length > 1400) {
      draft += '\n… and more items';
      break;
    }
    draft = next;
  }
  return sendTo(draft);
}

// ─── Razorpay script loader ───────────────────────────────────────────────────
// Shared with recovery on Track Order.

// ─── Size guide / measurement diagram (SVG inline) ───────────────────────────
function MeasurementGuide() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginBottom: '1rem' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: '.5rem',
          background: 'none', border: 'none', cursor: 'pointer',
          fontFamily: 'var(--sans)', fontSize: '.68rem', letterSpacing: '.1em',
          textTransform: 'uppercase', color: 'var(--accent)', fontWeight: 500,
          padding: 0,
        }}
      >
        <svg viewBox="0 0 24 24" style={{ width: 15, height: 15, stroke: 'currentColor', fill: 'none', strokeWidth: 1.6 }}>
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        How to measure yourself {open ? '▲' : '▼'}
      </button>

      {open && (
        <div style={{ marginTop: '.85rem', border: '1px solid var(--sand)', background: 'var(--off)', padding: '1.25rem' }}>
          <div className="checkout-measure-guide" style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '1.5rem', alignItems: 'start' }}>

            {/* SVG body measurement diagram */}
            <svg viewBox="0 0 200 340" style={{ width: '100%', fontFamily: 'var(--sans)' }}>
              {/* Body silhouette */}
              <ellipse cx="100" cy="38" rx="26" ry="30" fill="none" stroke="#1C1B18" strokeWidth="1.5"/>
              <path d="M74 68 C60 80 52 120 54 170 L60 230 L68 280 L80 280 L84 230 L100 190 L116 230 L120 280 L132 280 L140 230 L146 170 C148 120 140 80 126 68"
                fill="none" stroke="#1C1B18" strokeWidth="1.5"/>
              {/* Shoulders line */}
              <line x1="54" y1="90" x2="146" y2="90" stroke="#1C1B18" strokeWidth=".8" strokeDasharray="3,3"/>
              {/* Chest line */}
              <line x1="56" y1="115" x2="144" y2="115" stroke="#8B7355" strokeWidth="1.2" strokeDasharray="4,2"/>
              {/* Waist line */}
              <line x1="60" y1="148" x2="140" y2="148" stroke="#8B7355" strokeWidth="1.2" strokeDasharray="4,2"/>
              {/* Hip line */}
              <line x1="55" y1="178" x2="145" y2="178" stroke="#8B7355" strokeWidth="1.2" strokeDasharray="4,2"/>

              {/* Height arrow */}
              <line x1="28" y1="10" x2="28" y2="295" stroke="#1C1B18" strokeWidth=".8"/>
              <polygon points="28,6 25,14 31,14" fill="#1C1B18"/>
              <polygon points="28,299 25,291 31,291" fill="#1C1B18"/>
              <text x="8" y="155" fontSize="7" fill="#1C1B18" transform="rotate(-90 8 155)" textAnchor="middle">Height</text>

              {/* Chest arrow */}
              <line x1="150" y1="115" x2="170" y2="115" stroke="#8B7355" strokeWidth=".8"/>
              <text x="172" y="118" fontSize="7.5" fill="#8B7355">Chest</text>

              {/* Waist arrow */}
              <line x1="143" y1="148" x2="170" y2="148" stroke="#8B7355" strokeWidth=".8"/>
              <text x="172" y="151" fontSize="7.5" fill="#8B7355">Waist</text>

              {/* Hip arrow */}
              <line x1="148" y1="178" x2="170" y2="178" stroke="#8B7355" strokeWidth=".8"/>
              <text x="172" y="181" fontSize="7.5" fill="#8B7355">Hips</text>

              {/* Shoulder arrow */}
              <line x1="147" y1="90" x2="170" y2="90" stroke="#1C1B18" strokeWidth=".8"/>
              <text x="172" y="93" fontSize="7.5" fill="#1C1B18">Shoulder</text>

              {/* Inseam line */}
              <line x1="100" y1="185" x2="100" y2="280" stroke="#1C1B18" strokeWidth=".8" strokeDasharray="3,2"/>
              <text x="49" y="298" fontSize="7" fill="#1C1B18">Inseam</text>
              <line x1="80" y1="185" x2="120" y2="185" stroke="#1C1B18" strokeWidth=".6"/>
            </svg>

            {/* Instructions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ fontSize: '.72rem', color: 'var(--stone2)', lineHeight: 1.75, margin: 0 }}>
                Stand straight in fitted clothes. Use a soft measuring tape and measure in centimetres (cm).
              </p>
              {[
                ['Chest',    'Measure around the fullest part of your chest, keeping the tape parallel to the floor.'],
                ['Waist',    'Measure around your natural waistline — the narrowest part of your torso.'],
                // ['Hips',     'Measure around the fullest part of your hips, about 20 cm below your waistline.'],
                ['Shoulder', 'Measure across your back from the edge of one shoulder to the other.'],
                ['Height',   'Stand without shoes against a wall. Measure from the floor to the top of your head.'],
                // ['Inseam',   'Measure from your crotch to the floor (inside leg length).'],
              ].map(([label, desc]) => (
                <div key={label}>
                  <div style={{ fontSize: '.65rem', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--accent)', fontWeight: 600, marginBottom: '.2rem' }}>{label}</div>
                  <div style={{ fontSize: '.72rem', color: 'var(--stone2)', lineHeight: 1.65 }}>{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Measurement input row for one cart item ──────────────────────────────────
function MeasurementRow({ item, onChange }) {
  const m = item.measurements || {};
  const fields = [
    { key: 'chest',    label: 'Chest',    unit: 'cm', placeholder: '94' },
    { key: 'waist',    label: 'Waist',    unit: 'cm', placeholder: '80' },
    // { key: 'hips',     label: 'Hips',     unit: 'cm', placeholder: '96' },
    { key: 'shoulder', label: 'Shoulder', unit: 'cm', placeholder: '44' },
    { key: 'height',   label: 'Height',   unit: 'cm', placeholder: '175' },
    // { key: 'inseam',   label: 'Inseam',   unit: 'cm', placeholder: '80' },
  ];

  return (
    <div style={{ padding: '1rem', background: 'var(--off)', border: '1px solid var(--sand)', marginBottom: '.85rem' }}>
      {/* Item header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '.85rem' }}>
        {/* Image */}
        <div style={{ width: 44, height: 58, background: 'var(--sand)', flexShrink: 0, overflow: 'hidden' }}>
          {item.image
            ? <img src={getImageUrl(item.image)} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--serif)', fontSize: '1.2rem', color: 'rgba(28,27,24,.2)' }}>{item.glyph}</div>
          }
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '.8rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginTop: '.18rem', flexWrap: 'wrap' }}>
            {item.size && <span style={{ fontSize: '.68rem', color: 'var(--stone)' }}>Size: {item.size}</span>}
            {item.colour && (
              <>
                <span style={{ color: 'var(--sand2)' }}>·</span>
                {item.colourHex && <span style={{ width: 10, height: 10, borderRadius: '50%', background: item.colourHex, border: '1px solid rgba(0,0,0,.18)', display: 'inline-block', flexShrink: 0 }}/>}
                <span style={{ fontSize: '.68rem', color: 'var(--stone)' }}>{item.colour}</span>
              </>
            )}
            {item.qty > 1 && <><span style={{ color: 'var(--sand2)' }}>·</span><span style={{ fontSize: '.68rem', color: 'var(--stone)' }}>Qty: {item.qty}</span></>}
          </div>
        </div>

        <div style={{ fontSize: '.82rem', fontWeight: 600, flexShrink: 0 }}>{fmt(item.price * item.qty)}</div>
      </div>

      {/* Measurement inputs grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '.5rem' }}>
        {fields.map(({ key, label, unit, placeholder }) => (
          <div key={key}>
            <label style={{ fontSize: '.55rem', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--stone)', display: 'block', marginBottom: '.22rem' }}>
              {label}
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type="number"
                value={m[key] || ''}
                onChange={e => onChange(item.key, { ...m, [key]: e.target.value })}
                placeholder={placeholder}
                min="1"
                max="300"
                style={{
                  width: '100%', border: '1px solid var(--sand)',
                  padding: '.45rem .55rem', paddingRight: '1.8rem',
                  fontFamily: 'var(--sans)', fontSize: '.72rem',
                  color: 'var(--ink)', background: 'var(--white)', outline: 'none',
                }}
              />
              <span style={{ position: 'absolute', right: '.45rem', top: '50%', transform: 'translateY(-50%)', fontSize: '.58rem', color: 'var(--stone)' }}>{unit}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const autofill = {
  name: 'name', email: 'email', phone: 'tel', line1: 'shipping address-line1',
  line2: 'shipping address-line2', city: 'shipping address-level2',
  state: 'shipping address-level1', pincode: 'shipping postal-code',
};

// Indian phone autofill can include the country code and separators. Never
// silently truncate a different international number to the last ten digits.
function nationalPhone(input) {
  return input.replace(/[()\s-]/g, '').replace(/^(?:\+91|0091|91|0)(?=\d{10}$)/, '');
}

// ─── Field ────────────────────────────────────────────────────────────────────
function Field({ label, name, value, onChange, type = 'text', required, placeholder, error }) {
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={name}>{label}{required && ' *'}</label>
      <input
        id={name} name={name} type={type} value={value}
        autoComplete={autofill[name]} inputMode={name === 'pincode' ? 'numeric' : undefined}
        aria-invalid={!!error} aria-describedby={error ? name+'-error' : undefined}
        onChange={e => onChange(name, e.target.value)}
        required={required} placeholder={placeholder}
        className="form-input"
        style={error ? { borderColor: 'var(--error)' } : {}}
      />
      {error && <p role="alert" id={name+'-error'} className="form-error">{error}</p>}
    </div>
  );
}

// ─── Customised gifts: instructions per item ──────────────────────────────────
// The existing bag keeps the product name and ID but does not persist the slug.
const isGravityHolder = item => item.category === 'Gifts' && item.name === 'Self-Centring Gravity Phone Holder V2';
export function CustomisationRow({ item, error, onChange }) {
  const gravity = isGravityHolder(item);
  if (item.pack) return <div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',padding:12}}>
    <strong>{item.name} · {item.size} · {item.pack.finish}</strong><p>{item.customisation}</p>
  </div>;
  const text = item.customisation || '';
  const later = !!item.customisationLater;
  // This standard keychain can be ordered as pictured; do not assume that
  // every gift (especially a personalised photo or NFC design) can be.
  const canOrderAsShown = item.id === '6b0fc9cdebf4a4c2e1d5d1a1';
  const asShown = 'Order as shown — no customisation.';
  return (
    <div style={{ padding: '1rem', background: 'var(--off)', border: `1px solid ${error ? '#b3261e' : 'var(--sand)'}`, marginBottom: '.85rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', marginBottom: '.85rem' }}>
        <div style={{ width: 44, height: 58, background: 'var(--sand)', flexShrink: 0, overflow: 'hidden' }}>
          {item.image && <img src={getImageUrl(item.image)} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '.8rem', fontWeight: 500 }}>{item.name}</div>
          <div style={{ fontSize: '.68rem', color: 'var(--stone)', marginTop: '.18rem' }}>
            {[item.colour, item.size, item.qty > 1 ? `Qty: ${item.qty}` : ''].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div style={{ fontSize: '.82rem', fontWeight: 600, flexShrink: 0 }}>{fmt(item.price * item.qty)}</div>
      </div>

      {canOrderAsShown && (
        <button type="button" aria-pressed={text === asShown && !later}
          onClick={() => onChange(item.key, asShown, false)}
          style={{ marginBottom: '.65rem', padding: '.55rem .75rem', border: '1px solid var(--sand)', background: 'var(--white)', color: 'var(--ink)', cursor: 'pointer', fontFamily: 'var(--sans)', fontSize: '.78rem' }}>
          Order as shown — no customisation
        </button>
      )}
      <label htmlFor={`cust-${item.key}`} style={{ fontSize: '.6rem', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--stone)', display: 'block', marginBottom: '.3rem' }}>
        {gravity ? 'Phone model and dimensions with case (mm) *' : 'How should we customise this? *'}
      </label>
      <textarea
        id={`cust-${item.key}`}
        aria-invalid={!!error}
        aria-describedby={error ? `cust-${item.key}-error` : undefined}
        rows={3}
        maxLength={1000}
        value={text}
        onChange={e => onChange(item.key, e.target.value, later)}
        placeholder={gravity ? 'Phone model, width × height × thickness in mm, including camera bump' : 'e.g. Name: Asha · Text: “Best Mom” · Colours: pink & gold · Occasion: birthday on 12 Dec'}
        style={{ width: '100%', border: '1px solid var(--sand)', padding: '.6rem .7rem', fontFamily: 'var(--sans)', fontSize: '.78rem', color: 'var(--ink)', background: 'var(--white)', outline: 'none', resize: 'vertical' }}
      />
      <label style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start', marginTop: '.6rem', fontSize: '.72rem', color: 'var(--stone2)', cursor: 'pointer' }}>
        <input type="checkbox" checked={later} onChange={e => onChange(item.key, text, e.target.checked)} style={{ marginTop: 2 }}/>
        {gravity ? 'I’ll share my phone dimensions later on WhatsApp' : 'I’ll send my design or photo on WhatsApp after placing the order'}
      </label>
      {error && <p id={`cust-${item.key}-error`} role="alert" style={{ color: '#b3261e', fontSize: '.72rem', margin: '.5rem 0 0' }}>{error}</p>}
    </div>
  );
}

// ─── Main checkout ─────────────────────────────────────────────────────────────
export default function CheckoutPage() {
  const { items, total, dispatch, toast, couponCode, discount = 0 } = useCart();
  const nfcBag = isNfcCart(items);
  useGrowthExposure('checkout', items.length > 0);
  const navigate = useNavigate();

  const shipping   = total >= FREE_THRESHOLD ? 0 : SHIPPING_FEE;
  const grandTotal = Math.round((total + shipping - discount) * 100) / 100;
  const needsReview = !!couponCode && !discount;

  const [form, setForm] = useState({
    name: '', email: '', phone: '',
    line1: '', line2: '', city: '', state: '', pincode: '',
  });
  const [payMethod,  setPayMethod]  = useState('razorpay');
  const [submitting, setSubmitting] = useState(false);
  const [paymentReview, setPaymentReview] = useState('');
  const [paymentFailure, setPaymentFailure] = useState(null);
  const reviewingTotal = paymentFailure?.stage === 'price' && payMethod === 'razorpay';
  const quotedTotal = payMethod === 'razorpay' ? paymentFailure?.quotedTotal : undefined;
  const recheckPayment = React.useRef(null);
  const checkingPayment = React.useRef(false);
  // Only an order number survives a refresh. Contact, address and proof
  // stay in memory, and recovery always checks the buyer with the server.
  const [previousOrder, setPreviousOrder] = useState(readPendingOrder);
  const checkoutAttempt = React.useRef(null);
  const openingPayment = React.useRef(false);
  const [errors,     setErrors]     = useState({});
  const [reminder, setReminder] = useState(() => {
    try { return sessionStorage.getItem('snera_skip_reminder') !== 'yes'; } catch { return true; }
  });
  const changeReminder = async event => {
    const on = event.target.checked;
    setReminder(on);
    try { sessionStorage.setItem('snera_skip_reminder', on ? 'no' : 'yes'); } catch { /* optional */ }
    if (!on) {
      try { await cancelCheckoutReminder(); }
      catch { toast('Could not stop an earlier reminder. Please check your connection and try again.'); }
    }
  };
  const [enquiryNote, setEnquiryNote] = useState('');
  const [showWaConfirm, setShowWaConfirm] = useState(false); // WhatsApp confirm modal
  const [codEnabled, setCodEnabled] = useState(false); // toggled via backend/.env COD_ENABLED
  const collections = useCollections(); // used to recognise customised gifts (admin "Homepage Tab")

  useEffect(() => {
    storefrontConfig()
      .then(r => setCodEnabled(!!r.data?.codEnabled))
      .catch(() => setCodEnabled(false));
  }, []);

  const canAskCod = items.length > 0 && !nfcBag && !paymentReview && !paymentFailure && !submitting && !checkoutAttempt.current && !needsReview &&
    items.every(i => !i.pack && !i.measurements && !i.customisationLater &&
      (!i.customisation || i.customisation === 'Order as shown — no customisation.') &&
      (!isGiftItem(i, collections) || i.customisation === 'Order as shown — no customisation.') &&
      !/digital|personal[iy][sz]ed|custom|photo upload|name plate|engraved/i.test([i.name,i.category,i.productType].join(' ')));
  const giftItems    = items.filter(i => isGiftItem(i, collections));
  const apparelItems = items.filter(i => !isGiftItem(i, collections) && !["Phone Cases & Accessories", "3D Car Frames"].includes(i.category));
  const setCustomisation = (key, customisation, customisationLater) =>
    dispatch({ type: 'SET_CUSTOMISATION', payload: { key, customisation, customisationLater } });

  const setField = (name, val) => {
    setForm(f => ({ ...f, [name]: val }));
    if (errors[name]) setErrors(e => ({ ...e, [name]: '' }));
  };

  // Measurements per item
  const setMeasurements = (key, measurements) => {
    dispatch({ type: 'SET_MEASUREMENTS', payload: { key, measurements } });
  };

  const phone = nationalPhone(form.phone);
  const pincode = form.pincode.replace(/\s/g, '');
  const validate = formElement => {
    const e = {};
    if (!form.name.trim())  e.name  = 'Full name is required';
    if (!form.email.trim()) e.email = 'Email is required';
    if (!/^\d{10}$/.test(phone)) e.phone = 'Enter a valid 10-digit phone number';
    if (!form.line1.trim()) e.line1   = 'Address line 1 is required';
    if (!form.city.trim())  e.city    = 'City is required';
    if (!form.state.trim()) e.state   = 'State is required';
    if (!/^\d{6}$/.test(pincode)) e.pincode = 'Enter a valid 6-digit pincode';
    // Customised gifts need instructions (or the customer's promise to send them on WhatsApp)
    giftItems.forEach(i => { if (!hasInstructions(i)) e[`custom_${i.key}`] = 'Please tell us what to put on it — or tick the WhatsApp option below.'; });
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) formElement.elements.namedItem(first.replace(/^custom_/, 'cust-'))?.focus();
    return !first;
  };

  const buildOrderPayload = (method) => ({
    ...growthOrderFields(),
    checkoutReminder: method === 'razorpay' && reminder,
    customer: { name: form.name.trim(), email: form.email.trim(), phone },
    address:  { line1: form.line1.trim(), line2: form.line2.trim(), city: form.city.trim(), state: form.state.trim(), pincode },
    items:    items.map(i => ({
      pack: i.pack,
      productId:    i.id,                       // the server prices the order from this (browser prices are ignored)
      name:         i.name,
      size:         i.size,
      price:        i.price,
      qty:          i.qty,
      image:        i.image,
      colour:       i.colour  || null,
      colourHex:    i.colourHex || null,
      measurements: isGiftItem(i, collections) ? null : (i.measurements || null),
      customisation:      isGiftItem(i, collections) ? (i.customisation || '') : '',
      customisationLater: isGiftItem(i, collections) ? !!i.customisationLater : false,
    })),
    ...(couponCode ? {couponCode} : {}),
    subtotal:    total,
    shippingFee: shipping,
    total:       grandTotal,
    payment:     { method, status: 'pending' },
  });

  // ── COD ────────────────────────────────────────────────────────────────────
  const handleCOD = async () => {
    setPaymentFailure(null);
    setSubmitting(true);
    try {
      const r = await API.post('/orders', buildOrderPayload('cod'));
      const order = r.data?.order;
      if (!r.data?.success || !order?.orderNumber || order.status !== 'confirmed' || order.payment?.method !== 'cod') {
        trackGrowth('order_create_failed');
        setPaymentFailure({stage:'order', advice:'We could not confirm this order. Check with SNERA before ordering again.'});
        return;
      }
      clearCheckoutActivity();
      dispatch({ type: 'CLEAR' });
      toast('Order placed!');
      navigate(`/order-success?order=${encodeURIComponent(order.orderNumber)}`, { state: { confirmedOrder: order.orderNumber } });
    } catch (err) {
      trackGrowth('order_create_failed');
      const issue = err.response?.data?.errors?.[0];
      setPaymentFailure({stage:'order', advice:typeof issue === 'string' ? issue :
        'We could not confirm this order. Check with SNERA before ordering again.'});
    } finally { setSubmitting(false); }
  };

  // ── Razorpay ───────────────────────────────────────────────────────────────
  const handleRazorpay = async () => {
    if (openingPayment.current || checkingPayment.current || paymentReview) return;
    openingPayment.current = true;
    setPaymentFailure(null);
    setSubmitting(true);
    let createdOrder = null;
    let modalOpened = false;
    let revisedPrice = {};
    const previous = checkoutAttempt.current;
    // The confirmation is single-use. If the cart changes, the replacement
    // order must pass its own amount check against the amount on the button.
    const approved = previous?.submittedTotal;
    if (previous) delete previous.submittedTotal;
    try {
      // A script tag alone doesn't mean the gateway is ready. Don't save an
      // unpaid order when the download failed or a browser blocked it.
      const ready = await loadRazorpay();
      if (!ready) {
        trackGrowth('gateway_unavailable');
        setPaymentFailure({ orderNumber: checkoutAttempt.current?.order?.orderNumber,
          advice: 'Razorpay could not load. Check your connection or open SNERA in your regular browser. Your bag is saved.' });
        toast('Could not load the payment gateway. Please try again.');
        setSubmitting(false);
        return;
      }
      const payload = buildOrderPayload('razorpay');
      // Tracking consent/reminder choices can change without changing the order.
      // Include every purchased item, customization, address, coupon and price.
      const { customer, address, items, couponCode, subtotal, shippingFee, total } = payload;
      const fingerprint = JSON.stringify([customer, address, items, couponCode, subtotal, shippingFee, total]);
      if (checkoutAttempt.current?.fingerprint === fingerprint) {
        createdOrder = checkoutAttempt.current.order;
        if (previous.providerStarted) trackGrowth('payment_retry');
      } else {
        const orderRes = await API.post('/orders', payload, {timeout:20000});
        const candidate = orderRes.data?.order;
        if (!orderRes.data?.success || !candidate?._id || !candidate.orderNumber ||
            candidate.payment?.method !== 'razorpay' || candidate.payment.status !== 'pending') {
          throw Error('Order status unclear');
        }
        createdOrder = candidate;
        checkoutAttempt.current = { fingerprint, order: createdOrder };
        rememberCheckoutActivity(orderRes.data.reminderToken);
      }
      // The original button showed the cart estimate. A changed server quote
      // requires explicit approval for this exact saved order before payment.
      const amount = createdOrder.total ?? total;
      if (!Number.isFinite(amount) || amount <= 0) throw Error('Invalid order total');
      const changed = Math.round(amount * 100) !== Math.round(total * 100);
      if (changed) revisedPrice = { quotedTotal: amount };
      if (Math.round(amount * 100) !== Math.round((approved ?? total) * 100) ||
          (changed && checkoutAttempt.current !== previous)) {
        setPaymentFailure({ stage:'price', orderNumber:createdOrder.orderNumber, quotedTotal:amount });
        return;
      }
      checkoutAttempt.current.providerStarted = true;
      // The amount charged is the total stored on the order; the browser never sends it.
      const rzpRes = await API.post('/orders/payment/create',
        { orderId: createdOrder._id, receipt: createdOrder.orderNumber }, { timeout: 20000 });
      if (!rzpRes.data?.id || rzpRes.data.currency !== 'INR' ||
          !Number.isSafeInteger(rzpRes.data.amount) || rzpRes.data.amount <= 0 ||
          rzpRes.data.amount !== Math.round((createdOrder.total ?? total) * 100)) {
        throw Error('Unable to validate payment amount');
      }
      const activeAttempt = checkoutAttempt.current;
      const report = stage => { if (rzpRes.data.diagnosticToken) reportPaymentActivity(API, rzpRes.data.diagnosticToken, stage); };
      const needsPaymentCheck = () => {
        if (!activeAttempt.reviewReported) {
          activeAttempt.reviewReported = true;
          trackGrowth('payment_review');
          report('review');
        }
        setPaymentReview(createdOrder.orderNumber);
      };
      rememberPendingOrder(createdOrder.orderNumber);
      const modal = {};
      activeAttempt.modal = modal;
      const currentModal = () => checkoutAttempt.current === activeAttempt && activeAttempt.modal === modal;

      const options = {
        key:         rzpRes.data.key,
        amount:      rzpRes.data.amount,
        currency:    rzpRes.data.currency,
        name:        'SNERA',
        description: `Order ${createdOrder.orderNumber}`,
        order_id:    rzpRes.data.id,
        prefill:     { name: customer.name, email: customer.email, contact: customer.phone },
        theme:       { color: '#1C1B18' },
        retry: { enabled: false },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true
        },

        // Let Razorpay select supported UPI Intent / QR methods for the device.
        handler: async function verifyResponse(response) {
          if (checkingPayment.current || checkoutAttempt.current !== activeAttempt) return;
          checkingPayment.current = true;
          report('review');
          setPaymentFailure(null);
          recheckPayment.current = () => verifyResponse(response);
          try {
            setSubmitting(true);
            const proof = {
              razorpayOrderId:   response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              orderId:           createdOrder._id,
            };
            let vRes;
            // Recheck the same signed payment, never create another payment or order.
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                vRes = await API.post('/orders/payment/verify', proof, {timeout:10000});
                break;
              } catch (err) {
                const code = err.response?.data?.code;
                const retryable = !err.response || [502, 503, 504].includes(err.response.status) ||
                  ['PAYMENT_CAPTURE_PENDING','PAYMENT_CHECK_UNAVAILABLE'].includes(code);
                if (!retryable || attempt === 2) throw err;
                await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)));
              }
            }
            const verified = vRes.data?.order;
            if (vRes.data?.success && verified?.orderNumber && verified.orderNumber === createdOrder.orderNumber &&
                verified.payment?.method === 'razorpay' && verified.payment.status === 'paid' &&
                ['confirmed', 'processing', 'shipped', 'delivered'].includes(verified.status)) {
              forgetPendingOrder(verified.orderNumber);
              checkoutAttempt.current = null;
              trackGrowth('payment_verified');
              clearCheckoutActivity();
              dispatch({ type: 'CLEAR' });
              toast('Payment successful!');
              navigate(`/order-success?order=${encodeURIComponent(verified.orderNumber)}`, { state: { confirmedOrder: verified.orderNumber } });
            } else { needsPaymentCheck(); }
          } catch { needsPaymentCheck(); }
          finally { checkingPayment.current = false; openingPayment.current = false; setSubmitting(false); }
        },
        modal: { ondismiss: () => {
          // Never unlock a signed confirmation or label it cancelled.
          if (!currentModal() || modal.failed || checkingPayment.current || recheckPayment.current) return;
          openingPayment.current = false;
          setSubmitting(false);
          trackGrowth('payment_closed');
          report('closed');
          setPaymentFailure(previous => previous || {
            ...revisedPrice, orderNumber: createdOrder.orderNumber,
            advice: 'The payment window was closed before confirmation. Check your payment app before retrying this order.',
          });
          toast('Payment window closed. Retry with the same order, or contact SNERA if money was debited.');
        } },
      };
      const rzp = new window.Razorpay(options);
      // Each retry must pass the server check before opening a new window.
      // Only the active attempt may change the payment state.
      rzp.on('payment.failed', response => {
        if (!currentModal() || checkingPayment.current || recheckPayment.current) return;
        if (modal.failed) return;
        modal.failed = true;
        // With SDK retries off, failure can arrive without a dismissal.
        // The next click rechecks the order on the server.
        openingPayment.current = false;
        setSubmitting(false);
        trackGrowth('payment_failed');
        report('failed');
        const reason = response?.error?.reason;
        const advice = paymentAdvice(reason);
        setPaymentFailure({ ...revisedPrice, orderNumber: createdOrder.orderNumber, advice });
        toast('Payment attempt unsuccessful. See payment help below.');
      });
      rzp.open();
      modalOpened = true;
      trackGrowth('payment_attempt');
      report('opened');
    } catch (err) {
      if (createdOrder && err.response?.data?.code === 'PAYMENT_ALREADY_PAID') {
        // A webhook can arrive after the bank app closes and before a retry.
        // Don't open a second payment or clear the cart on an error response.
        setPaymentReview(createdOrder.orderNumber);
      } else if (createdOrder?.orderNumber && ['PAYMENT_CHECK_UNAVAILABLE', 'PAYMENT_CAPTURE_PENDING',
        'PAYMENT_REVIEW_REQUIRED'].includes(err.response?.data?.code)) {
        trackGrowth('payment_review');
        setPaymentFailure({stage:'review'});
        setPaymentReview(createdOrder.orderNumber);
      } else if (createdOrder?.orderNumber) {
        trackGrowth('gateway_unavailable');
        setPaymentFailure({ ...revisedPrice, orderNumber: createdOrder.orderNumber,
          advice: 'We couldn’t open the payment window. Check the order status before retrying.' });
      } else {
        trackGrowth('order_create_failed');
        // Product pricing errors are actionable. Never display raw gateway,
        // network or database exceptions, or send their contents to analytics.
        const issue = err.response?.data?.errors?.[0];
        const advice = typeof issue === 'string' ? issue : err.response?.status === 429
          ? 'Please wait a minute before trying again. Your bag is saved.'
          : 'We could not start your order. Check your connection and try again, or ask SNERA for help. Your bag is saved.';
        setPaymentFailure({stage:'order', advice});
      }
    } finally {
      if (!modalOpened) { openingPayment.current = false; setSubmitting(false); }
    }
  };

  // Opening a WhatsApp draft counts as a click. Only an accepted website copy is a lead.
  // Only send the disclosed website copy. Never put a shipping address in a link.
  const handleWhatsApp = () => {
    if (needsReview) {setShowWaConfirm(false); return;}
    if (submitting) return;
    const lines = items.map(i => {
      const variant = [i.size, i.colour].filter(Boolean).join(', ');
      return [`• ${i.name}${variant ? ' (' + variant + ')' : ''} × ${i.qty}`, instructionLine(i)].filter(Boolean).join('\n');
    });
    const message = [
      nfcBag ? 'Hi SNERA Tech Team! Can you check availability and pricing for these items?' :
        'Hi SNERA! Can you check availability and pricing for these items?',
      ...lines, ...(discount ? [couponCode + ' savings: ' + fmt(discount)] : []), '', `Estimated total: ${fmt(grandTotal)}`,
    ].join('\n');
    // NFC customisation questions go directly to Tech, without a general enquiry copy.
    if (nfcBag) {
      setShowWaConfirm(false);
      window.open(nfcWhatsAppLink(message), '_blank', 'noopener,noreferrer');
      setEnquiryNote('Press Send in WhatsApp to reach the NFC tech team. Your bag is saved and no order was placed.');
      trackGrowth('whatsapp');
      return;
    }
    const details = {
      name: form.name.trim(), phone, page: '/checkout',
      source:'checkout', email:form.email.trim(), checkoutReminder:reminder,
      ...(reminder ? { cartItems: reminderCart(items) } : {}),
      interest: 'WhatsApp cart enquiry', message,
    };
    setShowWaConfirm(false);
    setSubmitting(true);
    setEnquiryNote('Sending your enquiry…');
    // Start the small, keepalive request before Android switches apps. Open
    // WhatsApp in the original tap so the browser need not allow async popups.
    submitEnquiry(details, rememberCheckoutActivity).then(accepted => {
      setSubmitting(false);
      setEnquiryNote(accepted
        ? 'Enquiry received. Press Send in WhatsApp to chat. Your bag is saved and no order was placed.'
        : 'We couldn’t verify the website copy. Press Send in WhatsApp to reach us. Your bag is saved and no order was placed.');
      trackGrowth(accepted ? 'enquiry' : 'enquiry_failed');
    });
    window.open(whatsAppLink(message), '_blank', 'noopener,noreferrer');
    trackGrowth('whatsapp');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || paymentReview) return;
    if (needsReview) return;
    if (payMethod === 'whatsapp') {
      if (nfcBag) { setShowWaConfirm(true); return; }
      const errors = {};
      if (!form.name.trim()) errors.name = 'Full name is required';
      if ((reminder || form.email.trim()) && !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(form.email.trim())) {
        errors.email = 'Enter your email for the reminder or switch it off below.';
      }
      if (!/^[6-9]\d{9}$/.test(phone)) errors.phone = 'Enter a valid mobile number';
      setErrors(errors);
      if (Object.keys(errors).length) {
        e.currentTarget.elements.namedItem(Object.keys(errors)[0])?.focus();
        return;
      }
      setShowWaConfirm(true);
      return;
    }
    if (!validate(e.currentTarget)) {
      trackGrowth('checkout_validation_failed');
      return;
    }
    if (payMethod === 'razorpay') {
      const pending = checkoutAttempt.current;
      if (quotedTotal != null && pending?.order?.orderNumber === paymentFailure.orderNumber) {
        pending.submittedTotal = quotedTotal;
      }
      return handleRazorpay();
    }
    await handleCOD();
  };

  if (previousOrder) return (
    <div className="container" style={{padding:'calc(var(--nav-h) + 3rem) 1.25rem 4rem',maxWidth:570,lineHeight:1.6}}>
      <SEOHead title="Check your payment | SNERA" canonical="https://snera.in/checkout" noindex={true}/>
      <h1 style={{fontFamily:'var(--serif)',fontWeight:400,fontSize:'1.85rem'}}>Returning from a payment?</h1>
      <p style={{marginBlock:'1rem'}}>Check order <strong>{previousOrder}</strong> with the email or phone you used at checkout. You can finish an eligible unpaid order without entering your address again.</p>
      <p style={{marginBlock:'1rem'}}>If money was debited or your bank shows a pending payment, do not pay again.</p>
      <div style={{display:'flex',gap:12,alignItems:'start',flexDirection:'column'}}>
        <Link to={'/track-order?order=' + encodeURIComponent(previousOrder)} className="btn btn-dark">Check my payment</Link>
        <Link to="/contact" style={{textDecoration:'underline'}}>Get payment help</Link>
        <button className="btn btn-ghost" type="button" onClick={() => {
          forgetPendingOrder(previousOrder);
          setPreviousOrder('');
        }}>Start a different order</button>
      </div>
    </div>
  );

  if (items.length === 0) return (
    <div style={{ paddingTop: 'var(--nav-h)', textAlign: 'center', padding: '8rem 2rem' }}>
      <h2 style={{ fontFamily: 'var(--serif)', fontSize: '1.8rem', fontWeight: 300, marginBottom: '1rem' }}>Your cart is empty</h2>
      <Link to="/shop" className="btn btn-dark">Continue Shopping</Link>
    </div>
  );

  return (
    <>
      <SEOHead title="Checkout | SNERA" canonical="https://snera.in/checkout" noindex={true} />

      <div style={{ paddingTop: 'var(--nav-h)' }}>
        <div className="container" style={{ paddingTop: '1rem' }}>
          <div className="breadcrumb" style={{ marginBottom: '1.5rem' }}>
            <Link to="/">Home</Link><span>/</span>
            <Link to="/shop">Shop</Link><span>/</span>
            <span style={{ color: 'var(--ink)' }}>Checkout</span>
          </div>

          <h1 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: 'clamp(1.8rem,3vw,2.5rem)', marginBottom: '1rem' }}>Checkout</h1>

          {!paymentReview && !submitting && (
            <div style={{marginBottom:'1.5rem',fontSize:'.88rem',lineHeight:1.55}}>
              <a href={directCartChat(items, nfcBag)} target="_blank" rel="noopener noreferrer"
                onClick={() => trackGrowth('whatsapp')}
                style={{display:'inline-block',paddingBlock:12,color:'#146442',fontWeight:600,textDecoration:'underline'}}>
                Ask about your bag on WhatsApp ↗
              </a>
              <p style={{margin:0}}>No form needed. Check the items and press Send in WhatsApp to chat.</p>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate={payMethod === 'whatsapp'}
            onInvalidCapture={event => {
              // Native required/email checks run before submit, once per invalid field.
              if (event.target === event.currentTarget.querySelector(':invalid')) {
                const panel = event.target.closest('details');
                if (panel) panel.open = true;
                trackGrowth('checkout_validation_failed');
              }
            }}>
            <div className="checkout-columns" style={{ display: 'grid', gridTemplateColumns: '1fr 420px', gap: '3rem', alignItems: 'start' }}>

              {/* ── LEFT ── */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>

                {nfcBag && payMethod === 'whatsapp' ? (
                  <p>Your NFC enquiry opens directly in WhatsApp. You can leave your contact and shipping details out of the draft.</p>
                ) : <>
                {/* Contact */}
                <div>
                  <h2 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: '1.4rem', marginBottom: '1.25rem', paddingBottom: '.75rem', borderBottom: '1px solid var(--sand)' }}>Contact</h2>
                  <div className="checkout-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <Field label="Full Name" name="name" value={form.name} onChange={setField} required placeholder="Aarav Shah" error={errors.name}/>
                    </div>
                    <Field label={payMethod === 'whatsapp' && !reminder ? 'Email (optional)' : 'Email'} name="email" type="email" value={form.email} onChange={setField} required={payMethod !== 'whatsapp' || reminder} placeholder="you@email.com" error={errors.email}/>
                    <Field label="Phone"  name="phone" type="tel"   value={form.phone} onChange={setField} required placeholder="9876543210"    error={errors.phone}/>
                  </div>
                </div>

                {/* Shipping address */}
                {payMethod !== 'whatsapp' && <div>
                  <h2 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: '1.4rem', marginBottom: '1.25rem', paddingBottom: '.75rem', borderBottom: '1px solid var(--sand)' }}>Shipping Address</h2>
                  <div className="checkout-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <Field label="Address Line 1" name="line1" value={form.line1} onChange={setField} required placeholder="Flat / House / Building" error={errors.line1}/>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <Field label="Address Line 2 (optional)" name="line2" value={form.line2} onChange={setField} placeholder="Area / Locality / Landmark"/>
                    </div>
                    <Field label="City"    name="city"    value={form.city}    onChange={setField} required placeholder="Mumbai"      error={errors.city}/>
                    <Field label="State"   name="state"   value={form.state}   onChange={setField} required placeholder="Maharashtra" error={errors.state}/>
                    <Field label="Pincode" name="pincode" value={form.pincode} onChange={setField} required placeholder="400001"      error={errors.pincode}/>
                  </div>
                </div>}

                </>}
                {/* ── Customised gifts: instructions ── */}
                {giftItems.length > 0 && (
                  <div>
                    <div style={{ paddingBottom: '.75rem', borderBottom: '1px solid var(--sand)', marginBottom: '1.1rem' }}>
                      <h2 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: '1.4rem' }}>{giftItems.every(isGravityHolder) ? 'Phone fit for your V2 pre-order' : giftItems.some(isGravityHolder) ? 'Phone fit and gift details' : 'Customise your gift'+(giftItems.length > 1 ? 's' : '')}</h2>
                      <p style={{ fontSize: '.7rem', color: 'var(--stone2)', marginTop: '.25rem' }}>
                        {giftItems.some(isGravityHolder) && <>The V2 stand is a physical pre-order. The images are CAD previews. Testing is pending. Confirm fit and dispatch timing with SNERA before paying. </>}
                        {!giftItems.every(isGravityHolder) && <>Tell us the name, text, photo or design you want. We’ll share a preview on WhatsApp before printing.</>}
                      </p>
                    </div>
                    {giftItems.map(item => (
                      <CustomisationRow key={item.key} item={item} error={errors[`custom_${item.key}`]}
                        onChange={(key, text, later) => { setCustomisation(key, text, later); if (errors[`custom_${key}`]) setErrors(e => ({ ...e, [`custom_${key}`]: '' })); }}/>
                    ))}
                  </div>
                )}

                {/* ── Measurements (clothing only) ── */}
                {payMethod !== 'whatsapp' && apparelItems.length > 0 && (
                <details>
                  <summary style={{cursor:'pointer',paddingBlock:12,borderBottom:'1px solid var(--sand)',marginBottom:12}}>
                    Add clothing measurements (optional)
                  </summary>

                  <MeasurementGuide/>

                  {apparelItems.map(item => (
                    <MeasurementRow key={item.key} item={item} onChange={setMeasurements}/>
                  ))}
                </details>
                )}

                {/* Payment */}
                <div>
                  <h2 style={{ fontFamily: 'var(--serif)', fontWeight: 300, fontSize: '1.4rem', marginBottom: '1.25rem', paddingBottom: '.75rem', borderBottom: '1px solid var(--sand)' }}>Payment</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '.65rem' }}>
                    {[
                      {
                        val: 'razorpay', title: 'Pay Online', badge: 'Recommended',
                        desc: 'Choose UPI, card or net banking in the secure payment window. Available methods depend on your device and bank.',
                        sub: ['UPI','Visa','Mastercard','RuPay','Wallets'],
                      },
                      {
                        val: 'whatsapp', title: nfcBag ? 'Ask on WhatsApp' : 'WhatsApp with a website enquiry', badge: 'Enquiry only',
                        desc: nfcBag ? 'Include your customisation notes in a draft for SNERA Tech.' :
                          'Send SNERA your contact details and bag, then chat on WhatsApp. No shipping address needed.',
                        sub: null,
                        icon: (
                          <svg viewBox="0 0 24 24" style={{ width:15, height:15, fill:'#25D366', flexShrink:0, marginTop:3 }}>
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                            <path d="M12 0C5.373 0 0 5.373 0 12c0 2.125.555 4.122 1.528 5.855L.057 23.882l6.162-1.616A11.94 11.94 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.898 0-3.67-.522-5.181-1.427l-.371-.22-3.851 1.01 1.028-3.748-.242-.386A9.944 9.944 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
                          </svg>
                        ),
                      },
                      // COD shown last, only when enabled via backend/.env → COD_ENABLED=true
                      ...(codEnabled ? [{
                        val: 'cod', title: 'Cash on Delivery', badge: null,
                        desc: 'Pay when your order arrives at your doorstep. Available across India.',
                        sub: null,
                      }] : []),
                    ].map(({ val, title, badge, desc, sub, icon }) => (
                      <label key={val} style={{
                        display: 'flex', alignItems: 'flex-start', gap: '1rem', padding: '1rem 1.25rem',
                        border: `1px solid ${payMethod===val ? (val==='whatsapp'?'#25D366':'var(--ink)') : 'var(--sand)'}`,
                        cursor: 'pointer', background: payMethod===val ? (val==='whatsapp'?'#f0fdf4':'var(--off)') : 'var(--white)', transition: 'all var(--t)',
                      }}>
                        <input type="radio" name="payMethod" value={val} disabled={submitting || !!paymentReview} checked={payMethod===val} onChange={() => { setPayMethod(val); setErrors({}); setEnquiryNote(''); setPaymentFailure(f => f?.stage ? null : f); }} style={{ marginTop: 3, accentColor: val==='whatsapp'?'#25D366':'var(--ink)', flexShrink: 0 }}/>
                        {icon || null}
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', flexWrap:'wrap', alignItems: 'center', gap: '.75rem', marginBottom: '.3rem' }}>
                            <span style={{ fontSize: '.82rem', fontWeight: 500 }}>{title}</span>
                            {badge && <span style={{ fontSize: '.55rem', letterSpacing: '.14em', textTransform: 'uppercase', background: val==='whatsapp'?'#25D366':'var(--ink)', color: 'var(--white)', padding: '.15rem .45rem' }}>{badge}</span>}
                          </div>
                          <p style={{ fontSize: '.75rem', color: 'var(--stone2)', margin: 0, lineHeight: 1.6 }}>{desc}</p>
                          {sub && (
                            <div style={{ display: 'flex', gap: '.45rem', marginTop: '.55rem', flexWrap: 'wrap' }}>
                              {sub.map(p => <span key={p} style={{ fontSize: '.55rem', letterSpacing: '.1em', border: '1px solid var(--sand)', padding: '.15rem .45rem', color: 'var(--stone2)' }}>{p}</span>)}
                            </div>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── RIGHT: Order summary ── */}
              <div style={{ position: 'sticky', top: 'calc(var(--nav-h) + 1.5rem)' }}>
                <div style={{ border: '1px solid var(--sand)', background: 'var(--white)' }}>
                  <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--sand)' }}>
                    <h3 style={{ fontFamily: 'var(--serif)', fontWeight: 400, fontSize: '1.1rem' }}>Order Summary</h3>
                  </div>

                  {/* Items with image + colour */}
                  <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--sand)', display: 'flex', flexDirection: 'column', gap: '.9rem' }}>
                    {items.map(item => (
                      <div key={item.key} style={{ display: 'flex', gap: '.85rem', alignItems: 'flex-start' }}>
                        {/* Product image */}
                        <div style={{ width: 52, height: 70, background: 'var(--off)', flexShrink: 0, overflow: 'hidden', border: '1px solid var(--sand)' }}>
                          {item.image
                            ? <img src={getImageUrl(item.image)} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--serif)', fontSize: '1.5rem', color: 'rgba(28,27,24,.15)' }}>{item.glyph}</div>
                          }
                        </div>

                        {/* Info */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '.8rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: '.2rem' }}>{item.name}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '.12rem' }}>
                            {item.size && <span style={{ fontSize: '.68rem', color: 'var(--stone)' }}>Size: {item.size}</span>}
                            {item.colour && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '.35rem', fontSize: '.68rem', color: 'var(--stone)' }}>
                                {item.colourHex && <span style={{ width: 10, height: 10, borderRadius: '50%', background: item.colourHex, border: '1px solid rgba(0,0,0,.18)', display: 'inline-block', flexShrink: 0 }}/>}
                                {item.colour}
                              </span>
                            )}
                            {item.qty > 1 && <span style={{ fontSize: '.68rem', color: 'var(--stone)' }}>Qty: {item.qty}</span>}
                          </div>
                        </div>

                        <div style={{ fontSize: '.82rem', fontWeight: 600, flexShrink: 0 }}>{fmt(item.price * item.qty)}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{padding:'0 1.5rem'}}><CouponPanel disabled={submitting || !!paymentReview}/></div>
                  {/* Totals */}
                  <div style={{ padding: '1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '.6rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem', color: 'var(--stone2)' }}>
                      <span>Subtotal</span><span>{fmt(total)}</span>
                    </div>
                    {discount > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem', color: 'var(--success)' }}>
                        <span>Discount {couponCode}</span><span>−{fmt(discount)}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.8rem', color: 'var(--stone2)' }}>
                      <span>Shipping</span>
                      <span>{shipping === 0 ? <span style={{ color: 'var(--success)' }}>Free</span> : fmt(shipping)}</span>
                    </div>
                    {payMethod !== 'whatsapp' && (
                      <p style={{fontSize:'.8rem',lineHeight:1.55,margin:0,color:'var(--stone2)'}}>
                        Standard delivery in India typically takes 5–7 business days after dispatch.
                        {' '}<Link to="/shipping-policy" style={{textDecoration:'underline'}}>Shipping details</Link>
                      </p>
                    )}
                    {shipping > 0 && (
                      <p style={{ fontSize: '.65rem', color: 'var(--stone)', borderTop: '1px dashed var(--sand)', paddingTop: '.5rem', margin: 0 }}>
                        Add {fmt(FREE_THRESHOLD - total)} more for free shipping
                      </p>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--sand)', paddingTop: '.75rem', fontSize: '1rem', fontWeight: 600 }}>
                      <span>{quotedTotal != null ? 'Bag estimate' : 'Total'}</span><span>{fmt(grandTotal)}</span>
                    </div>
                  </div>

                  {canAskCod && payMethod === 'razorpay' && (
                    <aside aria-label="Partial cash on delivery" style={{margin:'0 1.5rem 1rem',padding:14,border:'1px solid #ccdace',borderRadius:10,background:'#f1f7ef',lineHeight:1.55,fontSize:14}}>
                      <strong>Prefer partial cash on delivery?</strong>
                      <p>Standard physical items only. Pay 50% in advance and the balance on delivery. A ₹50 COD fee applies in addition to the online total. Confirm eligibility and the final amount with SNERA before paying.</p>
                      <a style={{display:'inline-block',paddingBlock:12,color:'#146442',textDecoration:'underline'}} target="_blank" rel="noopener noreferrer"
                        href={whatsAppLink('Hi SNERA, can you confirm partial COD for these standard items (50% advance, balance on delivery, ₹50 extra)?\n' + items.map(i => [i.name, i.size, i.colour, '×'+i.qty].filter(Boolean).join(' · ')).join('\n').slice(0,850))}
                        onClick={()=>trackGrowth('whatsapp')}>Ask about partial COD on WhatsApp</a>
                      <p>This opens a draft. Press Send and wait for confirmation. The Pay button below is for full online payment.</p>
                    </aside>
                  )}
                  {payMethod !== 'cod' && !(nfcBag && payMethod === 'whatsapp') && (
                    <label style={{display:'flex',alignItems:'flex-start',gap:'.55rem',padding:'0 1.5rem 1rem',fontSize:'.78rem',lineHeight:1.55}}>
                      <input type="checkbox" aria-label="Checkout email reminder" checked={reminder}
                        disabled={submitting} onChange={changeReminder} style={{marginTop:3, accentColor:'var(--accent)'}}/>
                      Email me once if checkout is unfinished after 30 minutes of inactivity. Copy the SNERA team.
                    </label>
                  )}
                  {paymentFailure?.stage === 'order' && !paymentReview && (
                    <div role="alert" style={{padding:'0 1.5rem 1rem',fontSize:'.88rem',lineHeight:1.6}}>
                      <p>{paymentFailure.advice}</p>
                      <button className="btn btn-ghost" type="button" onClick={() => dispatch({type:'OPEN'})}>Review bag</button>
                      <a href={directCartChat(items, nfcBag)} target="_blank" rel="noopener noreferrer"
                        style={{display:'block',paddingBlock:10,color:'#146442',textDecoration:'underline'}}
                        onClick={() => trackGrowth('whatsapp')}>Ask SNERA for checkout help</a>
                    </div>
                  )}
                  {reviewingTotal && (
                    <div role="alert" style={{padding:'0 1.5rem 1rem',fontSize:'.88rem',lineHeight:1.6}}>
                      <strong>Updated total: {fmt(quotedTotal)}</strong>
                      <p>Check this total before paying. You can also review the items in your bag.</p>
                      <button type="button" className="btn btn-ghost" onClick={() => dispatch({type:'OPEN'})}>Review bag</button>
                    </div>
                  )}
                  {paymentFailure && !paymentFailure.stage && !paymentReview && (
                    <div role="alert" style={{ padding:'0 1.5rem 1rem', fontSize:'.85rem', lineHeight:1.6 }}>
                      <p><strong>Payment help{paymentFailure.orderNumber && ' · Order ' + paymentFailure.orderNumber}</strong></p>
                      <p>{paymentFailure.advice}</p>
                      <p>If no money was debited, the retry button reopens this order so you can choose another payment method.</p>
                      <p>If money was debited, do not pay again. Please <Link to="/contact">contact SNERA</Link> {paymentFailure.orderNumber ? 'with this order number' : 'for help'}.</p>
                      {paymentFailure.orderNumber && <Link to={`/track-order?order=${encodeURIComponent(paymentFailure.orderNumber)}`} style={{textDecoration:'underline'}}>Check order status</Link>}
                      <a style={{display:'block',paddingBlock:10,fontWeight:600,textDecoration:'underline'}}
                        href={(nfcBag ? nfcWhatsAppLink : whatsAppLink)('Hi SNERA, please help me check payment' + (paymentFailure.orderNumber ? ' for order ' + paymentFailure.orderNumber : ' at checkout') + ' before I try again.')}
                        target="_blank" rel="noopener noreferrer" onClick={()=>trackGrowth('whatsapp')}>Get payment help on WhatsApp</a>
                    </div>
                  )}
                  {paymentReview && (
                    <div role="alert" style={{ padding:'0 1.5rem 1rem', lineHeight:1.6 }}>
                      {recheckPayment.current
                        ? <>We could not confirm payment for order <strong>{paymentReview}</strong> yet. Do not pay again. You can safely recheck this payment.
                          <button type="button" className="btn btn-ghost" disabled={submitting} onClick={() => recheckPayment.current?.()}>Recheck payment</button></>
                        : paymentFailure?.stage === 'review'
                          ? <>We cannot confirm whether order <strong>{paymentReview}</strong> is safe to pay. Do not pay again. Check its status first.</>
                          : <>Payment is already recorded for order <strong>{paymentReview}</strong>. Do not pay again.</>}
                      <p><Link to={`/track-order?order=${encodeURIComponent(paymentReview)}`} style={{textDecoration:'underline'}}>Check order status</Link>
                        {' or '}<Link to="/contact" style={{textDecoration:'underline'}}>contact SNERA</Link> with your order number.</p>
                    </div>
                  )}
                  {enquiryNote && (
                    <p role="status" style={{ marginBottom: '1rem', fontSize: '.85rem', lineHeight: 1.5 }}>{enquiryNote}</p>
                  )}
                  {/* CTA */}
                  <div style={{ padding: '0 1.5rem 1.5rem' }}>
                    <button
                      type="submit" disabled={submitting || needsReview || Boolean(paymentReview)}
                      className="btn btn-dark"
                      style={{
                        width: '100%', justifyContent: 'center', opacity: submitting ? .7 : 1, fontSize: '.68rem',
                        ...(payMethod === 'whatsapp' ? { background: '#25D366', borderColor: '#25D366' } : {}),
                      }}
                    >
                      {submitting ? 'Processing...'
                        : payMethod === 'cod'       ? `Place Order · ${fmt(grandTotal)}`
                        : payMethod === 'whatsapp'  ? `Continue on WhatsApp →`
                        : reviewingTotal ? `Accept total and pay ${fmt(quotedTotal)} →`
                        : paymentFailure ? `Try again · Pay ${fmt(quotedTotal ?? grandTotal)} →` : `Pay ${fmt(grandTotal)} →`}
                    </button>
                    <p style={{ fontSize: '.62rem', color: 'var(--stone)', textAlign: 'center', marginTop: '.75rem' }}>
                      {payMethod === 'razorpay' && 'Secure payment via Razorpay. For UPI, select your app, approve in the app, then return here. You can also choose card or net banking if available.'}
                      {payMethod === 'cod'       && '📦 Pay on delivery · No advance required'}
                      {payMethod === 'whatsapp'  && 'Your bag stays saved. No order will be placed.'}
                    </p>
                  </div>
                </div>

                {/* Trust */}
                <div style={{ display: 'flex', justifyContent: 'center', gap: '1.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '.58rem', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--stone)' }}>Secure Payment</span>
                  <Link to="/refund-policy" style={{ fontSize: '.58rem', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--stone)', textDecoration: 'underline' }}>Return policy</Link>
                  <Link to="/contact" style={{ fontSize: '.58rem', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--stone)', textDecoration: 'underline' }}>Order support</Link>
                </div>
              </div>
            </div>
          </form>
          <div style={{ height: '4rem' }}/>
        </div>
      </div>

      <style>{`
        .checkout-columns>div { min-width:0; overflow-wrap:anywhere }
        .checkout-columns input,.checkout-columns textarea { scroll-margin-top:calc(var(--nav-h) + 16px) }
        @media(max-width:900px){
          .checkout-columns{grid-template-columns:minmax(0,1fr)!important}
          .checkout-columns>div:last-child{position:relative!important;top:0!important}
          .checkout-columns .form-input,.checkout-columns textarea { font-size:16px!important; min-width:0 }
        }
        @media(max-width:480px){
          .checkout-fields,.checkout-measure-guide { grid-template-columns:minmax(0,1fr)!important }
          .checkout-measure-guide svg { max-width:200px; margin:auto }
          .meas-grid{grid-template-columns:repeat(2,1fr)!important}
        }
      `}</style>

      {/* ── WhatsApp confirm modal ── */}
      {showWaConfirm && (
        <div style={{
          position:'fixed', inset:0, background:'rgba(28,27,24,.55)', backdropFilter:'blur(4px)',
          zIndex:200, display:'flex', alignItems:'center', justifyContent:'center', padding:'1rem',
        }}>
          <div style={{ background:'var(--white)', maxWidth:420, maxHeight:'90dvh', overflowY:'auto', overflowWrap:'anywhere', width:'100%', padding:'clamp(1rem, 5vw, 2rem)', border:'1px solid var(--sand)' }}>
            <div style={{ display:'flex', alignItems:'center', gap:'.75rem', marginBottom:'1rem' }}>
              <svg viewBox="0 0 24 24" style={{ width:28, height:28, fill:'#25D366', flexShrink:0 }}>
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                <path d="M12 0C5.373 0 0 5.373 0 12c0 2.125.555 4.122 1.528 5.855L.057 23.882l6.162-1.616A11.94 11.94 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.898 0-3.67-.522-5.181-1.427l-.371-.22-3.851 1.01 1.028-3.748-.242-.386A9.944 9.944 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
              </svg>
              <h3 style={{ fontFamily:'var(--serif)', fontWeight:300, fontSize:'1.2rem' }}>WhatsApp enquiry</h3>
            </div>

            <p style={{ fontSize:'.8rem', color:'var(--stone2)', lineHeight:1.75, marginBottom:'1.25rem' }}>
              {nfcBag ? 'Your bag and customisation notes will open in a WhatsApp draft for SNERA Tech at ' + NFC_TECH_LABEL + '. ' :
                'SNERA will receive your contact and bag details, including customisation notes. '}
              Press Send in WhatsApp to start the chat. No order will be placed.
            </p>

            {/* Order preview */}
            <div style={{ background:'var(--off)', border:'1px solid var(--sand)', padding:'.85rem 1rem', marginBottom:'1.25rem', fontSize:'.75rem', lineHeight:1.8, color:'var(--stone2)', fontFamily:'monospace' }}>
              {items.map(i => (
                <div key={i.key}>• {i.name}{[i.size, i.colour].filter(Boolean).length ? ` (${[i.size, i.colour].filter(Boolean).join(', ')})` : ''} × {i.qty} — {fmt(i.price*i.qty)}</div>
              ))}
              <div style={{ borderTop:'1px solid var(--sand)', marginTop:'.5rem', paddingTop:'.5rem', fontWeight:600, color:'var(--ink)' }}>
                {discount > 0 && <div>{couponCode} · −{fmt(discount)}</div>}
                Total: {fmt(grandTotal)}
              </div>
            </div>

            <div style={{ display:'flex', flexWrap:'wrap', gap:'.75rem' }}>
              <button
                className="btn btn-ghost"
                style={{ flex:1, fontSize:'.7rem' }}
                onClick={() => setShowWaConfirm(false)}
              >
                Cancel
              </button>
              <button
                className="btn btn-dark"
                style={{ flex:2, fontSize:'.7rem', background:'#25D366', borderColor:'#25D366', justifyContent:'center' }}
                onClick={() => handleWhatsApp()}
                disabled={submitting}
              >
                Open WhatsApp →
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

