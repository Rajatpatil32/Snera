'use strict';
const {hub,items,details,related,draft} = require('../src/data/dailyUse');
const {existsSync,statSync} = require('node:fs');
const {join} = require('node:path');
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function add(manifest,build) {
  const site=manifest.siteUrl.replace(/\/$/,'');
  const anchor=(row)=>'<li><a href="'+row.path+'"><img alt="" loading="lazy" width="140" height="140" src="'+row.images[0]+'"> '+escape(row.name)+'</a></li>';
  const jump='<p><a href="'+hub+'">Explore 45 daily use 3D designs and request an STL quote</a></p>';
  for(const p of manifest.pages) if(['/shop','/stl-files'].includes(p.path))p.body=p.body.replace('</main>',jump+'</main>');
  for(const row of [null,...items]){
    const m=details(row),images=(row?row.images:items.slice(0,5).map(i=>i.images[0])).map(p=>site+p);
    if(row) for(const media of [...row.images,row.video]){
      const f=join(build,media);
      if(!existsSync(f)||!statSync(f).size)throw Error('Missing daily use preview '+media);
    }
    const title=escape(m.title), desc=escape(m.description);
    const head='<title>'+title+'</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+m.url+'">'+
      '<meta name="robots" content="index, follow, max-image-preview:large, max-video-preview:-1">'+
      '<meta property="og:type" content="website"><meta property="og:url" content="'+m.url+'"><meta property="og:title" content="'+title+'">'+
      '<meta property="og:description" content="'+desc+'"><meta property="og:image" content="'+m.image+'"><meta property="og:image:alt" content="'+escape(row?row.name+' concept preview':'Daily use 3D designs')+'">'+
      '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+title+'"><meta name="twitter:description" content="'+desc+'"><meta name="twitter:image" content="'+m.image+'">'+
      m.schemas.map(s=>'<script type="application/ld+json">'+JSON.stringify(s).replace(/</g,'\\u003c')+'</script>').join('');
    const body='<main style="padding:1rem;max-width:66rem;margin:auto"><nav><a href="/stl-files">STL files</a> / '+(row?'<a href="'+hub+'">Daily use designs</a>':'Daily use designs')+'</nav>'+
      (row?'<p>Concept preview</p><h1>'+escape(row.name)+'</h1><p>'+escape(row.use)+'</p>'+
      '<video preload="none" playsinline controls muted width="480" style="max-width:100%" aria-label="360 degree concept preview" src="'+row.video+'" poster="'+row.images[0]+'"></video>'+
      '<p>This proposed design is awaiting STL creation and physical testing. Contact SNERA to check feasibility, price and timing before you order.</p>'+
      '<p><a rel="noopener noreferrer" target="_blank" href="https://wa.me/919407104122?text='+encodeURIComponent(draft(row,false))+'">Ask for the STL file on WhatsApp</a></p>'+
      '<h2>What should I measure?</h2><p>'+escape(row.fit)+' '+escape(row.note)+'</p>'+
      '<h2>More designs</h2><ul>'+related(row).map(anchor).join('')+'</ul>':
      '<h1>Everyday 3D designs</h1><p>'+desc+' These are concept previews. Check availability before ordering.</p><ul>'+items.map(anchor).join('')+'</ul>')+'</main>';
    manifest.pages.push({path:m.path,indexable:true,lastmod:'2027-01-01',head,body,images,video:m.video});
  }
}
module.exports={add};
