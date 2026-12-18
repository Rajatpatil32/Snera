'use strict';
const $=s=>document.querySelector(s),root=$('#root'),home=root.innerHTML,dialog=$('#modal'),demo=window.reviewMode;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const plans={website:'One-time purchase',basic:'Self-service',premium:'Premium',custom:'Made by SNERA'};
const sample={one:'Aarav',two:'Meera',date:'2027-02-14',time:'18:00',city:'Udaipur',venue:'City Palace',family1:'Son of Kavita & Raj Sharma',family2:'Daughter of Nisha & Dev Mehta',story:'We met at a friend’s wedding. Three years and countless cups of chai later, we’re inviting you to ours.',closing:'With love from the Sharma & Mehta families',haldi:'13 February · 10 AM',mehndi:'13 February · 3 PM',sangeet:'13 February · 7 PM',deadline:'By 1 February 2027',photos:{}};
const fields={one:'First partner',two:'Second partner',date:'Wedding date',time:'Time (IST)',city:'City',venue:'Venue & address',family1:'First family',family2:'Second family',story:'How you met',closing:'Closing message',haldi:'Haldi date & time',mehndi:'Mehndi date & time',sangeet:'Sangeet date & time',deadline:'RSVP deadline'};
const checkout=$('#checkout');
const designName=data=>themes[data.theme]?.title||'Royal Udaipur';
function help(data){
 const text='Hi SNERA! I like the '+designName(data)+' wedding website. Could you help me customise it? My idea is ';
 return '<div class=help><p>Want a different animation, song or layout?</p><a class=chat target="_blank" rel="noopener noreferrer" href="https://wa.me/919009651839?text='+encodeURIComponent(text)+'">Talk to us on WhatsApp</a></div>';
}
function customise(id){
 edit({plan:'website',data:structuredClone(themes[id]?.sample||sample)});
}
function review(){
 const row=current;
 if(!row||staff()||!['draft','quoted','pending'].includes(row.status))return;
 checkout.innerHTML='<small>'+esc(designName(row.data))+'</small><h3 id=checkoutTitle>Publish your wedding website</h3><p>'+esc(row.name)+'</p>'+
  '<div class=total><span>One-time payment</span><b>₹'+row.amount.toLocaleString('en-IN')+'</b></div>'+
  '<p>'+(row.plan==='website'?'Includes up to six photos, music and online RSVP. ':'')+'After payment, find your shareable link and guest replies in My websites.</p>'+
  '<div class=actions>'+button('revise','Continue editing','',true)+button('pay','Continue to payment')+'</div><p role=alert></p>'+help(row.data);
 $('#toast').hidden=true;checkout.showModal();
}
let user,current,frame,viewData,guestToken,timeout,offset=0;
function notice(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>t.hidden=true,4200)}
async function api(route,body){
 if(demo)return demo.call(route,body);
 const res=await fetch('api/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Please try again');return data
}
const staff=()=>user?.role==='admin', path=()=>staff()?'weddings/manage':'weddings/mine';
function button(action,label,id='',soft=false){return '<button type=button class="'+(soft?'soft':'')+'" data-do="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>'}
function promptForm(title,content,submit,fn){
 dialog.innerHTML='<form><h3>'+esc(title)+'</h3>'+content+'<p role=alert></p><div class=row>'+button('cancel','Cancel','',true)+'<button>'+esc(submit)+'</button></div></form>';
 dialog.showModal();
 dialog.firstChild.onsubmit=async e=>{e.preventDefault();const f=e.target;e.submitter.disabled=true;
 try{await fn(Object.fromEntries(new FormData(f)));dialog.close()}catch(err){f.querySelector('[role=alert]').textContent=err.message}finally{e.submitter.disabled=false}}
}
function login(admin,after){
 if(user?.role===(admin?'admin':'customer'))return after();
 if(demo){user={role:admin?'admin':'customer'};return after()}
 promptForm(admin?'Staff sign in':'Your SNERA account',admin?'<label>Admin ID<input required name=adminId></label>': '<select aria-label="Account action" name=action><option value=login>Sign in</option><option value=register>Create account</option></select><label>Name for new account<input name=name></label><label>Email<input type=email name=email required></label>', 'Continue',async values=>{user=(await api('auth/'+(admin?'admin-login':values.action),values)).user;await after()});
 dialog.querySelector('p').insertAdjacentHTML('beforebegin','<label>Password<input name=password type=password required></label>')
}
function reset(html){
 root.innerHTML=html;frame=null;guestToken=null;scrollTo(0,0);
 $('[data-do=logout]').hidden=!user
}
function mount(host,data){
 viewData=data;frame=document.createElement('iframe');frame.title=(themes[data.theme]?.title||'Royal Udaipur')+' invitation';frame.allow='autoplay';
 if(demo)frame.src=(demo.url??=URL.createObjectURL(new Blob([demo.html],{type:'text/html'})));else frame.src=themes[data.theme]?'wedding/celebrate.html':'wedding/guest.html';
 host.replaceChildren(frame)
}
function full(data,token,publicView=false){
 const box=document.createElement('div');box.className='full';document.body.append(box);guestToken=token;replyKey=crypto.randomUUID();
 const stage=$('#stage');if(stage)stage.replaceChildren();
 mount(box,data);
 if(!publicView){
  box.insertAdjacentHTML('beforeend','<button class=close data-do=back>Close ×</button>');
  if($('.choices'))box.insertAdjacentHTML('beforeend','<button class=useDesign data-do=use>Customise this design</button>');
 }
}
let replyKey;
addEventListener('message',async e=>{
 if(!e.data||!frame||e.source!==frame.contentWindow||(!demo&&e.origin!==location.origin))return;
 const send=x=>frame.contentWindow.postMessage(x,demo?"*":location.origin);
 if(e.data.ready)send({invite:viewData,live:!!guestToken});
 if(e.data.replay){if(demo)frame.src=(demo.url??=URL.createObjectURL(new Blob([demo.html],{type:'text/html'})));else frame.src=frame.src}
 if(e.data.rsvp){
  if(!guestToken)return send({result:'Sample only. No response was sent.'});
  try{
   try{const key='reply-'+guestToken;replyKey=localStorage.getItem(key)||replyKey;localStorage.setItem(key,replyKey)}catch{}
   await api('weddings/guest/'+guestToken,{...e.data.rsvp,key:replyKey});send({result:'Thank you! Your reply has been saved.'})
  }catch(err){send({result:err.message})}
 }
});
function edit(row){
 current=row;
 const {plan,data}=row;
 const design=themes[data.theme];
 const schedule=design?Array.from({length:3},(_,i)=>['event'+i,'when'+i,'note'+i]).flat():['haldi','mehndi','sangeet'];
 if(design)for(let i=0;i<3;i++){
  fields['event'+i]='Event '+(i+1);fields['when'+i]='Date and time (IST)';fields['note'+i]='Details (optional)';
 }
 const field=k=>'<label>'+fields[k]+(k==='story'?'<textarea maxlength=350 required name=story>'+esc(data.story)+'</textarea>':'<input name="'+k+'" '+(k.startsWith("note")?"":"required")+' type="'+(['date','time'].includes(k)?k:'text')+'" maxlength="'+({one:18,two:18,venue:85,city:35,closing:80,family1:70,family2:70}[k]||(k.startsWith("event")?40:k.startsWith("note")?110:45))+'" value="'+esc(data[k])+'">')+'</label>';
 const uploads=(design?['Our story','Event 1','Event 2','Event 3','Closing portrait','Venue']:['Our story','Haldi','Mehndi','Sangeet','Wedding','Venue']).slice(0,plan==='basic'?1:6).map((v,i)=>'<label>'+v+(data.photos[i]?' · saved':'')+'<input type=file accept="image/png,image/jpeg,image/webp" data-slot="'+i+'"></label>').join('');
 reset('<small>'+esc(design?.title||'Royal Udaipur')+'</small><h2>Tell your story</h2><div class=edit><form id=designer><div class=formgrid>'+Object.keys(fields).slice(0,8).map(field).join('')+'</div>'+field('story')+field('closing')+'<details><summary>Celebrations & RSVP</summary>'+[...schedule,'deadline'].map(field).join('')+'</details><details><summary>Photos & music</summary>'+uploads+(plan==='basic'?'<p>Includes SNERA instrumental music.</p>':'<label>MP3 you have permission to use · 3 MB max<input type=file accept="audio/mpeg" data-slot=audio></label>')+button('clear','Restore original artwork and music','',true)+'</details>'+(plan==='custom'?'<label>Design brief<textarea required name=brief maxlength=600 '+(row.id?'readonly':'')+'>'+esc(row.brief)+'</textarea></label><a target=_blank rel=noopener href="https://wa.me/919009651839?text='+encodeURIComponent(design?.title||'Royal Udaipur')+'%20design%20request">Discuss on WhatsApp ↗</a>':'')+'<p>Anyone with your link can see your wedding details once you publish.</p><div class=row>'+button('show','Preview changes','',true)+'<button>'+(row.id&&!['draft','quoted','pending'].includes(row.status)?'Save changes':'Save & review')+'</button></div>'+help(data)+'</form><div class=side><div id=stage></div>'+button('refresh','Update sample','',true)+'</div></div>');
 mount($('#stage'),data);
 const form=$('#designer');
 form.addEventListener('invalid',e=>{const group=e.target.closest('details');if(group)group.open=true},true);
 let uploading=0;
 form.oninput=()=>Object.assign(data,Object.fromEntries([...new FormData(form)].filter(([k])=>Object.hasOwn(fields,k))));
 form.onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  const slot=e.target.dataset.slot;uploading++;form.querySelector('button:not([type])').disabled=true;
  try{
   if(slot==='audio'){
    if(file.size>3000000||file.type!=='audio/mpeg')throw Error('Choose an MP3 under 3 MB');
    data.audio=await new Promise((yes,no)=>{const f=new FileReader();f.onload=()=>yes(f.result);f.onerror=no;f.readAsDataURL(file)})
   }else{
    if(file.size>10000000||!/^image\/(jpeg|webp|png)$/.test(file.type))throw Error('Choose a JPG, PNG or WebP under 10 MB');
    const img=await createImageBitmap(file),c=document.createElement('canvas');c.width=c.height=720;const n=Math.min(img.width,img.height);
    c.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,720,720);img.close();data.photos[slot]=c.toDataURL('image/jpeg',.8)
   }
   mount($('#stage'),data);notice('Preview updated')
  }catch(err){e.target.value='';notice(err.message)}finally{if(!--uploading)form.querySelector('button:not([type])').disabled=false}
 };
 form.onsubmit=e=>{e.preventDefault();const brief=form.elements.brief?.value;const save=async()=>{
  const result=await api(row.id?path()+'/'+row.id:'weddings',{data,plan,brief,revision:row.revision});
  await detail(result.id);review()
 };e.submitter.disabled=true;Promise.resolve(row.id?save():login(false,save)).catch(err=>notice(err.message)).finally(()=>e.submitter.disabled=false)}
}
function card(r){return '<article><small>'+esc(r.templateName||'Royal Udaipur website')+' · '+plans[r.plan]+' · '+esc(r.status)+'</small><h3>'+esc(r.name)+'</h3><p>₹'+r.amount+(r.status==='requested'?' onwards':'')+'</p>'+button('detail','Manage',r.id)+'</article>'}
async function orders(){
 const rows=await api(path()+'?page='+offset);
 reset('<small>'+(staff()?'SNERA STAFF':'YOUR ACCOUNT')+'</small><h2>'+(staff()?'Wedding orders':'My websites')+'</h2><div class=grid>'+rows.map(card).join('')+'</div>'+(rows.length?'':'<p>No websites on this page.</p>')+(offset?button('prev','Previous'):'')+(rows.length===30?button('next','Next'):'')+button('home','Browse plans','',true));
}
async function detail(id){
 const r=current=await api(path()+'/'+id),paid=r.status==='paid',url=new URL('weddings.html?invite='+r.token,location.href).href;
 reset('<small>'+esc(r.templateName||'Royal Udaipur website')+' · '+plans[r.plan]+' · '+esc(r.status)+'</small><h2>'+esc(r.name)+'</h2><article><h3>₹'+r.amount+(r.status==='requested'?' onwards':'')+'</h3><p>'+esc(r.brief)+'</p><div class=row>'+button('show','Open invitation')+button('edit','Edit','',true)+
 (staff()&&r.status==='requested'?button('quote','Approve design & quote'):!staff()&&['draft','quoted','pending'].includes(r.status)?button('review','Review & pay'):'')+'</div>'+
 (paid?'<p>Delivery email · '+esc(r.mail||'pending')+'</p>'+(demo?'<p>Sample email to the purchaser<br>Your SNERA wedding website is ready. Sign in to manage your invitation and guest replies.</p>':'')+(r.mail==='failed'?button('resend','Retry email'):'')+
 (r.visible?(demo?'<p>Guest preview is local to this file.</p>':'<input aria-label="Guest link" readonly value="'+esc(url)+'"><a target=_blank rel=noopener href="https://wa.me/?text='+encodeURIComponent('Please join our wedding! '+url)+'">Share on WhatsApp ↗</a> '+button('copy','Copy link')):'<p>Guest access paused.</p>')+button('toggle',r.visible?'Pause guest access':'Restore guest access','',true)+
 '<h3>Guest replies · '+r.replies.length+'</h3><p>'+r.replies.filter(x=>x.attending).length+' attending</p>'+r.replies.map(x=>'<div>'+esc(x.name)+' · '+(x.attending?'Attending':'Declined')+'</div>').join(''):'')+'</article>'+button('list','All websites','',true))
}
async function pay(){
 const id=current.id;
 if(demo)checkout.close();
 if(demo)return promptForm('Test payment','<p>₹'+current.amount+' · No money will be charged.</p>','Confirm simulation',async()=>{await api('weddings/pay/'+id,{});await detail(id)});
 if(!window.Razorpay)await new Promise((ok,fail)=>{const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=ok;s.onerror=()=>fail(Error('Checkout could not load'));document.head.append(s)});
 const order=await api('weddings/pay/'+id,{});
 if(order.amount!==Math.round(current.amount*100)||order.currency!=='INR')throw Error('The total changed. Reopen My websites to review it.');
 const widget=new Razorpay({...order,name:'SNERA',description:designName(current.data)+' wedding website',handler:async result=>{
 try{await api('orders/'+id+'/verify',result);await detail(id)}catch{notice('Checking payment. Refresh My websites before retrying.')}
 }});
 checkout.close();widget.open()
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]');if(!el)return;
 e.preventDefault();el.disabled=true;
 const {do:action,id}=el.dataset;
 const update=async body=>{await api(path()+'/'+current.id,{revision:current.revision,...body});await detail(current.id)};
 try{

 await ({
 home:()=>reset(home),demo:()=>full(themes[id]?.sample||sample),
 use:()=>{$(".full").remove();customise(viewData.theme)},choose:()=>customise(id),review,revise:()=>{checkout.close();edit(current)},edit:()=>edit(current),cancel:()=>dialog.close(),
 orders:()=>{offset=0;return login(false,orders)},admin:()=>{offset=0;return login(true,orders)},list:orders,
 next:()=>{offset++;return orders()},prev:()=>{offset--;return orders()},
 logout:async()=>{await api('auth/logout',{});user=current=null;reset(home)},
 detail:()=>detail(id),pay,refresh:()=>mount($('#stage'),current.data),
 clear:()=>{current.data.photos={};delete current.data.audio;document.querySelectorAll('input[type=file]').forEach(x=>x.value='');mount($('#stage'),current.data)},
 show:()=>full(current.data,current.status==='paid'&&current.visible&&!$('#designer')?current.token:null),
 back:async()=>{document.body.tabIndex=-1;document.body.focus({preventScroll:true});$('.full').remove();frame=null;if($('#stage'))mount($('#stage'),current.data);else if(guestToken)await detail(current.id)},
 quote:()=>promptForm('Final quote','<label>Price in rupees<input type=number required min=1999 max=100000 name=price value=1999></label>','Approve quote',v=>update({action:'quote',amount:Number(v.price)})),
 toggle:()=>update({action:'visibility',visible:!current.visible}),resend:()=>update({action:'resend'}),
 copy:async()=>{await navigator.clipboard.writeText($('input[readonly]').value);notice('Link copied')}
 })[action]()
  }catch(err){
  if(checkout.open)checkout.querySelector('[role=alert]').textContent=err.message;
  else notice(err.message)
 }finally{el.disabled=false}
});
(async()=>{
 const token=new URLSearchParams(location.search).get('invite');
 if(token){
 document.querySelector('header').hidden=true;reset('<p>Opening your invitation…</p>');
 try{full(await api('weddings/guest/'+encodeURIComponent(token)),token,true)}catch{reset('<p>This invitation is unavailable.</p>')}return
 }
 user=(await api('auth/me')).user;$('[data-do=logout]').hidden=!user;
 if(location.hash==='#orders')await login(false,orders)
})().catch(e=>notice(e.message));
