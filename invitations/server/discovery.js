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
    "Rajasthani Wedding Invitation Video in Hindi | SNERA"
  ],
  "create-heritage-wedding": [
    "Gujarati Wedding Invitation Video – Heritage Celebrations | SNERA",
    "Gujarati Wedding Invitation Video for WhatsApp | SNERA"
  ],
  "create-cradle": [
    "Cradle Ceremony Video Invitation – Welcome Little One | SNERA",
    "Cradle Ceremony Video Invitation for WhatsApp | SNERA"
  ],
  "create-half-saree": [
    "Half Saree Function Video Invitation – Blossoming Grace | SNERA",
    "Half Saree Invitation Video – Blossoming Grace | SNERA"
  ],
  "create-south-indian": [
    "South Indian Wedding Invitation Video – Jasmine & Vows | SNERA",
    "Telugu Wedding Invitation Video – Jasmine & Vows | SNERA"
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
// Short occasion titles should still describe what is being ordered.
// Guard these editorial phrases against renames and changes to starting languages.
const buyerTitles = {
  'create-inauguration': ['Inauguration Video Invitation – New Beginnings | SNERA','English','Shop & Office Opening Invitation Video | SNERA'],
  'create-house': ['Housewarming Video Invitation – A New Home | SNERA','English','Griha Pravesh & Housewarming Invitation Video | SNERA'],
  'create-anniversary-gold': ['Anniversary Video Invitation – Golden Years | SNERA','English','50th Wedding Anniversary Invitation Video | SNERA'],
  'create-naming': ['Naming Ceremony Video Invitation – Named with Love | SNERA','English','Baby Naming Ceremony Invitation Video | SNERA'],
  'create-divine-light': ['Festivals & Pooja Video Invitation – Divine Light | SNERA','Hindi','Ganesh Puja Invitation Video in Hindi | SNERA'],
  'create-festive-glow': ['Festivals & Pooja Video Invitation – Festive Glow | SNERA','English','Diwali Party Invitation Video in English | SNERA'],
  'create-sakharpuda': ['Sakharpuda Invitation Video – Sweet Beginnings | SNERA','Marathi','Marathi Engagement Invitation Video – Sakharpuda | SNERA'],
  'create-nikah': ['Urdu Wedding Invitation Video – Noor-e-Nikah | SNERA','Urdu','Nikah & Walima Invitation Video in Urdu | SNERA'],
  'create-roka-punjabi': ['Roka Invitation Video – A New Bond | SNERA','Punjabi','Punjabi Roka Invitation Video – A New Bond | SNERA']
};
function reviewedTitle(key, title, language) {
  const buyer = buyerTitles[key];
  if (buyer && buyer[0] === title && buyer[1] === language) return buyer[2];
  if ((key==='create-rajput-saga' && language!=='Hindi') ||
      (key==='create-south-indian' && language!=='Telugu')) return title;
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
// Editable captions for invitations where the time or address often needs clarification.
const captionExamples = {
  inauguration:['Inauguration','English','Please join us for the opening of [business name] on [date] at [time]. You’ll find us at [address]. Here is the map pin for the entrance: [link].'],
  house:['House Warming','English','We’d love to welcome you to our new home for our Griha Pravesh on [date]. The puja begins at [time], followed by lunch at [time]. Our address is [flat, building, area]. Map: [link].'],
  naming:['Naming Ceremony','English','Please join us as we share our baby’s name on [date] at [venue]. The naming ceremony begins at [time]. Please let [host] know by [date] if you can join us.'],
  'anniversary-gold':['Anniversary','English','[Names] are celebrating 50 years of marriage. Join us on [date] at [time] at [venue]. If you have a favourite photo or memory of them, please send it to [host] before [date].'],
  'festive-glow':['Festivals & Pooja','English','Join us for a Diwali get-together on [date] from [time] at [address]. Please let [host] know how many of you can make it so we can plan dinner.'],
  'divine-light':['Festivals & Pooja','Hindi','हमारे घर गणेश पूजा में आप सपरिवार आमंत्रित हैं। पूजा [तारीख] को [समय] पर शुरू होगी। पता [पूरा पता]। रास्ते के लिए [मैप लिंक] खोलें।'],
  sakharpuda:['Sakharpuda','Marathi','[नाव] आणि [नाव] यांच्या साखरपुड्याला आपण सहकुटुंब यावे, ही नम्र विनंती. समारंभ [तारीख] रोजी [वेळ] वाजता [स्थळ] येथे आहे.']
};
function messageExample(t) {
  const caption = captionExamples[t.id];
  if (caption && caption[0] === t.category && caption[1] === t.language) {
    const lang = ({Hindi:'hi-IN', Marathi:'mr-IN'})[t.language] || 'en-IN';
    return `<h3>WhatsApp message to send with the video</h3><p>Replace the details in brackets and remove anything that doesn’t apply.</p><div class="wording"><blockquote lang="${lang}" dir="auto">${escape(caption[2])}</blockquote><button type="button" class="copy-example" hidden>Copy message</button></div>`;
  }
  const sample = weddingLines[t.id];
  if(!sample || sample[0] !== t.language || !t.category.includes('Wedding')) return '';
  const [language, lang, line] = sample;
  return `<p>Try this ${language} line in Personal message</p><div class="wording"><blockquote lang="${lang}" dir="auto">${escape(line)}</blockquote><button type="button" class="copy-example" hidden>Copy message</button></div>`;
}
const guideLinks = current => `<nav class="reading" aria-label="Invitation guides" lang="en-IN">
  <h2>Need help with the wording?</h2><div>${Object.entries(guides)
    .filter(([k]) => k !== current).map(([k,g]) =>
      `<a href="${k}.html" lang="${g.lang}">${escape(g.label)} <span aria-hidden="true">↗</span></a>`).join('')}</div></nav>`;
function item(t,amount,enabled) {
  const price = priceFor(t,amount);
  const cost = enabled && Number.isSafeInteger(price) ? 'HD MP4 '+money(price) : 'Preview only';
  return `<a class="sample" data-lang="${escape(t.language)}" data-style="${escape(t.style)}" href="${design(t)}.html"><div><img width="414" height="736" loading="lazy"
    src="${image(t)}" alt="${escape(t.name)} • ${escape(t.category)} video invitation"><span>${duration(t)}s</span></div>
    <strong>${escape(t.name)}</strong><small>${escape(t.category)} · ${escape(t.language)}</small><small>${cost}</small></a>`;
}
function grid(rows,heading,amount,enabled) {
  if (!rows.length) return '';
  return `<section class="studio-gallery" lang="en-IN"><div class="studio-heading"><h2>${heading}</h2>
    <a href="invitation-templates.html">View all →</a></div>
    <div class="studio-samples">${rows.map(t=>item(t,amount,enabled)).join('')}</div></section>`;
}
function listSchema(rows) {
  return {'@type':'ItemList', numberOfItems:rows.length, itemListElement:rows.map((t,i) => ({
    '@type':'ListItem', position:i+1, name:t.name, url:base+design(t)+'.html'
  }))};
}
function html({key, title, desc, photo, body, entity, lang='en-IN', crumbs, pageType='WebPage', items, answers=[]}) {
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
  if (answers.length) {
    schema['@graph'][0].hasPart = answers.map(([name,text]) => ({
      '@type':'Question', name, acceptedAnswer:{'@type':'Answer', text}
    }));
  }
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
function directoryPage(rows,amount,enabled) {
  const byGroup = groups.map(([name],i)=>[name, rows.filter(t=>groupFor(t)===i)]).filter(([,list])=>list.length);
  const desc = 'Compare Indian video invitation templates for WhatsApp by occasion, language and length. Open a design to see its schedule, preview it and add your own details.';
  return html({
    key:directory, title:'Video Invitation Templates by Occasion & Language | SNERA', desc,
    photo:rows.length?image(rows[0]):'assets/product-cover.webp',
    pageType:'CollectionPage', entity:listSchema(byGroup.flatMap(([,list])=>list)),
    crumbs:[['Invitation templates',base+directory+'.html']],
    body:`<div class="studio-inner lookup"><div class="way">${studio} / Templates</div>
      <h1>Video invitation templates</h1>
      <p>Compare the sample length and starting language. Personalise and preview any design free. ${enabled?'Each price is for one finished HD MP4.':'Checkout is currently unavailable.'}</p>
      <nav class="studio-occasions" aria-label="Start with an occasion">
        <a href="wedding-invitations.html">Wedding</a><a href="engagement-invitations.html">Engagement</a>
        <a href="save-the-date.html">Save the date</a><a href="haldi-mehndi-invitations.html">Haldi &amp; mehndi</a>
        <a href="birthday-invitations.html">Birthday</a><a href="baby-shower-invitations.html">Baby shower</a>
        <a href="hindi-invitation-maker.html">हिंदी निमंत्रण</a>
      </nav>
      <a class="motion-library" href="index.html#templates">▶ &nbsp; Browse animated previews</a>
      <div class="lookup-controls" hidden>
      <label>Find a design<input type="search" id="find-invite" placeholder="Try shaadi, roka or birthday"></label>
      <label>Starting language<select id="find-language"><option value="">All languages</option>${[...new Set(rows.map(t=>t.language))].sort().map(l=>`<option>${escape(l)}</option>`).join('')}</select></label>
      <span aria-live="polite" id="design-count">${rows.length} designs</span></div>
      ${byGroup.map(([name,list])=>`<section class="lookup-group"><h2>${name}</h2><div class="studio-samples">${list.map(t=>item(t,amount,enabled)).join('')}</div></section>`).join('')}
      ${guideLinks()}</div>`
  });
}

function guide(key, rows, amount, enabled) {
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
    entity:{'@type':'Article', datePublished:'2026-12-17', headline:g.heading, description:g.intro, inLanguage:g.lang,
      image:base+photo, author:{'@type':'Organization',name:'SNERA',url:'https://snera.in/'},
      mainEntityOfPage:base+key+'.html'},
    body:`<div class="studio-inner"><div class="way" lang="en-IN">${studio} / ${catalogueLink}</div>
    <article class="invite-guide"><h1>${escape(g.heading)}</h1><p><time datetime="2026-12-17">${hi?"प्रकाशित 17 दिसंबर 2026":"Published 17 December 2026"}</time></p><p>${escape(g.intro)}</p>${next}
    ${g.sections.map(s=>`<section><h2>${escape(s.title)}</h2><p>${escape(s.body)}</p>
       ${s.example?`<div class="wording"><blockquote>${escape(s.example)}</blockquote><button type="button" class="copy-example" hidden>${hi?'संदेश कॉपी करें':'Copy message'}</button></div>`:''}</section>`).join('')}</article>
    ${grid(designs,'Try a design',amount,enabled)}${guideLinks(key)}</div>`
  });
}

const invitationPlanningNotes = Object.freeze({
  "birthday-dream": "For a surprise birthday, include the time guests should arrive before the guest of honour. Ask a friend to check that the age and name match the cake or decorations. Keep surprise details in a private message if the video may be forwarded.",
  "mundan": "For a Mundan ceremony, confirm the wording with the family and decide whether the video invites guests to the ritual, a meal or both. If the ceremony is at a temple and lunch is elsewhere, put both addresses and travel time in the accompanying message.",
  "retirement": "For a retirement gathering, check the spelling of the guest of honour’s name and the job title they prefer. If you include years of service, confirm the dates with a colleague first. Mention how guests can contribute a short memory or photograph and give a separate deadline for those messages.",
  "annaprashan": "For a first rice ceremony, confirm whether your family wants the greeting to say Annaprashan or a regional name for the occasion. Distinguish the first feeding from the guest meal and tell relatives when to arrive if they are taking part.",
  "seemantham": "Check how the family spells Seemantham in the chosen language. If the host is arranging a blessing followed by lunch, show the gathering time clearly. Ask the expectant parent which photograph and family details they are comfortable sharing with guests.",
  "simant": "For Simant Sanskar, choose the family’s preferred name for the celebration and ask a fluent reader to check names in the preview. Include the start of the blessing and tell guests separately about any planned meal or seating arrangements.",
  "godh": "For a Godh Bharai gathering, agree on how the family wants to introduce the expectant parent. Use the actual invitation time and indicate whether guests should stay for refreshments. Keep any surprise activity in a separate note to the people organising it.",
  "announcement": "Decide whether you are sharing news or inviting people to an event. For a family announcement, confirm the names and date with the parents. If a visit is planned, send visiting times privately so a forwarded video does not disclose the home address.",
  "teej": "For Teej, tell guests whether the invitation is for a family observance or a larger gathering. If the programme includes songs, mehndi or a meal, include the confirmed times in the caption. Share any colour theme as an optional suggestion.",
  "moon-and-stars": "For a moon-and-stars theme, keep the child's name or birthday message short enough to read against the celestial artwork. Choose a clear portrait if the editor allows photos; a dark or busy background may hide facial details. Send the final video with a plain-text venue and RSVP message.",
  "ear-piercing": "For an ear-piercing celebration, indicate whether guests are invited to the ceremony, a meal afterward or both. Confirm the child's name spelling with the family. If the ceremony and gathering are in different places, include the second address in the accompanying message rather than crowding the video.",
  "cradle": "For a cradle celebration, agree on how the child's name or family name should appear. Some families also combine a naming ceremony; if that applies, clarify which events guests are invited to attend. Send any parking or venue directions separately for guests who are unfamiliar with the location.",
  "anniversary-gold": "For an anniversary, include the couple's names and the milestone only after checking the year. If incorporating a wedding picture, choose one with clear faces and room for text around them. Mention whether the gathering is a surprise or an intimate event when sharing the invitation privately.",
  "chhathi": "For Chhathi, confirm the time of the family observance and who is hosting, since customs differ across households. Choose wording that reflects your own tradition rather than adding a ceremony name you do not follow. Include directions and contact details in the WhatsApp caption if guests need them.",
  "upnayan": "For an Upanayan invitation, confirm the preferred spelling of the ceremony and the child's name with the family. If the ritual and reception have separate time slots, make clear which one guests should attend. Use a short caption for dress guidance or directions when relevant.",
  "mata": "For a Mata-themed invitation, check how the family names the devotional gathering and include any specific programme, such as a prayer or meal, only if planned. Guests may need different arrival times from the main ritual; communicate those in the accompanying WhatsApp text.",
  "rath-yatra": "For Rath Yatra, distinguish between a private family celebration and an organised community gathering. State the meeting venue and the time guests should arrive. If the event includes travel or a procession, send updated directions separately rather than adding too much text to each video scene.",
  "anniversary": "For a couple's anniversary invitation, feature their names as they prefer them displayed and confirm whether the milestone year should appear. Keep the greeting personal but readable. If the celebration is a surprise, share the invitation only with the intended guest group and explain the arrival arrangements in a separate caption.",
  "half-saree": "For a half-saree ceremony, confirm the child's preferred name and the wording of the occasion with the family. If guests are invited to multiple functions, list the actual programme in a short caption. Choose a portrait where the important details remain clear on a small screen.",
  "naming": "For a naming celebration, check the spelling in the selected invitation language, including any transliteration. Decide whether the name will be revealed at the event or can appear in advance. If keeping it a surprise, use a family greeting and share the location privately with confirmed guests.",
  "inauguration": "For an inauguration, show the business or venue name exactly as it should appear to visitors. Confirm the opening ceremony time and address rather than using regular opening hours. If guests need an appointment, parking direction or entrance instruction, add those details in a separate message.",
  "little-party": "For a child's party, use a short readable birthday message and confirm the age if included. Parents may need the party end time, drop-off arrangements and a contact number; share these directly in the invitation caption. Avoid unnecessary personal details in a widely forwarded video.",
  "little-miracle": "For a new baby celebration, choose wording appropriate to the actual event, such as a welcome gathering or family blessing. Confirm whether the parents want a photo shared. Include only information intended for invited guests, and send practical arrival details privately when appropriate.",
  "divine-light": "For a devotional gathering, confirm the name of the prayer, location and start time with the host. If additional activities or refreshments are planned, use the caption to explain them. Keep the greeting uncluttered so the event information remains legible on a phone.",
  "thread": "For a sacred thread ceremony, check how the family wants the ritual named and transliterated. Mention the invited arrival time rather than an assumed ritual schedule. If there are separate blessings or a meal, provide the practical timing in an accompanying message and confirm the venue details before sharing.",
  "dhund": "For a Dhund ceremony, use the family’s preferred spelling and explain the occasion in the accompanying note if some guests are unfamiliar with it. Confirm the child's name and the exact celebration date. Share any specific dress or arrival instructions only when they apply to your gathering.",
  "pooja": "For a pooja invitation, identify the actual prayer or occasion and avoid listing additional rituals that are not planned. Confirm the host name, date and guest arrival time. If the meal or prasad distribution has its own schedule, share that in a separate message.",
  "dhoti": "For a dhoti ceremony, agree on the preferred invitation language and name spelling with the family. Choose a clear photo if desired and verify which functions are open to guests. Send timing and venue details separately if the celebration spans more than one location.",
  "janmashtami": "For Janmashtami, check the date and programme for your own celebration rather than assuming everyone observes the same schedule. Mention the main gathering time and location. If there are separate activities for children, devotional singing or refreshments, describe the actual plan in a WhatsApp caption.",
  "godh-bharai": "For Godh Bharai, agree on the guest list, the name or names to include, and whether the hosts prefer traditional or informal wording. Only share a photo if the expectant parent is comfortable with it. Use the caption for directions and any requests about arrival or gifts.",
  "birthday-royal": "For a royal-themed birthday, use prominent name lettering without crowding the artwork. Check the birthday age and the time guests should arrive; if there is a dress theme, state it clearly in the caption. Play the preview on a small phone before approving the render.",
  "onam": "For Onam, decide whether the invitation is for a family gathering, a community celebration or a meal. Include the relevant place and time; if there are separate activities, explain which ones guests are invited to join. Check names and Malayalam transliteration if applicable.",
  "akhand": "For an Akhand gathering, confirm the precise name of the observance and which part of the programme is open to guests. If the closing ceremony and meal occur separately, send both details in the caption. Use the family's preferred wording and avoid promising a schedule not confirmed by the host.",
  "festive-glow": "For a festive celebration, name the actual festival and indicate whether guests are coming for a prayer, meal or social gathering. Keep the video date specific to your own event. Add practical instructions in a short caption rather than putting every programme detail on the artwork.",
  "house": "For a housewarming, use the new address and confirm the correct building, floor and entrance. Guests may need a map pin or parking details, which are easier to share alongside the video. If a ceremony and reception have different times, explain the guest schedule in the caption.",
  "ganesh": "For a Ganesh celebration, confirm whether the event is a home visit, prayer or community gathering. Include actual invite times, especially if the host is welcoming guests during a defined window. Share accessibility, location and any programme details in plain text with the finished video.",
  "diwali": "For Diwali, tell guests whether they are invited to a family prayer, dinner or festive get-together. Check the event date and address; avoid assuming everyone celebrates at the same hour. Include any relevant arrival or meal arrangements in the WhatsApp message that accompanies the invitation."
});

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
  const answers = [
    ['How much does the '+t.name+' invitation cost?', enabled
      ? 'You can preview it for free. The finished HD MP4 costs '+money(price)+' and is ready to download once payment is verified and the video finishes rendering.'
      : 'You can preview this design for free. Checkout is currently unavailable.'],
    ['Can I personalise this '+label.toLowerCase()+' video for WhatsApp?',
      'Yes. The '+duration(t)+'-second sample starts with '+t.language+' labels. Change the names, date, venue and photo in the editor. Check the preview, then share the downloaded video in your chat.']
  ];
  return html({key, answers, title:reviewedTitle(key,title+' | SNERA',t.language), desc:intro.length+suffix.length<=160?intro+suffix:intro, photo:image(t),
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
        <p class="studio-assisted">Want us to personalise this design for you? <a class="snera-assisted-quote" href="https://wa.me/919407104122?text=${encodeURIComponent('Hi SNERA! I would like you to personalise '+t.name+' for my event. Please share a quote and delivery estimate. '+canonical)}" target="_blank" rel="noopener noreferrer" style="color:inherit;font-weight:700;text-decoration:underline">Get a free quote on WhatsApp ↗</a>.</p>
      </div>
      <a class="design-cover" href="${preview(t)}" aria-label="Watch ${escape(t.name)}"><img width="414" height="736" fetchpriority="high" src="${image(t)}" alt="${escape(t.name)} · ${escape(label)} invitation cover with ${escape(t.language)} labels"><span>▶ &nbsp; ${duration(t)} sec</span></a>
    </section>
    <div class="studio-inner">
      <section class="planning"><div><h2>What to include</h2><ul>${checklist.map(v=>`<li>${escape(v)}</li>`).join('')}</ul>
      <p>${escape(tip)}</p>${Object.hasOwn(invitationPlanningNotes,t.id)?`<h3>Planning your invitation</h3><p>${escape(invitationPlanningNotes[t.id])}</p>`:""}${messageExample(t)}</div>
      <div><h2>Inside the video</h2><p>${escape(detailText)}</p><p>Style · ${escape(t.style)}</p>
      <ol>${timeline.map((part,i)=>`<li><small>${i*6}s</small> ${part}</li>`).join('')}</ol>
      <p>Choose your language, photo and music in the editor. Each extra event adds six seconds. Once payment is verified and rendering finishes, download the MP4 from <a href="index.html#orders">My video orders</a> and share it on WhatsApp.</p></div></section>
      ${weddingRelated?`<div class="invite-guide"><p>Sending this video to guests? Write a caption with the ${messageMaker}.</p>
        ${wedding?'<p>Need a map and guest replies as well as a video? <a href="weddings.html">Explore wedding websites with online RSVP</a>.</p>':
          '<p>Planning more functions? <a href="wedding-invitations.html">Make a wedding video with a separate schedule for each event</a>.</p>'}</div>`:''}
      <section class="invite-guide"><h2>Before you order</h2>
        ${answers.map(([q,a])=>'<h3>'+escape(q)+'</h3><p>'+escape(a)+'</p>').join('')}
        <a href="index.html#editor/${t.id}">Personalise ${escape(t.name)} and preview free →</a>
        <p>Need help with this design? <a href="https://wa.me/919407104122?text=${encodeURIComponent('Hi SNERA! Can you help me personalise '+t.name+' for my event? '+canonical)}" target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a> or <a href="mailto:contact@snera.in?subject=${encodeURIComponent('Invitation enquiry: '+t.name)}">email SNERA</a>.</p>
      </section>
      ${grid(related,'More designs',amount,enabled)}${guideLinks()}</div>`
  });
}

function discover(key,templates,amount,enabled) {
  const rows = curated(templates);
  if (key === directory) return directoryPage(rows,amount,enabled);
  if (Object.hasOwn(guides,key)) return guide(key,rows,amount,enabled);
  const t = rows.find(t=>design(t)===key);
  return t ? detail(t,rows,amount,enabled) : null;
}
module.exports={allKeys,keys,curated,discover,design,preview,item,guideLinks,listSchema,priceFor,html,messageMaker};
