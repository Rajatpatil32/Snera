// Static, independently linkable digital products. The interactive view uses the same catalogue.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {items,markets,whatsapp,customerPrint,delivery,quoteHint,image,answerDetails} = require('../public/snera-digital.js');
const regions = require('../src/data/digitalRegions.json');
const {book} = require('../src/data/printDemos.json');
const route = item => '/digital/' + item.slug;
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const descriptions = {
  'chalisa-cube':'3D print a folding Hanuman Chalisa photo cube keychain. Get 16 STL files and four 3MF plates for a 0.4 mm nozzle. Ask on WhatsApp for local pricing.',
  'stl-kit':'Download the Hanuman Chalisa Mini Book STL and 3MF kit with two nozzle editions, sliding plates and printable Hindi inserts. Ask for pricing on WhatsApp.',
  'custom-stl':'Order a custom STL file from a sketch, photo or measurements. Get a WhatsApp quote for a downloadable 3D model you can print locally.',
  invitations:'Personalise an HD video invitation for a wedding, birthday or baby shower. Ask SNERA about designs, delivery time and pricing on WhatsApp.',
  greetings:'Turn a message into a custom video greeting for a birthday, wedding or celebration. Choose a sample style and request a quote on WhatsApp.',
  'wedding-websites':'Share your wedding schedule, venue directions and RSVP form in one link. Request a WhatsApp quote for a personalised wedding website.'
};
const titles = {
  'chalisa-cube':'Hanuman Chalisa Photo Cube V3 STL & 3MF Files',
  'stl-kit':'Hanuman Chalisa Mini Book STL & 3MF Files',
  'custom-stl':'Custom STL Design for 3D Printing',
  'invitations':'Personalised Video Invitations for WhatsApp',
  'greetings':'Custom Video Greetings for Birthdays & Weddings',
  'wedding-websites':'Wedding Websites with Online RSVP'
};

// Derive all public answer links and regional counterparts from the same catalogue.
function sourcePages(origin) {
  return items.map(item=>{
    const url = origin + route(item);
    const ids = new Set();
    const questions = item.questions.map(([question,,id])=>{
      if (!/^answer-[a-z0-9-]+$/.test(id || '') || ids.has(id)) throw Error('Invalid answer link for '+item.slug);
      ids.add(id);
      return {question, url:url+'#'+id};
    });
    return {name:item.title,url,summary:item.intro,image:origin+item.photos[0][0],questions};
  });
}

function prepareRegions(pages,origin) {
  const byPath=new Map(pages.filter(p=>p.indexable!==false).map(p=>[p.path,p]));
  // Studio serves this canonical on the same host but publishes its own HTML.
  const wedding=regions['wedding-websites'];
  if (!byPath.has(wedding) && byPath.has('/digital/wedding-websites')) {
    const page={path:wedding,indexable:true};
    pages.push(page);
    byPath.set(wedding,page);
  }
  for (const [slug,local] of Object.entries(regions)) {
    const overseas='/digital/'+slug;
    if (!byPath.has(local) || !byPath.has(overseas)) continue;
    const links={'en-IN':origin+local,en:origin+overseas,'x-default':origin+overseas};
    byPath.get(local).regionalLinks=links;
    byPath.get(overseas).regionalLinks=links;
  }
  return pages;
}

function page(item,origin,assets) {
  const here = route(item), canonical = origin + here;
  const title = titles[item.slug] + ' | SNERA';
  const desc = descriptions[item.slug];
  if (!desc || !titles[item.slug] || !regions[item.slug]) throw Error('Missing digital page summary or region');
  const images = item.photos.map(([url])=>origin + url);
  const kit=item.slug==='stl-kit';
  const first=item.photos[0];
  const schema = {
    '@context':'https://schema.org', '@type':'WebPage', '@id':canonical+'#page',
    name:title, url:canonical, inLanguage:'en', description:desc,
    primaryImageOfPage:{'@type':'ImageObject',contentUrl:images[0],caption:first[2],width:first[3],height:first[4]},
    mainEntity: {
      '@type':kit ? 'CreativeWork':'Service', '@id':canonical+(kit?'#files':'#service'),
      name:item.title, url:canonical, description:item.intro, image:images,
      ...(kit ? {encodingFormat:'application/zip'} : {serviceType:item.title}),
      provider:{'@type':'Organization','@id':origin+'/#organization',name:'SNERA',url:origin+'/'}
    },
    hasPart:item.questions.map(([name,text,id])=>({
      '@type':'Question','@id':canonical+'#'+id,url:canonical+'#'+id,name,
      acceptedAnswer:{'@type':'Answer',text}
    })),
    ...(kit ? {video:{'@type':'VideoObject',name:'Customer print of the Hanuman Chalisa mini book',
      description:'The orange cover opens and the pages slide out and back into the book. The cover and inserts in this print differ from those in the ZIP.',
      duration:book.duration,uploadDate:book.uploadDate,thumbnailUrl:origin+'/demos/'+book.file+'.jpg',
      contentUrl:origin+'/demos/'+book.file+'.mp4'}} : {}),
    breadcrumb:{'@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:'Digital shop',item:canonical+'#digital-catalogue'},
      {'@type':'ListItem',position:2,name:item.title,item:canonical}
    ]}
  };
  const link = whatsapp(item, markets.WORLD, 0, 0, here);
  return `<!doctype html><html lang="en" data-snera-digital="${item.slug}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(desc)}">
<link rel="canonical" href="${escape(canonical)}"><meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="icon" type="image/webp" href="/favicon-32x32.webp">
<meta property="og:site_name" content="SNERA"><meta property="og:type" content="website">
<meta property="og:url" content="${escape(canonical)}"><meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(desc)}"><meta property="og:image" content="${escape(images[0])}">
<meta property="og:image:alt" content="${escape(first[2])}">
<meta property="og:image:width" content="${first[3]}"><meta property="og:image:height" content="${first[4]}">
<meta property="og:image:type" content="${first[0].endsWith('.webp')?'image/webp':'image/jpeg'}">
<meta name="twitter:image:alt" content="${escape(first[2])}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escape(title)}">
<meta name="twitter:description" content="${escape(desc)}"><meta name="twitter:image" content="${escape(images[0])}">
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>
<link rel="stylesheet" href="${assets['snera-digital.css']}">
<script defer src="${assets['snera-digital.js']}"></script><script defer src="${assets['snera-market.js']}"></script>
<script defer src="${assets['snera-digital-traffic.js']}"></script>
</head><body class="snd-page"><div id="snd">
<header><div class="snd-wrap snd-top"><a class="snd-brand" href="/digital/stl-kit">SNERA</a>
<a href="${regions[item.slug]}?market=IN">Shopping from India?</a></div>
<nav aria-label="Digital products">${items.map(other=>`<a href="${route(other)}"${other===item?' aria-current="page"':''}>${escape(other.nav)}</a>`).join('')}</nav></header>
<main class="snd-wrap" id="snd-content">
<p class="snd-banner">Digital products only · Get pricing on WhatsApp</p>
<div class="snd-crumbs"><a href="#digital-catalogue">Digital shop</a> / <span>${escape(item.title)}</span></div>
<div class="snd-hero"><div id="kit-previews"><div class="snd-photo snd-${item.ratio||'square'}">${image(first,true)}</div>
<noscript>${item.photos.slice(1).map(photo=>`<figure>${image(photo,false)}<figcaption>${escape(photo[1])}</figcaption></figure>`).join('')}</noscript></div>
<div class="snd-info"><p class="snd-kicker">${escape(item.category)}</p><h1>${escape(item.title)}</h1>
${kit?'<a class="snd-jump" href="#customer-print">Watch the buyer’s print</a>':''}
<p>${escape(item.intro)}</p>
${item.options?`<p>${escape(item.options.join(' · '))}</p>`:''}
<div class="snd-offer"><h2>Digital delivery</h2><p>Ask SNERA for a quote in your currency and ${kit?'download details':'the delivery time'}.</p>
<a class="snd-quote" rel="noopener noreferrer" href="${escape(link)}">Get price on WhatsApp</a>
<p class="snd-hint">${escape(quoteHint(markets.WORLD))}</p></div>
<p class="snd-terms">${escape(item.detail)}</p>
<details><summary>How digital delivery works</summary><p>${escape(delivery)}</p></details>
${answerDetails(item)}
</div></div>${kit?customerPrint():''}
<section class="snd-explore" id="digital-catalogue"><h2>More digital products</h2><div class="snd-grid">
${items.filter(other=>other!==item).map(other=>`<a class="snd-card" href="${route(other)}">${image(other.photos[0],false)}<span><strong>${escape(other.title)}</strong><small>${escape(other.category)}</small></span></a>`).join('')}
</div></section></main><footer><h2>Already ordered?</h2>
<a href="/track-order">Track an order</a><a href="/invitations/#orders">My invitations</a><a href="mailto:contact@snera.in">Get download help</a></footer></div></body></html>`;
}
function render(build,site) {
  const origin = (site || 'https://snera.in').replace(/\/+$/,'');
  const assets = {};
  for (const name of ['snera-market.js','snera-digital.js','snera-digital.css','snera-digital-traffic.js']) {
    const file = path.join(build,name);
    const version = fs.existsSync(file) ? createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,12) : '';
    assets[name] = '/'+name+(version?'?v='+version:'');
  }
  const early = `<script src="${assets['snera-market.js']}"></script>`;
  function install(dir) {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const file = path.join(dir,entry.name);
      if (entry.isDirectory()) {
        if (['static','digital','node_modules'].includes(entry.name)) continue;
        install(file);
      } else if (entry.isFile() && entry.name.endsWith('.html') &&
        !['store-measurement.html','snera-hero-video.html','guest.html','celebrate.html'].includes(entry.name)) {
        const src = fs.readFileSync(file,'utf8');
        if (src.includes(early)) continue;
        const older = /<script src="\/snera-market\.js(?:\?v=[a-f0-9]+)?"><\/script>/;
        if (older.test(src)) {
          fs.writeFileSync(file,src.replace(older,early));
          continue;
        }
        const head = /<head\b[^>]*>(?:\s*<meta\s+charset=[^>]*>)?/i;
        if (head.test(src)) fs.writeFileSync(file,src.replace(head, tag => tag + early));
      }
    }
  }
  install(build);
  // Older Invitation Studio shells already load the shared help entry at this origin.
  // Bundle the identical guard there, with no second network hop, until both shells update.
  const help = path.join(build, 'snera-help.js');
  const stamp = '// SNERA shared market guard\n';
  const original = fs.readFileSync(help, 'utf8');
  const guard = fs.readFileSync(path.join(build,'snera-market.js'),'utf8');
  if (!original.startsWith(stamp)) {
    fs.writeFileSync(help, stamp + 'if (location.pathname.startsWith("/invitations/")) {\n' +
      guard + '\n}\n' + original);
  }
  fs.mkdirSync(path.join(build,'digital'),{recursive:true});
  fs.writeFileSync(path.join(build,'digital/index.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/digital/stl-kit"><link rel="canonical" href="' +
    escape(origin) + '/digital/stl-kit"><title>SNERA Digital</title></head><body><a href="/digital/stl-kit">Digital shop</a></body></html>');
  return items.map(item=>{
    fs.writeFileSync(path.join(build,route(item)+'.html'),page(item,origin,assets));
    return {path:route(item), indexable:true, images:item.photos.map(([url])=>origin+url)};
  });
}
module.exports = {render, sourcePages, prepareRegions, regions};
