import { createPortal } from 'react-dom';
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { googleAllowed, trafficOnly, startGrowth, useGrowthChoice, setGrowthChoice, useGrowthExposure } from './growth';

const control = {
  border: '1px solid #456050', color: '#20372b', background: '#fff',
  font: '500 .85rem/1.4 var(--sans)', padding: '9px 14px', borderRadius: 8, minHeight: 42,
};

export default function GrowthConsent() {
  const { pathname } = useLocation();
  const choice = useGrowthChoice();
  const [blocked, setBlocked] = useState(false);
  useGrowthExposure('visit', pathname);
  useEffect(startGrowth, []);

  if (choice === 'off') return null;
  const policy = pathname.replace(/\/$/, '') === '/privacy-policy';
  if (!policy && (choice || ['/checkout', '/order-success', '/track-order'].includes(pathname))) return null;
  const decide = (value, google) => {
    const saved = setGrowthChoice(value, google);
    setBlocked(!saved);
    if (saved && policy) window.location.reload();
  };
  const panel = (
    <aside aria-label="Optional analytics" style={{ background: '#eff3ec', color: '#20372b', borderBottom: '1px solid #dce4dc' }}>
      <div className="ap-wrap" style={{ display: 'flex', gap: '10px 22px', alignItems: 'center', flexWrap: 'wrap', paddingBlock: 12 }}>
        <div style={{ flex: '1 1 460px', font: '400 .85rem/1.5 var(--sans)' }}>
          <strong>Optional shop analytics{choice && (choice === 'allow' ? ' · On' : ' · Off')}</strong>
          <p>{trafficOnly() ? 'May we measure where visits come from, page and product views, invitation preview and customise clicks, cart additions, checkout, payment attempts and confirmations, website enquiries and WhatsApp clicks? We don’t read chats or record form contents.' : 'Allow SNERA to link how you found us and your shopping activity, including invitation preview, customise and WhatsApp clicks, to an order?'} We use a temporary tab ID and keep activity for 90 days. Choose “Include Google” to also use Google Analytics cookies for store views, public sample previews and customisation clicks, cart additions, checkout, payments, enquiries, WhatsApp clicks and the name of a recognised search or AI service that referred you. No ads or chat contents. Change your choice under <Link to="/privacy-policy" style={{ textDecoration: 'underline' }}>Privacy</Link>.</p>
          {blocked && <p role="status">Your browser blocked the change. Check site storage permissions.</p>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {choice !== 'allow' && <button type="button" style={control} onClick={() => decide('allow')}>SNERA only</button>}
          {!googleAllowed() && <button type="button" style={control} onClick={() => decide('allow', true)}>Include Google</button>}
          {googleAllowed() && <button type="button" style={control} onClick={() => decide('allow', false)}>Switch to SNERA only</button>}
          {choice !== 'decline' && <button type="button" style={control} onClick={() => decide('decline')}>
            {choice === 'allow' ? 'Turn off analytics' : 'Decline'}
          </button>}
        </div>
      </div>
    </aside>
  );
  const slot = pathname === '/' && typeof document !== 'undefined' && document.getElementById('home-analytics-choice');
  return slot ? createPortal(panel, slot) : panel;
}
