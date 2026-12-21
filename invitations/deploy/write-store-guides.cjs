'use strict';
// Keep legacy bookmarks pointing at a single, indexable Studio article.
// Retain the editable worksheet for readers who disable automatic navigation.
const fs=require('node:fs'), path=require('node:path');
const {guides}=require('../server/guide-copy');
const out=path.resolve(__dirname,'../../frontend/public/invitation-guides');
const esc=value=>String(value).replace(/[&<>"]/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[k]));
function render(key,g){
  const hi=g.lang==='hi-IN';
  const target='https://snera.in/invitations/'+encodeURIComponent(key)+'.html';
  const examples=g.sections.map(({title,body,example},i)=>`<section>
    <h2 id="example-${i}">${esc(title)}</h2><p>${esc(body)}</p>${example?`
    <textarea rows="${example.split('\n').length+2}" aria-labelledby="example-${i}" autocomplete="off" spellcheck="false">${esc(example)}</textarea>
    <button hidden type="button">${hi?'संदेश कॉपी करें':'Copy message'}</button>`:''}
  </section>`).join('');
  const links=Object.entries(guides).filter(([k])=>k!==key).map(([k,v])=>`<a href="${k}.html" lang="${v.lang}">${esc(v.label)} ↗</a>`).join('');
  return `<!doctype html>
<html lang="${g.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0; url=${target}"><link rel="canonical" href="${target}"><title>${esc(g.title)} | SNERA</title>
<meta name="description" content="${esc(g.intro)}"><link rel="stylesheet" href="messages.css">
<script defer src="messages.js"></script></head>
<body><header><a class="brand" href="/">snera.</a><a href="/invitations/index.html#templates">${hi?'वीडियो बनाएँ':'Make a video'} →</a></header>
<main><p><a href="${target}">Continue to the current invitation guide</a></p><a href="/invitations/index.html">← ${hi?'निमंत्रण स्टूडियो':'Invitation Studio'}</a>
<h1>${esc(g.heading)}</h1><p>${esc(g.intro)}</p>
<p class="note">${hi?'नीचे दिए संदेशों में अपने विवरण भरें और कॉपी करें। बदलाव इस पेज पर ही रहते हैं।':'Edit any example below, then copy your message. Your edits stay on this page.'}</p>
${examples}
<nav><h2>${hi?'और संदेश':'More invitation messages'}</h2>${links}</nav></main>
</body></html>
`;
}
if(require.main===module){
  fs.mkdirSync(out,{recursive:true});
  for(const [k,g] of Object.entries(guides)){
    const file=path.join(out,k+'.html'),data=render(k,g);
    if(process.argv.includes('--check')) require('node:assert/strict').equal(fs.readFileSync(file,'utf8'),data);
    else fs.writeFileSync(file,data);
  }
}
