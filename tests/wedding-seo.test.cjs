const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const sites=require('../frontend/src/data/weddingSites.json');
const generator=require('../frontend/scripts/wedding-pages.cjs');
test('wedding templates have individual canonical pages, accessible sample links and public-only structured data',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'seo-designs-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.cpSync(path.join(__dirname,'../frontend/public/wedding-websites'),path.join(dir,'wedding-websites'),{recursive:true});
 const root='https://snera.in',pages=generator.render(dir,root);
 assert.equal(new Set(pages.map(p=>p.path)).size,5);
 const titles=new Set(),descs=new Set(),images=new Set();
 for(const [i,p] of pages.entries()){
  const s=fs.readFileSync(path.join(dir,p.path+'.html'),'utf8');
  const schema=JSON.parse(s.match(/application\/ld\+json">([^<]+)/)[1])['@graph'];
  assert.equal(schema[0].url,root+p.path);
  assert.equal(schema[1].offers.price,1599);
  assert.equal(schema[0].hasPart.length,2);
  for(const q of schema[0].hasPart){
    assert.ok(s.includes(q.name.replaceAll('&','&amp;')));
    assert.ok(s.includes(q.acceptedAnswer.text.replaceAll('&','&amp;')));
  }
  assert.ok(s.includes('mailto:contact@snera.in'));
  assert.equal(schema[1].image,p.images[0]);
  assert.equal(schema[2].itemListElement.at(-1).item,root+p.path);
  assert.ok(s.includes('rel="canonical" href="'+root+p.path+'"'));
  assert.equal(s.match(/<h1>/g).length,1);
  assert.ok(s.includes('data-do="choose" data-id="'+sites[i].id+'"'));
  assert.ok(s.includes('class="wed-actions choices"'), 'Expose the studio preview selector');
  assert.ok(s.includes('/wedding-websites/preview.js') && s.includes('/wedding-websites/preview.css'));
  assert.doesNotMatch(s,/noindex|invite=|\?token=/);
  assert.ok(s.includes('href="/invitations/weddings.html?view=gallery#designs">← Back to designs'));
  titles.add(schema[0].name);descs.add(schema[0].description);images.add(p.images[0]);
  assert.ok(generator.links.includes(p.path));
  for(const other of pages)if(other!==p)assert.ok(s.includes('href="'+other.path+'"'));
 }
 for(const set of [titles,descs,images])assert.equal(set.size,5);
});
