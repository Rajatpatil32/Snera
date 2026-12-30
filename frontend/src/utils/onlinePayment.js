let razorpayLoading;
export function loadRazorpay() {
  if (typeof window.Razorpay === 'function') return Promise.resolve(true);
  if (razorpayLoading) return razorpayLoading;

  razorpayLoading = new Promise(resolve => {
    const script = document.createElement('script');
    script.id = 'rzp-script';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    const finish = () => {
      clearTimeout(timeout);
      script.onload = script.onerror = null;
      const ready = typeof window.Razorpay === 'function';
      if (!ready) script.remove();
      razorpayLoading = null;
      resolve(ready);
    };
    const timeout = setTimeout(finish, 15000);
    script.onload = script.onerror = finish;
    document.body.appendChild(script);
  });
  return razorpayLoading;
}

// This tab hint is not a credential. Do not persist the form, contact,
// order database ID, gateway key or signed payment response.
const PENDING_KEY = 'snera_pending_store_order_v1';
const validNumber = value => typeof value === 'string' && /^SNR\d{5,16}$/.test(value);
const WEEK = 7 * 86400000;

export function readPendingOrder() {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(PENDING_KEY));
    const age = Date.now() - value?.at;
    if (validNumber(value?.number) && Number.isSafeInteger(value.at) && age >= 0 && age < WEEK) return value.number;
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch { /* Storage is optional. */ }
  return '';
}

export function rememberPendingOrder(number) {
  if (!validNumber(number)) return;
  try { window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({number, at: Date.now()})); }
  catch { /* Buyers can still use Track Order manually. */ }
}

export function forgetPendingOrder(number) {
  try {
    if (readPendingOrder() === number) window.sessionStorage.removeItem(PENDING_KEY);
  } catch { /* Private browsing. */ }
}

export function paymentAdvice(reason) {
  if (reason === 'bank_account_invalid') return 'The selected bank account could not be used. If no money was debited, try another linked bank account or another available payment method, such as a different UPI app, card or net banking.';
  if (reason === 'payment_timed_out') return 'This payment attempt timed out before confirmation. If no money was debited, retry the same order, complete the approval promptly in your payment app and return here, or choose card or net banking if available.';
  return 'This payment attempt was not completed. If no money was debited, retry the same order or choose another payment method.';
}

// Operational hints only; independent of optional marketing analytics.
export function reportPaymentActivity(api, token, stage) {
  if (typeof token !== 'string' || !token || !['opened','closed','failed','review'].includes(stage)) return;
  try {
    // Keepalive lets a dismissal on a navigating mobile page reach the server.
    if (typeof window.fetch === 'function' && typeof api.getUri === 'function') {
      window.fetch(api.getUri({url:'/orders/payment/activity'}), {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token,stage}), keepalive:true, credentials:'omit',
      }).catch(()=>{});
    } else {
      Promise.resolve(api.post('/orders/payment/activity',{token,stage},{timeout:5000})).catch(()=>{});
    }
  } catch { /* A diagnostic must never prevent checkout or confirmation. */ }
}

export function canResume(order) {
  return validNumber(order?.orderNumber) && order.status === 'pending' &&
    ['pending','failed'].includes(order.onlinePaymentStatus) &&
    Number.isSafeInteger(order.resumeAmount) && order.resumeAmount > 0;
}

// A single-use controller per verified tracking result. A retry needs a new
// lookup. A dismissed modal can still deliver a signed response.
export function recoveryAttempt(order, api, update, active) {
  let started = false, signed = false, closed = false;
  function publish(phase, message) {
    if (active()) update({phase, message});
  }
  return async function resume(noDebit) {
    if (started || noDebit !== true || !active() || !canResume(order) || !order.reviewContact) return;
    started = true;
    publish('busy', 'Checking this order with Razorpay…');
    try {
      if (!(await loadRazorpay()) || !active()) throw Error('Checkout unavailable');
      const { data } = await api.post('/orders/payment/resume',
        {orderNumber:order.orderNumber, contact:order.reviewContact}, {timeout:15000});
      if (!active()) return;
      if (data?.amount !== order.resumeAmount || data.currency !== 'INR' ||
          !/^order_[A-Za-z0-9]{1,64}$/.test(data.id) || !/^[a-f\d]{24}$/i.test(data.orderId) ||
          !/^rzp_(live|test)_[A-Za-z0-9]+$/.test(data.key)) throw Error('Order changed');
      const report = stage => reportPaymentActivity(api, data.diagnosticToken, stage);
      const rzp = new window.Razorpay({
        order_id:data.id, amount:data.amount, currency:'INR', key:data.key,
        name:'SNERA', description:'Order ' + order.orderNumber, retry:{enabled:false},
        theme:{color:'#1C1B18'},
        method:{upi:true,card:true,netbanking:true,wallet:true},
        modal:{ondismiss() {
          if (signed || closed) return;
          closed = true;
          report('closed');
          publish('review', 'Payment window closed. Check your bank app and refresh the order status below.');
        }},
        async handler(response) {
          if (signed) return;
          signed = true;
          report('review');
          publish('busy', 'Checking payment. Do not pay again.');
          try {
            if (response?.razorpay_order_id !== data.id ||
                !response.razorpay_signature || !response.razorpay_payment_id) throw Error('Check payment');
            const proof = {
              orderId:data.orderId, razorpayOrderId:data.id,
              razorpayPaymentId:response.razorpay_payment_id,
              razorpaySignature:response.razorpay_signature,
            };
            let result;
            // Capture can lag behind a signed callback. Only recheck proof.
            for (let n = 0; n < 3; n++) {
              try {
                result = await api.post('/orders/payment/verify', proof, {timeout:10000});
                break;
              } catch (err) {
                const retry = !err.response || [502,503,504].includes(err.response.status) ||
                  ['PAYMENT_CAPTURE_PENDING','PAYMENT_CHECK_UNAVAILABLE'].includes(err.response.data?.code);
                if (!retry || n === 2) throw err;
                await new Promise(resolve => setTimeout(resolve, 1500 * (n + 1)));
              }
            }
            const confirmed = result.data?.order;
            if (result.data?.success === true && confirmed?.orderNumber === order.orderNumber &&
                confirmed.payment?.method === 'razorpay' && confirmed.payment.status === 'paid' &&
                ['confirmed','processing','shipped','delivered'].includes(confirmed.status)) {
              forgetPendingOrder(order.orderNumber);
              publish('paid', 'Payment received. No further payment is needed.');
              return;
            }
          } catch { /* A webhook can still arrive. Never submit a second payment. */ }
          publish('review', 'Payment confirmation is pending. Do not pay again. Refresh the order status or contact SNERA.');
        },
      });
      rzp.on('payment.failed', event => {
        if (signed || closed) return;
        closed = true;
        report('failed');
        publish('review', paymentAdvice(event?.error?.reason));
      });
      if (!active()) return;
      rememberPendingOrder(order.orderNumber);
      rzp.open();
      report('opened');
    } catch {
      if (!signed && !closed) publish('review', 'We could not confirm this order is safe to pay. Do not pay again. Check its status or contact SNERA.');
    }
  };
}
