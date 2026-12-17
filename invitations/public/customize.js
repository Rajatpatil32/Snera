'use strict';
const customImages=new WeakMap();
async function loadCharacters(p){
 if(!p?.characterImages?.length||customImages.has(p))return;
 const list=p.characterImages;
 const images=await Promise.all(list.map(loadImage));
 if(list===p.characterImages)customImages.set(p,images);
}
async function prepareCharacter(file){
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>10000000)throw Error('Choose JPG, PNG or WebP files up to 10 MB each.');
 const url=URL.createObjectURL(file);
 try{
  const image=await loadImage(url);
  const target=document.createElement('canvas');
  for(const size of [1200,960,720,540]){
   const scale=Math.min(1,size/Math.max(image.width,image.height));
   target.width=Math.max(1,Math.round(image.width*scale));target.height=Math.max(1,Math.round(image.height*scale));
   target.getContext('2d').drawImage(image,0,0,target.width,target.height);
   const data=target.toDataURL('image/webp',.91);
   if(data.length<599900)return data;
  }
  throw Error('Use a smaller character image.');
 }finally{URL.revokeObjectURL(url)}
}
function bindCustomization(){
 const input=$('#castFiles'),p=draft;
 const music=()=>{document.querySelector('[data-editor-tab="media"]').click();$('#bollywood').scrollIntoView({block:'start'})};
 $('#jumpMusic').onclick=music;
 if(!input){$('#jumpCast').hidden=true;return}
 $('#jumpCast').onclick=()=>$('#characterChoice').closest('.form-field').scrollIntoView({block:'center'});
 $('#castChoose').onclick=()=>input.click();
 function replace(data,images){
  pausePreview();p.characterImages=data;customImages.set(p,images);delete p._requestKey;
  showPoses();elapsed=1.5;drawFrame(elapsed);updateTimeline(elapsed);
  $('.editor-sidebar .custom-order').outerHTML=customEnquiry(activeTemplate,p);
 }
 $('#castClear').onclick=()=>replace([],[]);
 input.onchange=async()=>{
  const files=Array.from(input.files);input.value='';
  if(!files.length)return;
  if(files.length>3){toast('Select up to three poses at a time.');return}
  const buttons=Array.from(document.querySelectorAll('#castChoose,#castClear,#saveTop,#saveProject,#downloadVideo,#characterChoice'));
  buttons.forEach(b=>b.disabled=true);$('#castStatus').textContent='Preparing your characters…';
  try{
   const data=[];
   for(const file of files)data.push(await prepareCharacter(file));
   const images=await Promise.all(data.map(loadImage));
   if(p===draft){replace(data,images);$('#previewCanvas').scrollIntoView({block:'center'})}
  }catch(e){if(p===draft)toast(e.message||'Please choose a readable image.')}
  finally{buttons.forEach(b=>b.disabled=false);if(p===draft)showPoses()}
 };
}
async function showChart(el,t){
 const chart='https://music.apple.com/in/playlist/top-100-india/pl.c0e98d2423e54c39b3df955c24df3cc5';
 el.innerHTML='<strong>Trending Bollywood</strong><p>Explore Apple Music India. Listening or requesting a song does not add it to the MP4. Upload audio you have rights to use below.</p><div role="status">Loading songs…</div>';
 const area=el.querySelector('[role=status]');
 try{
  const response=await fetch(new URL('api/music/bollywood',location.href));
  if(!response.ok)throw Error();
  const {updated,songs}=await response.json();
  if(!songs.length)throw Error();
  area.innerHTML=`<small>India Top 50 · ${new Date(updated).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</small><ol>${songs.map(song=>{
   const request='Hi SNERA, can you check licensing and quote a custom '+t.name+' invitation with '+song.title+' by '+song.artist+'?';
   return `<li><b>#${song.rank} · ${esc(song.title)}</b><small>${esc(song.artist)}</small><a href="${esc(song.url)}" target="_blank" rel="noopener noreferrer">Listen on Apple Music ↗</a><a href="https://wa.me/919009651839?text=${encodeURIComponent(request)}" target="_blank" rel="noopener noreferrer">Ask on WhatsApp ↗</a></li>`
  }).join('')}</ol>`;
 }catch{area.innerHTML=`<a href="${chart}" target="_blank" rel="noopener noreferrer">Open India Top 100 on Apple Music ↗</a>`}
}
