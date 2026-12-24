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

const aliases = new Map(Object.entries({
  shaadi:'wedding', shadi:'wedding', marriage:'wedding', vivah:'wedding', sagai:'engagement',
  bday:'birthday', mehendi:'mehndi', nikkah:'nikah', puja:'pooja', naamkaran:'naming',
  शादी:'wedding', विवाह:'wedding', लग्न:'wedding', हिंदी:'hindi', हिन्दी:'hindi', मराठी:'marathi',
  ગુજરાતી:'gujarati', લગ્ન:'wedding', தமிழ்:'tamil', திருமணம்:'wedding', ਪੰਜਾਬੀ:'punjabi',
  বাংলা:'bengali', বিয়ে:'wedding', తెలుగు:'telugu', పెళ్లి:'wedding', اردو:'urdu',
  जन्मदिन:'birthday', सगाई:'engagement', हल्दी:'haldi', मेहंदी:'mehndi', पूजा:'pooja',
  गोद:'godh', भराई:'bharai', गृह:'house', प्रवेश:'warming', griha:'house', pravesh:'warming'
}));
const normalize = str => str.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();

export function matchInvitation(term) {
  const input = term.toLowerCase().replace(/(\d),(?=\d{3}\b)/g,'$1');
  const price = input.match(/(?:\b(under|below|less than|up to|within|max(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*(\d{1,6})\b|(?:₹|rs\.?|inr)?\s*(\d{1,6})\s*(?:रुपये|रुपए)?\s*(?:से कम|तक|के अंदर))/);
  const limit = price ? Number(price[2] || price[3])*100 : null;
  const strict = price && /under|below|less than|से कम/.test(price[0]);
  const words = normalize(price ? input.replace(price[0],' ') : input).split(' ')
    .filter(w=>w && !/^(where|how|can|i|find|get|make|create|show|me|a|an|the|my|with|to|for|of|in|on|and|online|whatsapp|invitations?|invites?|maker|designs?|templates?|videos?|cards?|photos?|music|rupees|rs|का|की|के|लिए|में|वीडियो|निमंत्रण|कार्ड|कैसे|बनाएं|बनाए|चाहिए|पत्रिका)$/.test(w))
    .map(w=>aliases.get(w)||w);
  return t=>{
    if (price && (!Number.isSafeInteger(t.cost) || (strict ? t.cost>=limit : t.cost>limit))) return false;
    const name = normalize([t.category,t.language,t.name,t.style,t.id].join(' '));
    return words.every(w=>name.includes(w));
  };
}

export function InvitationGallery({initialTerm=''}) {
  const [templates, setTemplates] = React.useState([]);
  const [term, setTerm] = React.useState(initialTerm);
  const [pricing, setPricing] = React.useState(null);
  const [all, setAll] = React.useState(false);
  React.useEffect(() => {
    const ctrl = new AbortController();
    if(typeof fetch!=='function') return;
    const options = {signal:ctrl.signal, credentials:'omit', referrerPolicy:'no-referrer'};
    fetch('/invitations/api/config',options).then(r=>r.ok?r.json():null)
      .then(data=>{if(!ctrl.signal.aborted) setPricing(data);}).catch(()=>{});
    fetch('/invitations/api/templates', options)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!ctrl.signal.aborted && Array.isArray(data?.templates)) {
          setTemplates(data.templates.filter(t => t?.active !== false && typeof t?.id==='string' && /^[a-z0-9-]+$/.test(t.id)));
        }
      }).catch(() => {}); // The permanent directory link works without this request.
    return () => ctrl.abort();
  }, []);
  const matches = templates.map(t=>({...t,cost:pricing?.checkoutEnabled===true
    ? (t.pricePaise ?? pricing.singlePricePaise) : null})).filter(matchInvitation(term));
  return <section aria-label="Video designs" style={{marginBottom:28}}>
    <h2 style={{fontFamily:'var(--serif)'}}>Choose your video invitation</h2>
    <p style={{marginBlock:12}}>Preview with your photos and music for free. Pay for the finished HD MP4, then download it to share on WhatsApp.</p>
    <details style={{marginBlock:14,lineHeight:1.6}}>
      <summary style={{cursor:'pointer'}}>Can I make a Hindi wedding invitation for WhatsApp?</summary>
      <p>Yes. Search for “Hindi wedding”, open a design and add your names, dates and venue in Hindi. Play the free preview to check spelling and timing. The paid download is an HD MP4.</p>
      <a style={link} href="/invitations/hindi-invitation-maker.html" lang="hi">हिंदी में शादी का निमंत्रण बनाएं →</a>
    </details>
    {!!templates.length && <>
      <label>Occasion, language or design
        <input type="search" placeholder="Try Hindi wedding under ₹500" value={term}
          onChange={e=>{setTerm(e.target.value);setAll(false);}}
          style={{display:'block',width:'100%',maxWidth:440,padding:12,marginBlock:10,fontSize:16}}/>
      </label>
      <p role="status">{matches.length ? matches.length+' available' : 'No confirmed matches. Try another language or remove the price limit.'}</p>
      {term && <button type="button" onClick={()=>{setTerm('');setAll(false);}} style={{padding:12,textDecoration:'underline'}}>Clear search</button>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(min(138px,100%),1fr))',gap:16,marginBlock:16}}>
        {matches.slice(0,all?matches.length:6).map(t=><a key={t.id} href={'/invitations/create-'+t.id+'.html'} style={{color:'inherit'}}>
          <img src={'/invitations/covers/'+t.id+'.webp'} width="414" height="736" loading="lazy" alt=""
            style={{display:'block',width:'100%',height:'auto',borderRadius:12,marginBottom:8}}/>
          <strong>{t.name}</strong><br/><small>{t.category} · {t.language}</small>
          {Number.isSafeInteger(t.cost) && t.cost>0 && <div style={{marginTop:4}}>₹{(t.cost/100).toLocaleString('en-IN')} · HD MP4</div>}
          <span style={{...link,display:'block',paddingBlock:8}}>View design →</span>
        </a>)}
      </div>
      {matches.length>6 && <button className="ap-btn" type="button" aria-expanded={all} onClick={()=>setAll(!all)}>{all?'Show fewer':'Show all '+matches.length+' designs'}</button>}
    </>}
    <a style={{...link,display:'inline-block',padding:12}} href="/invitations/invitation-templates.html">Open the full template library →</a>
  </section>;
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
        <a style={link} href="/collection/digital-video-invitations">Digital video collection</a>
        <a style={link} href="/invitations/engagement-invitations.html">Engagement</a>
        <a style={link} href="/invitations/baby-shower-invitations.html">Baby shower</a>
        <a style={link} href="/invitations/hindi-invitation-maker.html">हिंदी निमंत्रण</a>
      </div>
    </section>
  );
}
