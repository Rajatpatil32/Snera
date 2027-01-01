const paths = require('./dailyPaths.json');
const source = require('./dailyItems.json');
const actions = require('./dailyActions.json');
const site = 'https://snera.in';
const hub = paths[0];
const views = [
  {id:'life',label:'In use',suffix:'-life',alt:'AI concept preview in use'},
  {id:'front',label:'Front',suffix:'',alt:'3D model, front view'},
  {id:'side',label:'Side',suffix:'-side',alt:'3D model, side view'},
  {id:'back',label:'Back',suffix:'-back',alt:'3D model, back view'}
];
const items = source.map((item,i) => {
  const path=paths[i+1], stem='/daily-use/'+String(i+1).padStart(2,'0');
  return {...item,path,url:site+path,id:i+1,images:views.map(v=>stem+v.suffix+'.webp'),poster:stem+'.webp',video:stem+'.mp4',
    demo:stem+'-demo.gif',action:actions[i+1]};
});
const categories = ['All',...new Set(items.map(i=>i.category))];
function matches(item,query) {
  const text = (item.name+' '+item.category+' '+item.terms).toLowerCase();
  const terms = query.toLowerCase().trim().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  const words=terms.filter(word=>!['stl','file','files','3d','printed','print','for','a','and','custom','printing'].includes(word));
  if(!words.length) return !query.trim() || terms.some(word=>['3d','stl'].includes(word));
  return words.every(word=>text.includes(word.replace(/izer/g,'iser')));
}
function related(item) {
  return items.filter(row=>row.category===item.category&&item!==row)
    .sort((a,b)=>Math.abs(a.id-item.id)-Math.abs(b.id-item.id)).slice(0,3);
}
function draft(item,printed) {
  const subject = printed ? 'a 3D printed '+item.name : 'the STL file for '+item.name;
  const request = printed ? 'Could you confirm whether you can make it and quote the printed price, shipping and lead time in India?' :
    'Can you confirm if the design can be made, the STL price, licence and file delivery time?';
  return ['Hi SNERA, I would like to buy '+subject+'.', 'I saw the concept preview. '+request, item.url].join('\n');
}
function details(item) {
  const path=item?item.path:hub, url=site+path, image=site+(item||items[0]).images[0];
  const title=item ? item.name+' STL Enquiry | SNERA' : '45 Daily Use 3D Print Ideas & STL Requests | SNERA';
  const description=item?'See how the '+item.name+' works in a concept animation. Explore the 360° view and ask SNERA for an STL quote on WhatsApp.':
    'Explore 45 SNERA designs for everyday use with animated demos, AI concept previews and 360° views. Request a custom STL quote on WhatsApp.';
  const prefix={'@context':'https://schema.org'};
  const trail=[['STL files','/stl-files'],['Daily use designs',hub],...(item?[[item.name,path]]:[])];
  const schemas=[{...prefix,'@type':'BreadcrumbList',itemListElement:trail.map(([name,p],i)=>({
    '@type':'ListItem',position:i+1,name,item:site+p
  }))}];
  let video;
  if(item){
    video={name:item.name+' · 360° concept preview',description:item.use+' This is a silent 3D design preview.',
      contentUrl:site+item.video,thumbnailUrl:site+item.poster,uploadDate:'2027-01-01T12:45:00+05:30',duration:'PT5S',durationSeconds:5};
    const {durationSeconds,...clip}=video;
    schemas.push({...prefix,'@type':'VideoObject','@id':url+'#video',...clip});
    schemas.push({...prefix,'@type':'WebPage',url,name:title,description,image:[...item.images,item.demo].map(p=>site+p),video:{'@id':url+'#video'},
      about:{'@type':'CreativeWork',name:item.name,description:item.use,creativeWorkStatus:'Concept',creator:{'@type':'Organization',name:'SNERA'}}});
  }else schemas.push({...prefix,'@type':'ItemList',name:'Daily use 3D design concepts',numberOfItems:items.length,
    itemListElement:items.map((row,i)=>({'@type':'ListItem',position:i+1,url:row.url,name:row.name,image:site+row.images[0]}))});
  return {path,url,title,description,image,schemas,video};
}
module.exports={hub,categories,items,views,draft,related,details,matches};
