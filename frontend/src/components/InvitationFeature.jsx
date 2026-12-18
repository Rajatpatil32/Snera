import React from 'react';
import './InvitationFeature.css';

export default function InvitationFeature() {
  return (
    <a className="sn-invite sn-wedding" href="/invitations/index.html">
      <img className="sn-wed-art" alt="" width="950" height="475" loading="lazy" src="/wedding-collection.webp"/>
      <span className="sn-invite-copy">
        <strong>SNERA Invitations</strong>
        <span>Personalise a video invitation or create a wedding website with music, maps and guest replies.</span>
      </span>
      <span className="sn-invite-cta">Explore designs →</span>
    </a>
  );
}
