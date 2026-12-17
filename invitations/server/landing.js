'use strict';
const fs=require('node:fs'),path=require('node:path');
const {duration}=require('./scenes');
const base='https://snera.in/invitations/';
const shell=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const pages={
 index:['Video invitations','Turn your favourite moments into a personalised invitation with your photos, music and event details.','rajput-saga birthday-dream emerald-elegance ring-affair little-miracle haldi date-in-bloom roka'],
 'wedding-invitations':['Wedding','Bring the whole wedding together in one video. Add a date, time and venue for each function, from haldi and mehndi to the reception.','rajput-saga emerald-elegance royal-vows haldi mehndi'],
 'birthday-invitations':['Birthday','Create a birthday video with a name, favourite photo and party details. Choose a playful balloon backdrop or soft pink florals.','birthday-dream little-party'],
 'engagement-invitations':['Engagement','Introduce the couple, share the ring ceremony time and include a family welcome. Choose a garden, palace or traditional roka setting.','ring-affair golden-promise roka'],
 'baby-shower-invitations':['Baby shower','Invite family to a baby shower or godh bharai. Add a message for the parents, ceremony details and an RSVP number.','little-miracle godh-bharai'],
 'save-the-date':['Save the date','Announce your date with a short video. Add the city and your names, then save a draft to complete the venue details later.','date-in-bloom mark-the-date'],
 'haldi-mehndi-invitations':['Haldi & mehndi','Use separate scenes for haldi and mehndi. Pair marigold illustrations with your own photos and include the dress code in your message.','haldi mehndi emerald-elegance']
};
const links=Object.keys(pages);
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=key=>key+'.html';
const preview=t=>'index.html#'+(t.category.includes('Wedding')?'wedding/':'design/')+t.id;
const tag=(title,content)=>'<meta '+title+' content="'+escape(content)+'">';
const item=(t,i)=>`<a class="sample" href="${preview(t)}"><div><img width="414" height="736" loading="lazy" src="covers/${t.id}.webp" alt="${escape(t.name)} • ${escape(t.category)} invitation"><span>▶ &nbsp; ${duration(t)}s</span></div><strong>${escape(t.name)}</strong><small>${escape(t.category)} &nbsp; · &nbsp; ${escape(t.language)}</small></a>`;
function landing(key,templates,amount,enabled){
 const [label,copy,ids]=pages[key],home=key==='index',canonical=base+url(key);
 const selected=ids.split(' ').map(id=>templates.find(t=>t.id===id)).filter(Boolean);
 const title=home?'Personalised Video Invitations for WhatsApp | SNERA India':label+' Video Invitations for WhatsApp | SNERA India';
 const price=Number(amount)/100,rupees='₹'+price.toLocaleString('en-IN');
 const desc=home?'Create an Indian wedding, birthday or baby shower video invitation online. Add photos and music, preview free and download an HD MP4 from '+rupees+'.':copy;
 const hero=selected[0],photo=hero?'covers/'+hero.id+'.webp':'assets/product-cover.webp';
 const priceText=enabled?'From '+rupees:'Preview for free';
 const nav=links.slice(1).map(k=>`<a href="${url(k)}" ${key===k?'aria-current="page"':''}>${pages[k][0]}</a>`).join('');
 const faqs=[
 ['How much does a SNERA video invitation cost?',`You can personalise and preview for free. A single HD MP4 starts at ${rupees}. You see the final price before paying through Razorpay. There is no shipping charge.`],
 ['Can I use my own characters and music?','Yes. Upload one to three character images to replace the illustrations. Transparent PNG or WebP files work best. Choose an original soundtrack or upload up to 3 MB of audio you have permission to use.'],
 ['Can I write my invitation in an Indian language?','Choose English, Hindi, Gujarati, Marathi, Punjabi, Bengali, Tamil, Telugu, Kannada or Urdu for invitation labels. Enter your names and event details in your preferred script and check the preview.'],
 ['How do I share my invitation on WhatsApp?','After payment verification, SNERA renders the video. Open My video orders, download the HD MP4 and attach it to a WhatsApp chat. The preview watermark is removed on the final video.']
 ];
 const schema={'@context':'https://schema.org','@graph':[
 {'@type':'WebPage','@id':canonical,name:title,url:canonical,description:desc,inLanguage:'en-IN',publisher:{'@type':'Organization',name:'SNERA',url:'https://snera.in/'},mainEntity:{'@id':canonical+'#studio'}},
 {'@type':'Service','@id':canonical+'#studio',name:home?'SNERA Invitation Studio':label+' video invitations',serviceType:'Personalised digital video invitations',areaServed:'IN',url:canonical,image:base+photo,...(enabled?{offers:{'@type':'Offer',price,priceCurrency:'INR',url:'https://snera.in/product/personalized-video-invitation'}}:{})},
 {'@type':'BreadcrumbList',itemListElement:[['SNERA','https://snera.in/'],['Video invitations',base+'index.html'],...(home?[]:[[label,canonical]])].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}
 ]};
 const head=`<title>${escape(title)}</title><meta name="description" content="${escape(desc)}"><link rel="canonical" href="${canonical}"><link rel="preload" as="image" href="${photo}"><meta name="theme-color" content="#103e39">
 ${Object.entries({'og:title':title,'og:description':desc,'og:image':base+photo,'og:url':canonical,'og:type':'website','og:site_name':'SNERA','og:locale':'en_IN'}).map(([k,v])=>tag('property="'+k+'"',v)).join('')}
 <meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>`;
 const body=`<div class="studio-landing">
 <section class="studio-intro"><div class="studio-copy">
 <div class="studio-kicker">✦ &nbsp; ${home?'SNERA Invitation Studio':'<a href="index.html">Video invitations</a> &nbsp; / &nbsp; '+label}</div>
 <h1>${home?'Video invitations<br><em>made personal.</em>':label+'<br><em>video invitations</em>'}</h1>
 <p>${copy}</p>
 <div class="studio-buttons"><a class="go" href="index.html#templates">Explore ${templates.length} templates &nbsp; →</a>${hero?`<a class="watch" href="${preview(hero)}"><span>▶</span> Watch sample</a>`:''}</div>
 <div class="studio-proof">${priceText} <b>✦</b> HD MP4 <b>✦</b> Share on WhatsApp</div></div>
 <div class="studio-deck" aria-label="Invitation samples">${selected.slice(0,3).map((t,i)=>`<a href="${preview(t)}" class="poster p${i}" aria-label="Preview ${escape(t.name)}"><img width="414" height="736" src="covers/${t.id}.webp" alt="${escape(t.name)}" ${i?'':'fetchpriority="high"'}></a>`).join('')}</div></section>
 <div class="studio-inner"><nav class="studio-occasions" aria-label="Browse by occasion">${nav}<a href="index.html#templates">All occasions ↗</a></nav>
 <section class="studio-gallery"><div class="studio-heading"><h2>${home?'Find your invitation':label+' designs'}</h2><a href="index.html#templates">View all →</a></div><div class="studio-samples">${selected.map(item).join('')}</div></section>
 <section class="studio-steps"><h2>From a template to your group chat</h2><ol><li><strong>Choose a design</strong>Play a sample and pick an invitation for your occasion.</li><li><strong>Add your story</strong>Change the characters, upload photos, choose music and preview each scene for free.</li><li><strong>Download and share</strong>Sign in, pay securely and get the finished MP4 in <a href="index.html#orders">My video orders</a>.</li></ol></section>
 <section class="studio-faq"><div><h2>Before you create</h2><p>Want a custom invitation?</p><a href="https://wa.me/919009651839?text=Hi%20SNERA%2C%20I%20would%20like%20a%20custom%20video%20invitation." target="_blank" rel="noopener noreferrer">Ask SNERA on WhatsApp ↗</a></div><div>${faqs.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>
 <p class="studio-store"><a href="/product/personalized-video-invitation">View the product on SNERA</a> · <a href="/collection/digital-video-invitations">Digital video invitations</a></p></div></div>`;
 return shell.replace(/<meta name="description"[\s\S]*?<\/title>/,()=>head).replace('<main id="app"></main>',()=>'<main id="app">'+body+'</main>').replaceAll('href="#','href="index.html#');
}
const sitemap='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+links.map(k=>'<url><loc>'+base+url(k)+'</loc></url>').join('')+'</urlset>';
module.exports={landing,links,sitemap};
