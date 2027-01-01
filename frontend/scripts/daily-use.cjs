'use strict';
const {hub,items,views,details,related,draft,questions,hubHeading,examples,publicRecord,imageAlt} = require('../src/data/dailyUse');
const {existsSync,statSync} = require('node:fs');
const {join} = require('node:path');
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function add(manifest,build) {
  const site=manifest.siteUrl.replace(/\/$/,'');
  const anchor=(row)=>'<li><a href="'+row.path+'"><img alt="'+escape(imageAlt(row))+'" loading="lazy" width="140" height="140" style="width:140px;max-width:100%;height:auto" src="'+row.images[0]+'"> '+escape(row.name)+'</a> · AI concept preview<p>'+escape(row.action)+'.</p></li>';
  const answers=row=>questions(row).map(([q,a])=>'<h2>'+escape(q)+'</h2><p>'+escape(a)+'</p>').join('');
  const links='<section aria-label="Everyday STL catalogue"><h2>45 everyday STL design concepts</h2><p>Custom digital files on request; physical products in India only. These are concepts, not ready downloads.</p>'+[...new Set(items.map(i=>i.category))].map(category=>'<h3>'+escape(category)+'</h3><ul>'+items.filter(i=>i.category===category).map(item=>'<li><a href="'+item.path+'">'+escape(item.phrase)+' STL</a> — '+escape(item.use)+'</li>').join('')+'</ul>').join('')+'</section>';
  const jump='<p><a href="'+hub+'">Explore 45 everyday 3D printing ideas and request an STL quote</a></p>';
  for(const p of manifest.pages) if(['/shop','/stl-files'].includes(p.path))p.body=p.body.replace('</main>',jump+(p.path==='/stl-files'?links:'')+'</main>');
  for(const row of [null,...items]){
    const m=details(row),images=(row?[...row.images,row.demo]:items.slice(0,5).map(i=>i.images[0])).map(p=>site+p);
    if(row) for(const media of [...row.images,row.video,row.demo]){
      const f=join(build,media);
      if(!existsSync(f)||!statSync(f).size)throw Error('Missing daily use preview '+media);
    }
    const title=escape(m.title), desc=escape(m.description), alt=escape(m.imageAlt);
    const head='<title>'+title+'</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+m.url+'">'+
      '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">'+
      '<meta property="og:type" content="website"><meta property="og:url" content="'+m.url+'"><meta property="og:title" content="'+title+'">'+
      '<meta property="og:description" content="'+desc+'"><meta property="og:image" content="'+m.image+'"><meta property="og:image:alt" content="'+alt+'">'+
      '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="'+title+'"><meta name="twitter:description" content="'+desc+'"><meta name="twitter:image" content="'+m.image+'"><meta name="twitter:image:alt" content="'+alt+'">'+
      m.schemas.map(s=>'<script type="application/ld+json">'+JSON.stringify(s).replace(/</g,'\\u003c')+'</script>').join('');
    const body='<main style="padding:1rem;max-width:66rem;margin:auto"><nav><a href="/stl-files">STL files</a> / '+(row?'<a href="'+hub+'">Daily use designs</a>':'Daily use designs')+'</nav>'+
      (row?'<p>AI concept preview</p><h1>'+escape(row.name)+'</h1><section aria-label="Concept preview gallery">'+
      '<img fetchpriority="high" width="520" height="520" style="width:520px;max-width:100%;height:auto" alt="'+alt+'" src="'+row.images[0]+'">'+
      '<p><a href="'+row.demo+'">How it works (6 sec GIF)</a> · '+escape(row.action)+'.</p>'+
      '<p>The first image is an AI visualisation. The demo simulates the design. We haven’t printed or tested this design yet.</p>'+
      '<div>'+row.images.slice(1).map((src,i)=>'<a href="'+src+'"><img src="'+src+'" width="130" height="130" style="width:130px;max-width:32%;height:auto" loading="lazy" alt="'+escape(row.name+' · '+views[i+1].alt)+'"></a>').join('')+'</div>'+
      '<video preload="none" playsinline controls muted width="480" style="max-width:100%" aria-label="360 degree concept preview" src="'+row.video+'" poster="'+row.poster+'"></video></section>'+
      '<p>'+escape(row.use)+'</p><p>The STL file still needs to be created. Contact SNERA to check feasibility, price and timing before you order.</p>'+
      '<p><a rel="noopener noreferrer" target="_blank" href="https://wa.me/919407104122?text='+encodeURIComponent(draft(row,false))+'">Ask for the STL file on WhatsApp</a></p>'+
      answers(row)+'<p>For a file quote, include your printer and nozzle size. Ask about the licence if you plan to sell prints.</p>'+
      '<h2>Related 3D printing ideas</h2><ul>'+related(row).map(anchor).join('')+'</ul><p><a href="/stl-files#catalogue">Browse all STL files and custom designs</a></p>':
      '<h1>'+escape(hubHeading)+'</h1><p>'+desc+' These designs still need printing and testing.</p><ul>'+items.map(anchor).join('')+'</ul>'+answers(null))+'</main>';
    manifest.pages.push({path:m.path,indexable:true,lastmod:'2027-01-01',head,body,images,video:m.video,demo:row?site+row.demo:undefined,daily:row?publicRecord(row):undefined});
  }
}
module.exports={add};
