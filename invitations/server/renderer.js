'use strict';
const sharp=require('sharp');
const path=require('node:path');const fs=require('node:fs/promises');const os=require('node:os');const {spawn}=require('node:child_process');const {decodeData,artNames}=require('./validation');
const dict={English:['YOU ARE CORDIALLY INVITED','SAVE THE DATE','VENUE','WITH LOVE'],Hindi:['सादर आमंत्रित हैं','शुभ तिथि','स्थान','सप्रेम'],Gujarati:['સાદર આમંત્રણ','શુભ તારીખ','સ્થળ','સપ્રેમ'],Marathi:['सस्नेह निमंत्रण','शुभ दिनांक','स्थळ','सप्रेम'],Punjabi:['ਤੁਹਾਨੂੰ ਸੱਦਾ ਹੈ','ਮਿਤੀ','ਸਥਾਨ','ਪਿਆਰ ਨਾਲ'],Bengali:['সাদর আমন্ত্রণ','শুভ তারিখ','স্থান','সস্নেহে'],Tamil:['அன்புடன் அழைக்கிறோம்','தேதி','இடம்','அன்புடன்'],Telugu:['సాదర ఆహ్వానం','తేదీ','వేదిక','ప్రేమతో'],Kannada:['ಆತ್ಮೀಯ ಆಹ್ವಾನ','ದಿನಾಂಕ','ಸ್ಥಳ','ಪ್ರೀತಿಯಿಂದ'],Urdu:['آپ کو مدعو کیا جاتا ہے','تاریخ','مقام','محبت سے']};
const xml=x=>String(x??'').replace(/[&<>"']/g,z=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[z]));
const dim=format=>format==='square'?[900,900]:format==='landscape'?[1280,720]:[720,1280];
const safeColor=(s,fallback)=>/^#[a-f0-9]{6}$/i.test(s)?s:fallback;
const dateLabel=s=>{if(!s)return 'Date to be announced';const d=new Date(s+'T12:00:00Z');return Number.isNaN(+d)?s:d.toLocaleDateString('en-IN',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})};
const timeLabel=s=>{if(!s)return '';const [h,m]=s.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')};
function segments(text,limit,maxLines=4){const words=String(text||'').split(/\s+/).filter(Boolean),list=[];let line='';for(let i=0;i<words.length;i++){const w=words[i],trial=line?line+' '+w:w;if([...trial].length>limit&&line){list.push(line);line=w;if(list.length===maxLines-1){line=words.slice(i).join(' ');break}}else line=trial}if(line)list.push(line);return list.slice(0,maxLines)}
function svgScene(w,h,t,p,index,photoSize=0){
 const words=dict[p.language]||dict.English,s=Math.min(w,h)/720,base=Math.min(w,h),color=safeColor(p.color,safeColor(t.txt,'#fff3d5')),dark=['royal','emerald','punjabi','nikah'].includes(t.art)||color==='#ffffff'||color==='#fff3d5';const fill=dark?'#23160d':'#fff9ee';let y=h*.30,blocks=[];
 function add(text,size,opts={}){if(!text)return;size*=s;const maxChars=Math.max(10,Math.floor(w*.69/(size*.57)));const lines=segments(text,maxChars,opts.lines||3);for(const line of lines){const actual=Math.min(size,w*.73/(Math.max(1,[...line].length)*.57));y+=actual;blocks.push('<text x="'+w/2+'" y="'+y+'" fill="'+color+'" text-anchor="middle" font-family="'+(opts.serif?'Noto Serif, Georgia, serif':'Noto Sans, sans-serif')+'" font-size="'+actual+'" font-weight="'+(opts.bold?600:400)+'">'+xml(line)+'</text>');y+=actual*.20}y+=(opts.gap??13)*s}
 if(index===0){if(photoSize)y=h*.13+photoSize+24*s;else y=h*.30;add('✦',30,{gap:6});add(words[0],21,{gap:16});add(p.names,58,{serif:true,bold:true,lines:3});add(p.headline,29,{serif:true})}
 if(index===1){y=h*.32;add(words[1],24);add(dateLabel(p.date),43,{serif:true,bold:true});add(timeLabel(p.time),25);add(words[2],20,{gap:5});add(p.venue,32,{serif:true,lines:3})}
 if(index===2){const events=p.events||[];if(events.length){y=h*(events.length>2?.17:.25);add('CELEBRATION SCHEDULE',23,{gap:10});for(const e of events){add(e.title||'Event',events.length>2?24:32,{serif:true,lines:1,gap:1});add([e.when,e.where].filter(Boolean).join(' · '),events.length>2?18:22,{lines:2,gap:10})}}else{y=h*.34;add(p.hosts,34,{serif:true,bold:true});add(p.message,29,{serif:true,lines:4})}}
 if(index===3){y=h*.33;add(words[3],23);add(p.names,50,{serif:true,bold:true,lines:2});add(p.rsvp?'RSVP · '+p.rsvp:'We look forward to celebrating with you.',28,{serif:true});add('✦',25)}
 // Responsive text blocks remain on the page even with long text.
 const bottom=Math.min(h-32*s,y),top=h*.15;const scale=y>h-40*s?Math.max(.6,(h-top-32*s)/(y-top)):1;
 const transformed=scale<1?'<g transform="translate('+w/2+' '+top+') scale('+scale+') translate('+(-w/2)+' '+(-top)+')">'+blocks.join('')+'</g>':blocks.join('');
 return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><defs><radialGradient id="g"><stop offset="0" stop-color="'+fill+'" stop-opacity="'+(dark?.5:.67)+'"/><stop offset=".78" stop-color="'+fill+'" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="'+24*s+'" y="'+24*s+'" width="'+(w-48*s)+'" height="'+(h-48*s)+'" fill="none" stroke="'+color+'" opacity=".6" stroke-width="'+1.6*s+'"/>'+transformed+'</svg>')
}
async function pngScene(w,h,t,p,i,dst){const art=artNames.has(t.art)?t.art:'royal';const original=path.resolve(__dirname,'../public/assets',art+'.webp');let bg=sharp(original).resize(w,h,{fit:'cover'});const overlays=[];let ps=0;
 if(i===0&&p.photo){try{const media=decodeData(p.photo,'image');const n=Math.floor(Math.min(w,h)*.23);const round=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+n+'" height="'+n+'"><circle cx="'+n/2+'" cy="'+n/2+'" r="'+n/2+'" fill="white"/></svg>');const photo=await sharp(media.bytes,{limitInputPixels:20_000_000,failOn:'error'}).rotate().resize(n,n,{fit:'cover'}).composite([{input:round,blend:'dest-in'}]).png().toBuffer();overlays.push({input:photo,left:Math.round((w-n)/2),top:Math.round(h*.13)});ps=n}catch{throw Error('Invalid uploaded photo; please update the project')}}
 overlays.unshift({input:svgScene(w,h,t,p,i,ps),left:0,top:0});await bg.composite(overlays).png().toFile(dst)}
const invitationScore=require('../public/score');
function wav(style,seconds=12){const rate=44100,count=rate*seconds,b=Buffer.alloc(44+count*2);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(count*2,40);
 const mix=new Float32Array(count);
 for(const [at,hz,length,volume] of invitationScore(style,seconds)){
  const first=Math.round(at*rate),end=Math.min(first+Math.floor(length*rate),count);
  for(let i=first;i<end;i++){
   const t=(i-first)/rate;
   const env=t<.012?t/.012:Math.exp(-5.52*(t-.012)/(length-.012));
   mix[i]+=Math.sin(2*Math.PI*hz*t)*volume*env;
  }
 }
 for(let i=0;i<count;i++)b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,mix[i]))*32767*Math.min(1,(count-i)/(rate*.25))),44+2*i);
 return b}
function run(bin,args,timeout){return new Promise((resolve,reject)=>{const child=spawn(bin,args,{stdio:['ignore','ignore','pipe'],shell:false});let out='';child.stderr.on('data',b=>{out=(out+b.toString()).slice(-3000)});let done=false;const timer=setTimeout(()=>{child.kill('SIGKILL');if(!done){done=true;reject(Error('Video rendering timed out'))}},timeout);child.on('error',e=>{clearTimeout(timer);if(!done){done=true;reject(e)}});child.on('exit',(code)=>{clearTimeout(timer);if(!done){done=true;if(code===0)resolve();else reject(Error('FFmpeg render failed: '+out.slice(-300)))}})})}
const {grand,scenePlan,separateVenue}=require('./scenes');
const assets=path.resolve(__dirname,'../public/assets');
async function illustratedFrame(w,h,t,p,i,{book,column,row,bg,e,last},dst){
 if(bg!=='court'&&!artNames.has(bg))throw Error('Invalid background');
 const words=dict[p.language]||dict.English;
 const wide=w>h,S=Math.min(w,h),cx=Math.round(w*(wide?.265:.5)),cy=Math.round(h*(wide?.48:.254));
 const dark=['royal','emerald','nikah','punjabi'].includes(bg);
 const ink=dark?'#fff1cf':'#65243a',paper=dark?'#200e1d':'#fff1d9';
 const lines=i===0?[words[0],p.names,p.headline]:i===1?[p.hosts,p.message]:e?['✦ '+String(i-1).padStart(2,'0')+' ✦',e.title,e.when,e.where]:i===last?[words[3],p.names,p.rsvp||p.hosts]:separateVenue(t)&&i===last-1?[words[2],p.venue,timeLabel(p.time)]:[words[1],dateLabel(p.date),timeLabel(p.time),separateVenue(t)?p.headline:p.venue];
 const layers=[],maxWidth=Math.min(S*.62,w*(wide?.38:.64));
 const photo=i===1&&p.photo,diameter=photo?Math.round(S*.14):0;
 const text=[];
 for(const [j,value] of lines.entries()){
  if(!value)continue;
  const size=Math.min(S*(j===1&&i!==1?.083:.043),h*.072);
  for(const line of segments(value,Math.floor(maxWidth/(size*.62)),4)){
   const px=Math.min(size,maxWidth/(Array.from(line).length*.63));
   text.push({line,px,color:j===1&&p.color!==t.txt?safeColor(p.color,ink):ink});
  }
 }
 const total=text.reduce((a,v)=>a+v.px*1.34,0);
 const fit=Math.min(1,(h*(wide?.5:.31)-diameter)/Math.max(total,1));
 let y=cy-(total*fit+diameter)/2;
 const photoY=y;
 y+=diameter;
 const content=text.map(({line,px,color})=>{
  const size=px*fit;
  y+=size*1.34;
  return '<text x="'+cx+'" y="'+(y-size*.25)+'" fill="'+color+'" font-family="Noto Serif, serif" font-size="'+size+'" text-anchor="middle">'+xml(line)+'</text>';
 }).join('');
 layers.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><defs><radialGradient id="panel"><stop stop-color="'+paper+'" stop-opacity=".97"/><stop offset=".68" stop-color="'+paper+'" stop-opacity=".82"/><stop offset="1" stop-color="'+paper+'" stop-opacity="0"/></radialGradient></defs><ellipse cx="'+cx+'" cy="'+cy+'" rx="'+w*(wide?.29:.55)+'" ry="'+h*(wide?.45:.26)+'" fill="url(#panel)"/>'+content+'</svg>')});
 if(photo){
  const media=decodeData(photo,'image');
  const mask=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+diameter+'" height="'+diameter+'"><circle cx="50%" cy="50%" r="49%" fill="white"/></svg>');
  const input=await sharp(media.bytes,{limitInputPixels:20000000,failOn:'error'}).rotate().resize(diameter,diameter).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
  layers.push({input,left:Math.round(cx-diameter/2),top:Math.round(photoY)});
 }
 const size=Math.floor(Math.min(w*(wide?.43:.94),h*(wide?.77:.53)));
 const uploaded=p.characterImages?.length?p.characterImages[row%p.characterImages.length]:null;
 const input=uploaded?await sharp(decodeData(uploaded,'image').bytes,{limitInputPixels:20000000,failOn:'error'}).rotate()
  .resize(size,size,{fit:'contain',position:'south',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer()
  :await sharp(path.join(assets,'pose'+book+'.webp')).extract({left:362*column+1,top:362*row+1,width:360,height:360}).resize(size,size).png().toBuffer();
 layers.push({input,left:Math.round(w*(wide?.736:.5)-size/2),top:Math.floor(h*(wide?.91:.966))-size});
 await sharp(path.join(assets,bg+'.webp')).resize(w,h,{fit:'fill'}).composite(layers).png().toFile(dst);
}
async function renderOrder(order,config){
 const data=order.snapshot?.data,t=order.snapshot?.template;if(!data||!t)throw Error('Missing render snapshot');
 const [w,h]=dim(data.format),dir=await fs.mkdtemp(path.join(os.tmpdir(),'snera-invite-')),targetDir=path.join(config.dataDir,'renders');
 await fs.mkdir(targetDir,{recursive:true,mode:0o700});const dest=path.join(targetDir,order._id+'.mp4'),partial=path.join(targetDir,order._id+'.'+process.pid+'.'+require('node:crypto').randomUUID()+'.tmp.mp4');
 try{
 const plan=grand(t)?scenePlan(t,data):null;
 const count=plan?plan.length:4,seconds=plan?6:3,duration=count*seconds;
 for(let i=0;i<count;i++){
  const dst=path.join(dir,'scene'+i+'.png');
  if(plan)await illustratedFrame(w,h,t,data,i,plan[i],dst);
  else await pngScene(w,h,t,data,i,dst);
 }
 let audio=null,audioFormat='wav';if(data.music==='upload'&&data.musicData){const m=decodeData(data.musicData,'audio');audio=path.join(dir,'uploaded-audio');audioFormat=m.format;await fs.writeFile(audio,m.bytes,{mode:0o600})}else if(data.music!=='none'){audio=path.join(dir,'music.wav');await fs.writeFile(audio,wav(data.music,duration))}
 const inputs=[];for(let i=0;i<count;i++)inputs.push('-threads','1','-i',path.join(dir,'scene'+i+'.png'));if(audio)inputs.push('-protocol_whitelist','file,pipe','-f',audioFormat,'-stream_loop','-1','-i',audio);
 const tracks=Array.from({length:count},(_,i)=>'[v'+i+']').join('');
 // Ease into each chapter, then hold the last frame while guests read.
 // Only the entrance needs resampling. Keep fades and holds in planar YUV.
 const fps=30,enter=42,hold=seconds*fps-enter;
 const filter=Array.from({length:count},(_,i)=>
  '['+i+':v]scale='+w*2+':'+h*2+':flags=bilinear,format=yuv420p,'+
  'zoompan=z=1+0.022*(1-on/'+(enter-1)+')^2:x=iw/2-iw/zoom/2:y=ih/2-ih/zoom/2:d='+enter+':s='+w+'x'+h+':fps='+fps+
  ',setsar=1,tpad=stop_mode=clone:stop='+hold+',setpts=N/(30*TB),fade=t=in:st=0:d=0.65,fade=t=out:st='+(seconds-.65)+':d=0.65[v'+i+']'
 ).join(';')+';'+tracks+'concat=n='+count+':v=1:a=0[v]';
 const args=['-hide_banner','-loglevel','error','-nostdin','-y','-filter_complex_threads','1',...inputs,'-filter_complex',filter,'-map','[v]',...(audio?['-map',count+':a:0','-c:a','aac','-b:a','128k']:['-an']),'-t',String(duration),'-c:v','libx264','-preset','superfast','-crf','20','-pix_fmt','yuv420p','-threads','1','-movflags','+faststart',partial];
 await run(config.ffmpeg,args,config.renderTimeout);const info=await fs.stat(partial);if(info.size<10000)throw Error('Rendered file is empty');await fs.chmod(partial,0o600);await fs.rename(partial,dest);return {bytes:info.size,width:w,height:h,duration}
 }finally{await fs.rm(dir,{recursive:true,force:true});await fs.rm(partial,{force:true})}
}
module.exports={illustratedFrame,renderOrder,svgScene,wav,dim,segments};
