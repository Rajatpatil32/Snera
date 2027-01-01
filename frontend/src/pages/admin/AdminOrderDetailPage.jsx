import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import SneraLoader from '../../components/SneraLoader';
import API from '../../utils/api';
import OrderPhoto from './OrderPhoto';
import './AdminOrderDetailPage.css';

import { STATUSES, money, pendingPaymentHint } from './orderDisplay';

const COURIERS = ['Blue Dart', 'DTDC', 'Delhivery', 'Ekart', 'India Post', 'Xpressbees', 'Shadowfax'];
const METHODS = { cod: 'Cash on delivery', razorpay: 'Razorpay', whatsapp: 'WhatsApp' };

function OrderLine({ item }) {
  const measurements = Object.entries(item.measurements || {})
    .filter(([, value]) => value != null && value !== '')
    .map(([key, value]) => `${key} ${value}`).join(', ');

  return (
    <li className="od-line">
      <OrderPhoto item={item} size={88}/>
      <div className="od-product">
        <h3>{item.name}</h3>
        {item.size && <div>Size / option <strong>{item.size}</strong></div>}
        {item.colour && <div>Colour <strong>{item.colour}</strong></div>}
        <div className="od-quantity"><strong>Qty {item.qty}</strong> {money(item.price)} each</div>
      </div>
      <strong className="od-amount">{money(item.price * item.qty)}</strong>
      {(measurements || item.customisation || item.customisationLater) && (
        <div className="od-specs">
          {measurements && <p><strong>Measurements (cm)</strong> {measurements}</p>}
          {item.customisation && <p><strong>Customisation</strong> {item.customisation}</p>}
          {item.customisationLater && <p className="od-warn">Customer will send the design or photo on WhatsApp.</p>}
        </div>
      )}
    </li>
  );
}

function OrderItems({ order }) {
  const items = order.items || [];
  const units = items.reduce((sum, item) => sum + item.qty, 0);
  return (
    <section className="admin-card od-items" aria-labelledby="od-items-heading">
      <div className="od-items-head">
        <h2 id="od-items-heading">Items ordered</h2>
        <span>{units} {units === 1 ? 'unit' : 'units'}</span>
      </div>
      {items.length ? (
        <ul>{items.map((item, index) => <OrderLine key={index} item={item}/>)}</ul>
      ) : <p>No products are recorded for this order.</p>}
      <dl className="od-pairs od-totals">
        <div><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
        <div><dt>Shipping</dt><dd>{money(order.shippingFee ?? 0)}</dd></div>
        <div><dt>Total</dt><dd>{money(order.total)}</dd></div>
      </dl>
    </section>
  );
}

function Delivery({ customer, address }) {
  const lines = [
    address.line1, address.line2, [address.city, address.state, address.pincode].filter(Boolean).join(', '),
  ].filter(Boolean);
  return (
    <section className="admin-card od-delivery">
      <div>
        <h2>Customer</h2>
        <strong>{customer.name || '—'}</strong>
        <p>{customer.phone}</p>
        <p>{customer.email}</p>
      </div>
      <div>
        <h2>Shipping address</h2>
        <p>{lines.join('\n') || 'Address unavailable'}</p>
      </div>
    </section>
  );
}

function Payment({ payment, order }) {
  return (
    <section className="admin-card">
      <h2>Payment</h2>
      <dl className="od-pairs">
        <div><dt>Method</dt><dd>{METHODS[payment.method] || payment.method || '—'}</dd></div>
        <div><dt>Status</dt><dd className="od-payment">{payment.status || '—'}</dd></div>
        {pendingPaymentHint(order) && <div><dt>Checkout activity</dt><dd>{pendingPaymentHint(order)}. <Link to="/admin/growth">Check provider status in Growth</Link>.</dd></div>}
        {payment.razorpayPaymentId && <div><dt>Razorpay ID</dt><dd>{payment.razorpayPaymentId}</dd></div>}
      </dl>
    </section>
  );
}

function editable(order) {
  return {
    status: order.status, courier: order.courier || 'Blue Dart',
    trackingId: order.trackingId?.trim() || '', trackingUrl: order.trackingUrl || '', notes: order.notes || '',
  };
}

const mailIssues = {
  invalid: 'Check the customer email and tracking details.',
  configuration: 'The mail service is not configured.',
  authentication: 'The mail service rejected the login.',
  rejected: 'The mail service rejected the message.',
  partial: 'Only some recipients were accepted. Check before resending.',
  unknown: 'No confirmation from the mail service.',
};

function TrackingTest() {
  const [result, setResult] = useState(null);
  async function send() {
    if (result) return;
    setResult({ sending: true });
    try {
      const { data } = await API.post('/orders/admin/tracking-email-test', { sendTest: true });
      setResult(data);
    } catch (error) {
      const data = error.response?.data;
      setResult({ provider: data?.provider, issue: data?.issue, error: data?.error });
    }
  }
  return (
    <div className="od-editor" style={{ marginTop: 24 }}>
      <strong>Test tracking email</strong>
      <small>Uses a sample Delhivery ID and link. Only the store receives this preview. No order changes.</small>
      <button className="btn" type="button" onClick={send} disabled={Boolean(result)}>
        {result?.sending ? 'Sending test…' : 'Send test to snera.store@gmail.com'}
      </button>
      {result && !result.sending && (result.accepted
        ? <p role="status">Test email accepted by {result.provider} for snera.store@gmail.com.</p>
        : <p role="alert">Test email unconfirmed. {result.provider} {mailIssues[result.issue] || result.error || mailIssues.unknown} Check the inbox before sending again.</p>)}
    </div>
  );
}

function ManageOrder({ order, onUpdate, onReload }) {
  const [draft, setDraft] = useState(() => editable(order));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const current = editable(order);
  const edited = { ...draft, trackingId: draft.trackingId.trim(), trackingUrl: draft.trackingUrl.trim() };
  // Never carry the previous parcel's link over to another tracking number.
  const replaced = (current.trackingId && current.trackingId !== edited.trackingId) || current.courier !== edited.courier;
  if (replaced && current.trackingUrl === edited.trackingUrl) edited.trackingUrl = '';
  // Saving notes alone should never reapply an old status or tracking number.
  const changes = Object.fromEntries(Object.entries(edited).filter(([key, value]) => value !== current[key]));
  const dirty = Object.keys(changes).length > 0;
  const canNotify = !['cancelled', 'delivered'].includes(edited.status);
  const trackingChanged = ['trackingId', 'courier', 'trackingUrl'].some(k => k in changes);
  const willNotify = canNotify && edited.trackingId &&
    (trackingChanged || (changes.status === 'shipped' && !order.trackingEmailStatus));
  const couriers = COURIERS.includes(current.courier) ? COURIERS : [current.courier, ...COURIERS];

  function change(event) {
    const { name, value } = event.target;
    setDraft(previous => ({ ...previous, [name]: value }));
    if (!message?.conflict) setMessage(null);
  }

  async function save(event, retry = false) {
    event.preventDefault();
    if (saving || message?.conflict || (retry ? dirty : !dirty)) return;
    setSaving(true);
    setMessage(null);
    try {
      const body = retry ? { retryTrackingEmail: true, expectedUpdatedAt: order.updatedAt }
        : order.updatedAt ? { ...changes, expectedUpdatedAt: order.updatedAt } : changes;
      const { data } = await API.patch(`/orders/${order._id}`, body);
      onUpdate(data);
      setDraft(editable(data));
      if (!retry) setMessage({ text: 'Order updated.' });
    } catch (error) {
      if (error.response?.status === 409) {
        setMessage({ error: true, conflict: true, text: 'This order changed while you were editing it. Copy any notes you want to keep before reloading.' });
      } else {
        setMessage({ error: true, text: error.response?.data?.error || 'Could not save your changes. Please try again.' });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-card">
      <h2>Manage order</h2>
      <form onSubmit={save} className="od-editor">
        <label className="form-group">
          <span className="form-label">Order status</span>
          <select className="form-select" name="status" value={draft.status} onChange={change} disabled={saving}>
            {STATUSES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </select>
        </label>
        <label className="form-group">
          <span className="form-label">Courier</span>
          <select className="form-select" name="courier" value={draft.courier} onChange={change} disabled={saving}>
            {couriers.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="form-group">
          <span className="form-label">Tracking ID</span>
          <input className="form-input" name="trackingId" maxLength={200} value={draft.trackingId} onChange={change} disabled={saving}/>
        </label>
        <label className="form-group">
          <span className="form-label">Tracking link (optional)</span>
          <input className="form-input" name="trackingUrl" type="url" maxLength={2048}
            aria-describedby="tracking-help" placeholder="Automatic from courier and ID"
            value={edited.trackingUrl === '' && replaced && draft.trackingUrl === current.trackingUrl ? '' : draft.trackingUrl}
            onChange={change} disabled={saving}/>
        </label>
        <small id="tracking-help">Leave blank to generate the link, or paste the selected courier’s HTTPS tracking URL.</small>
        <label className="form-group">
          <span className="form-label">Order notes</span>
          <textarea className="form-textarea" name="notes" rows={3} maxLength={5000} value={draft.notes} onChange={change} disabled={saving}/>
        </label>
        {willNotify && (
          <p className="od-warn">Saving will trigger a shipping email to the customer with the tracking ID and link, CC snera.store@gmail.com.</p>
        )}
        {canNotify && !edited.trackingId && (changes.status === 'shipped' || edited.trackingUrl) && (
          <p className="od-warn">Add a tracking ID to send the tracking email.</p>
        )}
        {!trackingChanged && current.trackingId && canNotify && !order.trackingEmailStatus && (
          <div className="od-warn">
            No tracking email recorded. Check the store inbox first. This sends to the customer and copies snera.store@gmail.com.
            {order.updatedAt && <button className="btn" type="button"
              onClick={event => save(event, true)} disabled={dirty || saving || message?.conflict}>Send tracking email</button>}
          </div>
        )}
        {!trackingChanged && order.trackingEmailAt && (
          <small>Tracking email attempt {new Date(order.trackingEmailAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST {order.trackingEmailProvider}</small>
        )}
        {!trackingChanged && order.trackingEmailStatus === 'sent' && (
          <p>Tracking email accepted by the mail service. Store copy goes to snera.store@gmail.com.</p>
        )}
        {!trackingChanged && order.trackingEmailStatus === 'unconfirmed' && (
          <div className="od-warn" role="alert">
            The order was saved. Email delivery is unconfirmed. {mailIssues[order.trackingEmailIssue]} Check the store inbox before retrying to avoid a duplicate.
            {canNotify && order.updatedAt && <button className="btn" type="button"
              onClick={event => save(event, true)} disabled={dirty || saving || message?.conflict}>Retry tracking email</button>}
          </div>
        )}
        {!trackingChanged && order.trackingEmailStatus === 'sending' && <p>Tracking email pending. Reload to check its status.</p>}
        {changes.status === 'confirmed' && current.status === 'pending' && order.payment?.method === 'whatsapp' && (
          <p className="od-warn">Saving will trigger an order confirmation email to the customer.</p>
        )}
        {message && <p role={message.error ? 'alert' : 'status'}>
          {message.text}
          {message.conflict && <button type="button" onClick={onReload}>Discard edits and reload</button>}
        </p>}
        <button className="btn btn-dark" type="submit" disabled={!dirty || saving || message?.conflict}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
      <TrackingTest/>
    </section>
  );
}

function OrderDetail({ id }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  function reload() {
    setError(null);
    setOrder(null);
    setRetry(n => n + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    API.get(`/orders/${encodeURIComponent(id)}`, { signal })
      .then(({ data }) => { if (!signal.aborted) setOrder(data); })
      .catch(err => {
        if (!signal.aborted) setError(err.response?.status === 404 ? 'Order not found.' : 'Could not load this order.');
      });
    return () => controller.abort();
  }, [id, retry]);

  if (error) return (
    <div className="admin-card od-error" role="alert">
      <p>{error}</p>
      <button className="btn btn-outline" onClick={reload}>Retry</button>
    </div>
  );
  if (!order) return <div className="page-loader"><SneraLoader label="Loading order…" compact/></div>;
  const placed = new Date(order.createdAt);
  return (
    <>
      <header className="od-header">
        <h1>{order.orderNumber}</h1>
        <span className={`status-badge status-${order.status}`}>{order.status}</span>
        {Number.isFinite(placed.getTime()) && <time dateTime={placed.toISOString()}>
          {placed.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })} IST
        </time>}
      </header>
      <div className="od-grid">
        <div className="od-stack">
          <OrderItems order={order}/>
          <Delivery customer={order.customer || {}} address={order.address || {}}/>
        </div>
        <div className="od-stack">
          <Payment payment={order.payment || {}} order={order}/>
          <ManageOrder order={order} onUpdate={setOrder} onReload={reload}/>
        </div>
      </div>
    </>
  );
}

export default function AdminOrderDetailPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const search = state?.ordersSearch;
  const back = '/admin/orders' + (typeof search === 'string' && search.startsWith('?') ? search : '');
  return (
    <div className="order-detail">
      <Link className="od-back" to={back} state={{ ordersQuery: state?.ordersQuery || '' }}>← Back to orders</Link>
      <OrderDetail key={id} id={id}/>
    </div>
  );
}
