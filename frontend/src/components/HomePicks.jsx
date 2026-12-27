import React from 'react';
import { Link } from 'react-router-dom';
import GiftIcon from './GiftIcon';

export default function HomePicks() {
  return (
    <nav className="sn-home-picks" aria-label="Personalised products">
      <Link to="/personalised-nfc" className="sn-pick-tap">
        <img src="/images/nfc-studio/keychain.webp" width="124" height="124" alt="SNERA personalised NFC keychain concept" decoding="async"/>
        <span>Personalised NFC<small>Cards, keychains & gifts <GiftIcon name="forward"/></small></span>
      </Link>
      <a href="/invitations/index.html" className="sn-pick-wedding">
        <img src="/invitations/covers/rajput-saga.webp" width="124" height="124" alt="Rajput Saga wedding invitation cover" decoding="async"/>
        <span>SNERA Invitations<small>Video invites &amp; wedding websites <GiftIcon name="forward"/></small></span>
      </a>
    </nav>
  );
}

