import designs from '../data/weddingSites.json';
import React from 'react';
import './InvitationFeature.css';

export default function InvitationFeature() {
  return (
    <>
    <a className="sn-invite sn-wedding" href="/invitations/index.html">
      <img className="sn-wed-art" alt="" width="950" height="475" loading="lazy" src="/wedding-collection.webp"/>
      <span className="sn-invite-copy">
        <strong>SNERA Invitations</strong>
        <span>Personalise a video invitation or create a wedding website with music, maps and guest replies.</span>
      </span>
      <span className="sn-invite-cta">Explore designs →</span>
    </a>
    <nav aria-label="Wedding website templates" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'8px 18px',flexWrap:'wrap',padding:'16px',fontSize:14}}>
      <strong>Wedding websites</strong>
      {designs.map(d=><a style={{color:'inherit',textDecoration:'underline',textUnderlineOffset:4}} key={d.id} href={'/wedding-websites/'+d.slug}>{d.name}</a>)}
    </nav></>
  );
}
