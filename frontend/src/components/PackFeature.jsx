import React from 'react';
import {Link} from 'react-router-dom';
import GiftIcon from './GiftIcon';
import './PackFeature.css';

export const nfcPath = '/build-your-nfc-pack';
export const charmPath = '/build-your-bag-charm-pack';

export default function PackFeature({keychains=false}) {
  const nfc = <Link key="nfc" to={nfcPath} className="sn-pack-promo sn-tap">
    <img src="/nfc-pack.webp" width="800" height="800" alt="Instagram, YouTube and WhatsApp NFC keychains"/>
    <div><small><GiftIcon name="tap"/> TAP TO SHARE · FROM ₹449</small>
      <strong>Get your personalised NFC keychains</strong>
      <p>Share a profile, playlist or chat with a tap on a compatible phone.</p>
      <span>Build your NFC pack <GiftIcon name="forward"/></span>
    </div>
  </Link>;
  const charms = <Link key="bag" to={charmPath} className="sn-pack-promo sn-charm">
    <img src="/charm-pack.webp" width="800" height="800" alt="Fox, axolotl and bunny bag charms"/>
    <div><small><GiftIcon name="bag"/> MIX &amp; MATCH · FROM ₹399</small>
      <strong>Build your bag charm pack</strong>
      <span>Pick your charms <GiftIcon name="forward"/></span>
    </div>
  </Link>;
  return <section aria-label="Build your own pack" className={'sn-pack-promos'+(keychains?' sn-bag-first':'')}>
    {keychains ? [charms,nfc] : [nfc,charms]}
  </section>;
}
