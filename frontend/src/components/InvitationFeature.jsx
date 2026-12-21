import designs from '../data/weddingSites.json';
import React from 'react';
import './InvitationFeature.css';

const link = {color:'inherit', textDecoration:'underline', textUnderlineOffset:4};
const row = {display:'flex', alignItems:'center', justifyContent:'center', gap:'10px 20px',
  flexWrap:'wrap', fontSize:14, lineHeight:1.6};
const formats = [
  {
    title:'Wedding websites', href:'/invitations/weddings.html', action:'Explore websites',
    description:'Share your schedule, directions and music in one link. Guests can RSVP online.',
    image:'/wedding-collection.webp', width:950, height:475, position:'31% 50%',
  },
  {
    title:'Wedding video invitations', href:'/invitations/wedding-invitations.html', action:'Browse videos',
    description:'Add photos and music, preview your invitation, then share the video on WhatsApp.',
    image:'/invitations/covers/rajput-saga.webp', width:414, height:736, position:'50% 59%',
    background:'linear-gradient(105deg, #376f60, #0c3934)',
  },
];

export function WeddingMessageLink() {
  return <a href="/wedding-invitation-message" style={link}>Free WhatsApp wedding message maker</a>;
}

function StudioShortcuts() {
  return <>
    <a href="/invitations/invitation-templates.html" style={link}>All video templates</a>
    <a href="/invitations/birthday-invitations.html" style={link}>Birthday invitations</a>
    <a href="/invitations/whatsapp-invitation-message.html" style={link}>WhatsApp invitation messages</a>
  </>;
}

const occasions = [
  ['Wedding events', [
    ['save-the-date', 'Save the date'],
    ['engagement-invitations', 'Engagement'],
    ['haldi-mehndi-invitations', 'Haldi and mehndi'],
  ]],
  ['Welcoming a baby', [
    ['baby-shower-invitations', 'Baby shower'],
    ['create-announcement', 'Family announcement'],
    ['create-chhathi', 'Chhathi blessings'],
    ['create-naming', 'Naming ceremony'],
    ['create-dhund', 'Dhund Utsav for a first Holi'],
  ]],
  ['What to write', [
    ['wedding-invitation-wording', 'Wedding wording'],
    ['birthday-invitation-wording', 'Birthday wording'],
    ['hindi-invitation-maker', 'Invitations in Hindi'],
  ]],
];

export function InvitationIdeas() {
  return <nav aria-label="More invitation ideas" style={{display:'grid', gap:20, marginBlock:'2rem',
    gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 230px), 1fr))', padding:'1.5rem',
    background:'var(--cream)', borderRadius:12}}>
    {occasions.map(([title, items]) => <div key={title}>
      <h2 style={{fontFamily:'var(--serif)', fontSize:'1.4rem', marginBottom:8}}>{title}</h2>
      {items.map(([slug, label]) => <a key={slug} href={'/invitations/'+slug+'.html'}
        style={{...link, display:'block', width:'fit-content', paddingBlock:6, fontSize:15, lineHeight:1.6}}>{label}</a>)}
    </div>)}
  </nav>;
}

export default function InvitationFeature({ compact = false }) {
  if (compact) return (
    <nav aria-label="Wedding invitations" style={{...row, marginBottom:24, padding:'14px 18px',
      borderRadius:12, background:'var(--cream)', color:'var(--accent)'}}>
      <strong><a href="/invitations/index.html" style={link}>SNERA Invitations</a></strong>
      {formats.map(item => <a key={item.href} href={item.href} style={link}>{item.title}</a>)}
      <WeddingMessageLink/>
      <StudioShortcuts/>
    </nav>
  );

  return (
    <section aria-label="SNERA Invitations" style={{marginBlock:'2rem'}}>
      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 440px), 1fr))', gap:16}}>
        {formats.map(item => (
          <a key={item.href} className="sn-invite sn-wedding" href={item.href}
            style={{margin:0, background:item.background}}>
            <img className="sn-wed-art" alt="" width={item.width} height={item.height}
              loading="lazy" src={item.image} style={{objectPosition:item.position}}/>
            <span>
              <span className="sn-invite-copy" style={{display:'block'}}>
                <strong>{item.title}</strong>
                <span>{item.description}</span>
              </span>
              <span className="sn-invite-cta" style={{marginBottom:16}}>{item.action} →</span>
            </span>
          </a>
        ))}
      </div>
      <nav aria-label="Wedding website templates" style={{...row, padding:16}}>
        <strong>Website designs</strong>
        {designs.map(d=><a style={link} key={d.id} href={'/wedding-websites/'+d.slug}>{d.name}</a>)}
      </nav>
      <div style={{...row, padding:'12px 16px', borderTop:'1px solid var(--sand)', color:'var(--accent)'}}>
        <span><WeddingMessageLink/> in English, Hindi, Hinglish or Marathi</span>
        <a href="/invitations/index.html" style={link}>Invitations for all occasions</a>
        <StudioShortcuts/>
      </div>
    </section>
  );
}
