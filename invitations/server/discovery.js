'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {duration, rituals, separateVenue} = require('./scenes');
const {designCopy} = require('./design-copy');
const {guides} = require('./guide-copy');
const catalog = require('./catalog.json');
const base = 'https://snera.in/invitations/';
const shell = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const directory = 'invitation-templates';
const reviewedTitles = new Map(Object.entries({
  "create-rajput-saga": [
    "Rajasthani Wedding Invitation Video – Palace of Promises | SNERA",
    "Rajasthani Wedding Video – Palace of Promises | SNERA"
  ],
  "create-heritage-wedding": [
    "Gujarati Wedding Invitation Video – Heritage Celebrations | SNERA",
    "Gujarati Wedding Video – Heritage Celebrations | SNERA"
  ],
  "create-cradle": [
    "Cradle Ceremony Video Invitation – Welcome Little One | SNERA",
    "Cradle Ceremony Invitation – Welcome Little One | SNERA"
  ],
  "create-half-saree": [
    "Half Saree Function Video Invitation – Blossoming Grace | SNERA",
    "Half Saree Invitation Video – Blossoming Grace | SNERA"
  ],
  "create-south-indian": [
    "South Indian Wedding Invitation Video – Jasmine & Vows | SNERA",
    "South Indian Wedding Video – Jasmine & Vows | SNERA"
  ],
  "birthday-invitation-wording": [
    "Birthday Invitation Messages for Kids, Teens and Adults | SNERA",
    "Birthday Invitation Messages for All Ages | SNERA"
  ],
  "create-dhoti": [
    "Dhoti Ceremony Video Invitation – Sacred Cloth Ceremony | SNERA",
    "Dhoti Ceremony Video Invitation – Sacred Cloth | SNERA"
  ],
  "hindi-invitation-maker": [
    "हिंदी में शादी और जन्मदिन का वीडियो निमंत्रण कैसे बनाएँ | SNERA",
    "हिंदी में शादी और जन्मदिन का वीडियो निमंत्रण | SNERA"
  ],
  "wedding-invitation-wording": [
    "Indian Wedding Invitation Wording in English for WhatsApp | SNERA",
    "Indian Wedding Invitation Wording for WhatsApp | SNERA"
  ]
}));
function reviewedTitle(key, title) {
  const review = reviewedTitles.get(key);
  return review && review[0] === title ? review[1] : title;
}
const known = new Set(catalog.map(t => t.id));
const curated = rows => rows.filter(t => t.active !== false && known.has(t.id));
const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const design = t => 'create-' + t.id;
const preview = t => 'index.html#' + (t.category.includes('Wedding') ? 'wedding/' : 'design/') + t.id;
const priceFor = (t, amount) => Number.isSafeInteger(t.pricePaise) ? t.pricePaise : amount;
const money = amount => '₹' + (amount / 100).toLocaleString('en-IN');
const keys = rows => [directory, ...Object.keys(guides), ...curated(rows).map(design)];
const allKeys = new Set(keys(catalog));
const image = t => 'covers/' + t.id + '.webp';
const catalogueLink = '<a href="invitation-templates.html">All invitation templates ↗</a>';
const studio = '<a href="index.html">Invitation maker</a>';
const messageMaker = '<a href="/wedding-invitation-message">Wedding WhatsApp message maker</a>';
// These are editable personal-message suggestions, not automatic translations.
// Display a sample only while the design and its starting language match.
const weddingLines = {
  'marathi-mangal':['Marathi','mr-IN','आमच्या विवाहसोहळ्याला कुटुंबासह उपस्थित राहून आम्हाला आशीर्वाद द्यावेत, ही नम्र विनंती.'],
  'gujarati-ganesh':['Gujarati','gu-IN','અમારા લગ્ન પ્રસંગે આપ સહપરિવાર પધારી અમને આશીર્વાદ આપશો એવી હાર્દિક વિનંતી.'],
  'tamil-temple':['Tamil','ta-IN','எங்கள் திருமண விழாவில் தாங்கள் குடும்பத்துடன் கலந்துகொண்டு எங்களை வாழ்த்த அன்புடன் அழைக்கிறோம்.'],
  'hindi-royal':['Hindi','hi-IN','हमारे विवाह में आप सपरिवार पधारें और हमें अपना आशीर्वाद दें।'],
  'bengali-shubho':['Bengali','bn-IN','আমাদের বিয়েতে সপরিবারে এসে আমাদের আশীর্বাদ করবেন।'],
  'punjabi-phulkari':['Punjabi','pa-IN','ਸਾਡੇ ਵਿਆਹ ਵਿੱਚ ਪਰਿਵਾਰ ਸਮੇਤ ਪਹੁੰਚ ਕੇ ਸਾਨੂੰ ਆਪਣਾ ਅਸ਼ੀਰਵਾਦ ਦਿਓ ਜੀ।'],
  'south-indian':['Telugu','te-IN','మా వివాహానికి మీరు కుటుంబ సమేతంగా విచ్చేసి మమ్మల్ని ఆశీర్వదించవలసిందిగా కోరుతున్నాము.'],
  'nikah-noor':['Urdu','ur-IN','ہمارے نکاح میں اپنے اہلِ خانہ کے ساتھ تشریف لائیں اور ہمیں اپنی دعاؤں میں یاد رکھیں۔']
};
function messageExample(t) {
  const sample = weddingLines[t.id];
  if(!sample || sample[0] !== t.language || !t.category.includes('Wedding')) return '';
  const [language, lang, line] = sample;
  return `<p>Try this ${language} line in Personal message</p><div class="wording"><blockquote lang="${lang}" dir="auto">${escape(line)}</blockquote><button type="button" class="copy-example" hidden>Copy message</button></div>`;
}
const guideLinks = current => `<nav class="reading" aria-label="Invitation guides" lang="en-IN">
  <h2>Need help with the wording?</h2><div>${Object.entries(guides)
    .filter(([k]) => k !== current).map(([k,g]) =>
      `<a href="${k}.html" lang="${g.lang}">${escape(g.label)} <span aria-hidden="true">↗</span></a>`).join('')}</div></nav>`;
function item(t) {
  return `<a class="sample" data-lang="${escape(t.language)}" data-style="${escape(t.style)}" href="${design(t)}.html"><div><img width="414" height="736" loading="lazy"
    src="${image(t)}" alt="${escape(t.name)} • ${escape(t.category)} video invitation"><span>${duration(t)}s</span></div>
    <strong>${escape(t.name)}</strong><small>${escape(t.category)} · ${escape(t.language)}</small></a>`;
}
function grid(rows,heading) {
  if (!rows.length) return '';
  return `<section class="studio-gallery" lang="en-IN"><div class="studio-heading"><h2>${heading}</h2>
    <a href="invitation-templates.html">View all →</a></div>
    <div class="studio-samples">${rows.map(item).join('')}</div></section>`;
}
function listSchema(rows) {
  return {'@type':'ItemList', numberOfItems:rows.length, itemListElement:rows.map((t,i) => ({
    '@type':'ListItem', position:i+1, name:t.name, url:base+design(t)+'.html'
  }))};
}
function html({key, title, desc, photo, body, entity, lang='en-IN', crumbs, pageType='WebPage', items}) {
  const canonical = base+key+'.html';
  const brand = {'@type':'Organization', name:'SNERA', url:'https://snera.in/'};
  const schema = {'@context':'https://schema.org', '@graph':[
    {'@type':pageType, '@id':canonical, name:title, url:canonical, description:desc,
      inLanguage:lang, publisher:brand, primaryImageOfPage:{'@type':'ImageObject',url:base+photo},
      mainEntity:{'@id':canonical+'#main'},breadcrumb:{'@id':canonical+'#crumbs'},
      ...(items?.numberOfItems ? {mentions:items} : {})},
    {...entity, '@id':canonical+'#main'},
    {'@type':'BreadcrumbList','@id':canonical+'#crumbs', itemListElement:[['SNERA','https://snera.in/'],['Video invitations',base+'index.html'],...crumbs]
      .map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}
  ]};
  const product = entity['@type']==='Product';
  const tags = {...(product ? {'og:image:alt':entity.name, 'og:image:width':414, 'og:image:height':736,
      ...(entity.offers ? {'product:price:amount':entity.offers.price,'product:price:currency':'INR'} : {})} : {}),'og:title':title, 'og:description':desc, 'og:url':canonical, 'og:image':base+photo,
    'og:locale':lang.replace('-','_'), 'og:site_name':'SNERA', 'og:type':entity['@type']==='Article'?'article':product?'product':'website'};
  const head = `<title>${escape(title)}</title><meta name="description" content="${escape(desc)}">
    <link rel="canonical" href="${canonical}"><meta name="robots" content="index,follow,max-image-preview:large,max-video-preview:-1">
    <meta name="theme-color" content="#103e39"><meta name="twitter:card" content="summary_large_image">
    ${Object.entries(tags).map(([k,v])=>`<meta property="${k}" content="${escape(v)}">`).join('')}
    <script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`;
  return shell.replace('<html lang="en-IN">',`<html lang="${lang}">`)
    .replace(/<meta name="description"[\s\S]*?<\/title>/,()=>head)
    .replace('<main id="app"></main>',()=>`<main id="app"><div class="studio-landing">${body}</div></main>`)
    .replaceAll('href="#','href="index.html#');
}

const groups = [
  ['Weddings', t => t.category.includes('Wedding')],
  ['Engagement & wedding functions',t => /^(Engagement|Roka|Reception|Mayra Ceremony|Chandla Vidhi|Kanku Pagla|Jal Vidhi|Sakharpuda|Gol Dhana|Baat Pakki|Haldi|Mehndi|Save the Date)$/.test(t.category)],
  ['Birthdays & anniversaries', t => /^(Birthday|Anniversary)$/.test(t.category)],
  ['Baby showers & family milestones', t => /^(Baby Shower|Godh Bharai|Seemantham|Simant Sanskar|Naming Ceremony|Mundan|Thread Ceremony|Annaprashan|Cradle Ceremony|Ear Piercing Ceremony|Half Saree Function|Announcement|Dhoti Ceremony|Dhund Utsav|Chhathi Ceremony|Upnayan Sanskar)$/.test(t.category)],
  ['Home, work & celebrations', t => /^(House Warming|Inauguration|Retirement)$/.test(t.category)],
  ['Festivals & prayer gatherings', () => true]
];
const groupFor = t => groups.findIndex(([,matches])=>matches(t));
function directoryPage(rows) {
  const byGroup = groups.map(([name],i)=>[name, rows.filter(t=>groupFor(t)===i)]).filter(([,list])=>list.length);
  const desc = 'Compare Indian video invitation templates for WhatsApp by occasion, language and length. Open a design to see its schedule, preview it and add your own details.';
  return html({
    key:directory, title:'Video Invitation Templates by Occasion & Language | SNERA', desc,
    photo:rows.length?image(rows[0]):'assets/product-cover.webp',
    pageType:'CollectionPage', entity:listSchema(byGroup.flatMap(([,list])=>list)),
    crumbs:[['Invitation templates',base+directory+'.html']],
    body:`<div class="studio-inner lookup"><div class="way">${studio} / Templates</div>
      <h1>Video invitation templates</h1>
      <p>Find a design for your occasion. Each card shows the sample length and starting language. You can change the labels in the editor.</p>
      <a class="motion-library" href="index.html#templates">▶ &nbsp; Browse animated previews</a>
      <div class="lookup-controls" hidden>
      <label>Find a design<input type="search" id="find-invite" placeholder="Try shaadi, roka or birthday"></label>
      <label>Starting language<select id="find-language"><option value="">All languages</option>${[...new Set(rows.map(t=>t.language))].sort().map(l=>`<option>${escape(l)}</option>`).join('')}</select></label>
      <span aria-live="polite" id="design-count">${rows.length} designs</span></div>
      ${byGroup.map(([name,list])=>`<section class="lookup-group"><h2>${name}</h2><div class="studio-samples">${list.map(item).join('')}</div></section>`).join('')}
      ${guideLinks()}</div>`
  });
}

function guide(key, rows) {
  const g = guides[key], hi = g.lang==='hi-IN';
  const designs = g.templates.map(id=>rows.find(t=>t.id===id)).filter(Boolean);
  const photo = designs.length ? image(designs[0]) : 'assets/product-cover.webp';
  const next = hi
    ? '<p>अपनी तारीख और जगह जोड़ने के लिए <a href="/wedding-invitation-message">शादी का WhatsApp संदेश लिखें</a>। हिंदी, अंग्रेज़ी, हिंग्लिश या मराठी चुनें। साथ में <a href="wedding-invitations.html">शादी का वीडियो निमंत्रण</a> भी बना सकते हैं।</p>'
    : key==='wedding-invitation-wording' || key==='whatsapp-invitation-message'
      ? `<p>Use the ${messageMaker} to write a personal note in English, Hindi, Hinglish or Marathi. You can send it with a <a href="wedding-invitations.html">wedding invitation video</a> or a <a href="weddings.html">wedding website with RSVP</a>.</p>`
      : '';
  return html({key, title:reviewedTitle(key,g.title+' | SNERA'), lang:g.lang, desc:g.intro, photo,
    crumbs:[[g.label,base+key+'.html']],
    entity:{'@type':'Article', headline:g.heading, description:g.intro, inLanguage:g.lang,
      image:base+photo, author:{'@type':'Organization',name:'SNERA',url:'https://snera.in/'},
      mainEntityOfPage:base+key+'.html'},
    body:`<div class="studio-inner"><div class="way" lang="en-IN">${studio} / ${catalogueLink}</div>
    <article class="invite-guide"><h1>${escape(g.heading)}</h1><p>${escape(g.intro)}</p>${next}
    ${g.sections.map(s=>`<section><h2>${escape(s.title)}</h2><p>${escape(s.body)}</p>
       ${s.example?`<div class="wording"><blockquote>${escape(s.example)}</blockquote><button type="button" class="copy-example" hidden>${hi?'संदेश कॉपी करें':'Copy message'}</button></div>`:''}</section>`).join('')}</article>
    ${grid(designs,'Try a design')}${guideLinks(key)}</div>`
  });
}

function detail(t,rows,amount,enabled) {
  const key = design(t), canonical = base+key+'.html', price = priceFor(t,amount);
  const {intro,tip,checklist} = designCopy(t);
  const label = t.category === 'House Warming' ? 'Housewarming' : t.category;
  const includesLabel = t.name.toLowerCase().includes(label.toLowerCase());
  const heading = includesLabel ? t.name : label+' · '+t.name;
  const timeline = ['Opening','Personal message', ...rituals(t), separateVenue(t)?'Date & time':'Date & venue',
    ...(separateVenue(t)?['Venue']:[]),'Closing'];
  const categoryMatch = x => (x.category===t.category?4:0)+(x.language===t.language?2:0)+(x.style===t.style?1:0);
  // Reserve one slot for the next active design in the group so popular
  // templates cannot crowd every other design out of the related links.
  const group = rows.filter(x=>groupFor(x)===groupFor(t));
  const next = group[(group.indexOf(t)+1)%group.length];
  const related = group.filter(x=>x!==t && x!==next)
    .sort((a,b)=>categoryMatch(b)-categoryMatch(a)).slice(0,3);
  if(next && next!==t) related.push(next);
  const occasion = t.category.includes('Wedding') || t.category==='Reception' ? 'wedding-invitations'
    : /^(Haldi|Mehndi)$/.test(t.category) ? 'haldi-mehndi-invitations'
    : /^(Engagement|Roka|Sakharpuda|Baat Pakki|Gol Dhana)$/.test(t.category) ? 'engagement-invitations'
    : /^(Baby Shower|Godh Bharai|Seemantham|Simant Sanskar)$/.test(t.category) ? 'baby-shower-invitations'
    : t.category==='Birthday' ? 'birthday-invitations'
    : t.category==='Save the Date' ? 'save-the-date' : '';
  const occasionLink = occasion ? ' / <a href="'+occasion+'.html">'+
    escape(occasion.replaceAll('-', ' ').replace('haldi mehndi','haldi & mehndi'))+'</a>' : '';
  const events = new Intl.ListFormat('en-IN').format(rituals(t));
  const summary = t.name+' has a '+duration(t)+'-second sample with '+t.language+
    ' labels and '+timeline.length+' scenes'+(events?', including '+events:'')+'.';
  const detailText = summary+' '+(enabled?'Preview for free. The finished HD MP4 for WhatsApp costs '+money(price)+'.':'Preview and personalise it for free. Checkout is unavailable.');
  const suffix = enabled ? ' HD MP4 for WhatsApp · '+money(price)+'.' : ' Preview for free.';
  const wedding = t.category.includes('Wedding');
  const weddingRelated = groupFor(t) <= 1;
  const searchLabel = label==='Wedding' && t.language!=='English' ? t.language+' Wedding' : label;
  const format = weddingRelated ? ' Invitation Video' : ' Video Invitation';
  const title = includesLabel ? t.name+format : searchLabel+format+' – '+t.name;
  return html({key, title:reviewedTitle(key,title+' | SNERA'), desc:intro.length+suffix.length<=160?intro+suffix:intro, photo:image(t),
    crumbs:[['Invitation templates',base+directory+'.html'],[t.name,canonical]],
    entity:{'@type':'Product', name:heading+' video invitation', description:detailText, url:canonical,
      image:base+image(t), sku:'invite-'+t.id, category:label+' video invitations',
      brand:{'@type':'Brand',name:'SNERA'}, mainEntityOfPage:{'@id':canonical},
      additionalProperty:[['Sample duration',duration(t)+' seconds'],['Scenes',timeline.length],['Label language',t.language],['Style',t.style],['Video format','HD MP4']]
        .map(([name,value])=>({'@type':'PropertyValue',name,value})),
      ...(enabled?{offers:{'@type':'Offer', price:price/100, priceCurrency:'INR',url:canonical,
        availability:'https://schema.org/InStock',seller:{'@type':'Organization',name:'SNERA',url:'https://snera.in/'}}}:{})},
    body:`<section class="studio-intro design-hero">
      <div class="studio-copy">
        <div class="studio-kicker">${studio} / <a href="invitation-templates.html">Templates</a>${occasionLink}</div>
        <h1>${escape(t.name)} <em>${includesLabel?'Video invitation':escape(label)+' video invitation'}</em></h1>
        <p>${escape(intro)}</p>
        <div class="studio-buttons"><a class="go" href="index.html#editor/${t.id}">Personalise this design →</a>
        <a class="watch" href="${preview(t)}"><span>▶</span> Watch sample</a></div>
        <div class="studio-proof">Free preview <b>✦</b> ${enabled?'HD MP4 for '+money(price):'Checkout unavailable'} <b>✦</b> Digital delivery</div>
      </div>
      <a class="design-cover" href="${preview(t)}" aria-label="Watch ${escape(t.name)}"><img width="414" height="736" fetchpriority="high" src="${image(t)}" alt="${escape(t.name)} · ${escape(label)} invitation cover with ${escape(t.language)} labels"><span>▶ &nbsp; ${duration(t)} sec</span></a>
    </section>
    <div class="studio-inner">
      <section class="planning"><div><h2>What to include</h2><ul>${checklist.map(v=>`<li>${escape(v)}</li>`).join('')}</ul>
      <p>${escape(tip)}</p>${messageExample(t)}</div>
      <div><h2>Inside the video</h2><p>${escape(detailText)}</p><p>Style · ${escape(t.style)}</p>
      <ol>${timeline.map((part,i)=>`<li><small>${i*6}s</small> ${part}</li>`).join('')}</ol>
      <p>Choose your language, photo and music in the editor. Each extra event adds six seconds. Once payment is verified and rendering finishes, download the MP4 from <a href="index.html#orders">My video orders</a> and share it on WhatsApp.</p></div></section>
      ${weddingRelated?`<div class="invite-guide"><p>Sending this video to guests? Write a caption with the ${messageMaker}.</p>
        ${wedding?'<p>Need a map and guest replies as well as a video? <a href="weddings.html">Explore wedding websites with online RSVP</a>.</p>':
          '<p>Planning more functions? <a href="wedding-invitations.html">Make a wedding video with a separate schedule for each event</a>.</p>'}</div>`:''}
      ${grid(related,'More designs')}${guideLinks()}</div>`
  });
}

function discover(key,templates,amount,enabled) {
  const rows = curated(templates);
  if (key === directory) return directoryPage(rows);
  if (Object.hasOwn(guides,key)) return guide(key,rows);
  const t = rows.find(t=>design(t)===key);
  return t ? detail(t,rows,amount,enabled) : null;
}
module.exports={allKeys,keys,curated,discover,design,preview,item,guideLinks,listSchema,priceFor,html,messageMaker};
