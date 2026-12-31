import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { money, pendingPaymentHint } from './orderDisplay';
import OrderPhoto from './OrderPhoto';
import './admin-orders.css';

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
});
const methods = { razorpay: 'Razorpay', cod: 'COD', whatsapp: 'WhatsApp' };

function Products({ items = [], query }) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return <span className="so-muted">No items recorded</span>;
  const total = items.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
  // Put a matching product first even when it was the last item added to the cart.
  const match = query && items.find(item => [item.name, item.colour, item.size]
    .some(value => value?.toLowerCase().includes(query.toLowerCase())));
  const first = match || items[0];
  const visible = expanded ? [first, ...items.filter(item => item !== first)] : [first];
  return <div>
    {visible.map((item, index) => (
      <div key={index} className="so-product">
        <OrderPhoto item={item}/>
        <div>
          <strong>{item.name || 'Product'}</strong>
          <span className="so-muted">{[item.colour, item.size, 'Qty ' + (item.qty || 1)].filter(Boolean).join(' · ')}</span>
          {(item.isCustomised || item.customisationLater) &&
            <span className="so-custom">{item.customisationLater ? 'Design via WhatsApp' : 'Customised'}</span>}
        </div>
      </div>
    ))}
    {items.length > 1 && <button type="button" className="so-more" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
      {expanded ? 'Show less' : '+' + (items.length - 1) + ' more'} · {total} units total
    </button>}
  </div>;
}

export default function OrderRows({ orders, ordersSearch = '', ordersQuery = '' }) {
  return <div className="so-list">
    <div className="so-grid so-labels" aria-hidden="true">
      <span>Order</span><span>Product & quantity</span><span>Customer</span><span>Payment</span><span>Status</span>
    </div>
    <ul aria-label="Orders">
      {orders.map(order => {
        const date = new Date(order.createdAt);
        const to = '/admin/orders/' + order._id;
        const state = { ordersSearch, ordersQuery };
        const payment = order.payment || {};
        const customer = order.customer || {};
        if (['stl', 'invitation', 'website'].includes(order.kind)) {
          const partial = order.digitalState === 'partial_refund';
          return <li className="so-grid" key={order._id} style={{overflowWrap:'anywhere'}}>
            <div className="so-number">
              <strong>{order.orderNumber}</strong>
              {Number.isFinite(date.getTime()) && <time className="so-muted" dateTime={date.toISOString()}>{dateFormat.format(date)}</time>}
            </div>
            <div className="so-items">
              <strong>{order.items[0].name}</strong>
              <span className="so-muted">{order.items[0].size} · Qty 1</span>
            </div>
            <div className="so-buyer">
              <strong>Digital checkout</strong>
              <span className="so-muted">{payment.method === 'subscription' ? 'Plan benefit' : 'Match by Razorpay ID'}</span>
            </div>
            <div className="so-amount">
              <strong>{money(order.total)}</strong>
              <span className={'so-pay so-pay-' + payment.status}>{partial ? 'Partial refund' : payment.status}</span>
              {order.refundAmount > 0 && <span className="so-muted">Refunded {money(order.refundAmount)}</span>}
              <span className="so-muted">{payment.method === 'subscription' ? 'Subscription' : 'Razorpay'}</span>
            </div>
            <div className="so-fulfil">
              <strong>{['creating','needs_review'].includes(order.digitalState) ? 'Check payment' : order.status}</strong>
              <details><summary style={{cursor:'pointer'}}>Details</summary>
                <div>Order ID<br/>{payment.razorpayOrderId || 'Unavailable'}</div>
                <div>Payment ID<br/>{payment.razorpayPaymentId || 'Unavailable'}</div>
                {order.paidAt && <div>Paid on {dateFormat.format(new Date(order.paidAt))}</div>}
                <div>No shipping required</div>
              </details>
            </div>
          </li>;
        }
        return <li className="so-grid" key={order._id}>
          <div className="so-number">
            <Link to={to} state={state}>{order.orderNumber}</Link>
            {Number.isFinite(date.getTime()) && <time dateTime={date.toISOString()} className="so-muted">{dateFormat.format(date)}</time>}
          </div>
          <div className="so-items"><Products key={ordersQuery} items={order.items} query={ordersQuery}/></div>
          <div className="so-buyer">
            <strong>{customer.name}</strong>
            {customer.phone && <span className="so-muted">{customer.phone}</span>}
            {customer.email && <span className="so-muted">{customer.email}</span>}
          </div>
          <div className="so-amount">
            <strong>{money(order.total || 0)}</strong>
            <span className={'so-pay so-pay-' + payment.status}>{payment.status || 'Unknown'}</span>
            {pendingPaymentHint(order) && <span className="so-muted">{pendingPaymentHint(order)}</span>}
            {payment.method && <span className="so-muted">{methods[payment.method] || payment.method}</span>}
          </div>
          <div className="so-fulfil">
            {order.status && <span className={'status-badge status-' + order.status}>{order.status}</span>}
            <Link to={to} state={state} aria-label={'Manage order ' + order.orderNumber}>Manage →</Link>
          </div>
        </li>;
      })}
    </ul>
  </div>;
}
