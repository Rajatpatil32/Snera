'use strict';
const page=document.querySelector('#page'),audio=document.querySelector('#audio'),mute=document.querySelector('#mute');
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
let started=false,opened=false;
window.addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin||!e.data)return;
 if(started&&e.data.result){
  page.querySelector('form output').textContent=e.data.result;
  page.querySelector('form button').disabled=false;
 }
 if(!started&&e.data.invite&&Object.hasOwn(themes,e.data.invite.theme)){
  started=true;show(e.data.invite,!!e.data.live)
 }
});
parent.postMessage({ready:true},location.origin);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const xpos=i=>[.16,33.41,66.59,99.84][i]+'%';
function gates(){
 const art='<svg viewBox="0 0 100 400" preserveAspectRatio="none"><defs><pattern id="jaali" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M16 0 32 16 16 32 0 16Z M5 5H27V27H5Z" stroke="#e5b960" stroke-width=".4" fill="none"/><circle cx="16" cy="16" r="3" fill="#efa855"/></pattern></defs><path fill="url(#jaali)" d="M9 350V64Q9 29 50 12Q91 29 91 64V350Z"/></svg>';
 return '<div class=gate style="left:0">'+art+'</div><div class="gate right">'+art.replaceAll('jaali','other')+'</div><div class=medal></div>'
}
function show(d,live){
 const i=Object.keys(themes).indexOf(d.theme);
 const {colors:[base,gold,paper,fg,accent,motion],act,score}=themes[d.theme];
 const [city,place,story,family,pair]=[d.city,d.venue,d.story,d.family1+' · '+d.family2,d.one+' & '+d.two].map(esc);
 const when=new Date(d.date+'T'+d.time+':00+05:30');
 const day=Number.isFinite(+when)?when.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'}):'Choose a date';
 document.title=d.one+' & '+d.two;
 page.hidden=false;page.className='t'+i;
 document.body.style='--base:'+base+';--gold:'+gold+';--paper:'+paper+';--fg:'+fg+';--accent:'+accent+';--motion:'+motion+';--x:'+xpos(i)+';--back:'+paper;
 audio.src=d.audio||d.theme+'.mp3';
 let cover=[gates(),'<div class=lotus>'+Array.from({length:12},(_,j)=>'<span style="--i:'+(j-5.5)+'"></span>').join('')+'</div>','<div class=ring></div><div class=orb></div>','<div class=letter><div class=photo></div></div>'][i];
 page.innerHTML='<section class=hero><div class=portrait></div><canvas width=440 height=880></canvas><div class=title><h3>'+pair+'</h3><div class=tag>'+day+' · '+city+'</div><a href="#story">EXPLORE ↓</a></div><div id=opening>'+cover+'<div id=opentext><small>'+city+' · '+day+'</small><h3>'+pair+'</h3></div><button class=openbtn>'+act+'</button><div id=score>'+(d.audio?'Your soundtrack':score)+'</div></div></section>'+
 '<section class=story id=story><small>'+family+'</small><div class=photo></div><h3>'+['Our first dance','By the water','With blessings','A little love note'][i]+'</h3><p>'+story+'</p><time>Until the wedding</time><output id=clock></output></section>'+
 '<section id=events><small>'+day+' · '+city+'</small><h3>'+['The festivities','Our gathering','Our celebrations','The weekend'][i]+'</h3>'+[0,1,2].map(j=>{const [title,tm,detail]=['event','when','note'].map(k=>esc(d[k+j]));return '<div class=event><time>'+tm+'</time><h2>'+title+'</h2><p>'+detail+'</p></div>'}).join('')+'</section>'+
 '<section class=place><small>Join us in '+city+'</small><div class=photo></div><h2>'+place+'</h2><p>'+day+' · '+esc(d.time)+' IST</p><a target="_blank" rel="noopener" class=pill href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(d.venue+', '+d.city)+'">View directions →</a></section>'+
 '<section id=rsvp><small>Kindly reply · '+esc(d.deadline)+'</small><h3>Will you join us?</h3><form><input aria-label="Guest name" required placeholder="Your name" maxlength=70><select aria-label="Attendance"><option>Joyfully attending</option><option>Unable to attend</option></select><button class=pill>'+(live?'Send reply':'Preview reply')+'</button><output role=status>'+(live?'':'Sample only · No reply will be sent')+'</output></form><p>'+esc(d.closing)+'</p><h3>'+pair+'</h3><footer><button>Replay</button></footer></section>';

 const q=s=>page.querySelector(s);
 if(q('.medal'))q('.medal').textContent=(d.one[0]||'')+(d.two[0]||'');
 q('#opening').onclick=openInvite;
 q('footer button').onclick=()=>parent.postMessage({replay:true},location.origin);
 q('.title a').onclick=e=>{e.preventDefault();q('#story').scrollIntoView({behavior:reduced?'instant':'smooth'})};
 for(const el of page.querySelectorAll('h3'))if(el.textContent.length>21)el.style.fontSize='8cqw';
 for(const [slot,src] of Object.entries(d.photos||{})){
  if(!/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(src))continue;
  const pic=document.createElement('img');pic.src=src;pic.alt='';pic.loading='lazy';
  if(slot==='0'||slot==='5'){
   const target=q(slot==='0'?'.story .photo':'.place .photo');
   target.style.backgroundImage='url('+src+')';target.style.backgroundSize='cover';
  }else if(slot==='4')q('#rsvp').prepend(pic);
  else page.querySelectorAll('.event')[Number(slot)-1].prepend(pic);
 }
 q('form').onsubmit=e=>{
  e.preventDefault();const f=e.target,name=f[0].value.trim();
  if(!name){q('form output').textContent='Enter your name';return}
  if(!live){q('form output').textContent='Sample only. No response was sent.';return}
  q('form output').textContent='Saving…';q('form button').disabled=true;
  parent.postMessage({rsvp:{name,attending:f[1].selectedIndex===0}},location.origin)
 };
 const tick=()=>{let t=Math.floor((when-Date.now())/1000);page.querySelector('#clock').textContent=!Number.isFinite(t)?"Choose a date and time":t<1?'Today and always':Math.floor(t/86400)+'d  ·  '+Math.floor(t/3600)%24+'h  ·  '+Math.floor(t/60)%60+'m  ·  '+t%60+'s'};
 tick();setInterval(tick,1000);
 const obs=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting)e.target.classList.add('seen')}),{threshold:.16});
 page.querySelectorAll('section').forEach(s=>obs.observe(s));
 if(!reduced)animate(i)
}
function openInvite(){
 if(opened)return;opened=true;page.classList.add('started');
 const o=document.getElementById('opening');o.inert=true;
 setTimeout(()=>o.remove(),reduced?0:2600);
 mute.hidden=false;audio.play().catch(()=>mute.textContent='Play music')
}
mute.onclick=()=>audio.paused?audio.play().catch(()=>mute.textContent="Try again"):audio.pause();
audio.onplay=()=>mute.textContent='Pause music';audio.onpause=()=>mute.textContent='Play music';
function animate(i){
 const ctx=page.querySelector('canvas').getContext('2d'),pi=Math.PI;
 let start=performance.now();
 function draw(now){
 let t=(now-start)/1000;ctx.clearRect(0,0,440,880);
 if(opened||i===2){
 for(let j=0;j<32;j++){
 const x=(j*137+27*Math.sin(t+j)+460)%460-10,y=((j*191+t*(i===2?-13:34)+92000)%920)-20;
 ctx.save();ctx.translate(x,y);
 if(i===2){ctx.globalAlpha=.45+.4*Math.sin(j+t*2);ctx.fillStyle='#ffde91';ctx.shadowBlur=9;ctx.shadowColor='#ffd684';ctx.fillRect(-1,-4,2,8);ctx.fillRect(-4,-1,8,2)}
 if(i===0||i===1){ctx.rotate(j+t);ctx.fillStyle=i?'#ffefc7bb':'#b01137ac';ctx.beginPath();ctx.ellipse(0,0,3+Math.cos(t+j)*2,6,0,0,pi*2);ctx.fill()}
 ctx.restore()
 }
 if(i===3||i===0)for(let j=0;j<4;j++){
 const x=(t*29+j*35)%630-120,y=190+14*Math.sin(t+j)+j*5;
 ctx.beginPath();ctx.moveTo(x-12,y-6*Math.sin(t*6+j));ctx.quadraticCurveTo(x-5,y-3,x,y+3);ctx.quadraticCurveTo(x+5,y-4,x+12,y-6*Math.sin(t*6+j));ctx.strokeStyle=i?'#fff':'#673515';ctx.lineWidth=1.7;ctx.stroke()
 }
 if(i===3||i===1)for(let j=0;j<4;j++){
 ctx.beginPath();for(let x=0;x<441;x+=3)ctx.lineTo(x,848+j*7+6*Math.sin(x*.029+t*1.6+j));ctx.strokeStyle='#fffbdfad';ctx.stroke()
 }
 }requestAnimationFrame(draw)
 }draw(start)
}
