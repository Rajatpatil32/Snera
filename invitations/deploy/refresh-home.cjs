'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const source=path.resolve(__dirname,'../../frontend');
const read=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8');
const css=read(source,'src/components/InvitationFeature.css');
const component=read(source,'src/components/InvitationFeature.jsx');
const feature=component.slice(component.indexOf('<a className='),component.lastIndexOf('</a>')+4).replaceAll('className=','class=');
assert(feature.startsWith('<a class="sn-invite"')&&!feature.includes('{'));
function update(root){
 const index=read(root,'index.html');
 assert(index.includes('</body>')&&index.includes('</head>')&&index.includes('id="root"'),'Unrecognised store homepage');
 const raw=read(root,'robots.txt'),llms=read(root,'llms.txt');
 let home=index;
 if(!index.includes('sn-invite-feature')&&!index.includes('href="/invitations/index.html"')){
  const block='<template id="sn-invite-feature">'+feature+'</template><script defer src="/invitations/store-feature.js?v=10"></script>';
  home=index.replace('</head>','<style>'+css+'</style></head>').replace('</body>',block+'</body>');
  if(!home.includes('href="/invitations/index.html"'))throw Error('Missing invitation route');
  home=home.replace('Browse all products</a> · <a href="/custom"','Browse all products</a> · <a href="/invitations/index.html">Personalised video invitations</a> · <a href="/custom"');
 }
 let robots=raw;
 if(!robots.includes('Disallow: /invitations/api/'))robots=robots.replace('Disallow: /api/','Disallow: /api/\nDisallow: /invitations/api/');
 if(!robots.includes('https://snera.in/invitations/sitemap.xml'))robots+='\nSitemap: https://snera.in/invitations/sitemap.xml\n';
 const intro=read(source,'public/llms.txt').split('## Personalised video invitations')[1].split('## Orders and support')[0];
 // Upgrade the optional store links only in the staged snapshot.
 const section=('## Personalised video invitations'+intro)
   .replace('[Browse animated invitation templates](https://snera.in/invitations/index.html#templates)',
     '[Invitation templates by occasion and language](https://snera.in/invitations/invitation-templates.html)')
   .replaceAll('https://snera.in/invitation-guides/', 'https://snera.in/invitations/');
 const info=llms.includes('## Personalised video invitations')
  ? llms.replace(/## Personalised video invitations[\s\S]*?(?=\n## |$)/,()=>section.trimEnd()+'\n')
  : llms+'\n'+section;
 const changes=[['index.html',index,home],['robots.txt',raw,robots],['llms.txt',llms,info]].filter(([,a,b])=>a!==b);
 if(!changes.length)return;
 const backup=fs.mkdtempSync(path.join(path.dirname(root),'.studio-home-backup-'));
 console.log('Homepage backup',backup);
 function write(file,data){
  const target=path.join(root,file),tmp=target+'.'+process.pid;
  assert(fs.lstatSync(target).isFile());
  fs.writeFileSync(tmp,data,{flag:'wx',mode:0o644});fs.chmodSync(tmp,0o644);fs.renameSync(tmp,target);
 }
 const done=[];
 try{
  for(const [file,prev,next] of changes){
   assert.equal(read(root,file),prev,'Store updated during installation');
   fs.writeFileSync(path.join(backup,file),prev);
   write(file,next);done.push([file,prev]);
  }
 }catch(err){for(const [file,prev] of done)write(file,prev);throw err}
}
if(require.main===module){
 assert(process.getuid()!==0,'Run as the store owner');
 update('/var/www/snera/frontend');
}
module.exports=update;
