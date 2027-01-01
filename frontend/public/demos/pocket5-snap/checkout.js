// Standalone Pocket 5 page. Only the backend can authorise a download.
(function () {
  'use strict';
  const el = id => document.getElementById('p5-' + id);
  const buy = el('buy'), world = el('world'), offer = el('offer'), consent = el('accept');
  const pay = el('pay'), save = el('save'), check = el('check'), retry = el('retry');
  const status = el('status'), reference = el('reference');
  if (![buy, world, offer, consent, pay, save, check, retry, status, reference].every(Boolean)) return;
  // Use the same on-demand animation from both gallery and product copy.
  el('play')?.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const radio = document.getElementById('view-gif');
    const frame = document.getElementById('gif-frame');
    if (!radio || !frame) return;
    event.preventDefault();
    radio.checked = true;
    radio.focus({preventScroll:true});
    frame.scrollIntoView({block:'nearest'});
  });
  el('stop')?.addEventListener('click', () => {
    const first = document.getElementById('view-closed');
    if (first) { first.checked = true; first.focus({preventScroll:true}); }
  });
  const base = 'https://api.snera.in/api/stl-kit/pocket5-snap';
  const file = 'SNERA-Pocket5-Snap-04mm.zip';
  const price = 300, licence = 'personal';
  const size = Number(buy.dataset.bytes), digest = buy.dataset.digest;
  const storage = 'snera_pocket5_snap_stl_v1', week = 7 * 86400000;
  const isIndia = () => window.SneraMarket?.isInternational?.() === false;
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const validRef = value => typeof value === 'string' && /^STL-[A-F0-9]{24}$/.test(value);
  const validOrder = value => typeof value === 'string' && /^order_[A-Za-z0-9]{1,64}$/.test(value);
  const validHex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  let current = null, active = null, attempt = null;
  let ready = false, busy = false, checking = false, storageError = false;
  const messages = {
    PAYMENT_PENDING: 'Payment is still processing. Wait a few minutes, then recheck. Do not pay again.',
    PAYMENT_REQUIRED: 'Payment has not been confirmed. If debited, do not pay again. Recheck here or contact SNERA.',
    EXPIRED: 'The seven-day download window has ended. Ask SNERA for help with your reference.',
    REVIEW: 'Contact SNERA to check your order. Do not pay again.',
    INVALID: 'We could not confirm the payment details. Recheck here or contact SNERA. Do not pay again.',
    NOT_FOUND: 'Order not found. If you paid, contact SNERA with your receipt. Do not pay again.',
    LICENCE_CHANGED: 'The licence has changed. Please contact SNERA before proceeding.',
    BUSY: 'Your order is being prepared. Wait a moment and try again.',
    RATE_LIMIT: 'Please wait a minute before trying again.',
    UNAVAILABLE: 'Checkout is unavailable. Retry later or ask SNERA on WhatsApp. If you paid, only recheck payment.',
    STORAGE: 'This browser cannot save your download access. Allow session storage in a regular browser before paying.',
    ZIP: 'We could not verify the ZIP. Recheck payment to download again, or contact SNERA. Do not pay again.',
    GATEWAY: 'Razorpay could not open. Check your connection or use your regular browser before paying.'
  };
  const issue = code => Object.assign(new Error('Pocket 5 checkout'), {kitCode:code});
  const expired = () => !!current && Date.now() - current.created >= week;
  const held = () => !!(current?.hold || current?.signed || current?.delivered);
  const canPay = () => isIndia() && ready && !storageError && !expired() && !held();

  // Only an opaque recovery token and the order identifiers belong in this tab.
  // A payment signature is sent directly to the server and never persisted.
  function restore() {
    try {
      const raw = sessionStorage.getItem(storage);
      if (raw === null) return;
      const s = JSON.parse(raw);
      if (!validHex(s?.token) || s.licence !== licence || !Number.isSafeInteger(s.created) || s.created <= 0 ||
          ((s.reference != null || s.orderId != null) && (!validRef(s.reference) || !validOrder(s.orderId)))) {
        throw issue('STORAGE');
      }
      current = s;
    } catch { storageError = true; }
  }
  function remember(next) {
    current = next;
    try {
      const value = JSON.stringify(current);
      sessionStorage.setItem(storage, value);
      if (sessionStorage.getItem(storage) === value) return true;
    } catch { /* Keep in-memory recovery possible if the browser now refuses writes. */ }
    storageError = true;
    return false;
  }
  function draw(note) {
    const domestic = isIndia(), allow = canPay();
    buy.hidden = !domestic && !current?.reference;
    world.hidden = domestic && (ready || checking) && !storageError;
    offer.hidden = pay.hidden = !allow;
    consent.disabled = busy || !allow;
    pay.disabled = !allow || busy || !consent.checked;
    pay.textContent = current?.reference ? 'Retry original order · ₹300' : 'Buy STL kit · ₹300';
    check.hidden = !current?.reference || expired();
    check.disabled = busy;
    check.textContent = current?.delivered ? 'Download again' : 'Recheck payment & download';
    retry.hidden = !domestic || ready || checking || storageError || expired() || held();
    retry.disabled = busy;
    reference.hidden = !current?.reference;
    reference.textContent = current?.reference ? 'Order reference ' + current.reference : '';
    save.hidden = !active || expired();
    if (expired()) status.textContent = messages.EXPIRED;
    else if (storageError && !current?.reference) status.textContent = messages.STORAGE;
    else if (note !== undefined) status.textContent = note;
  }
  function finish(note) {
    busy = false;
    draw(note);
  }
  function fail(error) {
    const code = error.kitCode;
    if (current) {
      if (code === 'PAYMENT_REQUIRED' && !current.signed && !current.delivered) {
        remember({...current, hold:false});
      } else if (['REVIEW','INVALID','PAYMENT_PENDING','EXPIRED','LICENCE_CHANGED','NOT_FOUND'].includes(code)) {
        remember({...current, hold:true});
      }
    }
    if (code === 'UNAVAILABLE' || code === 'LICENCE_CHANGED') ready = false;
    finish(messages[code] || 'Connection interrupted. Try again here. If you paid, only recheck payment.');
  }
  async function request(path, body, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(base + path, {
        signal:controller.signal, cache:'no-store', redirect:'error', credentials:'omit',
        referrerPolicy:'strict-origin',
        ...(body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {})
      });
      if (res.status === 429) throw issue('RATE_LIMIT');
      const type = res.headers.get('content-type') || '';
      if (!res.ok) {
        const problem = /^application\/json\b/i.test(type) ? await res.json() : {};
        throw issue(problem?.code || 'UNAVAILABLE');
      }
      if (path !== '/download') return await res.json();
      if (res.status !== 200 || !/^application\/zip(?:;|$)/i.test(type)) throw issue('ZIP');
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length !== size || bytes[0] !== 80 || bytes[1] !== 75 || bytes[2] !== 3 || bytes[3] !== 4) throw issue('ZIP');
      if (window.crypto?.subtle && hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))) !== digest) throw issue('ZIP');
      return new Blob([bytes], {type:'application/zip'});
    } finally { clearTimeout(timer); }
  }
  async function availability() {
    if (busy || checking || !isIndia() || storageError || expired()) return draw();
    checking = true;
    draw(current?.reference ? 'Recheck payment here to recover your ZIP. Do not pay again.' : 'Checking download availability…');
    try {
      const data = await request('/status', null, 10000);
      ready = data?.available === true && data.price === price && data.licence === licence &&
        validHex(digest) && Number.isSafeInteger(size) && size > 4;
    } catch { ready = false; }
    checking = false;
    const schema = document.getElementById('product-data');
    if (schema) {
      const data = JSON.parse(schema.textContent);
      const item = data['@graph'].find(x => x['@type'] === 'Product');
      if (item?.offers) {
        if (ready) item.offers.availability = 'https://schema.org/InStock';
        else delete item.offers.availability;
        schema.textContent = JSON.stringify(data);
      }
    }
    // A customer may already have started a recheck while status was loading.
    draw(busy || active ? undefined : current?.reference ? 'Use this tab for up to seven days from order creation. If you paid, recheck here. Do not pay again.' :
      ready ? 'After payment is verified your ZIP downloads here. Recheck in this tab for up to seven days from order creation.' : messages.UNAVAILABLE);
  }
  function clearZip() {
    if (!active) return;
    clearTimeout(active.timer);
    URL.revokeObjectURL(active.url);
    active = null;
    save.hidden = true;
    save.removeAttribute('href');
  }
  save.addEventListener('click', event => {
    if (active && Date.now() < active.until && !expired() && save.href === active.url) return;
    event.preventDefault();
    clearZip();
    draw('Tap Download again to request another copy.');
  });
  async function deliver(proof) {
    if (busy || expired() || !current?.reference) return draw();
    busy = true;
    attempt = null;
    clearZip();
    draw('Checking payment and preparing your ZIP. Keep this tab open.');
    try {
      const body = {token:current.token};
      if (proof !== undefined) {
        if (proof?.razorpay_order_id !== current.orderId || !/^pay_[A-Za-z0-9]{1,64}$/.test(proof.razorpay_payment_id) ||
            !validHex(proof.razorpay_signature)) throw issue('INVALID');
        body.razorpay_order_id = proof.razorpay_order_id;
        body.razorpay_payment_id = proof.razorpay_payment_id;
        body.razorpay_signature = proof.razorpay_signature;
      }
      const blob = await request('/download', body, 300000);
      const stored = remember({...current, signed:true, delivered:true, hold:true});
      active = {url:URL.createObjectURL(blob), until:Date.now() + 90000};
      active.timer = setTimeout(() => {
        clearZip();
        draw('Payment verified. Tap Download again if you need a fresh copy.');
      }, 90000);
      save.href = active.url;
      save.download = file;
      finish('Payment verified. Check your downloads or tap Save ZIP within 90 seconds.' +
        (stored ? '' : ' Save your reference now. This browser could not keep your download details.'));
      try { save.click(); } catch { /* An explicit tap remains available. */ }
    } catch (error) { fail(error); }
  }
  function gateway() {
    if (typeof window.Razorpay === 'function') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      function done() {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        if (typeof window.Razorpay === 'function') resolve();
        else { script.remove(); reject(issue('GATEWAY')); }
      }
      const timer = setTimeout(done, 15000);
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = script.onerror = done;
      document.body.appendChild(script);
    });
  }
  async function start() {
    if (busy || !canPay() || !consent.checked) return draw();
    busy = true;
    draw('Preparing secure checkout…');
    try {
      if (!current) {
        const token = hex(crypto.getRandomValues(new Uint8Array(32)));
        if (!remember({token, licence, created:Date.now()})) throw issue('STORAGE');
      } else if (!remember(current)) throw issue('STORAGE');
      await gateway();
      if (!canPay()) return finish('');
      const order = await request('/order', {token:current.token, licence}, 20000);
      if (order?.amount !== price * 100 || typeof order.paid !== 'boolean' ||
          !validRef(order.reference) || !validOrder(order.orderId) ||
          (!order.paid && !/^rzp_live_[A-Za-z0-9]+$/.test(order.key)) ||
          (current.reference && (current.reference !== order.reference || current.orderId !== order.orderId))) throw issue('REVIEW');
      // Persist the hold BEFORE checkout. Only a server-confirmed unpaid
      // response may unlock a retry, and it must reuse the original order.
      const stored = remember({...current, orderId:order.orderId, reference:order.reference, signed:order.paid, hold:true});
      if (order.paid) { busy = false; return deliver(); }
      if (!stored) return finish('Save your reference and contact SNERA. Your browser could not keep your order details.');
      if (!isIndia() || expired()) return finish('Return to your original checkout to recheck this order.');
      const marker = {};
      attempt = marker;
      draw('Complete payment in Razorpay. After approval return here. If needed reload this tab and recheck payment. Do not pay again.');
      const modal = new window.Razorpay({
        name:'SNERA', description:'Pocket 5 snap-fit organiser · Personal STL download',
        key:order.key, order_id:order.orderId, amount:order.amount, currency:'INR', retry:{enabled:false},
        handler(proof) {
          if (attempt !== marker) return;
          attempt = null;
          remember({...current, signed:true, hold:true});
          busy = false;
          return deliver(proof || null);
        },
        modal:{ondismiss() {
          if (attempt === marker) finish(marker.failure || 'Checkout closed. Recheck before retrying. If debited, do not pay again.');
        }}
      });
      modal.on('payment.failed', () => {
        if (attempt !== marker) return;
        marker.failure = 'Payment attempt unsuccessful. Recheck here first. If debited, do not pay again.';
        finish(marker.failure);
      });
      modal.open();
    } catch (error) { attempt = null; fail(error); }
  }
  consent.checked = false;
  consent.addEventListener('change', () => draw());
  pay.addEventListener('click', start);
  retry.addEventListener('click', availability);
  check.addEventListener('click', () => deliver());
  window.addEventListener('pagehide', clearZip);
  window.addEventListener('pageshow', e => {
    if (e.persisted) {
      if (!busy) restore();
      if (isIndia() && !ready && !busy) availability();
      else draw(current?.delivered ? 'Recheck payment for another copy of your ZIP.' : undefined);
    }
  });
  restore();
  draw(current?.reference ? 'Recheck your existing order here. Do not pay again.' : '');
  if (isIndia()) availability();
})();
