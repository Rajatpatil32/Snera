import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useGoogleAllowed, trafficOnly, startGrowth, useGrowthChoice, setGrowthChoice, useGrowthExposure } from './growth';

const control = {
  border: '1px solid #456050', color: '#20372b', background: '#fff',
  font: '500 .85rem/1.4 var(--sans)', padding: '7px 6px', borderRadius: 8, minWidth: 0, minHeight: 44,
};

export default function GrowthConsent() {
  const { pathname } = useLocation();
  const choice = useGrowthChoice();
  const googleEnabled = useGoogleAllowed();
  const [blocked, setBlocked] = useState(false);
  useGrowthExposure('visit', pathname);
  useEffect(startGrowth, []);

  if (choice === 'off') return null;
  const policy = pathname.replace(/\/$/, '') === '/privacy-policy';
  if (!policy && (choice || ['/checkout', '/order-success', '/track-order'].includes(pathname))) return null;
  const decide = (value, google) => {
    const saved = setGrowthChoice(value, google);
    setBlocked(!saved);
  };
  // Keep the three choices in normal page flow immediately after navigation.
  return (
    <aside aria-label="Optional analytics" style={{ background: '#eff3ec', color: '#20372b', borderBottom: '1px solid #dce4dc' }}>
      <div className="ap-wrap" style={{ display: 'flex', gap: '10px 22px', alignItems: 'center', flexWrap: 'wrap', paddingBlock: 12 }}>
        <div style={{ flex: '1 1 460px', font: '400 .85rem/1.5 var(--sans)' }}>
          <strong>Optional shop analytics{choice && (choice === 'allow' ? (googleEnabled ? ' · SNERA and Google' : ' · SNERA only') : ' · Off')}</strong>
          <p>{trafficOnly() ? 'May SNERA measure visits and shopping activity for 90 days using a temporary tab ID?' : 'May SNERA link your visit and shopping activity to an order for 90 days using a temporary tab ID?'} “Include Google” also enables Google Analytics cookies. No ads or chat contents.</p>
          <details style={{marginTop:4}}>
            <summary style={{cursor:'pointer',textDecoration:'underline',paddingBlock:5}}>What we measure and how to change it</summary>
            <p>We measure where visits come from, page and product views, invitation previews and customisation clicks, cart additions, checkout, payment attempts, failures, retries and confirmations, free STL download clicks and digital kit checkout and delivery events, website enquiry results and WhatsApp clicks. We don’t record form contents in analytics. With Google enabled, we also share selected store events, public sample activity and recognised search or AI referral names with Google Analytics. We count Google tag load successes and failures by day. Change your choice under <Link to="/privacy-policy" style={{ textDecoration: 'underline' }}>Privacy</Link>.</p>
          </details>
          {blocked && <p role="status">Your browser blocked the change. Check site storage permissions.</p>}
        </div>
        <div style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', gap: 6, flex: '1 1 320px', maxWidth: 420 }}>
          {choice !== 'allow' && <button type="button" style={control} onClick={() => decide('allow')}>SNERA only</button>}
          {!googleEnabled && <button type="button" style={control} onClick={() => decide('allow', true)}>Include Google</button>}
          {googleEnabled && <button type="button" style={control} onClick={() => decide('allow', false)}>Switch to SNERA only</button>}
          {choice !== 'decline' && <button type="button" style={control} onClick={() => decide('decline')}>
            {choice === 'allow' ? 'Turn off analytics' : 'Decline'}
          </button>}
        </div>
      </div>
    </aside>
  );
}
