// Static, independently linkable digital products. The interactive view uses the same catalogue.
const fs = require('node:fs');
const path = require('node:path');
const {items,markets,whatsapp} = require('../public/snera-digital.js');
const route = item => '/digital/' + item.slug;
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const descriptions = {
  'stl-kit':'Download the Hanuman Chalisa Mini Book STL and 3MF kit with two nozzle editions, sliding plates and printable Hindi inserts. Ask for pricing on WhatsApp.',
  'custom-stl':'Order a custom STL file from a sketch, photo or measurements. Get a WhatsApp quote for a downloadable 3D model you can print locally.',
  invitations:'Personalise an HD video invitation for a wedding, birthday or baby shower. Ask SNERA about designs, delivery time and pricing on WhatsApp.',
  greetings:'Turn a message into a custom video greeting for a birthday, wedding or celebration. Choose a sample style and request a quote on WhatsApp.',
  'wedding-websites':'Share your wedding schedule, venue directions and RSVP form in one link. Request a WhatsApp quote for a personalised wedding website.'
};
function page(item,origin) {
  const here = route(item), canonical = origin + here;
  const title = item.title + ' | SNERA Digital';
  const desc = descriptions[item.slug];
  if (!desc) throw Error('Missing digital page summary');
  const images = item.photos.map(([url])=>origin + url);
  const schema = {
    '@context':'https://schema.org', '@type':'WebPage', name:title, url:canonical, inLanguage:'en',
    description:desc, primaryImageOfPage:{'@type':'ImageObject',contentUrl:images[0]},
    mainEntity: {
      '@type':item.slug==='stl-kit' ? 'CreativeWork':'Service',
      name:item.title, url:canonical, description:item.intro, image:images,
      provider:{'@type':'Organization',name:'SNERA',url:origin+'/'}
    },
    breadcrumb:{'@type':'BreadcrumbList',itemListElement:[
      {'@type':'ListItem',position:1,name:'Digital shop',item:origin+'/digital/stl-kit#digital-catalogue'},
      {'@type':'ListItem',position:2,name:item.title,item:canonical}
    ]}
  };
  const link = whatsapp(item, markets.WORLD, 0, 0, here);
  return `<!doctype html><html lang="en" data-snera-digital="${item.slug}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(desc)}">
<link rel="canonical" href="${escape(canonical)}"><meta name="robots" content="index,follow,max-image-preview:large">
<link rel="icon" type="image/webp" href="/favicon-32x32.webp">
<meta property="og:site_name" content="SNERA"><meta property="og:type" content="website">
<meta property="og:url" content="${escape(canonical)}"><meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(desc)}"><meta property="og:image" content="${escape(images[0])}">
<meta property="og:image:alt" content="${escape(item.photos[0][2])}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escape(title)}">
<meta name="twitter:description" content="${escape(desc)}"><meta name="twitter:image" content="${escape(images[0])}">
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>
<link rel="stylesheet" href="/snera-digital.css">
<script defer src="/snera-digital.js"></script><script defer src="/snera-market.js"></script>
</head><body style="margin:0"><div id="snd"><main class="snd-wrap">
<nav aria-label="Digital products">${items.map(other=>`<a href="${route(other)}">${escape(other.nav)}</a>`).join('')}</nav>
<p class="snd-banner">Digital products only · Get pricing on WhatsApp</p>
<div class="snd-hero"><div class="snd-photo snd-${item.ratio||'square'}"><img src="${item.photos[0][0]}" alt="${escape(item.photos[0][2])}" fetchpriority="high"></div>
<div class="snd-info"><p class="snd-kicker">${escape(item.category)}</p><h1>${escape(item.title)}</h1>
<p>${escape(item.intro)}</p><p>${escape(item.detail)}</p>
<div class="snd-offer"><h2>Digital delivery</h2><p>Our team will confirm the price, timing and delivery method on WhatsApp before you decide.</p>
<a class="snd-quote" rel="noopener noreferrer" href="${escape(link)}">Get price on WhatsApp</a></div>
${item.questions.map(([q,a])=>`<details><summary>${escape(q)}</summary><p>${escape(a)}</p></details>`).join('')}
</div></div><section id="digital-catalogue"><h2>More digital products</h2>
${items.filter(other=>other!==item).map(other=>`<p><a href="${route(other)}">${escape(other.title)}</a></p>`).join('')}
</section><p><a href="/?market=IN">Shopping from India?</a></p></main></div></body></html>`;
}
function render(build,site) {
  const origin = (site || 'https://snera.in').replace(/\/+$/,'');
  const early = '<script src="/snera-market.js"></script>';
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
    fs.writeFileSync(path.join(build,route(item)+'.html'),page(item,origin));
    return {path:route(item), indexable:true, images:item.photos.map(([url])=>origin+url)};
  });
}
module.exports = {render};
