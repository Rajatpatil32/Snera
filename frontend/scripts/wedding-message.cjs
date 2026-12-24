'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {languages, message} = require('../public/wedding-message.js');
const route = '/wedding-invitation-message';
const title = 'Wedding Invitation Message for WhatsApp | Free Maker | SNERA';
const desc = 'Write a WhatsApp wedding invitation in English, Hindi, Hinglish or Marathi. Add names, a date and venue, then copy a message for friends, family or colleagues.';
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const examples = [
  {title:'A wedding invitation from parents', language:'en', audience:1, event:0, first:'Ira', second:'Kabir', date:'2027-02-14', time:'18:00', place:'Rose Lawn, Indore'},
  {title:'शादी का निमंत्रण संदेश हिंदी में', language:'hi', audience:0, event:0, first:'अनन्या', second:'अर्जुन', date:'2027-01-24', time:'19:30', place:'गुलाब बाग, जयपुर'},
  {title:'A short Hinglish invitation for friends', language:'hinglish', audience:2, event:5, first:'Meher', second:'Dev', date:'2027-02-12', time:'19:00', place:'The Courtyard, Bhopal'},
  {title:'A reception message for office colleagues', language:'en', audience:3, event:6, first:'Diya', second:'Rehan', date:'2027-02-22', time:'20:00', place:'The Garden Room, Mumbai'},
  {title:'लग्नपत्रिका मजकूर मराठीत', language:'mr', audience:1, event:0, first:'सायली', second:'अथर्व', date:'2027-02-18', time:'11:30', place:'मंगल कार्यालय, पुणे'},
  {title:'Save the date before the venue is final', language:'en', audience:0, event:1, first:'Sara', second:'Rohan', date:'2027-04-10', place:'Udaipur'}
];
const select = (values) => values.map((v,i)=>'<option value="'+i+'">'+escape(v)+'</option>').join('');
const cards = examples.map((e,i)=>`<article id="sample-${i+1}"><h3 lang="${e.language==='hinglish'?'en-IN':languages[e.language].lang}">${e.title}</h3>
<blockquote lang="${languages[e.language].lang}">${escape(message(e))}</blockquote>
<a hidden href="#composer" data-wording="${e.language}" data-audience="${e.audience}" data-occasion="${e.event}">Use this wording <span aria-hidden="true">↗</span></a></article>`).join('');
function render(build, site) {
  const url = site+route;
  const img = site+'/wedding-websites/desert-rose.webp';
  const schema = {'@context':'https://schema.org','@graph':[
    {'@type':'WebPage','@id':url,url,name:title,description:desc,inLanguage:'en-IN',primaryImageOfPage:img,
      breadcrumb:{'@id':url+'#crumbs'},mainEntity:{'@id':url+'#examples'},publisher:{'@type':'Organization',name:'SNERA',url:site+'/'}},
    {'@type':'ItemList','@id':url+'#examples',name:'Wedding invitation wording to copy',numberOfItems:examples.length,
      itemListElement:examples.map((e,i)=>({'@type':'ListItem',position:i+1,name:e.title,url:url+'#sample-'+(i+1)}))},
    {'@type':'BreadcrumbList','@id':url+'#crumbs',itemListElement:[['SNERA',site+'/'],['Invitations',site+'/invitations/index.html'],['Wedding messages',url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}
  ]};
  const html = `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title><meta name="description" content="${desc}">
<link rel="canonical" href="${url}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#fffaf4"><link rel="icon" href="/favicon-32x32.webp">
<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:site_name" content="SNERA">
<meta property="og:description" content="${desc}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${img}"><meta property="og:image:alt" content="SNERA’s Desert Rose wedding invitation design">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/wedding-message.css">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>
<script defer src="/wedding-message.js"></script><script defer src="/snera-help.js?v=festive27"></script>
</head>
<body>
<header><a class="logo" href="/" aria-label="SNERA home">snera<span>.</span></a>
<nav aria-label="Invitations"><a href="/invitations/index.html">Invitations</a><a href="/invitations/wedding-invitations.html">Wedding videos</a><a href="/invitations/weddings.html">RSVP websites</a></nav></header>
<main>
<div class="intro">
<p class="eyebrow">SNERA Invitations</p>
<h1>Wedding invitation messages <em>for WhatsApp</em></h1>
<p>Write a personal invitation in English, Hindi, Hinglish or Marathi. Copy the text for free, with or without a video.</p></div>
<noscript><p>Copy any of the examples below and change the details. Enable JavaScript to use the personalisation tool.</p></noscript>
<section id="composer" data-snera-buy aria-label="Personalise your wedding invitation message" hidden>
<div class="fields">
<div class="row"><h2>Make it yours</h2><button type="button" id="reset">Clear details</button></div>
<div class="grid">
<label>Language<select id="language">${Object.entries(languages).map(([key,l])=>'<option value="'+key+'">'+l.name+'</option>').join('')}</select></label>
<label>Message style<select id="audience">${select(['Couple','Parents','Friends','Colleagues'])}</select></label>
<label class="wide">Occasion<select id="occasion">${select(languages.en.events)}</select></label>
<label>First partner<input autocomplete="off" type="text" id="first" placeholder="e.g. Meera" maxlength="55" dir="auto"></label>
<label>Second partner<input autocomplete="off" type="text" id="second" placeholder="e.g. Aarav" maxlength="55" dir="auto"></label>
<label>Event date<input type="date" id="date" max="9999-12-31"></label>
<label>Time (optional)<input type="time" id="time"></label>
<label class="wide"><span id="place-label">Venue and city</span><input type="text" id="place" autocomplete="off" placeholder="e.g. Rose Lawn, Indore" maxlength="160" dir="auto"></label>
<label class="wide">Custom closing line (optional)<input autocomplete="off" type="text" id="note" placeholder="e.g. Please RSVP by 10 February." maxlength="220" dir="auto"></label>
</div>
<p class="note">No sign-in. Your details stay in this tab. Type names and places as you’d like them to appear.</p>
</div>
<div class="preview"><div class="paper">
<p class="eyebrow" id="occasion-preview">Wedding</p>
<div id="message" dir="auto" role="region" aria-label="Your invitation message" tabindex="0" data-nosnippet></div>
<span class="ornament" aria-hidden="true">✧</span></div>
<div class="action" data-snera-buy>
<button type="button" id="copy-message"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/></svg> Copy message</button>
<p id="tip"></p><p id="copy-status" role="status"></p>
<a data-events="0" href="/invitations/wedding-invitations.html">Pair it with a wedding video →</a>
<a hidden data-events="1" href="/invitations/save-the-date.html">Preview save the date videos →</a>
<a hidden data-events="2" href="/invitations/engagement-invitations.html">Explore engagement videos →</a>
<a hidden data-events="3,4" href="/invitations/haldi-mehndi-invitations.html">Choose a haldi or mehndi video →</a>
<a hidden data-events="5" href="/wedding-websites/royal-udaipur">See a wedding website with a sangeet schedule →</a>
<a hidden data-events="6" href="/invitations/create-reception.html">Preview a reception invitation →</a>
</div></div></section>
<section class="pairing"><div>
<p class="eyebrow">After you write</p><h2>What should you send with the message?</h2>
<p>Keep the date, time and venue in the chat. Guests can search for the address on the day without replaying a video.</p>
<dl>
<dt><a href="/invitations/wedding-invitations.html">A wedding invitation video</a></dt>
<dd>Choose a design, add photos and music, and preview it for free. The HD MP4 download is paid. Attach it to your WhatsApp message.</dd>
<dt><a href="/invitations/weddings.html">A wedding website with RSVP</a></dt>
<dd>Send one link for the schedule, directions and an attendance reply. If functions are in different places, include the second address in your message.</dd>
<dt>A card or PDF you already have</dt>
<dd>Attach the file and paste the message underneath. Name the function guests are invited to, especially for a reception after a private ceremony.</dd>
</dl></div>
<a class="poster" href="/wedding-websites/desert-rose"><img width="820" height="1640" loading="lazy" src="/wedding-websites/desert-rose.webp" alt="Illustrated couple at a sandstone palace at sunset"><span>Explore Desert Rose ↗</span></a></section>
<section id="examples"><h2>Wedding invitation wording to copy</h2>
<p>Pick a style to use with your own details. The names and dates below are examples.</p>
<div class="examples">${cards}</div></section>
<section class="read"><h2>Sending invitations to more than one function?</h2>
<p>Write the date, time and venue on a separate line for each event. Send only the functions each guest is attending. For a save the date, the names, date and city are enough.</p>
<nav aria-label="More invitation ideas"><a href="/invitations/wedding-invitation-wording.html">Formal wording and schedules</a>
<a lang="hi-IN" href="/invitations/hindi-invitation-maker.html">हिंदी में शादी का वीडियो कैसे बनाएँ</a>
<a href="/invitations/create-marathi-mangal.html" lang="mr-IN">मराठी लग्नपत्रिका व्हिडिओ</a></nav></section>
</main><footer><a href="/invitations/index.html">SNERA Invitations</a><a href="/contact">Get help</a></footer></body></html>`;
  fs.writeFileSync(path.join(build,route+'.html'), html);
  return {path:route,indexable:true,images:[img]};
}
module.exports={render};
