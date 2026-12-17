import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import API, { ADMIN_TOKEN_KEY } from '../../utils/api';
import './AdminSession.css';

function destination(value) {
  if (typeof value === 'string' && value.startsWith('/admin/')) {
    const url = new URL(value, window.location.origin);
    if (url.origin === window.location.origin && url.pathname.startsWith('/admin/') &&
        !/^\/admin\/login\/?$/i.test(url.pathname)) {
      return url.pathname + url.search + url.hash;
    }
  }
  return '/admin/dashboard';
}

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const pending = useRef(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => () => pending.current?.abort(), []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    const adminId = form.get('adminId').trim();
    if (!adminId) { setError('Enter your admin ID.'); return; }
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setLoading(true);
    setVisible(false);
    try {
      const { data } = await API.post('/auth/login', { adminId, password: form.get('password'), ...(form.has('remember') ? { remember: true } : {}) },
        { signal: controller.signal, timeout: 15000 });
      if (controller.signal.aborted) return;
      if (typeof data?.token !== 'string' || !data.token) {
        setError('Sign-in is temporarily unavailable. Please try again.');
        return;
      }
      try { localStorage.setItem(ADMIN_TOKEN_KEY, data.token); }
      catch { setError('Allow site storage in your browser to sign in.'); return; }
      navigate(destination(state?.returnTo), { replace: true });
    } catch (err) {
      if (controller.signal.aborted) return;
      const status = err.response?.status;
      if (status === 401 || status === 400) setError('Check your admin ID and password.');
      else if (status === 429) setError('Too many sign-in attempts. Please wait and try again.');
      else setError('Couldn’t reach the sign-in service. Please try again.');
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <main className="admin-access">
      <div className="admin-signin">
        <div className="admin-signin-brand">SNERA <small>Store management</small></div>
        <div className="admin-card">
          <h1 className="admin-title">Sign in</h1>
          {error ? <p role="alert">{error}</p> :
            state?.expired && <p role="status">Your session expired. Sign in to continue.</p>}
          <form onSubmit={handleSubmit} aria-busy={loading}>
            <div className="form-group">
              <label className="form-label" htmlFor="adminId">Admin ID</label>
              <input id="adminId" name="adminId" type="text" autoComplete="username" className="form-input"
                required autoFocus autoCapitalize="none" spellCheck={false} readOnly={loading}/>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="password">Password</label>
              <div className="admin-password">
                <input id="password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password"
                  required className="form-input" readOnly={loading}/>
                <button type="button" onClick={() => setVisible(v => !v)} disabled={loading}
                  aria-label={visible ? 'Hide password' : 'Show password'} aria-controls="password">
                  {visible ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <label style={{display:'flex', gap:'.6rem', alignItems:'center', minHeight:44, fontSize:'.88rem'}}>
              <input type="checkbox" name="remember" style={{width:18,height:18}}/>
              Keep me signed in for 30 days on this personal device
            </label>
            <button type="submit" className="btn btn-dark" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
