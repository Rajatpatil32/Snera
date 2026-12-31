import designs from '../data/weddingSites.json';
import React from 'react';
import './InvitationFeature.css';
import {trackGrowth} from '../utils/growth';
import {whatsAppLink} from '../utils/whatsapp';

const link = {color:'inherit', textDecoration:'underline', textUnderlineOffset:4};
const row = {display:'flex', alignItems:'center', justifyContent:'center', gap:'10px 20px',
  flexWrap:'wrap', fontSize:14, lineHeight:1.6};
const formats = [
  {
    title:'Wedding websites', href:'/invitations/weddings.html',
    description:'₹1,599 · Schedule, map and guest RSVPs.',
    image:'/wedding-collection.webp', width:950, height:475, position:'31% 50%',
  },
  {
    title:'Wedding video invitations', href:'/invitations/wedding-invitations.html',
    description:'From ₹249 · Preview free, download an HD MP4.',
    image:'/invitations/covers/rajput-saga.webp', width:414, height:736, position:'50% 96%',
    background:'linear-gradient(105deg, #376f60, #0c3934)',
  },
];

export function StudioAnswers({ answers }) {
  if (!answers?.length) return null;
  return <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,320px),1fr))',gap:16,marginBottom:20}}>
    {answers.map(({q,a,lang,path,label}) => <section key={q} lang={lang} style={{lineHeight:1.6}}>
      <h2 style={{fontSize:'1.05rem',lineHeight:1.45,marginBottom:4}}>{q}</h2>
      <p>{a}{path && <> <a href={path} style={link}>{label}</a></>}</p>
    </section>)}
  </div>;
}

export function WeddingMessageLink() {
  return <a href="/wedding-invitation-message" style={link}>Free WhatsApp wedding message maker</a>;
}

const aliases = new Map(Object.entries({
  shaadi:'wedding', shadi:'wedding', marriage:'wedding', vivah:'wedding', sagai:'engagement',
  weddings:'wedding', birthdays:'birthday', bday:'birthday', mehendi:'mehndi', nikkah:'nikah', puja:'pooja', naamkaran:'naming',
  शादी:'wedding', विवाह:'wedding', लग्न:'wedding', हिंदी:'hindi', हिन्दी:'hindi', मराठी:'marathi',
  ગુજરાતી:'gujarati', લગ્ન:'wedding', தமிழ்:'tamil', திருமணம்:'wedding', ਪੰਜਾਬੀ:'punjabi',
  বাংলা:'bengali', বিয়ে:'wedding', తెలుగు:'telugu', పెళ్లి:'wedding', اردو:'urdu',
  जन्मदिन:'birthday', सगाई:'engagement', हल्दी:'haldi', मेहंदी:'mehndi', पूजा:'pooja',
  गोद:'godh', भराई:'bharai', गृह:'house', प्रवेश:'warming', griha:'house', pravesh:'warming'
}));
const normalize = str => str.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();

export function matchInvitation(term) {
  const input = term.toLowerCase()
    .replace(/[०-९]/g,n=>String(n.charCodeAt(0)-2406))
    .replace(/(\d),(?=\d{3}\b)/g,'$1')
    .replace(/\be[ -]?(invites?|invitations?|cards?)\b/g,'$1')
    .replace(/\b(?:housewarming|griha pravesh)\b/g,'house warming')
    .replace(/\bgodhbharai\b/g,'godh bharai');
  const price = input.match(/(?:\b(under|below|less than|up to|within|max(?:imum)?)\s*(?:rs\.?|inr|₹)?\s*(\d{1,6})\b|(?:₹|rs\.?|inr)?\s*(\d{1,6})\s*(?:रुपये|रुपए)?\s*(?:से कम|तक|के अंदर))/);
  const limit = price ? Number(price[2] || price[3])*100 : null;
  const strict = price && /under|below|less than|से कम/.test(price[0]);
  const words = normalize(price ? input.replace(price[0],' ') : input).split(' ')
    .filter(w=>w && !/^(where|how|can|i|find|get|make|create|show|me|a|an|the|my|with|to|for|of|in|on|and|online|digital|editable|personali[sz]ed|customi[sz]ed|custom|hd|mp4|whatsapp|invitations?|invites?|maker|designs?|templates?|videos?|cards?|photos?|music|rupees|rs|का|की|के|लिए|में|डिजिटल|ऑनलाइन|वीडियो|निमंत्रण|कार्ड|कैसे|बनाएं|बनाए|चाहिए|पत्रिका)$/.test(w))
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
  const priced = templates.map(t=>{
    const cost = t.pricePaise ?? pricing?.singlePricePaise;
    return {...t,cost:pricing?.checkoutEnabled===true && Number.isSafeInteger(cost) && cost>0 ? cost : null};
  });
  const matches = priced.filter(matchInvitation(term));
  const minimum = priced.length && priced.every(t=>t.cost!==null) ? Math.min(...priced.map(t=>t.cost)) : null;
  const priceNote = pricing?.checkoutEnabled===false ? 'Checkout is currently unavailable.' :
    minimum ? 'HD MP4 downloads start at ₹'+(minimum/100).toLocaleString('en-IN')+'. Pay after previewing, then download when rendering finishes.' :
    'Open a design to check its HD MP4 price and availability.';
  return <section aria-label="Video designs" style={{marginBottom:28}}>
    <h2 style={{fontFamily:'var(--serif)'}}>Choose your video invitation</h2>
    <p style={{marginBlock:12}}>Preview with your photos and music for free. {priceNote}</p>
    <p style={{marginBlock:12}}>Prefer not to edit a template yourself? <a style={link} href={whatsAppLink("Hi SNERA! I would like you to create my video invitation. Please share a quote and delivery estimate.")} target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event("snera:whatsapp"))}>Get a free assisted invitation quote on WhatsApp ↗</a></p>
    <p style={{marginBlock:12}}>Wedding planners, photographers and event organisers: <a style={link} href={whatsAppLink("Hi SNERA! I am a wedding planner, photographer or event organiser. Please share your video invitation and wedding website partnership options, pricing and delivery estimates.")} target="_blank" rel="noopener noreferrer" onClick={()=>window.dispatchEvent(new Event("snera:whatsapp"))}>Discuss partner orders on WhatsApp ↗</a>.</p>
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
        {matches.slice(0,all?matches.length:6).map(t=><article key={t.id} style={{minWidth:0,overflowWrap:'anywhere'}}>
          <a onClick={()=>trackGrowth('preview')} href={'/invitations/create-'+t.id+'.html'} style={{color:'inherit'}}>
          <img src={'/invitations/covers/'+t.id+'.webp'} width="414" height="736" loading="lazy" alt=""
            style={{display:'block',width:'100%',height:'auto',borderRadius:12,marginBottom:8}}/>
          <strong>{t.name}</strong><br/><small>{t.category} · {t.language}{Number.isSafeInteger(t.duration) && t.duration>0 ? ' · '+t.duration+'s' : ''}</small>
          {Number.isSafeInteger(t.cost) && t.cost>0 && <div style={{marginTop:4}}>₹{(t.cost/100).toLocaleString('en-IN')} · HD MP4</div>}
          <span style={{...link,display:'block',paddingBlock:8}}>Preview free →</span>
          </a>
          <a href={whatsAppLink('Hi SNERA! Can you help me personalise '+t.name+' for my event? https://snera.in/invitations/create-'+t.id+'.html')}
            style={{...link,display:'inline-flex',alignItems:'center',paddingBlock:8,minHeight:44,color:'#126447'}}
            target="_blank" rel="noopener noreferrer" aria-label={'Ask on WhatsApp about '+t.name}
            onClick={()=>window.dispatchEvent(new Event('snera:whatsapp'))}>Ask on WhatsApp ↗</a>
        </article>)}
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
    <section aria-label="SNERA Invitations" className="sn-invite-strip">
      <div className="sn-invite-options">
        {formats.map(item => (
          <a key={item.href} className="sn-invite-option" href={item.href}
            style={{background:item.background}}>
            <img className="sn-invite-thumb" alt="" width={item.width} height={item.height}
              loading="lazy" src={item.image} style={{objectPosition:item.position}}/>
            <span className="sn-invite-label">
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </span>
            <span aria-hidden="true" className="sn-invite-arrow">→</span>
          </a>
        ))}
      </div>
      <details className="sn-invite-more">
        <summary>More designs &amp; occasions</summary>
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
      </details>
    </section>
  );
}

const featuredOccasions = [
  ['Wedding', 'wedding', 'rajput-saga'],
  ['Birthday', 'birthday', 'birthday-dream'],
  ['Baby shower', 'baby-shower', 'godh-bharai'],
];

export function InvitationSpotlight() {
  return <section className="sn-studio-spotlight" aria-label="Personalised video invitations">
    <div>
      <h2>Make a video invitation</h2>
      <p>Add your names, photos and music. Preview for free.</p>
      <div className="sn-studio-choices">
        <a href="/collection/digital-video-invitations">Choose a design →</a>
        <span>HD MP4 from ₹249</span>
      </div>
    </div>
    <nav aria-label="Video invitations by occasion">
      {featuredOccasions.map(([label, path, cover]) => <a key={path} href={'/invitations/'+path+'-invitations.html'}>
        <img src={'/invitations/covers/'+cover+'.webp'} width="414" height="736" decoding="async" alt=""/>
        {label}
      </a>)}
    </nav>
  </section>;
}

export function FilmShowcase() {
  const festive = Date.now() >= Date.parse('2026-12-24T00:00:00+05:30') && Date.now() < Date.parse('2027-01-08T00:00:00+05:30');
  const films = festive ? [
    ['newyear','Wishes','New Year 2027 video greetings','Add your family photos, names and a personal wish for midnight.'],
    ['party','Party invite','Invite them to the countdown','Share the venue, time, dress code and RSVP details in one video.'],
    ['business','Business','A New Year thank-you','Add your logo, brand colours and a message for clients or colleagues.']
  ] : [
    ['royal-vows','Wedding','Wedding video invitations','Share your names, ceremony date and venue in a personalised film.'],
    ['birthday-dream','Birthday','Birthday video invitations','Invite friends with a favourite photo, party time and location.'],
    ['memories','Family','A family video greeting','Share a favourite memory with your own photos and words.']
  ];
  const [selected,choose] = React.useState(0);
  const [id,,title,description] = films[selected];
  return <section className="sn-film" aria-label="Personalised video greetings">
    <div className="sn-film-screen">
      <video key={id} src={'/films/'+id+'.mp4'} poster={'/films/'+id+'.jpg'} controls muted playsInline preload="none"
        width="720" height="1280" aria-label={title+' · silent sample'}/>
      <a href={'/invitation-samples/'+id}>Read wording ↗</a>
    </div>
    <div className="sn-film-copy">
      <div className="sn-film-tabs">{films.map(([key,label],j)=><button type="button" key={key} aria-pressed={j===selected} onClick={()=>choose(j)}>{label}</button>)}</div>
      <div aria-live="polite"><h2>{title}</h2><p>{description}</p></div>
      <p className="sn-film-note">Custom film · 25-second sample with stock footage. Request a quote for price and delivery.</p>
      <div className="sn-film-links"><a href={'/contact?greeting=film-'+id+'#design-request'}>Get a free quote →</a>
      <a href="/custom-greetings">All 78 films</a></div>
    </div>
    <a className="sn-film-diy" href="/invitations/invitation-templates.html">Prefer to edit a template? Preview free and check HD MP4 prices →</a>
  </section>;
}
