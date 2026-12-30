const fs=require('node:fs');
const path=require('node:path');
const designs=require('../src/data/weddingSites.json');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const route=d=>'/wedding-websites/'+d.slug;
const photo=d=>'/wedding-websites/'+d.id+'.webp';
const nameLink=d=>`<a href="${route(d)}">${escape(d.name)}</a>`;
const links=`<nav aria-label="Wedding website templates">${designs.map(nameLink).join(' · ')}</nav>`;
// Example captions are public sample text, never a guest name or a real RSVP.
const guide = {
 royal: {
  title:'Royal Udaipur Wedding Website with RSVP',
  description:'Preview a palace wedding website with haldi, mehndi, sangeet and wedding timings. Add your photos and share directions and an RSVP link with guests.',
  caption:'Our wedding weekend starts with haldi on [date]. Open the link for the four function timings and let us know by [date] if you can join us.',
  video:['haldi-mehndi-invitations','Haldi and mehndi invitation videos']
 },
 'desert-rose': {
  title:'Rajasthani Wedding Website with RSVP | Desert Rose',
  description:'Explore a Jaisalmer palace invitation with music, three editable events and online RSVP. Add travel notes and share your wedding venue on a map.',
  caption:'Join us in [city] for our palace wedding. The shuttle leaves [pickup point] at [time]. Please use the link for the schedule and RSVP.',
  video:['create-rajput-saga','Rajasthani wedding video invitation']
 },
 'lotus-morning': {
  title:'Kerala Wedding Website with RSVP | Lotus Morning',
  description:'Plan a Kerala wedding invitation with muhurtham and sadya timings, photos and directions. Preview the lotus design and collect replies online.',
  caption:'Please join us at [venue] by [time] for the muhurtham. Sadya follows at [time]. The invitation link has directions and a place to reply.',
  video:['wedding-invitation-wording','Family invitation wording']
 },
 noor: {
  title:'Nikah & Walima Invitation Website with RSVP | Noor',
  description:'Invite guests to your Nikah and Walima with one wedding website. Preview Noor, add the event details and photos, and collect replies through a single link.',
  caption:'With our families, we invite you to our Nikah on [date] and Walima on [date]. Please check the hall for each event and reply using the link.',
  video:['create-nikah-noor','Nikah video invitation in Urdu']
 },
 'salt-and-silk': {
  title:'Goa Beach Wedding Website with RSVP | Salt & Silk',
  description:'Preview a beach wedding website for your Goa celebration. Share arrival times, venue directions, music and a wedding RSVP link with travelling guests.',
  caption:'We’re getting married by the sea in [city]. Please arrive at [meeting point] by [time] IST. Open the invitation for directions and RSVP.',
  video:['save-the-date','Save the date videos for travelling guests']
 }
};
function render(build,site){
 const dir=path.join(build,'wedding-websites');
 fs.mkdirSync(dir,{recursive:true});
 const hub=site+'/invitations/weddings.html';
 const rows=designs.map(d=>{
  const url=site+route(d),image=site+photo(d);
  if(!fs.existsSync(path.join(build,photo(d))))throw Error('Missing design image '+image);
  const advice=guide[d.id];
  const title=advice.title+' | SNERA';
  const description=advice.description;
  const priceQuestion = 'How much does the '+d.name+' wedding website cost?';
  const priceAnswer = 'The one-time price is ₹1,599. You can preview the design before paying. Guests open your link to see the schedule, get directions and RSVP.';
  const answers = [[d.q,d.a],[priceQuestion,priceAnswer]];
  const schema={'@context':'https://schema.org','@graph':[
   {'@type':'WebPage','@id':url,url,name:title,description,inLanguage:'en-IN',isPartOf:{'@type':'CollectionPage',url:hub,name:'SNERA Wedding Websites'},mainEntity:{'@id':url+'#template'},
    hasPart:answers.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}})),breadcrumb:{'@id':url+'#crumbs'},primaryImageOfPage:{'@type':'ImageObject',url:image,width:820,height:1640}},
   {'@type':'Service','@id':url+'#template',name:d.name+' wedding website',url,description,serviceType:d.label,offers:{'@type':'Offer',url,price:1599,priceCurrency:'INR'},image,provider:{'@type':'Organization',name:'SNERA',url:site+'/'},areaServed:'IN'},
   {'@type':'BreadcrumbList','@id':url+'#crumbs',itemListElement:[['SNERA',site+'/'],['Wedding websites',hub],[d.name,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}
  ]};
  const other=designs.filter(o=>o!==d).map(o=>`<a href="${route(o)}"><img loading="lazy" width="820" height="1640" src="${photo(o)}" alt="${escape(o.alt)}">${escape(o.name)}</a>`).join('');
  // The shared wedding studio offers “Customise this design” only on screens with .choices.
  const html=`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><base href="/invitations/">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title>
<link rel="canonical" href="${url}"><meta name="description" content="${escape(description)}">
<meta name="robots" content="index,follow,max-image-preview:large"><meta property="og:site_name" content="SNERA"><meta property="og:type" content="website">
<meta property="og:url" content="${url}"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${image}"><meta property="og:image:alt" content="${escape(d.alt)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon-32x32.webp"><link rel="stylesheet" href="/invitations/wedding/studio.css?v=9"><link rel="stylesheet" href="/wedding-websites/design.css?v=2"><link rel="stylesheet" href="/wedding-websites/preview.css?v=1">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script></head>
<body><header><a href="/" class="logo">snera<span>.</span></a><nav><a href="/invitations/weddings.html?view=gallery#designs">← Back to designs</a><a href="/invitations/weddings.html#orders">My websites</a><button data-do="logout" hidden>Sign out</button></nav></header>
<main id="root"><div class="wed-detail" style="--ink:${d.accent}">
<section class="wed-hero"><button class="wed-art" aria-label="Preview ${escape(d.name)}" data-do="demo" data-id="${d.id}"><img width="820" height="1640" fetchpriority="high" src="${photo(d)}" alt="${escape(d.alt)}"></button>
<div><small>Wedding website template</small><h1>${escape(d.name)}</h1><h2>${escape(d.label)}</h2><p>${escape(d.intro)}</p>
<p><strong>₹1,599</strong> · One-time payment for this wedding website with online RSVP.</p>
<div class="wed-actions choices"><button data-do="demo" data-id="${d.id}">Preview website</button><button class="soft" data-do="choose" data-id="${d.id}">Customise this design</button></div>
<p class="wed-note">Preview with sound. Sample names, dates and venues are editable.</p>
<p>Want us to customise it for you? <a class="snera-assisted-quote" target="_blank" rel="noopener noreferrer" href="https://wa.me/919407104122?text=${encodeURIComponent('Hi SNERA! Please help me customise the '+d.name+' wedding website. Can you share a quote and delivery estimate?')}">Get a free quote on WhatsApp ↗</a>.</p>
<h3>Sample schedule</h3><ol>${d.events.map(e=>'<li>'+e+'</li>').join('')}</ol></div></section>
<section class="wed-guide"><div><h2>Planning your invitation</h2><p>${escape(d.tip)}</p></div><div><h2>${escape(d.q)}</h2><p>${escape(d.a)}</p></div></section>
<h2>${escape(priceQuestion)}</h2>
<p>${escape(priceAnswer)}</p>
<h2>Should I send a wedding website or a video on WhatsApp?</h2>
<p>Share the ${escape(d.name)} website link when guests need directions, a schedule or a way to RSVP. A <a href="/product/personalized-video-invitation">personalised invitation video</a> is a separate MP4 that guests can replay in their chat.</p>
<h2>What’s included with ${escape(d.name)}?</h2>
<p>Personalise your wedding website with family details, up to six photos and the included music or your own licensed MP3. Guests can check the countdown, open directions and reply online. Review your one-time total before paying. After payment, share your link from My websites and track replies there.</p>
<a class="chat" rel="noopener noreferrer" target="_blank" href="https://wa.me/919407104122?text=${encodeURIComponent('Hi SNERA! I have an idea for the '+d.name+' wedding website.')}">Discuss your ideas on WhatsApp</a>
<p>Prefer email? <a href="mailto:contact@snera.in?subject=${encodeURIComponent(d.name+' wedding website enquiry')}">Ask about ${escape(d.name)}</a></p>
<section class="wed-wording"><h2>What can I write on WhatsApp with this link?</h2>
<p>Replace the details in brackets and add the link from My websites.</p>
<blockquote>${escape(advice.caption)}</blockquote>
<nav aria-label="Wedding message and video ideas">
<a href="/wedding-invitation-message">Write a WhatsApp wedding message</a>
<a href="/invitations/${advice.video[0]}.html">${escape(advice.video[1])}</a>
<a href="/invitations/wedding-invitations.html">Browse wedding invitation videos</a></nav></section>
<h2 class="wed-next">More wedding websites</h2><nav class="wed-links" aria-label="Other wedding templates">${other}</nav></div></main>
<footer><a href="/invitations/index.html">SNERA Invitations</a><a href="/invitations/weddings.html">All five designs</a></footer>
<dialog id="checkout" aria-labelledby="checkoutTitle"></dialog><dialog id="modal"></dialog><div id="toast" role="status" hidden></div>
<script src="/wedding-websites/open.js"></script><script defer src="/wedding-websites/preview.js?v=1"></script><script defer src="/snera-help.js?v=invite28"></script></body></html>`;
  fs.writeFileSync(path.join(dir,d.slug+'.html'),html);
  return {path:route(d),lastmod:"2026-12-28T00:00:00Z",images:[image],indexable:true};
 });
 return rows;
}
module.exports={render,links};
