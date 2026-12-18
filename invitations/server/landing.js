'use strict';
const {curated,preview,item,guideLinks,html,priceFor,keys,allKeys,discover,design}=require('./discovery');
const base='https://snera.in/invitations/';
const pages={
 index:['Video invitations','Create a video invitation online for WhatsApp. Add your photos, music and event details, then preview the full video for free.','rajput-saga birthday-dream emerald-elegance ring-affair little-miracle haldi date-in-bloom roka'],
 'wedding-invitations':['Wedding','Bring the whole wedding together in one video. Add a date, time and venue for each function, from haldi and mehndi to the reception.','rajput-saga emerald-elegance royal-vows haldi mehndi'],
 'birthday-invitations':['Birthday','Create a birthday video with a name, favourite photo and party details. Choose a playful balloon backdrop or soft pink florals.','birthday-dream little-party birthday-royal'],
 'engagement-invitations':['Engagement','Introduce the couple, share the ring ceremony time and include a family welcome. Choose a garden, palace or traditional roka setting.','ring-affair golden-promise roka enchanted-rings roka-punjabi'],
 'baby-shower-invitations':['Baby shower','Invite family to a baby shower or godh bharai. Add a message for the parents, ceremony details and an RSVP number.','little-miracle godh-bharai moon-and-stars godh seemantham simant'],
 'save-the-date':['Save the date','Announce your date with a short video. Add the city and your names, then save a draft to complete the venue details later.','date-in-bloom mark-the-date'],
 'haldi-mehndi-invitations':['Haldi & mehndi','Use separate scenes for haldi and mehndi. Pair marigold illustrations with your own photos and include the dress code in your message.','haldi mehndi emerald-elegance']
};
const occasionHelp={
 'wedding-invitations':["How do I put several wedding functions in one video?", "Use the main date for the wedding. Open Event schedule to add up to four other functions, each with a title, timing and location. Remove any sample events your guests won’t attend."],
 'birthday-invitations':["How do I make a birthday invitation with a photo and music?", "Add the birthday name and age on the opening scene. In Music & photo, choose a favourite picture and soundtrack. Put the cake time and a contact number in the invitation so parents know when to arrive."],
 'engagement-invitations':["Can I invite guests to a roka and a ring ceremony together?", "Yes. Choose the main occasion for the cover and add the other ceremony to Event schedule. Include the day and time for each gathering, even when they share a venue."],
 'baby-shower-invitations':["Can I change Baby Shower to Godh Bharai or Seemantham?", "Choose the ceremony design or edit Occasion title in Details. Add the name your family uses for the celebration and check the script in the preview before ordering."],
 'save-the-date':["What can I send before we know the exact venue?", "Use your names, the confirmed date and the city. Replace the sample address with a short note such as “Venue details to follow”. Check that no sample times or venues remain in the preview."],
 'haldi-mehndi-invitations':["How do I show different venues for haldi and mehndi?", "Enter the first ceremony as the main event, then add the other one in Event schedule with its own date, time and address. Put any dress code in Personal message."]
};
const links=Object.keys(pages);
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=key=>key+'.html';
function landing(key,templates,amount,enabled){
 templates=curated(templates);
 const [label,copy,ids]=pages[key],home=key==='index',canonical=base+url(key);
 const selected=ids.split(' ').map(id=>templates.find(t=>t.id===id)).filter(Boolean);
 if(key==='wedding-invitations'){
  for(const t of templates)if(t.category.includes('Wedding')&&!selected.includes(t))selected.push(t);
 }
 const title=home?'Online Invitation Maker for WhatsApp Videos | SNERA India':label+' Invitation Video Maker for WhatsApp | SNERA';
 const choices=home?templates:selected;
 if(choices.length)amount=Math.min(...choices.map(t=>priceFor(t,amount)));
 enabled=enabled&&choices.length>0;
 const price=Number(amount)/100,rupees='₹'+price.toLocaleString('en-IN');
 const desc=home?'Make a wedding, birthday or baby shower invitation video online with photos and music. Preview free.'+(enabled?' Download a personalised HD MP4 from '+rupees+'.':''):copy;
 const hero=selected[0],photo=hero?'covers/'+hero.id+'.webp':'assets/product-cover.webp';
 const priceText=enabled?'From '+rupees:'Preview for free';
 const nav=links.slice(1).map(k=>`<a href="${url(k)}" ${key===k?'aria-current="page"':''}>${pages[k][0]}</a>`).join('');
 const faqs=[
 ...(home?[]:[occasionHelp[key]]),
 ['How much does a SNERA video invitation cost?',`You can personalise and preview for free. ${enabled?'A single HD MP4 starts at '+rupees+'. You see the final price before paying through Razorpay.':'Purchases are currently unavailable.'} There is no shipping charge.`],
 ['Can I use my own characters and music?','Yes. Upload one to three character images to replace the illustrations. Transparent PNG or WebP files work best. Choose an original soundtrack or upload up to 3 MB of audio you have permission to use.'],
 ['Can I write my invitation in an Indian language?','Choose English, Hindi, Gujarati, Marathi, Punjabi, Bengali, Tamil, Telugu, Kannada or Urdu for invitation labels. Enter your names and event details in your preferred script and check the preview.'],
 ['How do I share my invitation on WhatsApp?','After payment verification, SNERA renders the video. Open My video orders, download the HD MP4 and attach it to a WhatsApp chat. The preview watermark is removed on the final video.']
 ];
 const entity={'@type':'Service',name:home?'SNERA Invitation Studio':label+' video invitations',serviceType:'Personalised digital video invitations',areaServed:'IN',url:canonical,image:base+photo,provider:{'@type':'Organization',name:'SNERA',url:'https://snera.in/'},...(enabled?{offers:{'@type':'Offer',price,priceCurrency:'INR',url:canonical}}:{})};
 const body=`
 <section class="studio-intro"><div class="studio-copy">
 <div class="studio-kicker">✦ &nbsp; ${home?'SNERA Invitation Studio':'<a href="index.html">Video invitations</a> &nbsp; / &nbsp; '+label}</div>
 <h1>${home?'Online invitation<br><em>maker</em>':label+'<br><em>video invitations</em>'}</h1>
 <p>${copy}</p>
 <div class="studio-buttons"><a class="go" href="invitation-templates.html">Explore ${templates.length} templates &nbsp; →</a>${hero?`<a class="watch" href="${preview(hero)}"><span>▶</span> Watch sample</a>`:''}</div>
 <div class="studio-proof">${priceText} <b>✦</b> HD MP4 <b>✦</b> Share on WhatsApp</div></div>
 <div class="studio-deck" aria-label="Invitation samples">${selected.slice(0,3).map((t,i)=>`<a href="${preview(t)}" class="poster p${i}" aria-label="Preview ${escape(t.name)}"><img width="414" height="736" src="covers/${t.id}.webp" alt="${escape(t.name)}" ${i?'':'fetchpriority="high"'}></a>`).join('')}</div></section>
 <div class="studio-inner"><nav class="studio-occasions" aria-label="Browse by occasion">${nav}<a href="weddings.html">Wedding websites</a><a href="invitation-templates.html">All occasions ↗</a></nav>
 ${home||key==='wedding-invitations'?'<a href="weddings.html" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:22px 5%;gap:12px;background:#592032;color:#fff4de;border-radius:18px;text-decoration:none"><span><strong style="font:26px Georgia">Wedding websites</strong><br>Five animated designs with music, maps and RSVP · From ₹499</span><span>Preview all five →</span></a>':''}
 <section class="studio-gallery"><div class="studio-heading"><h2>${home?'Find your invitation':label+' designs'}</h2><a href="invitation-templates.html">View all →</a></div><div class="studio-samples">${selected.map(item).join('')}</div></section>
 <section class="studio-steps"><h2>How to make a video invitation online</h2><ol><li><strong>Choose a design</strong>Play a sample and pick an invitation for your occasion.</li><li><strong>Add your story</strong>Change the characters, upload photos, choose music and preview each scene for free.</li><li><strong>Download and share</strong>Sign in, pay securely and get the finished MP4 in <a href="index.html#orders">My video orders</a>.</li></ol></section>
 ${guideLinks(key)}
 <section class="studio-faq"><div><h2>Before you create</h2><p>Want a custom invitation?</p><a href="https://wa.me/919009651839?text=Hi%20SNERA%2C%20I%20would%20like%20a%20custom%20video%20invitation." target="_blank" rel="noopener noreferrer">Ask SNERA on WhatsApp ↗</a></div><div>${faqs.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>
 <p class="studio-store"><a href="/product/personalized-video-invitation">View the product on SNERA</a> · <a href="/collection/digital-video-invitations">Digital video invitations</a></p></div>`;
 return html({key,title,desc,photo,body,entity,crumbs:home?[]:[[label,canonical]]});
}
function sitemap(templates){
 const images=new Map(curated(templates).map(t=>[design(t),base+'covers/'+t.id+'.webp']));
 return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+
 '<url><loc>'+base+'weddings.html</loc></url>'+[...links,...keys(templates)].map(k=>'<url><loc>'+base+url(k)+'</loc>'+(images.has(k)?'<image:image><image:loc>'+images.get(k)+'</image:loc></image:image>':'')+'</url>').join('')+'</urlset>';
}
module.exports={landing,links,sitemap,discover,allKeys};
