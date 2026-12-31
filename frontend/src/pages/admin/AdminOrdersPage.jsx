import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import SneraLoader from '../../components/SneraLoader';
import API from '../../utils/api';
import OrderRows from './OrderRows';
import { STATUSES as FULFILMENT } from './orderDisplay';

const STATUSES = ['all', ...FULFILMENT];
const PAYMENTS = ['all', 'pending', 'paid', 'failed', 'refunded'];

function Pagination({ page, pages, goTo }) {
  if (pages <= 1) return null;
  const visible = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n > 0 && n <= pages);
  return <nav className="so-pages" aria-label="Order pages">
    <button disabled={page === 1} aria-label="Previous page" onClick={() => goTo(page - 1)}>←</button>
    {visible.map((n, i) => <React.Fragment key={n}>
      {n - visible[i - 1] > 1 && <span>…</span>}
      <button aria-current={n === page ? 'page' : undefined} onClick={() => goTo(n)}>{n}</button>
    </React.Fragment>)}
    <button disabled={page === pages} aria-label="Next page" onClick={() => goTo(page + 1)}>→</button>
  </nav>;
}

export default function AdminOrdersPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const filters = new URLSearchParams(location.search);
  const status = STATUSES.find(v => v === filters.get('status')) || 'all';
  const payment = PAYMENTS.find(v => v === filters.get('payment')) || 'all';
  const today = filters.get('today') === '1';
  const page = Math.min(1000000, Math.max(1, parseInt(filters.get('page'), 10) || 1));
  // Search can include a phone number or email. Keep it out of links and logs.
  const query = location.state?.ordersQuery || '';
  const [draft, setDraft] = useState(query);
  const [result, setResult] = useState(null);
  const top = useRef(null);
  const [retry, setRetry] = useState(0);
  const timer = useRef();

  useEffect(() => {
    setDraft(query);
    return () => clearTimeout(timer.current);
  }, [query, location.key]);

  function apply({ nextStatus = status, nextPayment = payment, nextPage = 1, onlyToday = today, term = draft.trim() } = {}) {
    clearTimeout(timer.current);
    const params = new URLSearchParams();
    if (nextStatus !== 'all') params.set('status', nextStatus);
    if (nextPayment !== 'all') params.set('payment', nextPayment);
    if (onlyToday) params.set('today', '1');
    if (nextPage > 1) params.set('page', nextPage);
    navigate({ pathname: '/admin/orders', search: params.toString() },
      { replace: true, state: { ordersQuery: term } });
  }

  function search(value) {
    setDraft(value);
    clearTimeout(timer.current);
    if (value.trim() !== query) {
      timer.current = setTimeout(() => apply({ term: value.trim() }), 300);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const params = { page, limit: 15 };
    if (status !== 'all') params.status = status;
    if (payment !== 'all') params.payment = payment;
    setResult(null);
    if (today) params.today = '1';
    const request = query
      ? API.post('/orders/admin/search', { ...params, q: query }, { signal, timeout: 15000 })
      : API.get('/orders', { params, signal, timeout: 15000 });
    request.then(({ data }) => {
      if (!signal.aborted) setResult(data);
    }).catch(() => {
      if (!signal.aborted) setResult({ error: true });
    });
    return () => controller.abort();
  }, [page, status, payment, today, query, retry]);

  const refresh = () => setRetry(n => n + 1);
  const filtered = !!(draft || query || today || status !== 'all' || payment !== 'all' || page !== 1);
  return <section ref={top} className="so-orders">
    <header className="so-header">
      <h1 className="admin-title">Orders {result?.total != null && <small>({result.total})</small>}</h1>
      <button type="button" className="so-action" disabled={!result} onClick={refresh}>Refresh</button>
    </header>
    <p className="so-muted">Search STL for digital kits or paste a Razorpay ID. Pending orders may be unopened, abandoned, failed or awaiting confirmation. Browser activity is not proof of payment. <Link to="/admin/growth">Check recent Razorpay references in Growth</Link>.</p>
    <form className="so-search" role="search" onSubmit={e => { e.preventDefault(); apply(); }}>
      <input type="search" aria-label="Search orders" placeholder="Order, customer, STL, Razorpay ID or AWB"
        value={draft} maxLength={80} onChange={e => search(e.target.value)} autoComplete="off"/>
      <select aria-label="Payment status" value={payment} onChange={e => apply({ nextPayment: e.target.value })}>
        <option value="all">All payments</option>
        <option value="paid">Paid</option>
        <option value="pending">Pending payment</option>
        <option value="failed">Failed</option>
        <option value="refunded">Refunded</option>
      </select>
      <button type="button" className="so-action" aria-pressed={today} onClick={() => apply({ onlyToday: !today })}>Today (IST)</button>
      {filtered && <button type="button" className="so-action" onClick={() => apply({ nextStatus: 'all', nextPayment: 'all', onlyToday: false, term: '' })}>Clear filters</button>}
    </form>
    <div className="so-filters" role="group" aria-label="Order status">
      {STATUSES.map(s => <button key={s} type="button" aria-pressed={status === s} onClick={() => apply({ nextStatus: s })}>{s}</button>)}
    </div>
    {!result ? <div className="so-message"><SneraLoader label="Loading orders…" compact/></div>
      : result.error ? <div role="alert" className="so-message">Orders couldn’t load. <button className="so-action" onClick={refresh}>Retry</button></div>
      : <>
        {result.orders.length ? <OrderRows orders={result.orders} ordersSearch={location.search} ordersQuery={query}/>
          : <div className="so-message" role="status">
            {page > 1 ? <button className="so-action" onClick={() => apply()}>Return to first page</button>
              : filtered ? 'No orders match these filters.' : 'No orders yet.'}
          </div>}
        <Pagination page={page} pages={result.pages} goTo={nextPage => {
          apply({ nextPage });
          top.current?.scrollIntoView?.({ block: 'start' });
        }}/>
      </>}
  </section>;
}
