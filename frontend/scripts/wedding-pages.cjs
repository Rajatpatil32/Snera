const fs=require('node:fs');
const path=require('node:path');
const designs=require('../src/data/weddingSites.json');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const route=d=>'/wedding-websites/'+d.slug;
const photo=d=>'/wedding-websites/'+d.id+'.webp';
const nameLink=d=>`<a href="${route(d)}">${escape(d.name)}</a>`;
const links=`<nav aria-label="Wedding website templates">${designs.map(nameLink).join(' · ')}</nav>`;
function render(build,site){
 const dir=path.join(build,'wedding-websites');
 fs.mkdirSync(dir,{recursive:true});
 const hub=site+'/invitations/weddings.html';
 const rows=designs.map(d=>{
  const url=site+route(d),image=site+photo(d);
  if(!fs.existsSync(path.join(build,photo(d))))throw Error('Missing design image '+image);
  const title=d.name+' | '+d.label+' | SNERA';
  const description=d.intro;
  const schema={'@context':'https://schema.org','@graph':[
   {'@type':'WebPage','@id':url,url,name:title,description,inLanguage:'en-IN',isPartOf:{'@type':'CollectionPage',url:hub,name:'SNERA Wedding Websites'},mainEntity:{'@id':url+'#template'},breadcrumb:{'@id':url+'#crumbs'},primaryImageOfPage:{'@type':'ImageObject',url:image,width:820,height:1640}},
   {'@type':'Service','@id':url+'#template',name:d.name+' wedding website',url,description,serviceType:d.label,image,provider:{'@type':'Organization',name:'SNERA',url:site+'/'},areaServed:'IN'},
   {'@type':'BreadcrumbList','@id':url+'#crumbs',itemListElement:[['SNERA',site+'/'],['Wedding websites',hub],[d.name,url]].map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}
  ]};
  const other=designs.filter(o=>o!==d).map(o=>`<a href="${route(o)}"><img loading="lazy" width="820" height="1640" src="${photo(o)}" alt="${escape(o.alt)}">${escape(o.name)}</a>`).join('');
  const html=`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><base href="/invitations/">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title>
<link rel="canonical" href="${url}"><meta name="description" content="${escape(description)}">
<meta name="robots" content="index,follow,max-image-preview:large"><meta property="og:site_name" content="SNERA"><meta property="og:type" content="website">
<meta property="og:url" content="${url}"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="${image}"><meta property="og:image:alt" content="${escape(d.alt)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon-32x32.webp"><link rel="stylesheet" href="/invitations/wedding/studio.css?v=9"><link rel="stylesheet" href="/wedding-websites/design.css">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script></head>
<body><header><a href="/" class="logo">snera<span>.</span></a><nav><a href="/invitations/weddings.html?view=gallery#designs">← Back to designs</a><a href="/invitations/weddings.html#orders">My websites</a><button data-do="logout" hidden>Sign out</button></nav></header>
<main id="root"><div class="wed-detail" style="--ink:${d.accent}">
<section class="wed-hero"><button class="wed-art" aria-label="Preview ${escape(d.name)}" data-do="demo" data-id="${d.id}"><img width="820" height="1640" fetchpriority="high" src="${photo(d)}" alt="${escape(d.alt)}"></button>
<div><small>Wedding website template</small><h1>${escape(d.name)}</h1><h2>${escape(d.label)}</h2><p>${escape(d.intro)}</p>
<div class="wed-actions"><button data-do="demo" data-id="${d.id}">Play invitation</button><button class="soft" data-do="choose" data-id="${d.id}">Customise this design</button></div>
<p class="wed-note">Preview with sound. Sample names, dates and venues are editable.</p>
<h3>Sample schedule</h3><ol>${d.events.map(e=>'<li>'+e+'</li>').join('')}</ol></div></section>
<section class="wed-guide"><div><h2>Planning your invitation</h2><p>${escape(d.tip)}</p></div><div><h2>${escape(d.q)}</h2><p>${escape(d.a)}</p></div></section>
<h2>What’s included with ${escape(d.name)}?</h2>
<p>Personalise your wedding website with family details, up to six photos and the included music or your own licensed MP3. Guests can check the countdown, open directions and reply online. Review your one-time total before paying. After payment, share your link from My websites and track replies there.</p>
<a class="chat" rel="noopener noreferrer" target="_blank" href="https://wa.me/919009651839?text=${encodeURIComponent('Hi SNERA! I have an idea for the '+d.name+' wedding website.')}">Discuss your ideas on WhatsApp</a>
<h2 class="wed-next">More wedding websites</h2><nav class="wed-links" aria-label="Other wedding templates">${other}</nav></div></main>
<footer><a href="/invitations/index.html">SNERA Invitations</a><a href="/invitations/weddings.html">All five designs</a></footer>
<dialog id="checkout" aria-labelledby="checkoutTitle"></dialog><dialog id="modal"></dialog><div id="toast" role="status" hidden></div>
<script src="/wedding-websites/open.js"></script><script defer src="/snera-help.js"></script></body></html>`;
  fs.writeFileSync(path.join(dir,d.slug+'.html'),html);
  return {path:route(d),images:[image],indexable:true};
 });
 return rows;
}
module.exports={render,links};
