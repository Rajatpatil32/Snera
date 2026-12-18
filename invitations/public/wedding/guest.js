'use strict';
let started=false;
window.addEventListener('message',e=>{
 if(e.source!==parent||!e.data)return;
 if(e.data.result){document.getElementById('response').textContent=e.data.result;return}
 if(started||!e.data.invite)return;
 started=true;start(e.data.invite)
});
parent.postMessage({ready:true},'*');
function start(data){

const hero=document.querySelector('.hero'),motion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
const track=document.querySelector('audio');
function syncMusic(){music.textContent=track.paused?'▶':'♫';music.ariaLabel=track.paused?'Play music':'Pause music'}
function play(){if(!track.src)return;track.play().catch(syncMusic)}
track.onplay=track.onpause=syncMusic;
music.onclick=()=>track.paused?play():track.pause();
const pics=document.querySelectorAll('article .pic');let ix=0;
function change(step){ix=(ix+step+6)%6;const photo=pics[6];photo.style.cssText=pics[ix].style.cssText;photo.classList.toggle('photo',pics[ix].classList.contains('photo'));count.textContent=(ix+1)+' / 6';if(motion)photo.animate([{opacity:.2,transform:'rotate(6deg)'},{opacity:1,transform:'none'}],560)}
setInterval(()=>{if(motion&&gallery.getBoundingClientRect().top<innerHeight/2&&gallery.getBoundingClientRect().bottom>innerHeight/2)change(1)},3000);
onscroll=()=>progress.style.scale=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)+' 1';
history.scrollRestoration='manual';
const observer=new IntersectionObserver(items=>items.forEach(item=>{if(item.isIntersecting){item.target.classList.add('seen');observer.unobserve(item.target)}}),{threshold:.12});
document.querySelectorAll('article').forEach(el=>{observer.observe(el);for(let k=0;k<16;k++){const star=document.createElement('em');star.style.cssText='--l:'+Math.random()*100+'%;--d:-'+Math.random()*5+'s';el.append(star)}});
mail.onclick=enter.onclick=async()=>{
mail.disabled=enter.disabled=true;
try{play()}catch{music.hidden=true}
if(motion){cover.classList.add('open');await new Promise(done=>setTimeout(done,3210))}
cover.hidden=true;inside.hidden=false;window.scrollTo({top:0,behavior:'instant'});
hero.querySelector('h2').focus({preventScroll:true});
document.querySelector('main').append(music);
for(let j=0;j<12;j++){let p=document.createElement('i');p.style.left=(j%2?79:1)+Math.random()*13+'%';p.style.animationDelay=-j*.74+'s';hero.append(p)}};
function tick(){let t=Math.max(0,Math.floor((Date.parse(data.date+'T'+data.time+':00+05:30')-Date.now())/1000));clock.textContent=t?Math.floor(t/86400)+' days · '+Math.floor(t/3600)%24+' hrs · '+Math.floor(t/60)%60+' min · '+t%60+' sec':'The day has arrived'}
tick();setInterval(tick,1000);
const q=s=>document.querySelector(s);
const names=data.one+' & '+data.two;
const day=new Date(data.date+'T12:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
document.title=names;
q('h1').textContent=names;
q('.letter').childNodes[1].textContent=names;
q('.stamp').textContent=data.one[0]+data.two[0];
q('.letter small:last-child').textContent=q('#cover>small:last-child').textContent=day;
q('h2').replaceChildren(data.one+' &',document.createElement('br'),data.two);
q('.hero small:nth-child(3)').textContent=day+' · '+data.city;
q('#story p').textContent=data.story;
document.querySelectorAll('.names').forEach((node,i)=>{
 node.firstChild.textContent=i?data.two:data.one;
 node.lastChild.textContent=i?data.family2:data.family1;
});
q('#family p:last-of-type').textContent='Join us for our wedding in '+data.city+'.';
const articles=document.querySelectorAll('article');
[data.haldi,data.mehndi,data.sangeet,day+' · '+data.time].forEach((value,i)=>{
 const a=articles[i+2];a.querySelector('small:last-of-type').textContent=value;
});
articles[3].querySelector('p').textContent='Join us for henna, chai and a search for '+data.one+'’s initials.';
const place=articles[6];
place.querySelector('small').textContent=data.venue;
place.querySelector('p').textContent=data.city+' · '+day;
place.querySelector('a').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(data.venue+', '+data.city);
q('#end small').textContent=data.deadline;
q('#end p:last-of-type').textContent=data.closing;
q('#end b:last-of-type').textContent=names;
for(const [slot,src] of Object.entries(data.photos||{})){
 if(/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(src)){
  pics[slot].classList.add('photo');pics[slot].style.setProperty('--photo','url('+src+')');
 }
}
change(0);
if(data.audio)track.src=data.audio;
else track.src='chimes.wav';
q('#answer').onclick=()=>reply.showModal();
q('#dismiss').onclick=()=>reply.close();
q('#prev').onclick=()=>change(-1);
q('#nextPic').onclick=()=>change(1);
q('#again').onclick=()=>parent.postMessage({replay:true},'*');
q('form').onsubmit=e=>{
 e.preventDefault();
 const name=e.target[0].value.trim();
 if(!name)return;
 q('#response').textContent='Saving…';
 parent.postMessage({rsvp:{name,attending:e.target[1].selectedIndex===0}},'*')
};
q('main').hidden=false;
function fit(){
 for(const el of document.querySelectorAll('h1,h2,.letter,.hero small')){
  if(!el.clientWidth)continue;
  el.style.fontSize='';
  let size=parseFloat(getComputedStyle(el).fontSize);
  while(el.scrollWidth>el.clientWidth&&size>11)el.style.fontSize=(--size)+'px';
 }
}
document.fonts.ready.then(fit);window.addEventListener('resize',fit);
new ResizeObserver(fit).observe(hero);
}
