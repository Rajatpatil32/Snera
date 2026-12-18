import React from 'react';
import {Link} from 'react-router-dom';

export default function HomePicks() {
  return <nav className="sn-home-picks" aria-label="Personalised products">
    <Link to="/build-your-nfc-pack">
      <img src="/nfc-pack.webp" width="54" height="54" alt=""/>
      <span>Personalised NFC<small>Build a keychain pack →</small></span>
    </Link>
    <a href="/invitations/index.html">
      <img src="/invitations/covers/rajput-saga.webp" width="54" height="54" alt=""/>
      <span>SNERA Invitations<small>Video invites &amp; wedding websites →</small></span>
    </a>
  </nav>;
}
