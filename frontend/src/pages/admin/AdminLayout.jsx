import SneraLoader from "../../components/SneraLoader";
import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import API, { ADMIN_TOKEN_KEY } from '../../utils/api';
import './AdminSession.css';
import DeviceTools, { disableAlerts } from './DeviceTools';
import AlertHistory from './AlertHistory';

const NAV_ITEMS = [
  {to:"/admin/homepage",label:"Homepage & Banner",icon:<rect x="3" y="3" width="18" height="18" rx="2"/>},
  { to: '/admin/dashboard',    label: 'Dashboard',    icon: <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>, extra: <><polyline points="9 22 9 12 15 12 15 22"/></> },
  { to: '/admin/growth', label: 'Growth', icon: <path d="M3 3v18h18M6 16l5-6 4 3 6-8m-5 0h5v5"/> },
  { to: '/admin/mail', label: 'Email', icon: <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 5l10 8 10-8"/></> },
  { to: '/admin/orders',       label: 'Orders',        icon: <><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></> },
  { to: '/admin/products',     label: 'Products',      icon: <><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 3h-2a2 2 0 0 0-4 0H8a2 2 0 0 0-2 2v2h12V5a2 2 0 0 0-2-2z"/></> },
  { to: '/admin/products/new', label: 'Add Product',   icon: <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></> },
  { to: '/admin/images',       label: 'Image Library', icon: <><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></> },
  { to: '/admin/mockups',      label: 'T-Shirt Mockups', icon: <><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></> },
  { to: '/admin/blog',         label: 'Blog',          icon: <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></> },
  { to: '/admin/products/import', label: 'Bulk Import',   icon: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></>, extra: null },
  { to: '/admin/collections',  label: 'Collections',   icon: <><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></> },
  { to: '/admin/seo',          label: 'SEO Health',    icon: <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></> },
];

export default function AdminLayout() {
  const { pathname, search, hash } = useLocation();
  const [session, setSession] = useState('checking');
  const [attempt, setAttempt] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [invitationsReady, setInvitationsReady] = useState(false);
  const menuButton = useRef(null);

  useEffect(() => {
    let token;
    try { token = localStorage.getItem(ADMIN_TOKEN_KEY); }
    catch { setSession('blocked'); return; }
    if (!token) { setSession('required'); return; }

    // One check per layout mount. Child routes still authenticate each API call.
    const controller = new AbortController();
    const { signal } = controller;
    const expire = () => {
      if (signal.aborted) return;
      // An old request must not clear a newer sign-in in a different tab.
      if (localStorage.getItem(ADMIN_TOKEN_KEY) === token) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        setSession('expired');
      }
    };
    const interceptor = API.interceptors.response.use(undefined, error => {
      if (error.response?.status === 401 && error.config?.headers?.Authorization === `Bearer ${token}`) expire();
      return Promise.reject(error);
    });
    function storageChanged(event) {
      if ((event.key === ADMIN_TOKEN_KEY || event.key === null) && localStorage.getItem(ADMIN_TOKEN_KEY) !== token) {
        controller.abort();
        setSession('required');
      }
    }
    window.addEventListener('storage', storageChanged);
    API.get('/auth/verify', { signal, timeout: 15000 }).then(({ data }) => {
      if (signal.aborted) return;
      setSession(data?.valid === true ? 'verified' : 'unavailable');
    }).catch(error => {
      if (signal.aborted) return;
      // A 403 here rejects the admin identity. Other routes can deny just one feature.
      if ([401, 403].includes(error.response?.status)) expire();
      else setSession('unavailable');
    });
    return () => {
      controller.abort();
      API.interceptors.response.eject(interceptor);
      window.removeEventListener('storage', storageChanged);
    };
  }, [attempt]);

  // The invitation service deploys independently. Never show a broken admin link
  // while the storefront release is already live but the invitation API is offline.
  useEffect(() => {
    if (session !== 'verified' || typeof fetch !== 'function') return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    fetch('/invitations/api/health', { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted) {
          setInvitationsReady(data?.service === 'SNERA Invitations' && data?.status === 'ok');
        }
      })
      .catch(() => {})
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [session]);

  function logout() {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (token?.startsWith('device.')) {
      API.post('/auth/logout', {}, { headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
    }
    if (navigator.serviceWorker) disableAlerts().catch(() => {});
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setSession('signedOut');
  }

  if (session === 'signedOut') return <Navigate replace to="/admin/login"/>;
  if (session === 'required' || session === 'expired') {
    return <Navigate replace to="/admin/login" state={{ returnTo: pathname + search + hash, expired: session === 'expired' }}/>;
  }
  if (session === 'checking') return (
    <div className="admin-access"><SneraLoader label="Checking access…" compact/></div>
  );
  if (session !== 'verified') return (
    <div className="admin-access">
      <div className="admin-card">
        <h1 className="admin-title">Admin access</h1>
        <p role="alert">{session === 'blocked'
          ? 'Allow site storage in your browser to sign in.'
          : 'We couldn’t verify your session. Check your connection and try again.'}</p>
        <button className="btn btn-dark" onClick={() => { setSession('checking'); setAttempt(n => n + 1); }}>Retry</button>
        {session !== 'blocked' && <button className="btn" onClick={logout}>Logout</button>}
      </div>
    </div>
  );

  return (
    <div className="admin-layout admin-shell">
      <aside className="admin-sidebar" onKeyDown={event => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="admin-logo">SNERA <small>Store management</small></div>
        <div className="admin-mobile-tools">
          <Link to="/admin/orders" onClick={() => setMenuOpen(false)}>Orders</Link>
          <button type="button" ref={menuButton} aria-expanded={menuOpen} aria-controls="admin-links"
            onClick={() => setMenuOpen(open => !open)}>
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
        <nav id="admin-links" aria-label="Admin" className={'admin-nav' + (menuOpen ? ' is-open' : '')}>
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin/dashboard' || (item.to === '/admin/products' && /^\/admin\/products\/(new|import)\/?$/.test(pathname))}
              className={({ isActive }) => isActive ? 'active' : ''}
              onClick={() => setMenuOpen(false)}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" style={{width:15,height:15,stroke:'currentColor',fill:'none',strokeWidth:1.5,flexShrink:0}}>
                {item.icon}{item.extra}
              </svg>
              {item.label}
            </NavLink>
          ))}
          {invitationsReady && <a href="/invitations/#admin" onClick={() => setMenuOpen(false)}><svg aria-hidden="true" viewBox="0 0 24 24" style={{width:15,height:15,stroke:'currentColor',fill:'none',strokeWidth:1.5}}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 8l5 4-5 4z"/></svg>Digital invitations</a>}
          <DeviceTools/>
          <button type="button" onClick={logout} className="admin-logout">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Logout
          </button>
        </nav>
      </aside>
      <main className="admin-main">
        <AlertHistory />
        <Outlet />
      </main>
    </div>
  );
}

