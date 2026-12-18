import React from 'react';
import './InvitationFeature.css';

export default function InvitationFeature() {
  return (
    <><a className="sn-invite" href="/invitations/index.html">
      <span className="sn-invite-cards" aria-hidden="true">
        <img src="/invitations/covers/birthday-dream.webp" width="414" height="736" alt=""/>
        <img src="/invitations/covers/rajput-saga.webp" width="414" height="736" alt=""/>
        <img src="/invitations/covers/emerald-elegance.webp" width="414" height="736" alt=""/>
      </span>
      <span className="sn-invite-copy">
        <small>✦ &nbsp; SNERA Invitation Studio</small>
        <strong>Personalised video invitations</strong>
        <span>Weddings, birthdays and more. Add your photos, preview free and share on WhatsApp.</span>
      </span>
      <span className="sn-invite-cta">Explore designs &nbsp; →</span>
    </a><a className="sn-invite sn-wedding" href="/invitations/weddings.html"><img className="sn-wed-art" alt="" width="950" height="475" loading="lazy" src="/wedding-collection.webp"/><span className="sn-invite-copy"><small>SNERA Weddings</small><strong>Make a wedding website</strong><span>Animated invitations with music, maps and guest replies from ₹499</span></span><span className="sn-invite-cta">Explore wedding designs →</span></a></>
  );
}
