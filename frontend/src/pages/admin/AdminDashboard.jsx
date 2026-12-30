import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../utils/api';
import { money } from './orderDisplay';
import OrderRows from './OrderRows';
import EnquiryInbox from './EnquiryInbox';
import './AdminDashboard.css';

const storeDate = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata',
});
const statuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

// Keep the order queue available even when catalogue counts are slow or offline.
function Summary({ path, label, children }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    API.get(path, { signal, timeout: 15000 }).then(response => {
      if (!signal.aborted) setData(response.data);
    }).catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [path, attempt]);

  if (failed) return (
    <div className="dash-message" role="alert">
      Couldn’t load {label}.
      <button type="button" aria-label={`Retry ${label}`} onClick={() => {
        setFailed(false);
        setAttempt(n => n + 1);
      }}>Retry</button>
    </div>
  );
  if (!data) return <p className="dash-message" role="status">Loading {label}…</p>;
  return children(data);
}

function Orders({ stats }) {
  const rate = stats.totalOrders ? Math.round(100 * stats.deliveredOrders / stats.totalOrders) : null;
  return (
    <>
      <section className="dash-overview" aria-label="Order overview">
        <div className="dash-figures">
          <Link to="/admin/orders?today=1">Orders today<strong>{stats.todayOrders}</strong></Link>
          <Link to="/admin/orders">Total orders<strong>{stats.totalOrders}</strong></Link>
          <div>Paid revenue<strong>{money(stats.totalRevenue)}</strong></div>
          <div>
            Fulfilment rate
            <strong>{rate === null ? '—' : `${rate}%`}</strong>
            {rate !== null && <span className="dash-track" aria-hidden="true"><span style={{ width: `${rate}%` }}/></span>}
          </div>
        </div>
        <nav className="dash-statuses" aria-label="Orders by status">
          {statuses.map(label => {
            const status = label.toLowerCase();
            const count = stats[`${status}Orders`];
            return (
              <Link key={status} to={`/admin/orders?status=${status}`}>
                <span className={`dash-dot dash-${status}`} aria-hidden="true"/>
                {label}
                <strong>{count ?? '—'}</strong>
              </Link>
            );
          })}
        </nav>
      </section>
      <section aria-labelledby="dash-recent">
        <div className="dash-heading">
          <h2 id="dash-recent">Recent orders</h2>
          <Link to="/admin/orders">View all <span aria-hidden="true">→</span></Link>
        </div>
        {stats.recentOrders?.length
          ? <OrderRows orders={stats.recentOrders}/>
          : <p className="dash-message">No orders yet.</p>}
      </section>
    </>
  );
}

export default function AdminDashboard() {
  return (
    <div className="admin-dashboard">
      <header className="dash-heading">
        <div>
          <h1>Dashboard</h1>
          <p>{storeDate.format(Date.now())} · IST</p>
        </div>
        <div className="dash-actions">
          <Link to="/admin/orders">View orders</Link>
          <Link className="dash-primary" to="/admin/products/new"><span aria-hidden="true">＋</span> Add product</Link>
        </div>
      </header>
      <EnquiryInbox/>
      <Summary path="/orders/stats/summary" label="orders">
        {stats => <Orders stats={stats}/>}
      </Summary>

      <section aria-labelledby="dash-catalogue">
        <div className="dash-heading">
          <h2 id="dash-catalogue">Catalogue</h2>
          <Link to="/admin/products">Manage products <span aria-hidden="true">→</span></Link>
        </div>
        <Summary path="/products/admin/counts" label="product counts">
          {products => (
            <dl className="dash-counts">
              <div><dt>Total products</dt><dd>{products.total}</dd></div>
              <div><dt>Active</dt><dd>{products.active}</dd></div>
              <div><dt>Featured</dt><dd>{products.featured}</dd></div>
              <div><dt>Hidden</dt><dd>{products.total - products.active}</dd></div>
            </dl>
          )}
        </Summary>
      </section>

      <nav aria-labelledby="dash-quick">
        <h2 id="dash-quick">Quick actions</h2>
        <div className="dash-actions">
          <Link to="/admin/products/new">Add product</Link>
          <Link to="/admin/images">Image library</Link>
          <Link to="/admin/orders">All orders</Link>
          <a href="/shop" target="_blank" rel="noopener noreferrer">View store <span aria-hidden="true">↗</span></a>
        </div>
      </nav>
    </div>
  );
}
