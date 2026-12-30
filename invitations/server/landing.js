'use strict';
const {curated,preview,item,guideLinks,html,priceFor,keys,allKeys,discover,design,listSchema,messageMaker}=require('./discovery');
const base='https://snera.in/invitations/';
const pages={
 index:['Video invitations','Create a video invitation online for WhatsApp. Add your photos, music and event details, then preview the full video for free.','rajput-saga birthday-dream emerald-elegance ring-affair little-miracle haldi date-in-bloom roka'],
 'wedding-invitations':['Wedding','Make a wedding invitation video for WhatsApp with your photos, music and function timings. Preview it free.','rajput-saga emerald-elegance royal-vows'],
 'birthday-invitations':['Birthday','Create a birthday video with a name, favourite photo and party details. Choose a playful balloon backdrop or soft pink florals.','birthday-dream little-party birthday-royal'],
 'engagement-invitations':['Engagement','Make an engagement invitation video for your ring ceremony, roka or sakharpuda. Add the family welcome, photo, date and venue, then preview it free.','ring-affair golden-promise roka enchanted-rings roka-punjabi sakharpuda gol-dhana baat-pakki'],
 'baby-shower-invitations':['Baby shower','Invite family to a baby shower or godh bharai. Add a message for the parents, ceremony details and an RSVP number.','little-miracle godh-bharai moon-and-stars godh seemantham simant'],
 'save-the-date':['Save the date','Make a save the date video for your wedding with a couple photo, date and city. Preview it free.','date-in-bloom mark-the-date'],
 'haldi-mehndi-invitations':['Haldi & mehndi','Make a haldi or mehndi invitation video for WhatsApp. Add the dress code, event timings and venue, then preview your photos and music for free.','haldi mehndi emerald-elegance']
};
const occasionHelp={
 'wedding-invitations':["Can I add a sangeet to the wedding video?", "Yes. In Details, open Event schedule. Add Sangeet as an event or edit the sample entry. Set its date, time and hall. Each extra event adds six seconds to the preview."],
 'birthday-invitations':["How do I make a birthday invitation with a photo and music?", "Add the birthday name and age on the opening scene. In Music & photo, choose a favourite picture and soundtrack. Put the cake time and a contact number in the invitation so parents know when to arrive."],
 'engagement-invitations':["Can I invite guests to a roka and a ring ceremony together?", "Yes. Choose the main occasion for the cover and add the other ceremony to Event schedule. Include the day and time for each gathering, even when they share a venue."],
 'baby-shower-invitations':["Can I change Baby Shower to Godh Bharai or Seemantham?", "Choose the ceremony design or edit Occasion title in Details. Add the name your family uses for the celebration and check the script in the preview before ordering."],
 'save-the-date':["What can I send before we know the exact venue?", "Use your names, the confirmed date and the city. Replace the sample address with a short note such as “Venue details to follow”. Check that no sample times or venues remain in the preview."],
 'haldi-mehndi-invitations':["How do I show different venues for haldi and mehndi?", "Enter the first ceremony as the main event. Add the second in Event schedule with its own date, time and address. You can type “Mehandi” in Occasion title if that’s how your family spells it."]
};
const links=Object.keys(pages);
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=key=>key+'.html';
function weddingPlanning(templates){
 const receptions=templates.filter(t=>t.category==='Reception');
 const receptionLinks=receptions.map(t=>`<a href="${design(t)}.html">${escape(t.name)}</a>`).join(' or ');
 return `<section class="studio-steps"><h2>Which invitation should I send?</h2><ol>
 <li><strong>Before the venue is final</strong>Send a <a href="save-the-date.html">save the date video</a> with the wedding date and city. For a ring ceremony or roka, use an <a href="engagement-invitations.html">engagement invitation</a>.</li>
 <li><strong>For the full wedding</strong>Set the wedding as your main event. Add up to four functions in Event schedule, with a date, time and venue for each. You can also send a separate <a href="haldi-mehndi-invitations.html">haldi or mehndi video</a>.</li>
 <li><strong>For reception guests</strong>${receptionLinks?'Choose a reception invitation video such as '+receptionLinks+'. ':''}Use the reception date and hall, even if the wedding was earlier. Include the dinner time in your message.</li>
 </ol></section>`;
}
function landing(key,templates,amount,enabled){
 templates=curated(templates);
 const [label,copy,ids]=pages[key],home=key==='index',canonical=base+url(key);
 const selected=ids.split(' ').map(id=>templates.find(t=>t.id===id)).filter(Boolean);
 const wedding=key==='wedding-invitations';
 const weddingRelated=wedding||['save-the-date','haldi-mehndi-invitations','engagement-invitations'].includes(key);
 if(wedding){
  for(const t of templates)if(t.category.includes('Wedding')&&!selected.includes(t))selected.push(t);
 }
 const title=home?'Online Invitation Maker for WhatsApp Videos | SNERA India':key==='save-the-date'?'Save the Date Video Maker for Weddings | SNERA':key==='haldi-mehndi-invitations'?'Haldi & Mehndi Invitation Video Maker for WhatsApp | SNERA':label+' Invitation Video Maker for WhatsApp | SNERA';
 // A lower price on one design only changes the starting price in the heading.
 const defaultPrice=amount;
 const choices=home?templates:selected;
 if(choices.length)amount=Math.min(...choices.map(t=>priceFor(t,amount)));
 enabled=enabled&&choices.length>0;
 const price=Number(amount)/100,rupees='₹'+price.toLocaleString('en-IN');
 const description=copy+(enabled && (wedding||key==='save-the-date')?' Buy the HD MP4 from '+rupees+'.':'');
 const desc=home?'Make a wedding, birthday or baby shower invitation video online with photos and music. Preview free.'+(enabled?' Download a personalised HD MP4 from '+rupees+'.':''):description;
 const hero=selected[0],photo=hero?'covers/'+hero.id+'.webp':'assets/product-cover.webp';
 const priceText=enabled?'From '+rupees:'Preview for free';
 const nav=links.slice(1).map(k=>`<a href="${url(k)}" ${key===k?'aria-current="page"':''}>${pages[k][0]}</a>`).join('');
 const faqs=[
 ...(home || weddingRelated ? [['Should I send a wedding website or a WhatsApp video invitation?', 'Use a personalised MP4 when you want guests to replay the invitation in WhatsApp. Choose a <a href="weddings.html">wedding website with RSVP</a> when guests need directions, an event schedule and a place to reply. The website and video are separate orders.']] : []),
 ['How can guests find the venue from a video invitation?', 'Put the venue name and event time in the video. Send the map link as text alongside the MP4 so guests can tap it. If events use different venues, label each link with the event name.'],
 ...(home?[]:[occasionHelp[key]]),
 ...(wedding?[['Which designs start in my language?',Array.from(new Map(selected.map(t=>[t.language,t])).values())
   .map(t=>`<a href="${design(t)}.html">${escape(t.language)} · ${escape(t.name)}</a>`).join(' / ') || 'No wedding samples are currently available.']]:[]),
 ['How much does a SNERA video invitation cost?',`You can personalise and preview for free. ${enabled?'A single HD MP4 starts at '+rupees+'. You see the final price before paying through Razorpay.':'Purchases are currently unavailable.'} There is no shipping charge.`],
 ['Can I use my own characters and music?','Yes. Upload one to three character images to replace the illustrations. Transparent PNG or WebP files work best. Choose an original soundtrack or upload up to 3 MB of audio you have permission to use.'],
 ['Can I write my invitation in an Indian language?','Choose English, Hindi, Gujarati, Marathi, Punjabi, Bengali, Tamil, Telugu, Kannada or Urdu for invitation labels. Type names, addresses and messages in your own script. The editor does not translate them automatically.'],
 ['How do I share my invitation on WhatsApp?','After payment verification, SNERA renders the video. Open My video orders, download the HD MP4 and attach it to a WhatsApp chat. The preview watermark is removed on the final video.']
 ];
 const entity={'@type':'Service',name:home?'SNERA Invitation Studio':label+' video invitations',serviceType:'Personalised digital video invitations',areaServed:'IN',url:canonical,image:base+photo,provider:{'@type':'Organization',name:'SNERA',url:'https://snera.in/'},...(enabled?{offers:{'@type':'Offer',price,priceCurrency:'INR',url:canonical}}:{})};
 const body=`
 <section class="studio-intro"><div class="studio-copy">
 <div class="studio-kicker">✦ &nbsp; ${home?'SNERA Invitation Studio':'<a href="index.html">Video invitations</a> &nbsp; / &nbsp; '+label}</div>
 <h1>${home?'Online invitation<br><em>maker</em>':wedding?'Wedding invitation<br><em>video maker</em>':key==='save-the-date'?'Save the date<br><em>video maker</em>':escape(label)+'<br><em>video invitations</em>'}</h1>
 <p>${description}</p>
 <div class="studio-buttons"><a class="go" href="${!home && hero?'create-'+hero.id+'.html':'invitation-templates.html'}">${!home && hero?'Personalise '+escape(hero.name):'Explore '+templates.length+' templates'} &nbsp; →</a>${hero?`<a class="watch" href="${preview(hero)}"><span>▶</span> Watch sample</a>`:''}</div>
 <div class="studio-proof">${priceText} <b>✦</b> HD MP4 <b>✦</b> Share on WhatsApp</div>
 <p class="studio-assisted">Want us to create it for you? <a class="snera-assisted-quote" href="https://wa.me/919407104122?text=${encodeURIComponent('Hi SNERA! I would like you to create my '+(home?'video invitation':label.toLowerCase()+' invitation')+'. Please share a quote and delivery estimate.')}" target="_blank" rel="noopener noreferrer" style="color:inherit;font-weight:700;text-decoration:underline">Get a free quote on WhatsApp ↗</a>. No account needed to enquire.</p></div>
 <div class="studio-deck" aria-label="Invitation samples">${selected.slice(0,3).map((t,i)=>`<a href="${preview(t)}" class="poster p${i}" aria-label="Preview ${escape(t.name)}"><img width="414" height="736" src="covers/${t.id}.webp" alt="${escape(t.name)}" ${i?'':'fetchpriority="high"'}></a>`).join('')}</div></section>
 <div class="studio-inner"><nav class="studio-occasions" aria-label="Browse by occasion">${nav}<a href="weddings.html">Wedding websites</a><a href="invitation-templates.html">All occasions ↗</a></nav>
 ${home||key==='wedding-invitations'?'<a href="weddings.html" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:22px 5%;gap:12px;background:#592032;color:#fff4de;border-radius:18px;text-decoration:none"><span><strong style="font:26px Georgia">Wedding websites</strong><br>Five animated designs with music, maps and RSVP</span><span>Preview all five →</span></a>':''}
 <section class="studio-gallery"><div class="studio-heading"><h2>${home?'Find your invitation':label+' designs'}</h2><a href="invitation-templates.html">View all →</a></div><div class="studio-samples">${selected.map(t=>item(t,defaultPrice,enabled)).join('')}</div></section>
 ${wedding?weddingPlanning(templates):`<section class="studio-steps"><h2>How to make a video invitation online</h2><ol><li><strong>Choose a design</strong>Play a sample and pick an invitation for your occasion.</li><li><strong>Add your story</strong>Change the characters, upload photos, choose music and preview each scene for free.</li><li><strong>Download and share</strong>${enabled?'Sign in, pay securely and get the finished MP4 in <a href="index.html#orders">My video orders</a>.':'Checkout is currently unavailable.'}</li></ol></section>`}
 ${weddingRelated?`<div class="invite-guide"><h2>What should I write on WhatsApp?</h2><p>Include your names, the date and a map link guests can open. Use the ${messageMaker} for English, Hindi, Hinglish or Marathi wording.${wedding?'':' <a href="wedding-invitations.html">See wedding video designs for the full schedule</a>.'}</p></div>`:''}
 ${guideLinks(key)}
 <section class="studio-faq"><div><h2>Before you create</h2><p>Want a custom invitation?</p><a href="https://wa.me/919407104122?text=Hi%20SNERA%2C%20I%20would%20like%20a%20custom%20video%20invitation." target="_blank" rel="noopener noreferrer">Ask SNERA on WhatsApp ↗</a></div><div>${faqs.map(([q,a])=>`<details id="answer-${q.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')}"><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>
 <p class="studio-store"><a href="/product/personalized-video-invitation">View the product on SNERA</a> · <a href="/collection/digital-video-invitations">Digital video invitations</a></p></div>`;
 return html({key,title,desc,photo,body,entity,items:listSchema(selected),answers:faqs.filter(([,a])=>!a.includes('<')),crumbs:home?[]:[[label,canonical]]});
}
function sitemap(templates){
 const images=new Map(curated(templates).map(t=>[design(t),base+'covers/'+t.id+'.webp']));
 const entries=[...new Set(['weddings',...links,...keys(templates)])].map(key=>{
   const image=images.get(key);
   return '<url><loc>'+escape(base+url(key))+'</loc>'+
     (image?'<image:image><image:loc>'+escape(image)+'</image:loc></image:image>':'')+'</url>';
 });
 return ['<?xml version="1.0" encoding="UTF-8"?>',
   '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
   ...entries,'</urlset>'].join('\n');
}
module.exports={landing,links,sitemap,discover,allKeys};
