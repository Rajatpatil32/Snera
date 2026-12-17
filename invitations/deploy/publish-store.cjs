'use strict';
// Run as snera with the invitation service's environment and credential directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const slug='personalized-video-invitation',group='digital-video-invitations';
const routes=['/product/'+slug,'/collection/'+group];
function pages(renderer,shell,p,c){
 const loader=/<div id="root">\s*<div id="boot-loader">[\s\S]*?<\/div>/;
 assert(loader.test(shell)&&shell.includes('</head>'),'Unrecognized storefront shell');
 const base=shell.replace(/<title>[\s\S]*?<\/title>|<meta\s+(?:name="(?:description|keywords|robots|googlebot|twitter:[^"]+)"|property="og:[^"]+")[^>]*>|<link\s+rel="(?:canonical|alternate)"[^>]*>/gi,'');
 const manifest=renderer.buildManifest([{...p,isActive:true}],[{...c,isActive:true}]);
 return routes.map((route,i)=>{
  const page=manifest.pages.find(item=>item.path===route);
  assert(page?.body&&page.head.includes(route),'Missing HTML for '+route);
  const head=page.head.replace(/<(title|meta|link|script)\b/g,'<$1 data-prerender="1"');
  return base.replace('</head>',()=>head+'<noscript><style>#boot-loader{display:none!important}</style></noscript></head>')
   .replace(loader,match=>i?match+page.body:'<div id="root"><div class="snera-product-preview">'+page.body+'</div>');
 });
}
async function publish(db,renderer,root,verify){
 const stores=['products','collections'].map(x=>db.collection(x));
 const p=await stores[0].findOne({slug,productType:'digital-invitation'});
 const c=await stores[1].findOne({slug:group,name:'Digital Video Invitations'});
 assert(p&&c&&p.price===199&&c.products.some(id=>String(id)===String(p._id)),'Check prepared product, price and collection');
 const records=[p,c],html=pages(renderer,fs.readFileSync(path.join(root,'_shell.html'),'utf8'),p,c);
 const files=routes.map(route=>path.join(root,route+'.html'));
 const created=[],changed=[];
 try{
  for(const [i,file] of files.entries()){
   if(fs.existsSync(file)){
    assert(fs.readFileSync(file,'utf8').includes(routes[i]),'Unexpected existing page '+file);
    continue;
   }
   const temp=file+'.'+process.pid;
   fs.writeFileSync(temp,html[i],{flag:'wx',mode:0o644});
   try{fs.chmodSync(temp,0o644);fs.linkSync(temp,file);created.push([file,fs.statSync(temp).ino])}
   finally{fs.unlinkSync(temp)}
  }
  for(const [i,r] of records.entries()){
   if(r.isActive===true)continue;
   const now=new Date();
   const result=await stores[i].updateOne({_id:r._id,slug:r.slug,isActive:false,updatedAt:r.updatedAt},{$set:{isActive:true,updatedAt:now}});
   assert.equal(result.modifiedCount,1,'Catalogue changed during publication');
   changed.push([i,now]);
  }
  await verify();
 }catch(err){
  for(const [i,now] of changed.reverse()){
   const r=records[i];
   const result=await stores[i].updateOne({_id:r._id,updatedAt:now},{$set:{isActive:false,updatedAt:r.updatedAt}});
   if(!result.modifiedCount)console.error('Concurrent change, review '+r.slug);
  }
  for(const [file,ino] of created)if(fs.existsSync(file)&&fs.statSync(file).ino===ino)fs.unlinkSync(file);
  throw err;
 }
}
async function read(url){
 const res=await fetch(url+'?check='+Date.now(),{signal:AbortSignal.timeout(12000),redirect:'error'});
 assert(res.ok,url+' HTTP '+res.status);
 return res;
}
async function main(){
 assert(process.argv[3]==='--publish'&&process.getuid()!==0,'Run as snera with --publish');
 const local=file=>require(path.resolve('server',file));
 local('bootstrap');
 const config=local('config'),{connect,disconnect}=local('db');
 assert(config.enableCheckout&&config.webhookSecret&&config.keyId?.startsWith('rzp_live_')&&config.keySecret,'Live configuration missing');
 const status=await (await read('http://127.0.0.1:5201/api/config')).json();
 assert(status.checkoutEnabled&&status.singlePricePaise===19900,'Unexpected checkout status or price');
 const renderer=require(path.resolve(process.argv[2],'services/seoRender.js'));
 const db=await connect();
 try{
  await publish(db,renderer,'/var/www/snera/frontend',async()=>{
   for(const [i,route] of routes.entries()){
    const page=await (await read('https://snera.in'+route)).text();
    assert(page.includes(route),'Unexpected page '+route);
    const api=i?'/collections/slug/'+group:'/products/'+slug;
    const body=await (await read('https://api.snera.in/api'+api)).json();
    assert((body.collection||body).slug===(i?group:slug),'Unexpected API response '+api);
    console.log(route+' HTML and API OK');
   }
  });
  console.log('Published both SNERA invitation pages');
 }finally{await disconnect()}
}
module.exports={publish,pages};
if(require.main===module)main().catch(e=>{console.error(e.name==='AssertionError'?e.message:'Publication failed: '+(e.code||e.name));process.exitCode=1});
