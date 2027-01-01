const paths = require('./dailyPaths.json');
const source = require('./dailyItems.json');
const actions = require('./dailyActions.json');
const search = require('./dailySearch.json');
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
  return {...item,...search[i+1],path,url:site+path,id:i+1,images:views.map(v=>stem+v.suffix+'.webp'),poster:stem+'.webp',video:stem+'.mp4',
    demo:stem+'-demo.gif',action:actions[i+1]};
});
const categories = ['All',...new Set(items.map(i=>i.category))];
const examples=[3,11,18,24,31,43].map(id=>items[id-1]);
const hubHeading='45 everyday 3D printing ideas';
const guide=[
  ['Can I download these STL files now?', 'These are design concepts. Choose a design, watch the demo and share your measurements. SNERA will check whether the file can be made and quote the price and delivery time before payment.'],
  ['How do I request a different size?', 'Send a photo with a ruler beside the part and mark the space it needs to fit. Include the units and any gaps that need to stay clear. For a file quote, add your printer model and nozzle size.'],
  ['Can I request a gift or a personalised version?', 'Mention the occasion, the colour or lettering you have in mind, your budget and the date you need it. We’ll check what fits the design and confirm the cost and timing.']
];
const fold=text=>text.normalize('NFC').toLowerCase().replace(/izer/g,'iser').replace(/jewelry/g,'jewellery')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const filler=new Set('stl file files 3d printed print printable for a the an and custom printing design designs how to where can i buy get order price cost in india online please with of my near me snera'.split(' '));
const vocabulary=items.map(row=>fold([row.name,row.category,row.terms,row.phrase,row.aliases].join(' ')));
function matches(item,query) {
  const normal=fold(query),terms=normal.split(' ').filter(Boolean);
  const words=terms.filter(word=>!filler.has(word));
  if(!words.length) return !query.trim() || terms.some(word=>['3d','stl'].includes(word));
  const text=vocabulary[item.id-1];
  return words.every(word=>text.includes(word) || (word.length>3&&word.endsWith('s')&&text.includes(word.slice(0,-1))));
}
function findDesigns(query,group='All'){
  const normal=fold(query);
  const score=row=>[row.name,row.phrase].some(s=>fold(s)===normal)?2:fold(row.name).includes(normal)?1:0;
  const rows=items.filter(row=>(group==='All'||row.category===group)&&matches(row,query));
  return normal?rows.sort((a,b)=>score(b)-score(a)):rows;
}
function related(item) {
  const selected=item.related.map(id=>items[id-1]);
  const more=items.filter(row=>row.category===item.category&&row.id!==item.id&&!item.related.includes(row.id))
    .sort((a,b)=>Math.abs(a.id-item.id)-Math.abs(b.id-item.id));
  return [...selected,...more].slice(0,3);
}
function questions(item) {
  if(!item)return guide;
  const fit=item.fit.replace(/^./,c=>c.toLowerCase());
  return [[item.question,item.answer],['What should I measure?', 'Share '+fit+' '+item.note]];
}
function imageAlt(item,i=0){
  return item.name+' · '+views[i].alt;
}
function publicRecord(row){
  return {name:row.name,alternateName:row.phrase,category:row.category,description:row.use,
    action:row.action,questions:questions(row).map(([question,answer])=>({question,answer})),
    image:site+row.images[0],related:related(row).map(other=>other.url)};
}
function draft(item,printed) {
  const subject = printed ? 'a 3D printed '+item.name : 'the STL file for '+item.name;
  const request = printed ? 'Could you confirm whether you can make it and quote the printed price, shipping and lead time in India?' :
    'Can you confirm if the design can be made, the STL price, licence and file delivery time?';
  return ['Hi SNERA, I would like to buy '+subject+'.', 'I saw the concept preview. '+request, item.url].join('\n');
}
function details(item) {
  const path=item?item.path:hub, url=site+path, image=site+(item||items[0]).images[0];
  const title=item ? item.phrase+(item.phrase.length>35?' STL Enquiry':' STL File Enquiry')+' | SNERA' : '45 Useful 3D Printing Ideas for Home & Desk | SNERA';
  const description=item?item.summary:
    'Explore 45 everyday 3D printing ideas for kitchens, desks, bathrooms and travel. Watch each concept in action and request a custom STL quote from SNERA.';
  const faq=questions(item).map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}));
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
    const design={'@type':'CreativeWork','@id':url+'#design',name:item.name,alternateName:item.phrase,
      description:item.use,creativeWorkStatus:'Concept',url,genre:item.category,
      creator:{'@type':'Organization',name:'SNERA',url:site},image,
      associatedMedia:{'@type':'ImageObject',contentUrl:site+item.demo,encodingFormat:'image/gif',
        name:item.name+' concept demo',caption:item.action+'.'}};
    schemas.push({...prefix,'@type':'WebPage',url,name:title,description,inLanguage:'en',
      image:[...item.images,item.demo].map(p=>site+p),video:{'@id':url+'#video'},mainEntity:design,
      hasPart:faq,relatedLink:related(item).map(row=>row.url),isPartOf:{'@id':site+hub+'#collection'}});
  }else{
    const list={...prefix,'@type':'ItemList','@id':url+'#designs',name:hubHeading,numberOfItems:items.length,
      itemListElement:items.map((row,i)=>({'@type':'ListItem',position:i+1,url:row.url,name:row.name,image:site+row.images[0]}))};
    schemas.push(list,{...prefix,'@type':'CollectionPage','@id':url+'#collection',url,name:title,description,
      inLanguage:'en',mainEntity:{'@id':list['@id']},hasPart:faq});
  }
  return {path,url,title,description,image,imageAlt:imageAlt(item||items[0]),schemas,video};
}
module.exports={hub,categories,items,views,draft,related,details,matches,questions,findDesigns,publicRecord,hubHeading,examples,imageAlt};
