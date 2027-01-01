import cubeKit from '../data/cubeKit.json';
import React, { useEffect, useRef, useState } from 'react';
import API from '../utils/api';
import { trackGrowth } from '../utils/growth';
import gravityKit from '../data/gravityKit.json';
import './StlKit.css';

// A separate closure keeps payment recovery and download names isolated by kit.
function createCheckout(kind) {
const cube = kind === 'cube';
const gravity = kind === 'gravity';
const STORAGE = cube ? 'snera_cube_v3_stl_v1' : gravity ? 'snera_gravity_v2_stl_v1' : 'snera_chalisa_stl_v1';
const WEEK = 7 * 86400000;
// Same immutable release as backend/routes/stlKit.js, which verifies its SHA-256.
const KIT_BYTES = cube ? 9701306 : gravity ? 3804320 : 16755579;
const base = cube ? '/stl-kit/chalisa-cube-v3' : gravity ? '/stl-kit/gravity-v2' : '/stl-kit';
const price = cube ? cubeKit.price : gravity ? gravityKit.price : 250;
const ZIP_NAME = cube ? 'SNERA-Chalisa-Cube-V3-04mm.zip' : gravity ? 'SNERA-Gravity-V2.zip' : 'SNERA-Hanuman-Chalisa-STL-Kit.zip';
const SAVE_MS = 90000;
const TERMS = {
  personal: 'Print for yourself or give finished prints as gifts. Selling prints requires separate permission.',
  'commercial-print': 'You may print for personal use, give prints as gifts and sell finished physical prints.',
};
const knownLicence = value => Object.prototype.hasOwnProperty.call(TERMS, value);
const offerReady = data => data?.available === true && data.price === price && knownLicence(data.licence) && (!(gravity || cube) || data.licence === 'personal');
const requiresCheck = session => !!(session?.signed || session?.delivered || session?.hold);

function readSession() {
  try {
    const data = JSON.parse(window.sessionStorage.getItem(STORAGE));
    if (data && typeof data.token === 'string' && /^[a-f0-9]{64}$/.test(data.token) && knownLicence(data.licence) &&
        (!data.reference || (typeof data.reference === 'string' && /^STL-[A-F0-9]{24}$/.test(data.reference))) &&
        Number.isSafeInteger(data.created) && data.created > 0) return data;
  } catch { /* Storage is checked again before any order is created. */ }
  return null;
}

function saveSession(session) {
  try {
    const encoded = JSON.stringify(session);
    window.sessionStorage.setItem(STORAGE, encoded);
    return window.sessionStorage.getItem(STORAGE) === encoded;
  } catch { return false; }
}

function newSession(licence) {
  const bytes = window.crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return { token, licence, created: Date.now() };
}

function checkOrder(order, session) {
  return (order?.amount === price * 100 || (!cube && order?.amount === (gravity ? 14900 : 15000) && session.orderId === order.orderId && !!session.reference)) && typeof order.paid === 'boolean' &&
    /^STL-[A-F0-9]{24}$/.test(order.reference) && /^order_[A-Za-z0-9]{1,64}$/.test(order.orderId) &&
    (order.paid || /^rzp_live_[A-Za-z0-9]+$/.test(order.key)) &&
    (!session.reference || session.reference === order.reference) &&
    (!session.orderId || session.orderId === order.orderId);
}

function downloadBody(token, proof) {
  if (!proof) return { token };
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = proof;
  return { token, razorpay_order_id, razorpay_payment_id, razorpay_signature };
}

function zipPayload(response) {
  const bytes = new Uint8Array(response.data);
  if (response.status !== 200 || !/^application\/zip(?:;|$)/i.test(response.headers?.['content-type'] || '') ||
      bytes.length !== KIT_BYTES ||
      bytes[0] !== 80 || bytes[1] !== 75 || bytes[2] !== 3 || bytes[3] !== 4) return null;
  return new Blob([bytes], {type:'application/zip'});
}

function revokeZip(slot) {
  const active = slot.current;
  if (!active) return;
  slot.current = null;
  clearTimeout(active.timer);
  URL.revokeObjectURL(active.url);
}

function downloadZip(url) {
  const link = document.createElement('a');
  link.download = ZIP_NAME;
  link.href = url;
  document.body.appendChild(link);
  try { link.click(); }
  finally { link.remove(); }
}

function errorCode(error) {
  const { status, data } = error.response || {};
  if (status === 429) return 'RATE_LIMIT';
  try {
    if (data instanceof ArrayBuffer && data.byteLength < 8192) return JSON.parse(new TextDecoder().decode(data)).code;
    return data?.code;
  } catch { return undefined; }
}

let loading;
function loadGateway() {
  if (typeof window.Razorpay === 'function') return Promise.resolve(true);
  if (!loading) loading = new Promise(resolve => {
    const script = document.createElement('script');
    const finish = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      const ready = typeof window.Razorpay === 'function';
      if (!ready) script.remove();
      resolve(ready);
    };
    const timer = setTimeout(finish, 15000);
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = script.onerror = finish;
    document.body.appendChild(script);
  }).finally(() => { loading = null; });
  return loading;
}

const problems = {
  PAYMENT_PENDING: 'The bank is processing this payment. Wait a few minutes and recheck here. Do not pay again.',
  PAYMENT_REQUIRED: 'Payment is not confirmed. If you were debited, do not retry payment. Recheck here or contact SNERA.',
  EXPIRED: 'The download window has ended. Contact SNERA with your reference for help.',
  REVIEW: 'Please ask SNERA to check your order. Do not pay again.',
  NOT_FOUND: 'The order could not be found. If you paid, contact SNERA with your receipt.',
  LICENCE_CHANGED: 'The licence has changed. Refresh to check the terms or contact SNERA about your order.',
  BUSY: 'Your order is being prepared. Wait a moment and check again.',
  RATE_LIMIT: 'Please wait a minute before checking again.',
};

function StlKit({onAvailability} = {}) {
  const [offer, setOffer] = useState(null);
  const [session, setSession] = useState(readSession);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [saveUrl, setSaveUrl] = useState('');
  const zipLink = useRef(null);
  const lock = useRef(false);
  const attempt = useRef(null);
  const mounted = useRef(false);
  const licence = session?.licence || offer?.licence;
  const expired = session && Date.now() - session.created >= WEEK;
  const canPay = offerReady(offer) && licence === offer.licence && !expired && !requiresCheck(session);

  // Advertise the same availability buyers see. Leave it unknown if a
  // connection fails or we have not received a status response yet.
  useEffect(() => {
    onAvailability?.(typeof offer?.available === 'boolean' ? offerReady(offer) : undefined);
  }, [offer, onAvailability]);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    async function check() {
      try {
        const { data } = await API.get(base + '/status', {signal:controller.signal, timeout:10000});
        if (!controller.signal.aborted) setOffer(data || {});
      } catch {
        if (!controller.signal.aborted) setOffer({});
      }
    }
    check();
    return () => { mounted.current = false; controller.abort(); revokeZip(zipLink); };
  }, []);

  function remember(next) {
    setSession(next);
    return saveSession(next);
  }

  function clearZip() {
    revokeZip(zipLink);
    setSaveUrl('');
  }

  function guardSave(event) {
    // A backgrounded phone may delay the expiry timer.
    const active = zipLink.current;
    if (active && event.currentTarget.href === active.url && Date.now() < active.until) return;
    event.preventDefault();
    if (!active || Date.now() >= active.until) clearZip();
    setMessage('The quick save link expired. Tap Download again to recheck payment and get another copy.');
  }

  function finish(note) {
    lock.current = false;
    setBusy('');
    setMessage(note);
  }

  function problem(error, current) {
    const code = errorCode(error);
    if (current) {
      if (code === 'LICENCE_CHANGED' && !current.reference && !current.orderId && !requiresCheck(current)) {
        // This customer has not launched checkout. Re-read the new offer on refresh.
        try { window.sessionStorage.removeItem(STORAGE); } catch { /* No payment was started. */ }
        setSession(null);
        setOffer({});
        setAccepted(false);
      }
      else if (code === 'PAYMENT_REQUIRED' && !current.signed && !current.delivered) remember({...current, hold:false});
      else if (['PAYMENT_PENDING','REVIEW','EXPIRED','LICENCE_CHANGED','INVALID'].includes(code)) remember({...current, hold:true});
    }
    finish(problems[code] || 'We could not verify the request. Check your connection and try again. If you paid, recheck here before doing anything else.');
  }

  async function deliver(current, proof) {
    if (!mounted.current) return;
    clearZip();
    setMessage('');
    setBusy('Checking payment and preparing ZIP…');
    try {
      // At 1 Mbps this archive alone takes more than two minutes.
      const response = await API.post(base + '/download', downloadBody(current.token, proof),
        {responseType:'arraybuffer', timeout:300000, onDownloadProgress:({loaded,total})=>{
          if (mounted.current && total === KIT_BYTES && loaded > 0) {
            setBusy('Receiving ZIP… ' + Math.min(100,Math.floor(loaded / total * 100)) + '%. Keep this tab open.');
          }
        }});
      if (!mounted.current) return;
      const file = zipPayload(response);
      if (!file) throw Error('Invalid ZIP response');
      const saved = remember({...current, signed:true, delivered:true});
      // The browser received the verified bytes. A browser download prompt
      // can still be suppressed after an async payment or a UPI app switch.
      if (!current.delivered) trackGrowth('stl_delivered');
      try {
        const active = {url:URL.createObjectURL(file), until:Date.now()+SAVE_MS};
        zipLink.current = active;
        active.timer = setTimeout(()=>{ if (zipLink.current === active) clearZip(); },SAVE_MS);
        setSaveUrl(active.url);
        downloadZip(active.url);
      } catch {
        if (!zipLink.current) return finish('Payment verified. This browser could not prepare the ZIP for saving. Keep this tab open and contact SNERA with your reference. Do not pay again.');
        // A direct tap on the in-memory link is still available.
      }
      finish(saved ? 'Payment verified. Check your downloads. Tap Download again if you need a fresh copy.' :
        'Payment verified. Save your ZIP and reference now. This browser could not save the recovery details.');
    } catch (error) { problem(error, current); }
  }

  async function pay() {
    if (lock.current || !canPay || !accepted || requiresCheck(session)) return;
    lock.current = true;
    setBusy('Preparing secure checkout…');
    setMessage('');
    let current = session;
    try {
      if (!await loadGateway()) return finish('Razorpay could not load. Check your connection or use a regular browser before paying.');
      if (!mounted.current) return finish('');
      if (!current) current = newSession(licence);
      if (Date.now() - current.created >= WEEK) return finish(problems.EXPIRED);
      if (!remember(current)) return finish('This browser cannot save your download access. Enable session storage before paying.');
      const { data } = await API.post(base + '/order', {token:current.token, licence}, {timeout:20000});
      if (!checkOrder(data, current)) return problem({response:{data:{code:'REVIEW'}}}, current);
      const fresh = !current.reference;
      // Persist the hold before opening the modal. A reload, a closed popup or
      // a failed callback can all leave a payment in flight.
      current = {...current, orderId:data.orderId, reference:data.reference, signed:data.paid, hold:true};
      if (!remember(current)) return finish('Save your reference and contact SNERA. The browser could not keep your order details.');
      if (fresh) trackGrowth('stl_order');
      if (data.paid) return deliver(current);
      if (!mounted.current) return finish('');
      const marker = {};
      attempt.current = marker;
      setBusy('Complete payment in Razorpay. After UPI approval, return here. If nothing changes, reload this same tab and tap Recheck payment. Do not pay again.');
      const gateway = new window.Razorpay({
        key:data.key, amount:data.amount, currency:'INR', order_id:data.orderId, name:'SNERA',
        retry:{enabled:false},
        description:cube ? 'Hanuman Chalisa photo cube V3 · STL and 3MF download' : gravity ? 'Gravity phone holder V2 · STL and 3MF files' : 'Hanuman Chalisa mini book · STL download',
        handler:proof => {
          if (attempt.current !== marker) return;
          attempt.current = null;
          // Dismissal may have released the lock before this late UPI callback.
          // Block a concurrent recheck until this delivery finishes.
          lock.current = true;
          const signed = {...current, signed:true};
          remember(signed);
          return deliver(signed, proof);
        },
        modal:{ondismiss:() => {
          if (attempt.current !== marker) return;
          // A delayed success can still arrive until the customer rechecks.
          finish(marker.failure || 'Payment window closed. Recheck payment here before retrying. If you were debited, do not pay again.');
        }},
      });
      gateway.on('payment.failed', event => {
        if (attempt.current !== marker) return;
        if (!marker.failure) trackGrowth('stl_payment_failed');
        const reason = event?.error?.reason;
        const help = reason === 'bank_account_invalid' ? 'Try a different linked account if you were not debited.' :
          reason === 'payment_timed_out' ? 'Payment timed out. Check your bank app before retrying.' :
          'This attempt was unsuccessful. Try another method only if you were not debited.';
        marker.failure = help + ' Recheck payment here before retrying.';
        // With provider retries disabled, a failure may close checkout without
        // a separate dismissal callback. Keep the payment hold and allow a check.
        finish(marker.failure);
      });
      gateway.open();
    } catch (error) {
      attempt.current = null;
      problem(error, current);
    }
  }

  function recheck() {
    if (lock.current || !session) return;
    attempt.current = null;
    lock.current = true;
    setMessage('');
    return deliver(session);
  }

  return <div className="stl-kit">
    {knownLicence(licence) && <p><strong>{licence === 'personal' ? 'Personal licence' : 'Commercial print licence'}</strong>
      {' · '}{TERMS[licence]} You may not share or resell the digital files.</p>}
    {canPay && <>
      <small>Pay through Razorpay and download the ZIP here after confirmation. Save your reference and keep this tab open. You can recover the download in this tab for up to 7 days from order creation.</small>
      <small>Digital delivery costs ₹0. No change-of-mind returns after delivery.
        {' '}<a href="/refund-policy#digital-kit" target="_blank" rel="noopener noreferrer">File help and refunds</a></small>
      <small className="stl-kit-phone">Using Instagram or Facebook? Open this page in your regular browser before paying. Return to the same tab after UPI approval.</small>
      <label><input type="checkbox" checked={accepted} disabled={!!busy} onChange={e=>setAccepted(e.target.checked)}/>
        <span>I agree to the licence and understand I’m buying digital files only.</span></label>
    </>}
    {!offer && !session && <small role="status">Checking download availability…</small>}
    {offer && !offerReady(offer) && !session && <small role="status">Online purchase is currently unavailable. Ask SNERA on WhatsApp for help.</small>}
    {session?.reference && <p>Order reference <strong>{session.reference}</strong></p>}
    {expired && <small role="alert">{problems.EXPIRED}</small>}
    <div className="stl-kit-actions">
      {saveUrl && session?.delivered && !expired && <a className="stl-kit-save" href={saveUrl} download={ZIP_NAME}
        onClick={guardSave} target="_blank" rel="noopener noreferrer">Save ZIP</a>}
      {session && !expired && <button type="button" className={canPay || saveUrl ? 'stl-kit-secondary' : ''} disabled={!!busy} onClick={recheck}>
        {session.delivered ? 'Download again' : 'Recheck payment & download'}
      </button>}
      {canPay && <button type="button" disabled={!accepted || !!busy} onClick={pay}>
        {session?.reference ? 'Retry original order' : (cube ? 'Buy V3 files · ₹' + price : gravity ? 'Buy V2 files · ₹' + price : 'Buy STL kit · ₹250')}
      </button>}
    </div>
    {saveUrl && !expired && <small>Download didn’t start? Tap Save ZIP within 90 seconds to save the copy already on this device.</small>}
    {session && !session.delivered && !expired && <small>Already paid? Recheck above. Do not pay again. For help, share only your order reference with SNERA.</small>}
    <div role="status" aria-live="polite">{message || busy}</div>
    {!gravity && !cube && session?.delivered && !expired && <KitReview token={session.token}/>}
  </div>;
}

return StlKit;
}
const StlKit = createCheckout('book');
export default StlKit;
export const GravityCheckout = createCheckout('gravity');

function KitReview({token}) {
  const [note,setNote] = useState('');
  const [submitted,setSubmitted] = useState(false);
  const sending = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (sending.current || submitted) return;
    const fields = new FormData(event.currentTarget);
    sending.current = true;
    setNote('Sending review…');
    try {
      const {data} = await API.post('/stl-kit/reviews', {
        token, author:fields.get('author'), stars:Number(fields.get('stars')),
        text:fields.get('text'), consent:fields.has('consent')
      }, {timeout:15000});
      if (data?.submitted !== true) throw Error('Review not confirmed');
      setSubmitted(true);
      setNote('Thank you. Your review is awaiting moderation.');
    } catch (error) {
      const code = error.response?.data?.code;
      if (code === 'ALREADY_REVIEWED') {
        setSubmitted(true);
        setNote('We already received a review for this purchase.');
      } else if (code === 'INVALID' || error.response?.status === 413) {
        setNote('Check the name and rating. Use 10–200 characters for your review and leave out links, order references and contact details.');
      } else if (code === 'EXPIRED') {
        setNote('The review window for this purchase has closed.');
      } else {
        setNote('We couldn’t confirm your review. Please try again later. No further payment is needed.');
      }
    } finally { sending.current = false; }
  }
  if (submitted) return <p role="status">{note}</p>;
  return <details className="stl-kit-review">
    <summary>Review the digital kit</summary>
    <form onSubmit={submit}>
      <label>Public name
        <input name="author" required minLength={2} maxLength={40} autoComplete="off" placeholder="First name or nickname"/>
      </label>
      <label>Rating
        <select required name="stars" defaultValue="">
          <option value="">Choose a rating</option>
          {[1,2,3,4,5].map(n=><option key={n} value={n}>{n} out of 5</option>)}
        </select>
      </label>
      <label>How was the download or print?
        <textarea name="text" required rows={4} minLength={10} maxLength={200}
          placeholder="10–200 characters. Leave out contact details, order references and links."/>
      </label>
      <label><input type="checkbox" name="consent" required/>
        <span>SNERA may publish my public name, rating and review after moderation.</span>
      </label>
      <button className="stl-kit-secondary" type="submit" disabled={note==='Sending review…'}>Submit review</button>
      <div role="status">{note}</div>
    </form>
  </details>;
}

export const CubeCheckout = createCheckout('cube');
