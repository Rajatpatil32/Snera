'use strict';
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)], app=$('#app');
const occasions=[
 ['Wedding','royal','♥'],['Engagement','garden','💍'],['Birthday','birthday','🎂'],['Baby Shower','baby','☾'],['Save the Date','garden','✧'],['Festivals & Pooja','festival','✿'],['More occasions','emerald','✳']
];
let extra=["Reception", "Mehndi", "Haldi", "Roka", "Anniversary", "Naming Ceremony", "House Warming", "Mundan", "Thread Ceremony", "Inauguration", "Retirement", "Annaprashan", "Cradle Ceremony", "Rajasthani Wedding", "Bengali Wedding", "Punjabi Wedding", "Tamil Wedding", "South Indian Wedding", "Christian Wedding", "Muslim Wedding", "Hindi Wedding", "Gujarati Wedding", "Marathi Wedding", "Buddhist Wedding", "Hindu Wedding", "Mayra Ceremony", "Chandla Vidhi", "Kanku Pagla", "Jal Vidhi", "Sakharpuda", "Gol Dhana", "Baat Pakki", "Seemantham", "Simant Sanskar", "Godh Bharai", "Ear Piercing Ceremony", "Half Saree Function", "Announcement", "Dhoti Ceremony", "Dhund Utsav", "Chhathi Ceremony", "Upnayan Sanskar", "Janmashtami", "Rath Yatra", "Teej", "Onam", "Ganesh Chaturthi", "Mata Ki Chowki", "Akhand Path", "Pooja", "Diwali"];
const artwork={
 royal:{bg:'#672936',txt:'#fff3d5',filter:'none'},
 garden:{bg:'#efd2c1',txt:'#623d40',filter:'none'},
 emerald:{bg:'#173b34',txt:'#fff3d5',filter:'none'},
 baby:{bg:'#d7e7ef',txt:'#33506a',filter:'none'},
 birthday:{bg:'#e4c4ef',txt:'#6b345e',filter:'none'},
 festival:{bg:'#f3c66a',txt:'#6a3517',filter:'none'}
};
let templates=[{"id":"royal-vows","name":"Royal Vows","category":"Wedding","art":"royal","style":"Classic ornate","language":"English","names":"Aarav & Meera","variant":0,"bg":"#672936","txt":"#fff3d5","duration":12,"active":true},{"id":"blush-bloom","name":"Blush & Bloom","category":"Wedding","art":"garden","style":"Romantic","language":"English","names":"Arjun & Siya","variant":1,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"emerald-elegance","name":"Emerald Elegance","category":"Wedding","art":"emerald","style":"Luxury","language":"Hindi","names":"Rohan & Ananya","variant":2,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"heritage-wedding","name":"Grand Heritage Wedding","category":"Wedding","art":"royal","style":"Traditional","language":"Gujarati","names":"Raj & Riya","variant":3,"bg":"#672936","txt":"#fff3d5","duration":12,"active":true},{"id":"garden-wedding","name":"Garden of Love","category":"Wedding","art":"garden","style":"Floral","language":"Marathi","names":"Aditya & Isha","variant":4,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"nikah","name":"Noor-e-Nikah","category":"Wedding","art":"emerald","style":"Traditional","language":"Urdu","names":"Ayaan & Zara","variant":5,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"ring-affair","name":"A Ring Affair","category":"Engagement","art":"garden","style":"Floral","language":"English","names":"Vihaan & Kavya","variant":6,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"golden-promise","name":"Golden Promise","category":"Engagement","art":"royal","style":"Classic","language":"Hindi","names":"Kabir & Naina","variant":7,"bg":"#672936","txt":"#fff3d5","duration":12,"active":true},{"id":"enchanted-rings","name":"Enchanted Rings","category":"Engagement","art":"emerald","style":"Luxury","language":"English","names":"Ishaan & Dia","variant":8,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"birthday-dream","name":"Birthday Dream","category":"Birthday","art":"birthday","style":"Playful","language":"English","names":"Mira turns 5","variant":9,"bg":"#e4c4ef","txt":"#6b345e","duration":12,"active":true},{"id":"little-party","name":"A Little Party","category":"Birthday","art":"birthday","style":"Pastel","language":"Hindi","names":"Aarush","variant":10,"bg":"#e4c4ef","txt":"#6b345e","duration":12,"active":true},{"id":"birthday-royal","name":"Royal Birthday","category":"Birthday","art":"royal","style":"Elegant","language":"English","names":"Happy Birthday","variant":11,"bg":"#672936","txt":"#fff3d5","duration":12,"active":true},{"id":"little-miracle","name":"Little Miracle","category":"Baby Shower","art":"baby","style":"Pastel","language":"English","names":"Baby on the way","variant":12,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"moon-and-stars","name":"Moon & Stars","category":"Baby Shower","art":"baby","style":"Whimsical","language":"English","names":"Hello, little one","variant":13,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"godh-bharai","name":"Golden Blessings","category":"Baby Shower","art":"festival","style":"Traditional","language":"Hindi","names":"Godh Bharai","variant":14,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"date-in-bloom","name":"Date in Bloom","category":"Save the Date","art":"garden","style":"Romantic","language":"English","names":"Dev & Tara","variant":15,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"mark-the-date","name":"Mark the Date","category":"Save the Date","art":"emerald","style":"Classic","language":"English","names":"Karan & Alia","variant":16,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"divine-light","name":"Divine Light","category":"Festivals & Pooja","art":"festival","style":"Traditional","language":"Hindi","names":"Ganesh Pooja","variant":17,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"festive-glow","name":"Festive Glow","category":"Festivals & Pooja","art":"festival","style":"Festive","language":"English","names":"Diwali Celebration","variant":18,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"reception","name":"Evening of Elegance","category":"Reception","art":"emerald","style":"Luxury","language":"English","names":"Aarav & Meera","variant":19,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"mehndi","name":"Mehndi Ki Raat","category":"Mehndi","art":"festival","style":"Festive","language":"Hindi","names":"Mehndi Celebration","variant":20,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"haldi","name":"Sunshine Haldi","category":"Haldi","art":"festival","style":"Festive","language":"Hindi","names":"Haldi Celebration","variant":21,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"roka","name":"A Beautiful Beginning","category":"Roka","art":"garden","style":"Floral","language":"English","names":"Roka Ceremony","variant":22,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"anniversary","name":"Forever Together","category":"Anniversary","art":"garden","style":"Romantic","language":"English","names":"25 Years Together","variant":23,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"naming","name":"Named with Love","category":"Naming Ceremony","art":"baby","style":"Pastel","language":"English","names":"Naming Ceremony","variant":24,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"house","name":"A New Home","category":"House Warming","art":"emerald","style":"Elegant","language":"English","names":"Griha Pravesh","variant":25,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"mundan","name":"Little Blessings","category":"Mundan","art":"festival","style":"Traditional","language":"Hindi","names":"Mundan Ceremony","variant":26,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"thread","name":"Sacred Thread","category":"Thread Ceremony","art":"festival","style":"Traditional","language":"Hindi","names":"Upanayan Ceremony","variant":27,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"inauguration","name":"New Beginnings","category":"Inauguration","art":"emerald","style":"Elegant","language":"English","names":"Grand Opening","variant":28,"bg":"#173b34","txt":"#fff3d5","duration":12,"active":true},{"id":"retirement","name":"A New Chapter","category":"Retirement","art":"garden","style":"Elegant","language":"English","names":"Retirement Celebration","variant":29,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"annaprashan","name":"First Taste of Joy","category":"Annaprashan","art":"baby","style":"Pastel","language":"English","names":"Annaprashan","variant":30,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"cradle","name":"Welcome Little One","category":"Cradle Ceremony","art":"baby","style":"Whimsical","language":"English","names":"Cradle Ceremony","variant":31,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"rajput-saga","name":"Palace of Promises","category":"Rajasthani Wedding","art":"rajasthani","style":"Royal","language":"Hindi","names":"Vikram & Radhika","variant":32,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"bengali-shubho","name":"Shubho Bibaho","category":"Bengali Wedding","art":"bengali","style":"Traditional","language":"Bengali","names":"Anik & Riya","variant":33,"bg":"#f6e9d7","txt":"#8d242a","duration":12,"active":true},{"id":"punjabi-phulkari","name":"Phulkari Forever","category":"Punjabi Wedding","art":"punjabi","style":"Festive","language":"Punjabi","names":"Gurpreet & Simran","variant":34,"bg":"#28456b","txt":"#fff2cd","duration":12,"active":true},{"id":"tamil-temple","name":"Temple of Love","category":"Tamil Wedding","art":"south","style":"Traditional","language":"Tamil","names":"Arun & Priya","variant":35,"bg":"#d7e3c7","txt":"#3f5735","duration":12,"active":true},{"id":"south-indian","name":"Jasmine & Vows","category":"South Indian Wedding","art":"south","style":"Traditional","language":"Telugu","names":"Kiran & Lakshmi","variant":36,"bg":"#d7e3c7","txt":"#3f5735","duration":12,"active":true},{"id":"christian-garden","name":"Graceful Vows","category":"Christian Wedding","art":"christian","style":"Floral","language":"English","names":"Daniel & Sarah","variant":37,"bg":"#efe9dd","txt":"#354639","duration":12,"active":true},{"id":"nikah-noor","name":"Noor of Nikah","category":"Muslim Wedding","art":"nikah","style":"Luxury","language":"Urdu","names":"Ayaan & Zara","variant":38,"bg":"#16243b","txt":"#ffe2b7","duration":12,"active":true},{"id":"hindi-royal","name":"Shubh Vivah","category":"Hindi Wedding","art":"royal","style":"Classic","language":"Hindi","names":"Aarav & Ananya","variant":39,"bg":"#672936","txt":"#fff3d5","duration":12,"active":true},{"id":"gujarati-ganesh","name":"Lagna Utsav","category":"Gujarati Wedding","art":"festival","style":"Traditional","language":"Gujarati","names":"Dhruv & Nishi","variant":40,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"marathi-mangal","name":"Mangal Vivah","category":"Marathi Wedding","art":"rajasthani","style":"Traditional","language":"Marathi","names":"Siddharth & Gauri","variant":41,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"buddhist-mandala","name":"Lotus Vows","category":"Buddhist Wedding","art":"garden","style":"Elegant","language":"English","names":"Rohan & Anjali","variant":42,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"hindu-mandap","name":"Sacred Mandap","category":"Hindu Wedding","art":"festival","style":"Traditional","language":"Hindi","names":"Kunal & Ritu","variant":43,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"mayra","name":"Mayra Celebration","category":"Mayra Ceremony","art":"rajasthani","style":"Festive","language":"Hindi","names":"Mayra Ceremony","variant":44,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"chandla","name":"Chandla Vidhi","category":"Chandla Vidhi","art":"festival","style":"Traditional","language":"Gujarati","names":"Chandla Vidhi","variant":45,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"kanku","name":"Kanku Pagla","category":"Kanku Pagla","art":"rajasthani","style":"Traditional","language":"Gujarati","names":"Kanku Pagla","variant":46,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"jal","name":"Jal Vidhi","category":"Jal Vidhi","art":"festival","style":"Traditional","language":"Gujarati","names":"Jal Vidhi","variant":47,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"sakharpuda","name":"Sweet Beginnings","category":"Sakharpuda","art":"rajasthani","style":"Traditional","language":"Marathi","names":"Sakharpuda","variant":48,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"gol-dhana","name":"Gol Dhana","category":"Gol Dhana","art":"festival","style":"Festive","language":"Gujarati","names":"Gol Dhana","variant":49,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"baat-pakki","name":"A Promise Sealed","category":"Baat Pakki","art":"nikah","style":"Classic","language":"Urdu","names":"Baat Pakki","variant":50,"bg":"#16243b","txt":"#ffe2b7","duration":12,"active":true},{"id":"seemantham","name":"Jasmine Blessings","category":"Seemantham","art":"south","style":"Traditional","language":"Tamil","names":"Seemantham","variant":51,"bg":"#d7e3c7","txt":"#3f5735","duration":12,"active":true},{"id":"simant","name":"Simant Sanskar","category":"Simant Sanskar","art":"baby","style":"Pastel","language":"Gujarati","names":"Simant Sanskar","variant":52,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"godh","name":"Godh Bharai","category":"Godh Bharai","art":"festival","style":"Traditional","language":"Hindi","names":"Godh Bharai","variant":53,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"ear-piercing","name":"Tiny Jewels","category":"Ear Piercing Ceremony","art":"baby","style":"Pastel","language":"English","names":"Ear Piercing","variant":54,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"half-saree","name":"Blossoming Grace","category":"Half Saree Function","art":"south","style":"Traditional","language":"Telugu","names":"Half Saree Ceremony","variant":55,"bg":"#d7e3c7","txt":"#3f5735","duration":12,"active":true},{"id":"announcement","name":"Wonderful News","category":"Announcement","art":"garden","style":"Romantic","language":"English","names":"We have news!","variant":56,"bg":"#efd2c1","txt":"#623d40","duration":12,"active":true},{"id":"dhoti","name":"Sacred Cloth Ceremony","category":"Dhoti Ceremony","art":"south","style":"Traditional","language":"Telugu","names":"Dhoti Ceremony","variant":57,"bg":"#d7e3c7","txt":"#3f5735","duration":12,"active":true},{"id":"dhund","name":"Dhund Celebration","category":"Dhund Utsav","art":"rajasthani","style":"Festive","language":"Hindi","names":"Dhund Utsav","variant":58,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"chhathi","name":"Baby Blessings","category":"Chhathi Ceremony","art":"baby","style":"Pastel","language":"Hindi","names":"Chhathi Ceremony","variant":59,"bg":"#d7e7ef","txt":"#33506a","duration":12,"active":true},{"id":"upnayan","name":"Sacred Beginnings","category":"Upnayan Sanskar","art":"festival","style":"Traditional","language":"Hindi","names":"Upnayan Sanskar","variant":60,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"janmashtami","name":"Krishna Celebration","category":"Janmashtami","art":"festival","style":"Festive","language":"Hindi","names":"Janmashtami","variant":61,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"rath-yatra","name":"Journey of Devotion","category":"Rath Yatra","art":"festival","style":"Traditional","language":"Hindi","names":"Rath Yatra","variant":62,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"teej","name":"Swing of Spring","category":"Teej","art":"rajasthani","style":"Festive","language":"Hindi","names":"Teej Celebration","variant":63,"bg":"#c56d56","txt":"#532b22","duration":12,"active":true},{"id":"onam","name":"Pookalam Festival","category":"Onam","art":"south","style":"Festive","language":"English","names":"Happy Onam","variant":64,"bg":"#d7e3c7","txt":"#3f5735","duration":12,"active":true},{"id":"ganesh","name":"Ganesh Utsav","category":"Ganesh Chaturthi","art":"festival","style":"Traditional","language":"Marathi","names":"Ganesh Chaturthi","variant":65,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"mata","name":"Divine Blessings","category":"Mata Ki Chowki","art":"festival","style":"Traditional","language":"Hindi","names":"Mata Ki Chowki","variant":66,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"akhand","name":"Sacred Reading","category":"Akhand Path","art":"punjabi","style":"Traditional","language":"Punjabi","names":"Akhand Path","variant":67,"bg":"#28456b","txt":"#fff2cd","duration":12,"active":true},{"id":"pooja","name":"Prayers & Light","category":"Pooja","art":"festival","style":"Traditional","language":"Hindi","names":"Pooja Ceremony","variant":68,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"diwali","name":"Festival of Lights","category":"Diwali","art":"festival","style":"Festive","language":"Hindi","names":"Happy Diwali","variant":69,"bg":"#f3c66a","txt":"#6a3517","duration":12,"active":true},{"id":"anniversary-gold","name":"Golden Years","category":"Anniversary","art":"christian","style":"Elegant","language":"English","names":"Golden Anniversary","variant":70,"bg":"#efe9dd","txt":"#354639","duration":12,"active":true},{"id":"roka-punjabi","name":"A New Bond","category":"Roka","art":"punjabi","style":"Festive","language":"Punjabi","names":"Roka Ceremony","variant":71,"bg":"#28456b","txt":"#fff2cd","duration":12,"active":true},{"id":"reception-luxe","name":"Reception under Stars","category":"Reception","art":"nikah","style":"Luxury","language":"English","names":"Reception Night","variant":72,"bg":"#16243b","txt":"#ffe2b7","duration":12,"active":true}];
const langs=['English','Hindi','Gujarati','Marathi','Punjabi','Bengali','Tamil','Telugu','Kannada','Urdu'];
const translations={English:{invite:'YOU ARE CORDIALLY INVITED',date:'SAVE THE DATE',venue:'VENUE',rsvp:'WITH LOVE'},Hindi:{invite:'सादर आमंत्रित हैं',date:'शुभ तिथि',venue:'स्थान',rsvp:'सप्रेम'},Gujarati:{invite:'સાદર આમંત્રણ',date:'શુભ તારીખ',venue:'સ્થળ',rsvp:'સપ્રેમ'},Marathi:{invite:'सस्नेह निमंत्रण',date:'शुभ दिनांक',venue:'स्थळ',rsvp:'सप्रेम'},Punjabi:{invite:'ਤੁਹਾਨੂੰ ਸੱਦਾ ਹੈ',date:'ਮਿਤੀ',venue:'ਸਥਾਨ',rsvp:'ਪਿਆਰ ਨਾਲ'},Bengali:{invite:'সাদর আমন্ত্রণ',date:'শুভ তারিখ',venue:'স্থান',rsvp:'সস্নেহে'},Tamil:{invite:'அன்புடன் அழைக்கிறோம்',date:'தேதி',venue:'இடம்',rsvp:'அன்புடன்'},Telugu:{invite:'సాదర ఆహ్వానం',date:'తేదీ',venue:'వేదిక',rsvp:'ప్రేమతో'},Kannada:{invite:'ಆತ್ಮೀಯ ಆಹ್ವಾನ',date:'ದಿನಾಂಕ',venue:'ಸ್ಥಳ',rsvp:'ಪ್ರೀತಿಯಿಂದ'},Urdu:{invite:'آپ کو مدعو کیا جاتا ہے',date:'تاریخ',venue:'مقام',rsvp:'محبت سے'}};
function tr(lang){return translations[lang]||translations.English}
const esc=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const formatDate=(d)=>{if(!d)return 'Date to be announced'; const n=new Date(d+'T12:00:00');return isNaN(n)?d:n.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}
const imagePath=(art)=>'assets/'+art+'.webp'+(art.startsWith('story')?'?v=2':'');
const findTemplate=id=>templates.find(t=>t.id===id)||templates[0]||{id:'royal-vows',name:'Royal Vows',category:'Wedding',art:'royal',style:'Classic',language:'English',names:'Your celebration',bg:'#672936',txt:'#fff3d5'};
function readProjects(){return window.InviteCommerce?.projects||[]}
function writeProjects(){return false}
function updateCount(){$('#projectCount').textContent=readProjects().length}
let timer=0;function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),3500)}
function modal(html,{dismiss=true}={}){const root=$('#modalRoot');root.innerHTML='<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true">'+html+'</section></div>';if(dismiss)root.querySelector('.modal-backdrop').addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))closeModal()});$$('[data-close]',root).forEach(x=>x.onclick=closeModal);return root}
function closeModal(){$('#modalRoot').innerHTML=''}
function headModal(title){return '<div class="modal-head"><h2>'+esc(title)+'</h2><button class="icon-button" data-close aria-label="Close">×</button></div>'}
function cardDesign(t, project=null, classes=''){
 const n=subjects[t.id];
 const {grid,index}=figure(t);
 const pos=grid===1?'center/contain':(index%grid)*100/(grid-1)+'% '+Math.floor(index/grid)*100/(grid-1)+'%/'+grid*100+'% '+grid*100+'%';
 const portrait=project&&illustrated(t)?'<span style="position:absolute;bottom:1%;left:22%;width:56%;aspect-ratio:1;background:url('+imagePath(sheet(t))+') '+pos+' no-repeat"></span>':'';
 const names=project?.names||t.names;const lang=project?.language||t.language;
 return `<div class="design ${classes}" style="--bgc:${t.bg};--txt:${esc(project?.color||t.txt)}"><img src="${imagePath(backdrop(t))}" alt="" loading="lazy"><div class="design-words" ${portrait?'style="transform:translateY(-17%)"':''}><span class="ornament">✦</span><span class="tiny">${esc(tr(lang).invite)}</span><span class="names">${esc(names)}</span><span class="date">${esc(project?formatDate(project.date):'26 • 01 • 2027')}</span></div>${project?portrait:'<canvas aria-hidden="true" data-motion="'+esc(t.id)+'" width="1" height="1" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none"></canvas>'}</div>`
}
function card(t){return `<article class="template"><button class="art" data-preview="${t.id}" aria-label="Preview ${esc(t.name)}">${cardDesign(t)}<span class="tag">${esc(t.style)}</span><span class="playbtn" aria-hidden="true">▶</span></button><div class="template-meta"><h3>${esc(t.name)}</h3><div class="metadata"><span>${esc(t.category)} · ${esc(t.language)}</span><span>${duration(t)} sec</span></div><a class="btn outline" href="#${illustrated(t)?productPath(t):'editor/'+t.id}">${illustrated(t)?'View invitation':'Customize template'}</a></div></article>`}
function categoryList(){return occasions.map(([cat,art,s])=>`<a class="category" href="#${cat==='More occasions'?'templates':'category/'+encodeURIComponent(cat)}"><span class="cat-img"><img src="${imagePath(art)}" alt=""></span><span>${esc(cat)}</span><small>${cat==='More occasions'?'Explore all':templates.filter(t=>t.category===cat).length+' designs'}</small></a>`).join('')}
function section(category,count=4){const data=templates.filter(t=>t.category===category).slice(0,count);return `<section class="section"><div class="section-head"><div><h2>${esc(category)} invitations</h2><p>${category==='Wedding'?'Celebrate your forever with a design that feels like you.':category==='Birthday'?'A little extra magic for their special day.':category==='Engagement'?'Share the beginning of a beautiful chapter.':'Make every milestone unforgettable.'}</p></div><a class="text-link" href="#category/${encodeURIComponent(category)}">View all</a></div><div class="grid">${data.map(card).join('')}</div></section>`}
function home(){return `<div class="wrap"><section class="hero"><div class="hero-copy"><div class="eyebrow">Your celebration, your story</div><h1>Invite with<br> <em>a little magic.</em></h1><p>Make every beginning memorable. Personalize beautifully animated invitation videos for weddings, birthdays and all of life's celebrations.</p><div class="hero-actions"><a class="btn" href="#templates">Find your template</a><button class="btn outline" data-preview="rajput-saga">▶ &nbsp; Watch Palace of Promises</button></div><div class="hero-note"><span>Edit in minutes</span><span>Personalize with photos & music</span><span>Download & share</span></div></div><div class="hero-visual"><div class="hero-card">${cardDesign(templates[1])}</div><div class="hero-card main">${cardDesign(findTemplate("rajput-saga"))}</div><div class="hero-card right">${cardDesign(findTemplate('little-miracle'))}</div></div></section><section class="section"><div class="section-head"><div><h2>What are we celebrating?</h2><p>Find a design for every occasion.</p></div><a href="#templates" class="text-link">Browse all</a></div><div class="categories">${categoryList()}</div></section>${section('Wedding')}${section('Engagement')}${section('Birthday')}${section('Baby Shower')}<section class="section"><div class="section-head"><div><h2>From template to treasured memory.</h2><p>Three simple steps. Your story, beautifully told.</p></div></div><div class="steps"><div class="step"><div class="step-icon">✳</div><h3>Choose your design</h3><p>Browse hand-crafted invitation styles for your occasion and language.</p></div><div class="step"><div class="step-icon">✎</div><h3>Make it personal</h3><p>Add your details, photos, event schedule and a soundtrack. Preview it as you edit.</p></div><div class="step"><div class="step-icon">▷</div><h3>Download & celebrate</h3><p>Export your animated video or still invitation and send it to your favourite people.</p></div></div></section><section class="section"><div class="bottom-banner"><div><h2>Every celebration starts here.</h2><p>Create something lovely today. No design experience needed.</p></div><a class="btn light" href="#templates">Create my invitation</a></div></section></div>`}
let catalogCategory='All', filterQuery='',langFilter='All',styleFilter='All';
let allCats=['All',...occasions.filter(x=>x[0]!=='More occasions').map(x=>x[0]),...extra];
function catalog(cat='All'){catalogCategory=allCats.includes(cat)?cat:'All';filterQuery='';langFilter='All';styleFilter='All';
 return `<div class="wrap page"><div class="breadcrumb"><a href="#home">Home</a> / <span>Templates</span>${catalogCategory!=='All'?' / '+esc(catalogCategory):''}</div><div class="page-heading"><div class="eyebrow">The collection</div><h1>${catalogCategory==='All'?'Find your perfect invitation':esc(catalogCategory)+' invitations'}</h1><p>Choose an original design, then make it uniquely yours.</p></div><div class="tabs" id="catTabs">${allCats.slice(0,7).map(c=>`<button class="pill ${c===catalogCategory?'active':''}" data-category="${esc(c)}">${esc(c)}</button>`).join('')}<select id="moreCategory" aria-label="More occasions" style="width:auto;border-radius:999px;font-size:14px"><option value="">More occasions</option>${extra.map(c=>`<option value="${esc(c)}" ${c===catalogCategory?'selected':''}>${esc(c)}</option>`).join('')}</select></div><div class="catalog-controls"><div class="search"><span>⌕</span><input id="catalogSearch" placeholder="Search by name, style, occasion…" aria-label="Search templates"></div><select id="languageFilter" aria-label="Language"><option value="All">All languages</option>${langs.map(l=>'<option>'+l+'</option>').join('')}</select><select id="styleFilter" aria-label="Style"><option value="All">All styles</option>${[...new Set(templates.map(t=>t.style))].map(l=>'<option>'+l+'</option>').join('')}</select></div><p class="muted smalltext" id="catalogCount" style="margin-bottom:14px"></p><div id="catalogGrid" class="grid"></div></div>`}
function refreshCatalog(){let data=templates.filter(t=>(catalogCategory==='All'||t.category===catalogCategory)&&(langFilter==='All'||t.language===langFilter)&&(styleFilter==='All'||t.style===styleFilter)&&(!filterQuery||[t.name,t.category,t.style,t.language].some(v=>v.toLowerCase().includes(filterQuery))));$('#catalogCount').textContent=data.length+' template'+(data.length!==1?'s':'')+' found';$('#catalogGrid').innerHTML=data.length?data.map(card).join(''):'<div class="empty" style="grid-column:1/-1"><h3>No matches found</h3><p>Try a different search or clear the filters.</p><button class="btn" id="resetFilters">Clear filters</button></div>';$('#resetFilters')?.addEventListener('click',()=>{filterQuery='';langFilter=styleFilter='All';$('#catalogSearch').value='';$('#languageFilter').value='All';$('#styleFilter').value='All';refreshCatalog()})}
function bindCatalog(){refreshCatalog();$('#catalogSearch').oninput=e=>{filterQuery=e.target.value.trim().toLowerCase();refreshCatalog()};$('#languageFilter').onchange=e=>{langFilter=e.target.value;refreshCatalog()};$('#styleFilter').onchange=e=>{styleFilter=e.target.value;refreshCatalog()};$$('[data-category]').forEach(b=>b.onclick=()=>location.hash=b.dataset.category==='All'?'templates':'category/'+encodeURIComponent(b.dataset.category));$('#moreCategory').onchange=e=>{if(e.target.value)location.hash='category/'+encodeURIComponent(e.target.value)}}
function projects(){const list=readProjects();return `<div class="wrap page"><div class="page-heading"><div class="eyebrow">Your studio</div><h1>My projects</h1><p>Your saved invitations are synced to your SNERA account. Pick up where you left off.</p></div>${list.length?`<div class="grid projects">${list.map(p=>{const t=findTemplate(p.templateId);return `<article class="template project-card">${cardDesign(t,p)}<div class="template-meta"><h3>${esc(p.names||t.name)}</h3><p class="muted smalltext">${esc(t.name)} · ${esc(formatDate(p.date))}</p><div class="project-actions"><a class="btn" href="#project/${esc(p.id)}">Continue editing</a><button class="btn outline" data-duplicate="${esc(p.id)}">Duplicate</button><button class="btn outline" data-delete="${esc(p.id)}">Delete</button></div></div></article>`}).join('')}</div>`:'<div class="empty"><h2>Your stories start here.</h2><p>Choose a template to create and save your first invitation.</p><a class="btn" href="#templates">Explore templates</a></div>'}</div>`}
const faqItems=[['How do I create a video invitation?','Choose a template, enter your event details, add an optional photo or audio track, then play your preview. Select Download video to render your invitation.'],['Can I customize the language?','Yes. The editor supports invitation labels in English and several Indian languages. Enter your own names, venues, and messages in any language your browser supports.'],['Can I use my own photo and music?','Yes. Upload a photo and an audio file you have permission to use. The files are processed locally in your browser.'],['What format is the downloaded video?','Final videos are rendered on our server as H.264 MP4. A still PNG is also available.'],['Can I share on WhatsApp?','Download the video or still image and attach it to a WhatsApp conversation. On compatible mobile devices the native Share button can send the downloaded file directly.'],['Where are projects saved?','Sign in to save your invitations securely to your SNERA account and reopen them later.'],['How do payments work?','Pay for a single rendered invitation or a configured subscription using Razorpay. Your order is released only after verified payment.']];
function faq(){return `<div class="wrap page"><div class="page-heading" style="text-align:center"><div class="eyebrow">Help center</div><h1>How can we help?</h1><p>Everything you need to create, customize and share your invitation.</p></div><div class="faq">${faqItems.map(([q,a])=>`<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}<div class="notice">Need help with a design? Start in the editor and choose a template to try the live preview.</div><a class="btn" href="#templates">Browse designs</a></div></div>`}
let billing='monthly';
function pricing(){return `<div class="wrap page"><div class="page-heading" style="text-align:center"><div class="eyebrow">Plans</div><h1>A little magic for every budget.</h1><p>Try the studio free. Paid plan options are illustrative, not active subscriptions.</p></div><div class="tabs" style="justify-content:center"><button class="pill ${billing==='monthly'?'active':''}" data-billing="monthly">Monthly</button><button class="pill ${billing==='yearly'?'active':''}" data-billing="yearly">Yearly</button></div><div class="plan-grid"><div class="plan"><h3>Free studio</h3><div class="plan-price">₹0</div><p>For your first celebration.</p><ul><li>All current demonstration templates</li><li>Live editing & preview</li><li>Video and still image export</li><li>Save projects on this device</li></ul><a class="btn outline" href="#templates">Start creating</a></div><div class="plan featured"><h3>Celebration</h3><div class="plan-price">₹${billing==='monthly'?'399':'3,599'}<span> / ${billing==='monthly'?'month':'year'}</span></div><p>Proposed plan for regular creators.</p><ul><li>Expanded template library (planned)</li><li>Cloud project storage (planned)</li><li>Standard support (planned)</li></ul><button class="btn" data-plan="Celebration">Preview plan</button></div><div class="plan"><h3>Studio Pro</h3><div class="plan-price">₹${billing==='monthly'?'799':'7,199'}<span> / ${billing==='monthly'?'month':'year'}</span></div><p>Proposed plan for event professionals.</p><ul><li>Unlimited cloud projects (planned)</li><li>Branding options (planned)</li><li>Priority assistance (planned)</li></ul><button class="btn outline" data-plan="Studio Pro">Preview plan</button></div></div><div class="notice">No payment is taken. The free studio is fully available; commercial subscriptions need a verified payment gateway and server-side accounts.</div></div>`}
function legal(type){return `<div class="wrap page"><div class="page-heading"><h1>${type==='privacy'?'Privacy':'Terms of use'}</h1></div><div class="faq"><p>${type==='privacy'?'Your invitation data, photos, music and saved drafts are processed in your browser. Saved projects are stored locally on this device. Clearing browser storage may remove them. No payment information is collected. Sharing or downloading a file is an action you control.':'Utsav is a demonstration invitation studio. You may use the included original artwork and your own uploaded material to create personal invitations. Upload only media you have permission to use. Plans shown are illustrative and are not purchasable. Availability of video formats depends on your browser.'}</p><a href="#home" class="btn outline" style="margin-top:20px">Back to home</a></div></div>`}
// Editor
let draft=null,activeTemplate=null,editorTab='details',canvas=null,ctx=null,renderId=0,playing=false,recording=false,startAt=0,elapsed=0,previewAudio=null,previewAudioCtx=null,assetCache={},photoCache={};
function fresh(t){const now=new Date();now.setDate(now.getDate()+30);return {id:'p-'+(crypto.randomUUID?crypto.randomUUID():Date.now()),templateId:t.id,names:t.names,headline:t.category===t.names||t.names.startsWith(t.category)||t.category.startsWith(t.names)||t.category==='Festivals & Pooja'?'With family and friends':t.category,date:now.toISOString().slice(0,10),time:'18:00',venue:'Your celebration venue',hosts:'Together with our families',message:'Your presence will make our celebration truly special.',rsvp:'',language:t.language,color:t.txt,format:'portrait',music:illustrated(t)?chosenTrack:'grace',photo:'',musicData:'',events:grand(t)?rituals(t).map(title=>({title,when:'',where:''})):[],updated:Date.now()}}
function openEditor(id,project=false,serverProject=null){let p=serverProject||(project?readProjects().find(x=>x.id===id):null);if(project&&!p){toast('Project not found');location.hash='projects';return}
 activeTemplate=findTemplate(p?.templateId||id);draft=p?{...fresh(activeTemplate),...p}:fresh(activeTemplate);editorTab='details';elapsed=0;app.innerHTML=editorHTML();bindEditor();const initial=draft;loadAssets(activeTemplate,draft).then(()=>{if(draft!==initial||playing||elapsed!==0)return;drawFrame(0);if(window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)startPreview(true)});}
function editorHTML(){return `<div class="wrap page"><div class="breadcrumb"><a href="#templates">Templates</a> / <a href="#category/${encodeURIComponent(activeTemplate.category)}">${esc(activeTemplate.category)}</a> / <span>${esc(activeTemplate.name)}</span></div><div class="section-head"><div><h2>Make it yours</h2><p>${esc(activeTemplate.name)} · Live preview</p></div><button class="btn outline small" id="saveTop">Save project</button></div><div class="editor"><div class="editor-left"><canvas class="editor-canvas" id="previewCanvas" aria-label="Animated invitation preview" width="720" height="1280"></canvas><div class="timeline"><div class="timeline-fill" id="timelineFill"></div></div><div class="scene-tabs" aria-label="Preview scenes">${grand(activeTemplate)?chapterTabs(draft):`<button class="pill active" data-scene="0">Cover</button><button class="pill" data-scene="3.6">Event details</button><button class="pill" data-scene="6.6">Schedule</button><button class="pill" data-scene="9.6">Closing</button>`}</div><div class="canvas-toolbar"><button class="btn small" id="playPreview">▶ Play preview</button><span id="timeCode" class="smalltext muted">0:00 / 0:${duration(activeTemplate,draft)}</span><button class="btn outline small" id="restartPreview">Reset</button></div></div><aside class="editor-sidebar"><div class="editor-tabs"><button data-editor-tab="details" class="active">Details</button><button data-editor-tab="style">Style</button><button data-editor-tab="media">Media</button></div><div id="editorFields"></div><div class="actions-panel"><button id="downloadVideo" class="btn primary">Create HD video</button><button id="downloadStill" class="btn outline small">Save PNG</button><button id="saveProject" class="btn outline small">Save draft</button></div><p class="smalltext muted" style="margin-top:12px">Preview is instant. Final video is securely rendered on our server after payment or subscription verification.</p></aside></div></div>`}
function field(label,key,type='text',opts=''){return `<div class="form-field"><label for="f-${key}">${label}</label><input id="f-${key}" class="field" type="${type}" data-field="${key}" value="${esc(draft[key])}" ${opts}></div>`}
function textarea(label,key){return `<div class="form-field"><label for="f-${key}">${label}</label><textarea id="f-${key}" rows="3" maxlength="180" data-field="${key}">${esc(draft[key])}</textarea></div>`}
function renderEditorFields(){const el=$('#editorFields');if(editorTab==='details'){el.innerHTML=`<h3>Event information</h3>${field('Name(s) or celebration title','names','text','maxlength="75"')}${field('Occasion title','headline','text','maxlength="60"')}${field('Hosted by / family names','hosts','text','maxlength="95"')}<div class="field-row">${field('Event date','date','date')}${field('Time','time','time')}</div>${field('Venue / address','venue','text','maxlength="100"')}${textarea('Personal message','message')}${field('RSVP / contact','rsvp','text','maxlength="80"')}<h3>Event schedule (optional)</h3><div id="eventList">${draft.events.map((e,i)=>`<div class="event-item"><div class="event-head"><strong>Event ${i+1}</strong><button type="button" class="remove" data-remove-event="${i}">Remove</button></div><div class="form-field"><label>Title<input class="field" data-event="${i}" data-event-key="title" value="${esc(e.title)}" maxlength="50"></label></div><div class="form-field"><label>Date & time<input class="field" data-event="${i}" data-event-key="when" value="${esc(e.when)}" maxlength="65"></label></div><div class="form-field"><label>Venue<input class="field" data-event="${i}" data-event-key="where" value="${esc(e.where)}" maxlength="65"></label></div></div>`).join('')}</div><button class="btn outline small" id="addEvent" ${draft.events.length>=4?'disabled':''}>+ Add an event</button>`}
else if(editorTab==='style'){el.innerHTML=`<h3>Design & language</h3><div class="form-field"><label for="language">Invitation language</label><select id="language" data-field="language">${langs.map(l=>`<option ${draft.language===l?'selected':''}>${esc(l)}</option>`).join('')}</select></div><div class="form-field"><label>Text color</label><div class="swatches">${[activeTemplate.txt,'#fff3d5','#ffffff','#553426','#7c3046','#263a32'].filter((x,i,a)=>a.indexOf(x)===i).map(c=>`<button class="swatch ${draft.color===c?'active':''}" style="background:${c}" data-color="${c}" aria-label="Text color ${c}"></button>`).join('')}</div></div><div class="form-field"><label for="format">Video aspect ratio</label><select id="format" data-field="format"><option value="portrait" ${draft.format==='portrait'?'selected':''}>Portrait 9:16</option><option value="square" ${draft.format==='square'?'selected':''}>Square 1:1</option><option value="landscape" ${draft.format==='landscape'?'selected':''}>Landscape 16:9</option></select></div><div class="notice">All text is editable in the Details tab. Type in your preferred script to personalize the invitation.</div>`}
else {el.innerHTML=`<h3>Make it more personal</h3><div class="form-field"><label>Photo (optional)</label><div class="upload">${draft.photo?'<img src="'+esc(draft.photo)+'" alt="Uploaded portrait">':'<p>Upload a couple, family or celebration photo.</p>'}<input id="photoFile" type="file" accept="image/*"></div>${draft.photo?'<button id="removePhoto" class="remove">Remove photo</button>':''}</div><div class="form-field"><label for="music">Soundtrack</label><select id="music" data-field="music"><option value="grace" ${draft.music==='grace'?'selected':''}>Grace · soft piano-style melody</option><option value="festive" ${draft.music==='festive'?'selected':''}>Festive · bright original melody</option><option value="dream" ${draft.music==='dream'?'selected':''}>Dream · soft chimes</option><option value="none" ${draft.music==='none'?'selected':''}>No music</option>${draft.musicData?'<option value="upload" '+(draft.music==='upload'?'selected':'')+'>Uploaded audio</option>':''}</select></div><div class="upload"><p>Or upload audio you have permission to use (up to 3 MB).</p><input id="musicFile" type="file" accept="audio/*"></div>${draft.musicData?'<button id="removeMusic" class="remove">Remove uploaded audio</button>':''}<p class="smalltext muted" style="margin-top:14px">Built-in soundtracks are simple original synthesized melodies.</p>`}
 bindFields()}
function bindFields(){$$('[data-field]').forEach(el=>el.addEventListener('input',()=>{draft[el.dataset.field]=el.value;if(el.dataset.field==='format')resizeCanvas();if(el.dataset.field==='music'&&playing){stopAudio();playSound(el.value)}if(!playing)drawFrame(elapsed)}));$$('[data-event]').forEach(el=>el.oninput=()=>{draft.events[Number(el.dataset.event)][el.dataset.eventKey]=el.value;if(grand(activeTemplate)){pausePreview();elapsed=13+6*Number(el.dataset.event);drawFrame(elapsed);updateTimeline(elapsed);$$('[data-scene]')[2+Number(el.dataset.event)].textContent=draft.events[Number(el.dataset.event)].title||"Event"}});$('#addEvent')?.addEventListener('click',()=>{if(draft.events.length<4){draft.events.push({title:'',when:'',where:''});renderEditorFields();syncChapters()}});$$('[data-remove-event]').forEach(el=>el.onclick=()=>{draft.events.splice(Number(el.dataset.removeEvent),1);renderEditorFields();syncChapters();drawFrame(0)});$$('[data-color]').forEach(b=>b.onclick=()=>{draft.color=b.dataset.color;renderEditorFields();drawFrame(0)});$('#photoFile')?.addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{draft.photo=await photoToData(f);await loadAssets(activeTemplate,draft);renderEditorFields();drawFrame(0);toast('Photo added')}catch{toast('Could not load this image')}});$('#removePhoto')?.addEventListener('click',()=>{draft.photo='';renderEditorFields();drawFrame(0)});$('#musicFile')?.addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;if(f.size>3*1024*1024){toast('Choose an audio file under 3 MB');return}try{draft.musicData=await fileToData(f);draft.music='upload';renderEditorFields();toast('Audio added')}catch{toast('Could not read this audio file')}});$('#removeMusic')?.addEventListener('click',()=>{draft.musicData='';draft.music='grace';renderEditorFields()})}
function saveDraft(){window.InviteCommerce.saveDraft(draft)}
function bindEditor(){canvas=$('#previewCanvas');ctx=canvas.getContext('2d');resizeCanvas();renderEditorFields();$$('[data-editor-tab]').forEach(b=>b.onclick=()=>{editorTab=b.dataset.editorTab;$$('[data-editor-tab]').forEach(x=>x.classList.toggle('active',x===b));renderEditorFields()});bindScenes();$('#playPreview').onclick=()=>playing?pausePreview():startPreview();$('#restartPreview').onclick=()=>{pausePreview();elapsed=0;drawFrame(0);updateTimeline(0)};$('#saveProject').onclick=$('#saveTop').onclick=saveDraft;$('#downloadStill').onclick=downloadStill;$('#downloadVideo').onclick=()=>window.InviteCommerce.orderDraft(draft)}
function fileToData(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=rej;fr.readAsDataURL(file)})}
async function photoToData(file){const data=await fileToData(file),im=await loadImage(data);const c=document.createElement('canvas'),scale=Math.min(1,800/Math.max(im.width,im.height));c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82)}
function loadImage(src){return new Promise((res,rej)=>{const i=new Image;i.onload=()=>res(i);i.onerror=rej;i.src=src})}
async function loadAssets(t,p){if(illustrated(t))await Promise.all([prepareArt(sheet(t)),prepareArt(backdrop(t)),...(grand(t)?[...new Set([...settings(t),...(rituals(t).includes('Haldi')||['haldi','mehndi','reception'].includes(t.id)?['utsav',...locations]:[])])].map(prepareArt):[])]);if(!illustrated(t)&&!assetCache[t.art])try{assetCache[t.art]=await loadImage(imagePath(t.art))}catch{}if(p.photo&&!photoCache[p.photo])try{photoCache[p.photo]=await loadImage(p.photo)}catch{}}
function resizeCanvas(){if(!canvas)return;const [w,h]=draft.format==='square'?[900,900]:draft.format==='landscape'?[1280,720]:[720,1280];canvas.width=w;canvas.height=h;drawFrame(elapsed)}
function cover(g,im,w,h,zoom=1){const scale=Math.max(w/im.width,h/im.height)*zoom;g.drawImage(im,(w-im.width*scale)/2,(h-im.height*scale)/2,im.width*scale,im.height*scale)}
function wrapLines(g,text,maxWidth,maxLines=4){const words=String(text||'').trim().split(/\s+/),lines=[];let line='';for(let i=0;i<words.length;i++){const word=words[i],test=line?line+' '+word:word;if(g.measureText(test).width>maxWidth&&line){lines.push(line);line=word;if(lines.length===maxLines-1){line=words.slice(i).join(' ');break}}else line=test}if(line)lines.push(line);return lines.slice(0,maxLines)}
function drawText(g,txt,x,y,size,maxW,align='center',maxLines=3,font='Georgia',leading=1.18){if(!txt)return y;g.textAlign=align;g.textBaseline='top';g.font=size+'px '+font;const lines=wrapLines(g,txt,maxW,maxLines);for(let i=0;i<lines.length;i++)g.fillText(lines[i],x,y+i*size*leading,maxW);return y+lines.length*size*leading}
function timeLabel(v){if(!v)return '';const [h,m]=v.split(':').map(Number);return (h%12||12)+':'+String(m||0).padStart(2,'0')+' '+(h<12?'AM':'PM')}
// One scene clock for visible cards, the sample player, and the editor.
const tau = 2*Math.PI;
const smooth = n => { n=Math.max(0,Math.min(1,n)); return n*n*(3-2*n) };
function themeFor(t){
 if (/Birthday/.test(t.category)) return 'party';
 if (/Baby|Cradle|Naming|Godh|Seemantham|Simant|Annaprashan/.test(t.category)||t.art==='baby') return 'moon';
 if (/Wedding|Reception|Roka|Engagement|Anniversary|Save the Date/.test(t.category)) return t.art==='garden'||t.art==='christian'?'rose':'palace';
 return t.art==='garden'?'rose':'lamps';
}
function ellipse(g,x,y,a,b,color,angle=0){
 g.fillStyle=color;g.beginPath();g.ellipse(x,y,a,b,angle,0,tau);g.fill()
}
function star(g,x,y,r,color){
 g.save();g.translate(x,y);g.fillStyle=color;g.beginPath();
 for(let j=0;j<8;j++){const a=j*tau/8,k=j%2?r*.25:r;g.lineTo(Math.cos(a)*k,Math.sin(a)*k)}
 g.closePath();g.fill();g.restore()
}
function blossom(g,x,y,r,turn,c){
 g.save();g.translate(x,y);g.rotate(turn);
 for(let i=0;i<8;i++){g.rotate(tau/8);ellipse(g,0,-r*.58,r*.29,r*.52,c)}
 ellipse(g,0,0,r*.3,r*.3,'#f3bc59');g.restore()
}
function doors(g,w,h,open,t){
 if(open>=1)return;
 const dark=t.art==='emerald'||t.art==='nikah'?'#083f40':'#791937';
 for(const sign of [-1,1]){
  g.save();g.translate(w/2+sign*open*w*.54,h/2);g.scale(sign,1);
  const width=w*.51, gold='#edd094';
  const grad=g.createLinearGradient(0,0,width,0);grad.addColorStop(0,'#401d29');grad.addColorStop(.15,dark);grad.addColorStop(.9,dark);grad.addColorStop(1,'#361a25');
  g.fillStyle=grad;g.fillRect(-1,-h/2,width+2,h);
  g.strokeStyle=gold;g.lineWidth=w*.004;
  for(const k of [.025,.055])g.strokeRect(w*k,-h*.47+w*k,width-w*k*2,h*.94-w*k*2);
  g.save();g.translate(width*.5,0);
  for(let k=0;k<3;k++){
   g.rotate(.12);g.strokeStyle=k===0?gold:'#c18a4d';
   for(let i=0;i<12;i++){g.rotate(tau/12);g.beginPath();g.ellipse(0,-width*(.2-k*.05),width*.052,width*(.16-k*.04),0,0,tau);g.stroke()}
  }
  g.restore();
  for(let i=-3;i<=3;i++)if(i)star(g,width*.5,h*i*.117,width*.048,gold);
  ellipse(g,0,0,w*.061,w*.061,'#c18a4d');ellipse(g,0,0,w*.05,w*.05,'#ffdf97');
  g.restore()
 }
}
function decor(g,w,h,t,sec,kind,stage){
 const base=Math.min(w,h),seed=t.variant||0, gold='#ffd68b';
 g.save();g.translate(w/2,h*.5);g.scale(base/720,base/720);
 const H=h*720/base,W=w*720/base;
 if(kind==='moon'){
  g.save();g.translate(0,-H/2);g.rotate(.18*Math.sin(sec*1.8));
  const y=H*.17,r=Math.min(70,H*.067);
  g.lineWidth=2;g.strokeStyle=gold;g.beginPath();g.moveTo(0,0);g.lineTo(0,y-r);g.stroke();
  g.fillStyle='#f4b751';g.beginPath();g.arc(0,y,r,-Math.PI*.5,Math.PI*.5,true);g.bezierCurveTo(r*1.35,y+r*.9,r*.1,y+r*.65,r*.06,y+r*.56);g.bezierCurveTo(-r*.7,y+r*.3,-r*.6,y-r*.6,0,y-r);g.fill();
  star(g,r*.35,y-r*.1,r*.37,'#fff9ce');g.restore();
  for(let i=0;i<5;i++){const x=(i-2)*W*.17,y=H*.36+Math.sin(sec*1.7+i)*12;ellipse(g,x,y,69,29,'#ffffffb8');ellipse(g,x+9,y-16,37,31,'#fffdf8c9')}
 }else if(kind==='party'){
  for(let i=0;i<8;i++){
   const x=(i%2?-1:1)*(W*.408+Math.sin(i*7+sec*1.8)*25),y=H*.64-((sec/6+i*.31+seed*.07)%1)*H*1.32;
   g.strokeStyle='#80548688';g.lineWidth=2;g.beginPath();g.moveTo(x,y+40);g.bezierCurveTo(x+30,y+65,x-30,y+88,x,y+124);g.stroke();
   ellipse(g,x,y,37,47,['#ee8799','#aa82d8','#ffc868','#6ebec8'][i%4]);ellipse(g,x-12,y-18,6,13,'#ffffff99',.5)
  }
  g.save();g.translate(0,H*.31+Math.sin(sec*3)*5);g.fillStyle='#b04b70';g.fillRect(-88,-12,176,53);g.fillStyle='#ffd1d9';g.fillRect(-86,-9,172,30);
  for(let i=-4;i<=4;i++)ellipse(g,i*19,-9,12,11,'#fff2d4');
  for(let i=-1;i<=1;i++){g.fillStyle='#673688';g.fillRect(i*42-4,-50,8,32);ellipse(g,i*42,-62,7,11+Math.sin(sec*13+i)*3,'#ffaa2f',Math.cos(sec*9+i)*.2)}
  g.restore()
 }else{
  for(const side of [-1,1])for(let i=0;i<3;i++){
   g.save();g.translate(side*(W*.46-i*48),-H/2);g.rotate(.08*Math.sin(sec*2+i+side));const len=H*(.22-i*.047);
   g.lineWidth=2;g.strokeStyle=gold;g.beginPath();g.moveTo(0,0);g.lineTo(0,len);g.stroke();
   for(let j=11;j<len-12;j+=18)ellipse(g,0,j,4,5,gold);
   if(kind==='rose')blossom(g,0,len,23,sec*.65,'#ee8b9c');
   else {ellipse(g,0,len,16,23,'#c27938');ellipse(g,0,len,10,18,'#ffde82');star(g,0,len+38,10,'#fff6ce')}
   g.restore()
  }
  g.save();g.translate(0,H*.32);
  if(kind==='lamps'){
   for(const i of [-1,0,1]){
    const x=i*115,y=Math.abs(i)*21;
    g.fillStyle='#b65a25';g.beginPath();g.arc(x,y,50,0,Math.PI);g.fill();ellipse(g,x,y,52,9,'#ffb84d');
    g.shadowColor='#ffaf27';g.shadowBlur=18*base/720;ellipse(g,x,y-32,13,30+Math.cos(sec*10+i)*5,'#ff9c27',.12*Math.sin(sec*8));ellipse(g,x,y-24,8,16,'#fffac9');g.shadowBlur=0
   }
  }else{
   for(let i=-5;i<=5;i++){const k=smooth((sec+.15-Math.abs(i)*.11)/.45);if(k)blossom(g,i*34,28-i*i*2+Math.sin(i+sec*2)*5,(i%2?17:24)*k,sec*.37+i,i%2?'#cc5267':'#ffe0b0')}
   for(const side of [-1,1]){g.strokeStyle=side===1?'#ebac44':'#ffe09b';g.lineWidth=8;g.beginPath();g.arc(side*(24+95*(1-smooth(sec/1.15))),-46+Math.sin(sec*2)*6,42,0,tau);g.stroke()}
   star(g,24,-89,13+6*Math.cos(sec*5),'#fff7ce')
  }
  g.restore()
 }
 g.restore()
}
function shower(g,w,h,t,sec,kind){
 const size=Math.min(w,h)/720;
 for(let i=0;i<32;i++){
  const a=i*2.399+(t.variant||0),q=(i*.618+sec*(i%2?1/6:1/12))%1;
  const x=w*(.5+.48*Math.sin(a)+.052*Math.sin(q*tau+a)),y=h*(q*1.18-.09);
  if(x>w*.19&&x<w*.81&&y>h*.3&&y<h*.70)continue;
  g.globalAlpha=.55+.38*Math.sin(a+sec*3);
  if(kind==='party'){g.save();g.translate(x,y);g.rotate(a+sec*4);g.fillStyle=['#e85484','#eaaa27','#6947a2','#52c4c3'][i%4];g.fillRect(-5*size,-11*size,10*size,22*size);g.restore()}
  else if(kind==='moon'||kind==='lamps'||i%3===0)star(g,x,y,(7+5*Math.sin(sec*4+i))*size,'#ffdf89');
  else ellipse(g,x,y,(4+3*Math.abs(Math.sin(a+sec*3)))*size,14*size,i%2?'#f6ad9f':'#e56272',a+sec*1.9)
 }
 g.globalAlpha=1
}

const subjects={
 "royal-vows": -1,
 "blush-bloom": 0,
 "emerald-elegance": 1,
 "heritage-wedding": 2,
 "garden-wedding": 3,
 "nikah": 4,
 "ring-affair": 5,
 "golden-promise": 6,
 "enchanted-rings": 7,
 "birthday-dream": 16,
 "little-party": 17,
 "birthday-royal": 18,
 "little-miracle": 19,
 "moon-and-stars": 20,
 "godh-bharai": 21,
 "date-in-bloom": 22,
 "mark-the-date": 23,
 "divine-light": 58,
 "festive-glow": 62,
 "reception": 24,
 "mehndi": 25,
 "haldi": 26,
 "roka": 27,
 "anniversary": 28,
 "naming": 29,
 "house": 30,
 "mundan": 31,
 "thread": 32,
 "inauguration": 33,
 "retirement": 34,
 "annaprashan": 35,
 "cradle": 36,
 "rajput-saga": -1,
 "bengali-shubho": 8,
 "punjabi-phulkari": 9,
 "tamil-temple": 10,
 "south-indian": 11,
 "christian-garden": 12,
 "nikah-noor": 13,
 "hindi-royal": 15,
 "gujarati-ganesh": 2,
 "marathi-mangal": 3,
 "buddhist-mandala": 14,
 "hindu-mandap": 15,
 "mayra": 37,
 "chandla": 38,
 "kanku": 39,
 "jal": 40,
 "sakharpuda": 41,
 "gol-dhana": 42,
 "baat-pakki": 43,
 "seemantham": 44,
 "simant": 45,
 "godh": 46,
 "ear-piercing": 47,
 "half-saree": 48,
 "announcement": 49,
 "dhoti": 50,
 "dhund": 51,
 "chhathi": 52,
 "upnayan": 53,
 "janmashtami": 54,
 "rath-yatra": 55,
 "teej": 56,
 "onam": 57,
 "ganesh": 58,
 "mata": 59,
 "akhand": 60,
 "pooja": 61,
 "diwali": 62,
 "anniversary-gold": 63,
 "roka-punjabi": 9,
 "reception-luxe": 7
};
const illustrated=t=>Object.hasOwn(subjects,t.id);
const fullFigures=[0,1,2,3,20,21,23,27,28,29,30,34,35,37,38,40,41,42,43,45,46,51,52,63,62,24,56];
function figure(t){
 const n=subjects[t.id],i=fullFigures.indexOf(n);
 if(i>=0)return {key:'story'+(5+Math.floor(i/9)),grid:3,index:i%9};
 return n<0?{key:'pair',grid:1,index:0}:{key:'story'+Math.floor(n/16),grid:4,index:n%16}
}
const sheet=t=>figure(t).key;
const backdrop=t=>subjects[t.id]<0?'court':t.id==='house'?'festival':t.art==='garden'?'christian':t.art;
const ready=t=>illustrated(t)&&assetCache[sheet(t)]&&assetCache[backdrop(t)];
const productPath=t=>(t.category.includes('Wedding')?'wedding/':'design/')+t.id;
// Landmarks in a 160-unit reference square: faces, forearm segments, visible feet.
// Empty entries deliberately preserve still architectural and devotional artwork.
const landmarks=[
[[74,29,94,21],[65,64,85,60,113,62,103,70],[109,145]],
[[65,29,91,20],[60,61,82,65,105,68,98,77],[116,144]],
[[62,29,82,24],[53,59,64,75,104,63,92,66],[109,142]],
[[71,32,94,24],[55,69,70,82,113,58,99,71],[95,144]],
[[68,27,97,20],[53,62,68,74,124,58,123,86],[113,144]],
[[55,38,106,20],[66,78,82,54,105,50,108,31],[20,141]],
[[60,30,97,24],[48,62,76,57,115,62,88,56],[112,146]],
[[57,28,101,16],[68,64,84,84,132,57,128,84],[104,146]],
[[70,37,96,31],[52,79,69,86,113,66,96,75],[111,145]],
[[67,21,94,29],[39,64,56,74,118,67,100,80],[51,146]],
[[65,33,90,21],[44,71,60,88,127,62,119,86],[113,145]],
[[67,30,94,24],[47,69,70,74,125,61,114,82],[108,144]],
[[69,29,89,21],[57,66,73,59,114,62,104,61],[110,146]],
[[68,27,96,21],[52,67,68,69,117,58,101,64],[105,146]],
[[56,22,98,30],[39,64,56,67,119,69,101,71],[48,145,93,145]],
[[54,30,109,27],[48,68,65,52,117,65,96,53],[104,145]],
[[81,39],[76,79,96,71],[69,146,83,146]],
[[86,52],[53,102,54,78,101,92,110,110],[73,146,97,146]],
[[82,23],[77,75,104,62],[67,143]],
[[81,25],[75,70,98,80],[83,145]],
[[70,31,87,20],[66,69,83,78,106,62,88,74],[106,143]],
[[77,25],[61,64,89,77],[88,144]],
[[61,20,84,26],[47,53,30,68,95,56,72,70],[69,131,91,128]],
[[74,31,99,20],[63,63,61,48,111,70,99,78],[121,142]],
[[37,21,94,29],[12,62,14,84,114,68,133,79],[15,140,41,143,97,141]],
[[81,34],[62,90,55,48,100,88,106,48],[]],
[[88,27],[71,89,98,120,115,84,104,122],[]],
[[66,26,88,16],[51,59,72,61,116,55,96,61],[110,144]],
[[63,26,90,16],[49,60,71,56,110,56,93,61],[116,146]],
[[76,23,98,32],[46,53,77,62,116,66,94,68],[55,143,72,143]],
[[65,20,98,31,83,55],[34,58,53,39,112,62,93,74],[43,144,62,144]],
[[78,42],[53,117,78,130,124,109,112,119],[64,145,99,145]],
[[81,31],[60,70,79,55,101,70,85,55],[71,148,89,148]],
[[],[],[]],
[[76,23],[57,66,76,68,100,66,84,68],[66,144,91,144]],
[[81,25,108,40],[62,70,88,44,115,64,96,74],[80,145]],
[[],[],[]],
[[59,25,103,33],[43,58,69,64,116,63,93,65],[43,144,59,144]],
[[49,30,97,31],[63,49,85,22,105,70,90,81],[48,145,105,145]],
[[],[],[]],
[[64,40,104,41],[43,42,56,23,125,42,115,23],[56,145,96,145]],
[[60,31,91,25],[61,60,75,36,106,59,84,60],[87,144,111,144]],
[[57,29,91,24],[43,66,69,68,109,60,89,66],[105,145]],
[[69,28,101,22],[55,58,73,63,117,60,94,55],[96,143,117,145]],
[[79,29],[52,83,82,93],[112,147]],
[[75,20],[64,57,88,71],[81,145]],
[[65,23,96,30],[43,64,66,72,107,63,77,48],[96,142]],
[[87,47],[60,103,92,107,125,99,109,106],[69,141,122,140]],
[[87,23],[75,68,91,89,102,68,94,90],[]],
[[],[],[]],
[[78,27],[59,64,78,49,99,64,81,49],[70,146,85,146]],
[[66,21,100,33,84,36],[50,59,75,58,108,66,84,64],[47,143,62,143]],
[[76,21,86,32],[65,55,84,67,99,58,84,68],[]],
[[67,35],[45,92,67,61,89,90,73,62],[]],
[[],[],[]],[[],[],[]],
[[72,30],[58,71,47,50],[75,140]],
[[86,33],[62,89,77,127,98,70,111,98],[]],
[[],[],[]],[[],[],[]],[[],[],[]],[[],[],[]],
[[68,21,104,31,84,61],[43,56,65,53,120,60,102,52],[37,143,86,145]],
[[66,27,89,18],[49,56,73,57,109,66,97,74],[90,144,113,144]],
[[36,28,126,26],[48,55,74,54,114,58,88,55],[117,147,138,147]]
];
const poseCache=new Map();
function animatedFigure(img,n,sx,sy,side,time){
 const [heads,arms,feet]=landmarks[n<0?64:n];
 if(!heads.length||!img.naturalWidth)return;
 const frame=Math.floor(time*20);
 let item=poseCache.get(n);
 if(!item){
  const canvas=document.createElement('canvas'),d=Math.min(480,Math.floor(side)),r=d/160;
  canvas.width=canvas.height=d;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.drawImage(img,sx,sy,side,side,0,0,d,d);
  const pixels=c.getImageData(0,0,d,d),src=pixels.data.slice(),zones=[];
  function zone(x,y,radius,kind,px=x,py=y){
   const samples=[];
   for(let j=Math.max(0,Math.floor((y-radius)*r));j<Math.min(d-1,(y+radius)*r);j++)
    for(let i=Math.max(0,Math.floor((x-radius)*r));i<Math.min(d-1,(x+radius)*r);i++){
     const dx=i/r-x,dy=j/r-y,q=(dx*dx+dy*dy)/(radius*radius);
     if(q>=1)continue;
     samples.push(j*d+i,smooth((1-q)*1.5),i/r-px,j/r-py)
    }
   zones.push({kind,samples:new Float32Array(samples)})
  }
  for(let j=0;j<arms.length;j+=4){
   const [a,b,x,y]=arms.slice(j,j+4);
   zone(x,y,Math.min(18,Math.hypot(x-a,y-b)*.85),0,a,b)
  }
  for(let j=0;j<feet.length;j+=2)zone(feet[j],feet[j+1],11,1,feet[j],feet[j+1]-10);
  for(let j=0;j<heads.length;j+=2){
   const big=[16,17,18,25,26,31,44,47,53,57].includes(n);
   zone(heads[j],heads[j+1],big?10:5,2);
   zone(heads[j],heads[j+1]-(big?6:3),big?6:3,3)
  }
  item={canvas,c,pixels,src,zones,r,d,frame:-1};
  if(poseCache.size>=12)poseCache.delete(poseCache.keys().next().value);
  poseCache.set(n,item)
 }
 if(item.frame===frame)return item.canvas;
 const {canvas,c,pixels,src,zones,r,d}=item,dst=pixels.data;
 for(let j=0;j<zones.length;j++){
  const {kind,samples}=zones[j],phase=frame*Math.PI/20+j*2.13;
  const angle=(kind===0?.057:.085)*Math.sin(phase),cs=1-Math.cos(angle),sn=Math.sin(angle);
  const smile=.5-.5*Math.cos(phase*2/3),squint=Math.max(0,1-Math.abs((frame+j*13)%60-30)/4);
  for(let l=0;l<samples.length;l+=4){
   const p=samples[l],a=samples[l+1]*r,x=samples[l+2],y=samples[l+3];
   let dx=cs*x+sn*y,dy=cs*y-sn*x;
   if(kind===2){dx=-x*.07*smile;dy=Math.abs(x)*.19*smile}
   if(kind===3){dx=0;dy=y*.54*squint}
   const X=Math.max(0,Math.min(d-1.001,p%d+a*dx)),Y=Math.max(0,Math.min(d-1.001,Math.floor(p/d)+a*dy));
   const ix=X|0,iy=Y|0,fx=X-ix,fy=Y-iy;
   for(let m=0;m<4;m++){
    const off=4*(iy*d+ix)+m;
    dst[p*4+m]=(src[off]*(1-fx)+src[off+4]*fx)*(1-fy)+(src[off+d*4]*(1-fx)+src[off+d*4+4]*fx)*fy
   }
  }
 }
 c.putImageData(pixels,0,0);item.frame=frame;return canvas
}

function travelWidth(n){return [22,55,36,56].includes(n)?.89:.976}
function storyScene(g,w,h,t,sec,wide){
 const n=subjects[t.id],img=assetCache[sheet(t)],{grid,index}=figure(t),cell=img.width/grid;
 const angle=sec*Math.PI/6, S=Math.min(w,h);
 const size=Math.min(w*(wide?.45:travelWidth(n)),h*(wide?.8:.534))*(1+.018*Math.sin(angle));
 const travel=[22,55].includes(n),rock=[36,56].includes(n);
 const cx=w*(wide?.736:.5)+size*(travel?.045*Math.sin(angle):rock?.04*Math.sin(2*angle):0);
 const foot=h*(wide?.925:.984);
 g.save();g.translate(cx,foot-size*.018);g.scale(size*.46,size*.036);
 const shadow=g.createRadialGradient(0,0,0,0,0,1);
 shadow.addColorStop(0,'#37140588');shadow.addColorStop(1,'#37140500');
 g.fillStyle=shadow;g.fillRect(-1,-1,2,2);g.restore();
 g.save();g.translate(cx,foot);
 if(rock)g.rotate(.036*Math.sin(2*angle));
 if(travel)g.translate(0,-size*.006*Math.abs(Math.sin(12*angle)));
 const inset=grid===3?0:cell*.002;
 g.imageSmoothingEnabled=true;
 g.imageSmoothingQuality='high';
 const figureFrame=animatedFigure(img,n,index%grid*cell+inset,Math.floor(index/grid)*cell+inset,cell-inset*2,sec);
 if(figureFrame)g.drawImage(figureFrame,-size/2,-size,size,size);
 else g.drawImage(img,index%grid*cell+inset,Math.floor(index/grid)*cell+inset,cell-inset*2,cell-inset*2,-size/2,-size,size,size);
 g.restore();
 for(let i=0;i<18;i++){
  const phase=(sec/6+i*.618)%1;
  const x=w*(.5+(i%2?-1:1)*(.392+.069*Math.cos(i+phase*tau)));
  if(n>=16&&n<=18||n===33||n===51){
   g.save();g.translate(x,phase*h);g.rotate(i+phase*13);
   g.fillStyle=['#fdc04b','#ed6286','#4dbab7'][i%3];g.fillRect(0,0,S*.012,S*.025);g.restore()
  }else if(n>=54&&n<=62||[19,20,29,36,52].includes(n)){
   star(g,x,(1-phase)*h,S*.017*Math.sin(phase*Math.PI),'#ffdd7c')
  }else{
   ellipse(g,x,phase*h,S*.006,S*.013,n===26?'#ed9000bb':'#cd446294',phase*tau+i)
  }
 }
}
const waitingArt={};
function prepareArt(key){
 if(assetCache[key])return Promise.resolve(assetCache[key]);
 return waitingArt[key] ||= loadImage(imagePath(key)).then(img=>assetCache[key]=img).catch(()=>{delete waitingArt[key]})
}
let chosenTrack='grace';
function grand(t){return !!t&&illustrated(t)}
function rituals(t){
 if(!t)return [];
 if(['heritage-wedding','royal-vows','hindi-royal','rajput-saga','punjabi-phulkari','hindu-mandap','gujarati-ganesh','marathi-mangal','blush-bloom','emerald-elegance','garden-wedding'].includes(t.id))return ['Haldi','Mehndi','Sangeet'];
 if(['nikah','nikah-noor'].includes(t.id))return ['Mehndi','Walima'];
 if(t.category.includes('Wedding'))return ['Welcome','Reception'];
 return []
}
function separateVenue(t){return t?.id!=='heritage-wedding'}
function duration(t,p){return grand(t)?6*(4+Number(separateVenue(t))+(p?.events?.length??rituals(t).length)):12}
const locations=['festival','emerald','nikah','royal'];
function chapters(p){
 const t=findTemplate(p.templateId);
 return ['Cover','Message',...p.events.map(e=>e.title||'Event'),t.category.includes('Wedding')?'Wedding':'Date',...(separateVenue(t)?['Venue']:[]),'RSVP']
}
function settings(t){
 const first=backdrop(t);
 if(t.id==='heritage-wedding')return [first,'court','royal','rajasthani'];
 const options={
  birthday:['christian','birthday','royal'],baby:['christian','baby','rajasthani'],
  christian:['court','christian','emerald'],festival:['rajasthani','festival','south'],
  emerald:['christian','emerald','royal'],nikah:['emerald','nikah','court'],
  south:['festival','south','christian'],bengali:['festival','bengali','court'],
  punjabi:['court','punjabi','royal'],rajasthani:['court','rajasthani','festival'],
  royal:['court','royal','rajasthani'],court:['royal','court','rajasthani']
 };
 return [first,...(options[first]||[first,first,first])]
}
function stage(t,p,i){
 const e=p.events[i-2],sets=settings(t),last=chapters(p).length-1;
 const title=e?.title||'';
 let kind=-1;
 const familiar=rituals(t).includes('Haldi');
 if(familiar||['haldi','mehndi','reception'].includes(t.id)){
  if(/haldi|pithi|हल्दी/i.test(title))kind=0;
  else if(/meh[n]?di|henna|मेहंदी/i.test(title))kind=1;
  else if(/sangeet|dance|संगीत/i.test(title))kind=2;
  else if(!e&&i===2+p.events.length)kind=familiar?3:({haldi:0,mehndi:1,reception:2})[t.id]
 }
 const bg=kind>=0?locations[kind]:sets[i===0?0:i===1?1:i===last?3:e?(i%3)+1:i===last-1&&separateVenue(t)?1:2];
 return {kind,bg,last,e}
}
function sceneEffects(g,w,h,t,s){
 const n=subjects[t.id],S=Math.min(w,h),cx=w*(w>h?.736:.5),y=h*(w>h?.925:.984);
 if([19,20,21,29,31,35,36,44,45,46,47,51,52].includes(n)){
  for(let j=0;j<12;j++){
   const q=(s/9+j*.618)%1;
   const px=w*((j%2?.93:.07)+.04*Math.sin(s+j));
   ellipse(g,px,(1-q)*h,S*.011,S*.011,'#fff9deac');
   star(g,px,(1-q)*h,S*.025*Math.sin(q*Math.PI),'#fffefa')
  }
 }
 if([33,39,49,54,55,58,59,60,61,62].includes(n)){
  for(let j=0;j<9;j++){
   const a=j*tau/9+s*.28;
   star(g,cx+Math.cos(a)*S*.33,y-S*.34+Math.sin(a)*S*.22,S*(.011+.01*Math.sin(s*4+j)),'#fff7bb')
  }
 }
 if([16,17,18].includes(n)){
  for(let j=0;j<4;j++){
   const a=(s/9+j*.27)%1,x=w*(j%2?.91:.09)+S*.025*Math.sin(a*tau),v=h*(1.2-a*1.4);
   g.save();g.globalAlpha=.76;g.strokeStyle='#fff9ed';g.beginPath();g.moveTo(x,v);g.quadraticCurveTo(x+.04*S,v+S*.10,x,v+.17*S);g.stroke();
   ellipse(g,x,v,S*.038,S*.05,['#bb4685','#fca51b','#87c5de','#9e82ca'][j]);ellipse(g,x-S*.012,v-S*.022,S*.007,S*.013,'#ffffff99');g.restore()
  }
 }
}
function chapterDecor(g,w,h,t,i,u,venue){
 const S=Math.min(w,h),x=w*(w>h?.265:.5),y=h*(w>h?.187:.088);
 g.save();g.translate(x,y);g.scale(S,S);
 g.strokeStyle=g.fillStyle=['emerald','royal','nikah','punjabi'].includes(venue.bg)?'#f7d293':'#934825';
 g.lineWidth=.0027;
 const draw=1-smooth(Math.max(0,u-5.45)/.55);
 g.globalAlpha=.86*draw;
 const width=.125*smooth(u/.95);
 for(const side of [-1,1]){
  g.beginPath();g.moveTo(side*.048,0);g.lineTo(side*(.048+width),0);g.stroke();
  ellipse(g,side*(.048+width),0,.004,.004,g.fillStyle)
 }
 if(i===venue.last-1&&separateVenue(t)){
  g.translate(0,-.007*Math.sin(u*Math.PI)**2);
  g.beginPath();g.moveTo(0,.031);g.bezierCurveTo(-.087,-.05,.087,-.05,0,.031);g.stroke();
  ellipse(g,0,-.009,.007,.007,g.fillStyle)
 }else if(i===venue.last-1-Number(separateVenue(t))){
  g.strokeRect(-.029,-.022,.058,.048);
  g.fillRect(-.029,-.012,.058,.003);
  for(let a of [-1,1])g.fillRect(.016*a,-.029,.004,.014);
  for(let j=0;j<6;j++)g.fillRect((j%3-1)*.014-.002,Math.floor(j/3)*.012-.004,.005,.005)
 }else{
  g.rotate(u*.28);
  for(let j=0;j<8;j++){g.rotate(Math.PI/4);g.beginPath();g.ellipse(0,-.018,.006,.012,0,0,tau);g.stroke()}
  ellipse(g,0,0,.005,.005,g.fillStyle)
 }
 g.restore()
}
function chapterTabs(p){
 return chapters(p).map((label,i)=>`<button class="pill" data-scene="${i*6+1}">${esc(label)}</button>`).join('')
}
function syncChapters(){
 if(!grand(activeTemplate))return;
 pausePreview();elapsed=0;
 $('.scene-tabs').innerHTML=chapterTabs(draft);bindScenes();updateTimeline(0);drawFrame(0)
}
// Joint anchors in the 1254px ceremony atlas. Each segment has a rigid core
// and a soft boundary for skin, sleeve and jewellery attachment.
const armRigs=[
 [[353,236,299,188,16,17],[299,188,259,117,17,21],[108,318,163,377,16,15],[163,377,190,422,17,13]],
 [[825,263,807,204,14,13],[807,204,782,144,34,23],[918,258,918,200,15,12],[918,200,920,138,37,22],[1140,257,1084,295,11,14],[1084,295,1067,337,15,12]],
 [[100,733,64,820,20,23],[64,820,57,896,17,22],[57,896,61,923,17,18],
  [213,705,272,675,19,22],[272,675,322,625,17,19],[365,753,325,696,14,17],[325,696,341,640,13,15],[321,620,350,610,21,17]],
 [[818,802,901,788,17,16],[901,788,932,774,17,14],[1025,833,961,840,12,13],[961,840,926,840,12,11]]
];
const motionAreas=[[5,45,410,420],[725,17,522,546],[0,569,435,682],[718,594,353,647]];
// Each eye is located at its lash line, with local tilt and half-width.
// The Haldi couple and the wedding groom already have closed eyes.
const faces=[
 [[231,111,7,[[229,86,7,0,true]]],[372,125,8,[[377,102,7,.15,true]]]],
 [[865,104,13,[[842,88,7,-.42],[867,76,6,-.42]]],[987,98,9,[[984,75,6,-.28]]]],
 [[205,669,6,[[207,652,4,.38]]],[385,701,10,[[372,689,4,-.37],[391,682,5,-.37]]]],
 [[859,662,6,[[864,645,5,.5,true]]],[966,689,6,[[977,675,5,.47]]]]
];
const legs=[
 [[63,359,103,419,22,19],[103,419,135,427,10,12]],
 [[1189,342,1173,476,21,23],[1173,476,1204,528,24,21],[892,478,887,540,16,14],[940,480,939,538,17,13]],
 [[126,971,86,1060,24,24],[86,1060,45,1175,24,27],[45,1175,32,1205,20,19],
  [185,973,165,1070,22,19],[165,1070,155,1188,20,17],[155,1188,196,1206,15,17],[376,1187,396,1220,14,16]],
 [[770,1094,758,1193,15,13],[758,1193,793,1211,12,13]]
];
const startLeg=armRigs.map((r,k)=>r.push(...legs[k])-legs[k].length);
function legPose(k,u,rotate){
 const j=startLeg[k],a=(1-Math.cos(u*tau))/2,b=(1-Math.cos(u*Math.PI))/2;
 if(k===2){
  // Transfer the weight between steps. The trailing shoe flexes at the ankle.
  const l=Math.max(0,Math.sin(u*Math.PI))**2,r=Math.max(0,-Math.sin(u*Math.PI))**2;
  const knee=rotate(j,.035*l),ankle=rotate(j+1,.062*l,...knee);
  rotate(j+2,-.12*l,...ankle);
  const other=rotate(j+3,-.015*r),heel=rotate(j+4,-.024*r,...other);
  rotate(j+5,-.14*r,...heel);rotate(j+6,-.14*l)
 }else if(k===1){
  rotate(j+1,-.08*b,...rotate(j,-.025*b));rotate(j+2,.044*a);rotate(j+3,-.035*b)
 }else if(k===3){
  const shift=(1-Math.cos(u*tau/6))/2;
  rotate(j+1,-.075*shift,...rotate(j,.032*shift))
 }else{
  rotate(j+1,.05*b,...rotate(j,.021*b))
 }
}
function expression(layer,k,u,lids=false){
 const [ox,oy,w]=motionAreas[k],data=layer.out.data,src=layer.src;
 function patch(cx,cy,r,dx,dy){
  for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++){
   const z=Math.max(0,1-((x-cx)**2+(y-cy)**2)/(r*r))**2;
   if(!z)continue;
   const p=(y-oy)*w+x-ox,X=x-ox-dx*z,Y=y-oy-dy*z;
   const i=Math.floor(X),j=Math.floor(Y),a=X-i,b=Y-j;
   for(let c=0;c<4;c++){
    const n=(j*w+i)*4+c;
    data[p*4+c]=(src[n]*(1-a)+src[n+4]*a)*(1-b)+(src[n+w*4]*(1-a)+src[n+w*4+4]*a)*b
   }
  }
 }
 faces[k].forEach(([x,y,r,eyes],i)=>{
  const joy=(1-Math.cos(u*tau/3+i*1.8+k))*.5;
  if(!lids)for(const side of [-1,1])patch(x+side*r,y-side*(k===1||k===2&&i===1?r*.35:0),r*1.2,side*joy*.11*r,-joy*.21*r);
  const blink=Math.max(0,1-Math.abs(((u+1.4*i+.32*k)%3)-1.55)/.15);
  for(const [ex,ey,size,tilt,closed] of eyes){
   if(!lids)patch(ex,ey-size*1.24,size*1.32,0,-joy*size*.22);
   if(!lids||closed)continue;
   const ctx=layer.ctx;
   if(blink>.01){
    const lid=smooth(blink);
    ctx.save();ctx.translate(ex-ox,ey-oy);ctx.rotate(tilt);ctx.globalAlpha=lid;
    const n=((ey-oy-Math.ceil(size*.74))*w+ex-ox)*4;
    ctx.fillStyle='rgb('+src[n]+','+src[n+1]+','+src[n+2]+')';
    ctx.beginPath();ctx.ellipse(0,0,size*1.22,size*.64,0,0,tau);ctx.fill();
    ctx.strokeStyle='#401e1b';ctx.lineWidth=size*.26;ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(0,size*.54,size,0);ctx.stroke();ctx.restore()
   }
  }
 })
}
const jointCache=[];
function jointLayer(img,k){
 if(jointCache[k])return jointCache[k];
 const [x,y,w,h]=motionAreas[k],canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(typeof ctx.getImageData!=='function'||!img.naturalWidth)return;
 ctx.drawImage(img,-x,-y);
 const out=ctx.getImageData(0,0,w,h),src=out.data.slice(),points=[];
 const bounds=armRigs[k].map(([a,b,c,d,r,f])=>[Math.min(a,c)-r-f,Math.max(a,c)+r+f,Math.min(b,d)-r-f,Math.max(b,d)+r+f]);
 for(let v=0;v<h;v++)for(let u=0;u<w;u++){
  const X=x+u,Y=y+v;
  let inside=false;for(const box of bounds)if(X>=box[0]&&X<=box[1]&&Y>=box[2]&&Y<=box[3]){inside=true;break}
  if(!inside)continue;
  let sum=0;const weights=[];
  for(const [a,b,c,d,r,f] of armRigs[k]){
   const box=bounds[weights.length];if(X<box[0]||X>box[1]||Y<box[2]||Y>box[3]){weights.push(0);continue}
   const dx=c-a,dy=d-b,t=Math.max(0,Math.min(1,((X-a)*dx+(Y-b)*dy)/(dx*dx+dy*dy)));
   let weight=smooth((r+f-Math.hypot(X-a-t*dx,Y-b-t*dy))/f);
   // Keep adjacent faces, hair and jacket panels anchored.
   if(weights.length>=startLeg[k]){if(k===2&&a<130)weight*=smooth((132-X)/24);if(k===2&&a>=150&&a<300)weight*=smooth((Y-995)/55)}else if(k===0&&Y<167)weight*=smooth((X-248)/13);
   if(k===1&&Y<200)weight*=smooth((Math.abs(X-845)-48)/13);
   if(k===2&&weights.length<startLeg[k]){
    if(a>=213&&Y<713)weight*=smooth((X-221+(Y-670)*.42)/21);
    if(a<213)weight*=smooth((110-X-(Y-820)*.24)/17);
    if(a>=325)weight*=smooth((365-X+Math.max(0,Y-710)*.7)/16);
   }
   sum+=weight;weights.push(weight)
  }
  if(!sum)continue;
  points.push(u,v);
  weights.forEach((z,j)=>{if(z)points.push(j,z/Math.max(1,sum))});points.push(-1)
 }
 return jointCache[k]={ctx,canvas,out,src,points:new Float32Array(points),frame:-1}
}
// Solve a two-link chain at the shared grip without changing bone lengths.
function elbowAt(ax,ay,bx,by,cx,cy,x,y){
 const l=Math.hypot(bx-ax,by-ay),r=Math.hypot(cx-bx,cy-by),d=Math.hypot(x-ax,y-ay);
 const along=(l*l-r*r+d*d)/(2*d),normal=Math.sign((cx-ax)*(by-ay)-(cy-ay)*(bx-ax))*Math.sqrt(Math.max(0,l*l-along*along));
 return [ax+((x-ax)*along-(y-ay)*normal)/d,ay+((y-ay)*along+(x-ax)*normal)/d]
}
function poseArms(k,u){
 const bones=armRigs[k],matrices=[],[ox,oy]=motionAreas[k];
 const phase=u*Math.PI,beat=Math.sin(phase),lift=(1-Math.cos(phase))/2;
 function rotate(j,angle,x=bones[j][0],y=bones[j][1]){
  const [a,b,c,d]=bones[j],cs=Math.cos(angle),sn=Math.sin(angle);
  matrices[j]=[cs-1,sn,a-ox-cs*(x-ox)-sn*(y-oy),b-oy+sn*(x-ox)-cs*(y-oy)];
  return [x+(c-a)*cs-(d-b)*sn,y+(c-a)*sn+(d-b)*cs]
 }
 function bend(j,a,b){rotate(j+1,a+b,...rotate(j,a))}
 if(k===0){
  bend(0,-.033*lift,-.048*lift);bend(2,-.025*beat,-.055*beat)
 }else if(k===1){
  bend(0,.038*lift,.052*lift);bend(2,-.029*lift,-.048*lift);bend(4,.033*lift,.073*lift)
 }else if(k===2){
  const wrist=rotate(1,.09*lift,...rotate(0,.062*lift));rotate(2,.09*lift+.18*beat,...wrist);
  const x=346-6*lift,y=609+6*lift;
  for(const j of [3,5]){
   const [a,b,c,d]=bones[j],[ex,ey]=elbowAt(a,b,c,d,346,609,x,y);
   rotate(j,Math.atan2(ey-b,ex-a)-Math.atan2(d-b,c-a));
   rotate(j+1,Math.atan2(y-ey,x-ex)-Math.atan2(609-d,346-c),ex,ey)
  }
  rotate(7,0,321+x-346,620+y-609)
 }else{
  const raise=(1-Math.cos(u*tau/6))/2;
  bend(0,-.043*raise,-.032*raise);bend(2,.042*raise,.036*raise)
 }
 legPose(k,u,rotate);return matrices
}
function drawCeremony(g,img,k,u,sx,sy,sw,sh,left,top,scale){
 const layer=jointLayer(img,k);
 if(!layer){g.drawImage(img,sx,sy,sw,sh,left,top,sw*scale,sh*scale);return}
 const [x,y,w,h]=motionAreas[k],frame=Math.floor(u*24);
 const {ctx,canvas,out,src,points}=layer;
 if(layer.frame!==frame){
  const matrices=poseArms(k,frame/24),dst=out.data;
  for(let p=0;p<points.length;){
   const a=points[p++],b=points[p++];let U=a,V=b;
   while(points[p]!==-1){
    const m=matrices[points[p++]],z=points[p++];
    U+=z*(m[0]*a+m[1]*b+m[2]);V+=z*(-m[1]*a+m[0]*b+m[3])
   }
   p++;
   U=Math.max(0,Math.min(w-1.001,U));V=Math.max(0,Math.min(h-1.001,V));
   const ix=U|0,iy=V|0,fx=U-ix,fy=V-iy;
   let n=(iy*w+ix)*4,o=(b*w+a)*4;
   for(let c=0;c<4;c++,n++,o++)dst[o]=(src[n]*(1-fx)+src[n+4]*fx)*(1-fy)+(src[n+w*4]*(1-fx)+src[n+w*4+4]*fx)*fy
  }
  expression(layer,k,frame/24);ctx.putImageData(out,0,0);expression(layer,k,frame/24,true);layer.frame=frame
 }
 // Composite at native resolution to avoid seams when the camera moves.
 if(!layer.full){
  const full=document.createElement('canvas');full.width=sw;full.height=sh;
  layer.full=full;layer.paint=full.getContext('2d');layer.paint.drawImage(img,sx,sy,sw,sh,0,0,sw,sh)
 }
 layer.paint.clearRect(x-sx,y-sy,w,h);layer.paint.drawImage(canvas,x-sx,y-sy);
 g.drawImage(layer.full,left,top,sw*scale,sh*scale)
}

function heritageFilm(g,w,h,t,p,time){
 const s=Math.max(0,time)%duration(t,p),i=Math.floor(s/6),u=s%6;
 const scene=stage(t,p,i),{kind,bg,last,e}=scene;
 const words=tr(p.language),wide=w>h,S=Math.min(w,h),x=w*(wide?.265:.5),y=h*(wide?.48:.254);
 const lines=i===0?[words.invite,p.names,p.headline]:i===1?[p.hosts,p.message]:e?['✦  '+String(i-1).padStart(2,'0')+'  ✦',e.title||'Celebration',e.when,e.where]:i===last?[words.rsvp,p.names,p.rsvp||p.hosts]:separateVenue(t)&&i===last-1?[words.venue,p.venue,timeLabel(p.time)]:separateVenue(t)?[words.date,formatDate(p.date),timeLabel(p.time),p.headline]:[p.names,p.headline,formatDate(p.date)+' · '+timeLabel(p.time),p.venue];
 const daylight=!['royal','emerald','nikah','punjabi'].includes(bg),ink=daylight?'#65243a':'#fff1cf';
 const progress=smooth(u/6),zoom=1.02+.105*(i%2?1-progress:progress);
 g.save();g.clearRect(0,0,w,h);
 g.drawImage(assetCache[bg]||assetCache[backdrop(t)],(w-w*zoom)*(.35+.3*progress),(h-h*zoom)*.55,w*zoom,h*zoom);
 g.save();g.translate(x,y);g.scale(w*(wide?.32:.57),h*(wide?.46:.26));
 const haze=g.createRadialGradient(0,0,0,0,0,1),tone=daylight?'#fff1d9':'#200e1d';
 haze.addColorStop(0,tone+'ef');haze.addColorStop(.63,tone+'ba');haze.addColorStop(1,tone+'00');g.fillStyle=haze;g.fillRect(-1,-1,2,2);g.restore();
 const img=assetCache.utsav;
 if(kind<0||!img)storyScene(g,w,h,t,s,wide);
 else{
  const [sx,sy,sw,sh]=[[0,0,635,566],[640,0,614,566],[0,568,661,686],[669,568,585,686]][kind];
  const k=Math.min(w*(wide?.45:.935)/sw,h*(wide?.78:.554)/sh)*(.93+.07*progress);
  const cx=w*(wide?.74:.5),base=h*.975;
  ellipse(g,cx,base-S*.01,sw*k*.44,S*.021,'#33120c48');
  drawCeremony(g,img,kind,u,sx,sy,sw,sh,cx-sw*k/2,base-sh*k,k)
 }
 sceneEffects(g,w,h,t,s);chapterDecor(g,w,h,t,i,u,scene);
 for(let j=0;j<18;j++){
  const q=(s/6+j*.618)%1,a=j*4.2+q*tau,px=w*(.5+(j%2?-1:1)*(.417+.06*Math.cos(a)));
  if(kind===2||i===1)star(g,px,h*(1-q),S*.014*Math.sin(Math.PI*q),'#ffe391');
  else ellipse(g,px,h*q,S*.006,S*.014,kind===0?'#ef9400bf':'#d84b7199',a)
 }
 const photo=i===1&&photoCache[p.photo],max=w*(wide?.39:.74);
 if(photo){
  const r=S*.069,cy=y-h*.09,scale=2*r/Math.min(photo.width,photo.height);
  g.save();g.beginPath();g.arc(x,cy,r,0,tau);g.clip();g.drawImage(photo,x-photo.width*scale/2,cy-photo.height*scale/2,photo.width*scale,photo.height*scale);g.restore()
 }
 const rows=lines.filter(Boolean).map((v,j)=>{
  const size=Math.min(S*(j===1&&i!==1?.088:.043),h*(j===1&&i!==1?.075:.04));
  const font=(j===1?'italic ':'')+size+'px Georgia,serif';g.font=font;
  return {size,font,pieces:wrapLines(g,v,max,3)}
 });
 const total=rows.reduce((a,r)=>a+r.size*(r.pieces.length*1.21+.45),0);
 g.save();g.translate(x,y+(photo?h*.063:0));const fit=Math.min(1,h*(wide?.48:photo?.155:.283)/total);g.scale(fit,fit);
 g.textAlign='center';g.textBaseline='top';let top=-total/2;
 rows.forEach(({size,font,pieces},j)=>{
  const opacity=time===0?1:smooth((u-.17*j)/.7)*smooth((6-u)/.48);
  g.globalAlpha=opacity;g.font=font;g.fillStyle=j===1&&p.color!==t.txt?p.color:ink;
  for(const v of pieces){g.fillText(v,0,top+(1-opacity)*S*.04,max);top+=1.21*size}top+=size*.45
 });g.restore();
 if(time>0&&i===0&&u<1.25&&t.category.includes("Wedding"))doors(g,w,h,smooth(u/1.25),t);
 else if(time>0&&(u<.48||u>5.52)){
  g.globalAlpha=1-smooth(Math.min(u,6-u)/.48);g.fillStyle='#fff2cf';g.fillRect(0,0,w,h)
 }
 g.restore()
}

function palaceFrame(g,w,h,t,p,time){
 if(grand(t))return heritageFilm(g,w,h,t,p,time);
 const pair=assetCache.pair;
 const sec=Math.max(0,time)%12,beat=Math.floor(sec/3),u=sec%3,wide=w>h,compact=w/h>.68;
 const S=Math.min(w,h),gold='#a56923';
 g.save();g.clearRect(0,0,w,h);
 const lens=1+.035*(1-Math.cos(sec*Math.PI/6));
 const width=w*lens,height=h*lens;
 g.drawImage(assetCache[backdrop(t)],(w-width)/2,(h-height)*.58,width,height);
 const still=time===0;
 const words=tr(p.language),events=(p.events||[]).filter(e=>e.title||e.when||e.where);
 const blocks=[
  [words.invite,p.names,p.headline],
  [words.date,formatDate(p.date),timeLabel(p.time),p.venue],
  events.length?events.slice(0,4).map(e=>[e.title,e.when,e.where].filter(Boolean).join(' · ')):[p.hosts,p.message],
  [words.rsvp,p.names,p.rsvp?'RSVP · '+p.rsvp:'We look forward to celebrating with you.']
 ];
 const tx=wide?w*.31:w*.5,ty=h*(wide?.46:compact?.263:.264),tw=w*(wide?.4:.69);
 const lines=blocks[beat].filter(Boolean),limit=h*(wide?.38:compact?.278:.28);
 const selected=beat===2&&events.length?-1:1;
 const light=parseInt(p.color.slice(1,3),16)>185&&parseInt(p.color.slice(3,5),16)>160;
 const ink=p.color;
 g.save();g.translate(tx,ty);g.scale(tw*.89,limit*.96);
 const glow=g.createRadialGradient(0,0,0,0,0,1);
 const shade=light?'#1c0f20':'#fff5df';
 glow.addColorStop(0,shade+'df');glow.addColorStop(.57,shade+'c3');glow.addColorStop(1,shade+'00');
 g.fillStyle=glow;g.fillRect(-1,-1,2,2);g.restore();
 const palace=subjects[t.id]<0;
 if(!palace)storyScene(g,w,h,t,sec,wide);else{
 const settle=still?1:smooth((sec-.08)/1.85)*smooth((12-sec)/1.35);
 const drift=(1-settle)*S*.055;
 const size=Math.min(w*(wide?.41:.93),h*(wide?.73:compact?.5:.51))*(1+.035*Math.sin(sec*Math.PI/6));
 const cx=wide?w*.7:w*.5,foot=h*.98;
 const hand=cx,neck=foot-size*.665;
 for(const side of [-1,1]){
  const isLeft=side<0,dx=side*(drift-size*.044);
  const step=(1-settle)*Math.sin(sec*10+side);
  ellipse(g,cx+dx+side*size*.265,foot-size*.012,size*.215,size*.024,'#67220436');
  g.save();g.translate(cx+dx,foot-size*.009*Math.abs(step));
  g.rotate(step*.012);
  g.beginPath();
  if(isLeft){g.moveTo(-size,-size);g.lineTo(0,-size);g.lineTo(0,-size*.24);g.lineTo(size*.05,0);g.lineTo(-size,0)}
  else{g.moveTo(0,-size);g.lineTo(size,-size);g.lineTo(size,0);g.lineTo(size*.05,0);g.lineTo(0,-size*.24)}
  g.closePath();g.clip();g.drawImage(pair,-size*.5,-size,size,size);g.restore()
 }
 if(settle>.96)star(g,hand,neck,size*(.013+.009*Math.sin(sec*5)),'#fff6bf');
 }
 if(p.photo&&photoCache[p.photo]&&beat===2){
  const r=S*.076;g.save();g.beginPath();g.arc(tx,ty-limit*.37,r,0,tau);g.clip();
  const pic=photoCache[p.photo],k=2*r/Math.min(pic.width,pic.height);
  g.drawImage(pic,tx-pic.width*k/2,ty-limit*.37-pic.height*k/2,pic.width*k,pic.height*k);g.restore()
 }
 const hasPhoto=beat===2&&p.photo&&photoCache[p.photo];
 let rows=lines.map((line,i)=>{
  const large=i===selected&&beat!==2;
  let fs=Math.min(S*(large?.089:beat===2?.046:.039),limit*(large?.32:.155));
  const family=large?'Georgia,serif':'Georgia,serif';
  g.font=fs+'px '+family;
  const pieces=wrapLines(g,line,tw,large?2:3);
  return {fs,family,pieces,large}
 });
 const total=rows.reduce((v,r)=>v+r.fs*(1.19*r.pieces.length+.45),0);
 const k=Math.min(1,limit*(hasPhoto?.55:1)/total);
 let y=ty-total*k/2+(hasPhoto?limit*.185:0);
 rows.forEach(({fs,family,pieces,large},i)=>{
  fs*=k;
  const show=still?1:smooth((u-i*.105)/.46)*smooth((3-u)/.3);
  g.save();g.globalAlpha=show;g.translate(tx,y+(1-show)*S*.045);
  g.font=(large?'italic ':'')+fs+'px '+family;g.textAlign='center';g.textBaseline='top';
  g.fillStyle=large?ink:light?'#fff5de':'#672437';g.shadowColor=light?'#281128':'#ffefd9';g.shadowBlur=5;
  pieces.forEach((piece,j)=>g.fillText(piece,0,j*fs*1.19,tw));
  g.restore();y+=fs*(1.19*pieces.length+.45)
 });
 if(palace)for(let i=0;i<25;i++){
  const q=(sec*(i%2?1/6:1/12)+i*.618)%1,angle=i*3.49+q*tau;
  const x=w*(.5+(i%2?-1:1)*(.4+.085*Math.cos(angle))+.035*Math.sin(i+q*12));
  ellipse(g,x,(q*1.14-.07)*h,S*(.003+.004*Math.abs(Math.cos(angle))),S*.013,i%3?'#c12b548f':'#f0958299',angle)
 }
 if(palace&&!still&&sec<1.05)doors(g,w,h,smooth(sec/1.05),t);
 if(palace&&!still&&sec>11.45)doors(g,w,h,smooth((12-sec)/.55),t);
 g.restore()
}
function palaceProduct(t){
 chosenTrack="none";
 document.title=t.name+' · SNERA video invitation';
 const p=fresh(t);
 app.innerHTML=`<section class="wrap palace-page"><div class="palace-film"><canvas id="film" width="720" height="1280" aria-label="Animated ${esc(t.category)} invitation"></canvas><button class="btn small" id="filmPlay">Pause</button></div><div class="palace-info"><a href="#templates" class="text-link">← All templates</a><p class="eyebrow" style="margin:26px 0 12px">${esc(t.category)} invitation</p><h1>${esc(t.name)}</h1><p>${esc(t.style)} · ${esc(t.language)}. ${rituals(t).includes('Haldi')?'Follow the couple from Haldi to the wedding garlands. Choose a scene or select music to play the full invitation.':'Choose a scene to preview it. Customize your message, photo, event schedule and music.'}</p>${grand(t)?'<div class="scene-tabs" style="justify-content:flex-start;margin-bottom:14px">'+chapters(p).map((label,i)=>'<button class="pill" data-jump="'+i+'">'+esc(label)+'</button>').join('')+'</div>':''}<label for="track">Preview music</label><select class="field" id="track"><option value="none">Muted</option><option value="grace">Grace</option><option value="festive">Festive</option><option value="dream">Dream</option></select><a class="btn" id="editFilm" href="#editor/${t.id}">Customize this invitation</a><p class="smalltext muted">${duration(t,p)} seconds · ${chapters(p).length} scenes · ${esc(t.language)}</p></div></section><style>.palace-page{display:grid;grid-template-columns:minmax(240px,390px) minmax(280px,435px);gap:6vw;justify-content:center;align-items:center;padding:36px 0 52px}.palace-film{position:relative;margin:auto;width:min(100%,40vh);border-radius:18px;overflow:hidden;box-shadow:0 12px 36px #69341538}.palace-film canvas{display:block;width:100%;height:auto}.palace-film button{display:block;margin:8px auto}.palace-info h1{font-size:clamp(36px,5vw,62px);line-height:1.05}.palace-info p{margin:18px 0}.palace-info select{margin:7px 0 18px}.palace-info .btn{width:100%}@media(max-width:700px){.palace-page{display:flex;flex-direction:column;gap:20px;padding:18px 5%}.palace-film{width:min(80vw,33vh)}.palace-info{width:100%}}</style>`;
 const el=$('#film'),g=el.getContext('2d'),button=$('#filmPlay'),track=$('#track');
 let running=!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,begin=performance.now(),at=0,cycle=0;
 function audio(){stopAudio();if(track.value!=='none')playSound(track.value,duration(t,p))}
 function loop(now){
  if(!el.isConnected)return;
  if(running){at=Math.max(0,now-begin)/1000;if(Math.floor(at/duration(t,p))>cycle){cycle=Math.floor(at/duration(t,p));audio()}}
  if(grand(t))for(const b of jump)b.classList.toggle('active',Number(b.dataset.jump)===Math.floor(at%duration(t,p)/6));
  paintFrame(g,720,1280,t,p,at);
  if(running)sampleFrame=requestAnimationFrame(loop)
 }
 function restart(){running=true;begin=performance.now();cycle=at=0;button.textContent='Pause';audio();cancelAnimationFrame(sampleFrame);sampleFrame=requestAnimationFrame(loop)}
 const jump=$$('[data-jump]');
 jump.forEach(b=>{b.disabled=true;b.onclick=()=>{
  cancelAnimationFrame(sampleFrame);stopAudio();running=false;
  const start=Number(b.dataset.jump)*6;
  at=start+1.4;button.textContent='Replay';
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){loop(performance.now());return}
  const origin=performance.now();
  function excerpt(now){
   if(!el.isConnected)return;
   at=start+.6+Math.max(0,now-origin)/1000;
   if(at>=start+5.4){at=start+5.3;loop(now);return}
   loop(now);sampleFrame=requestAnimationFrame(excerpt)
  }
  excerpt(origin)
 }});
 button.onclick=()=>{if(running){running=false;stopAudio();button.textContent='Replay'}else restart()};
 track.onchange=()=>{chosenTrack=track.value;restart()};
 if(!running)button.textContent='Play';
 loadAssets(t,p).then(()=>{if(!el.isConnected)return;jump.forEach(b=>b.disabled=false);cancelAnimationFrame(sampleFrame);begin=performance.now();loop(begin)})
}

function paintFrame(g,w,h,t,p,seconds=0){
 if(ready(t))return palaceFrame(g,w,h,t,p,seconds);

 const sec=Math.max(0,Math.min(11.999,seconds)),phase=Math.min(3,Math.floor(sec/3)),local=sec-phase*3,land=w>h,scale=Math.min(w,h)/720,base=land?h:w,words=tr(p.language),im=assetCache[t.art];g.save();g.clearRect(0,0,w,h);g.fillStyle=t.bg;g.fillRect(0,0,w,h);const kind=themeFor(t);if(im)cover(g,im,w,h,1.05+.05*Math.sin(sec*Math.PI/6));const dark=p.color==='#ffffff'||p.color==='#fff3d5'||t.art==='royal'||t.art==='emerald';let grad=g.createRadialGradient(w/2,h*.48,1,w/2,h*.48,Math.max(w,h)*.57);grad.addColorStop(0,dark?'#22160e77':'#fff9edb0');grad.addColorStop(.72,dark?'#22160e0c':'#fff9ed00');grad.addColorStop(1,'#00000000');g.fillStyle=grad;g.fillRect(0,0,w,h);
 g.strokeStyle=p.color||t.txt;g.globalAlpha=.65;g.lineWidth=1.5*scale;g.strokeRect(24*scale,24*scale,w-48*scale,h-48*scale);g.strokeRect(31*scale,31*scale,w-62*scale,h-62*scale);g.globalAlpha=1;
 decor(g,w,h,t,sec,kind,phase);
 shower(g,w,h,t,sec,kind);
 const still=seconds===0;
 const fade=still?1:smooth(local/.36)*smooth((3-local)/.32);
 g.save();g.globalAlpha=fade;g.fillStyle=p.color||t.txt;g.shadowColor=dark?'#1e130b80':'#fff9f0a0';g.shadowBlur=8*scale;
 const x=w/2,maxW=w*.77;let y;
 const entry=still?0:1-smooth(local/.72);
 g.translate(x,h*.46);g.scale(1-entry*.12,1-entry*.12);g.translate(-x,-h*.46);
 let row=0;
 function reveal(g,txt,x,y,...args){
  const lag=Math.min(4,row++)*.08;
  const z=still?1:smooth((local-lag)/.48);
  g.save();g.globalAlpha*=z;
  g.translate(phase%2?(row%2?-1:1)*w*.16*(1-z):0,phase%2?0:h*.065*(1-z));
  const end=drawText(g,txt,x,y,...args);g.restore();return end
 }
 if(phase===0){let cy=h*(land?.25:.32);reveal(g,'✦',x,cy-45*scale,32*scale,maxW);if(p.photo&&photoCache[p.photo]){const pi=photoCache[p.photo],r=base*.115,py=h*(land?.28:.28);g.save();g.beginPath();g.arc(x,py,r,0,Math.PI*2);g.clip();const sc=Math.max(2*r/pi.width,2*r/pi.height);g.drawImage(pi,x-pi.width*sc/2,py-pi.height*sc/2,pi.width*sc,pi.height*sc);g.restore();g.strokeStyle=p.color;g.lineWidth=4*scale;g.beginPath();g.arc(x,py,r+3*scale,0,Math.PI*2);g.stroke();cy=py+r+40*scale}
 y=reveal(g,words.invite,x,cy,22*scale,maxW,'center',2,'Arial');y+=16*scale;y=reveal(g,p.names||'Your name(s)',x,y,66*scale,maxW,'center',3,'Georgia',1.06);y+=12*scale;reveal(g,p.headline,x,y,29*scale,maxW,'center',2,'Arial');
 }else if(phase===1){y=h*.35;y=reveal(g,words.date,x,y,27*scale,maxW,'center',2,'Arial');y+=15*scale;y=reveal(g,formatDate(p.date),x,y,51*scale,maxW,'center',2);y+=9*scale;y=reveal(g,timeLabel(p.time),x,y,25*scale,maxW,'center',1,'Arial');y+=24*scale;y=reveal(g,words.venue,x,y,22*scale,maxW,'center',1,'Arial');reveal(g,p.venue,x,y+10*scale,32*scale,maxW,'center',3);
 }else if(phase===2){if(p.events?.length){const events=p.events.filter(e=>e.title||e.when||e.where);y=h*(events.length>2?.15:.25);y=reveal(g,'CELEBRATION SCHEDULE',x,y,23*scale,maxW,'center',2,'Arial')+15*scale;for(const e of events.slice(0,4)){y=reveal(g,e.title||'Celebration',x,y,(events.length>2?26:32)*scale,maxW,'center',1)+3*scale;y=reveal(g,[e.when,e.where].filter(Boolean).join(' · '),x,y,(events.length>2?18:20)*scale,maxW,'center',1,'Arial')+14*scale}}else{y=h*.36;y=reveal(g,p.hosts,x,y,38*scale,maxW,'center',3);y+=14*scale;reveal(g,p.message,x,y,32*scale,maxW,'center',5)}}
 else {y=h*.36;y=reveal(g,words.rsvp,x,y,23*scale,maxW,'center',2,'Arial')+16*scale;y=reveal(g,p.names,x,y,49*scale,maxW,'center',2)+15*scale;y=reveal(g,p.rsvp?'RSVP · '+p.rsvp:'We look forward to celebrating with you.',x,y,27*scale,maxW,'center',3,'Arial');reveal(g,'✦',x,y+20*scale,26*scale,maxW)}
 g.restore();
 if(!still){
  if(kind==='palace')doors(g,w,h,smooth(sec/1.1)*smooth((12-sec)/.55),t);
  const edge=Math.min(local,3-local);
  if(edge<.32 && sec>.34 && sec<11.65){
   const at=(local<.32?local:local-3)/.32;
   g.globalAlpha=.72*(1-Math.abs(at));g.fillStyle=kind==='party'?'#fff0fa':'#fff2cb';
   g.beginPath();g.moveTo(w*(at+.15),0);g.lineTo(w*(at+1.15),0);g.lineTo(w*(at+.85),h);g.lineTo(w*(at-.15),h);g.closePath();g.fill()
  }
 }
 g.restore()}
function drawFrame(sec){if(!ctx||!canvas||!draft||!activeTemplate)return;paintFrame(ctx,canvas.width,canvas.height,activeTemplate,draft,sec)}
function updateTimeline(sec){const len=duration(activeTemplate,draft),unit=grand(activeTemplate)?6:3;const fill=$('#timelineFill'),code=$('#timeCode');if(fill)fill.style.width=(sec/len*100)+'%';if(code)code.textContent='0:'+String(Math.floor(sec)).padStart(2,'0')+' / 0:'+len;$$('[data-scene]').forEach(b=>b.classList.toggle('active',Math.floor(Number(b.dataset.scene)/unit)===Math.min(len/unit-1,Math.floor(sec/unit))))}
function startPreview(silent=false){if(recording)return;if(!canvas)return;playing=true;elapsed=0;startAt=performance.now();$('#playPreview').textContent='Ⅱ Pause preview';if(!silent)playSound(draft.music);function tick(now){if(!playing)return;elapsed=Math.max(0,now-startAt)/1000;if(elapsed>=duration(activeTemplate,draft)){pausePreview();elapsed=0;drawFrame(0);updateTimeline(0);return}drawFrame(elapsed);updateTimeline(elapsed);renderId=requestAnimationFrame(tick)}renderId=requestAnimationFrame(tick)}
function pausePreview(){playing=false;cancelAnimationFrame(renderId);stopAudio();const p=$('#playPreview');if(p)p.textContent='▶ Play preview'}
function stopAudio(){try{previewAudio?.pause();previewAudio=null;previewAudioCtx?.close();previewAudioCtx=null}catch{}}
const melodies={grace:[60,64,67,72,69,67,64,62,60,64,67,72,74,72,69,67],festive:[60,64,67,64,69,67,72,69,67,64,62,65,69,65,67,72],dream:[72,76,79,84,81,79,76,74,72,79,76,84,81,76,79,72]};
function synth(ac,dest,style,len=12){const notes=melodies[style]||melodies.grace,interval=len>12?.5:.68,now=ac.currentTime+.08;for(let i=0;i<Math.ceil(len/interval);i++){let note=notes[(len>12?i%12:i)%notes.length]+(len>12&&i%12===0?-12:0);const osc=ac.createOscillator(),gain=ac.createGain();osc.type=style==='festive'?'triangle':'sine';osc.frequency.value=440*Math.pow(2,(note-69)/12);gain.gain.setValueAtTime(.0001,now+i*interval);gain.gain.exponentialRampToValueAtTime(style==='festive'?.13:.10,now+i*interval+.06);gain.gain.exponentialRampToValueAtTime(.0001,now+i*interval+.7);osc.connect(gain);gain.connect(dest);osc.start(now+i*interval);osc.stop(now+i*interval+.75)}}
async function playSound(style,len=duration(activeTemplate,draft)){if(style==='none')return;try{if(style==='upload'&&draft.musicData){previewAudio=new Audio(draft.musicData);previewAudio.volume=.7;previewAudio.play().catch(()=>{});return}previewAudioCtx=new (window.AudioContext||window.webkitAudioContext)();await previewAudioCtx.resume();synth(previewAudioCtx,previewAudioCtx.destination,style,len)}catch{}}
let cancelExport;
async function exportPreview(){
 if(recording){cancelExport?.();return}
 const btn=$('#exportSample'),info=$('#exportNote'),p=structuredClone(draft),t=activeTemplate,len=duration(t,p);
 const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;
 const mime=window.MediaRecorder&&['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
 if(!mime||!out.captureStream){info.textContent='Video recording is unavailable here. Use the PNG option or try a different browser.';return}
 pausePreview();recording=true;
 let stream,ac,rec,raf,done=false,source,timer;
 const parts=[],view=out.getContext('2d'),label=btn.textContent;
 function cleanup(message){
  if(done)return;done=true;recording=false;cancelExport=null;cancelAnimationFrame(raf);clearTimeout(timer);
  document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',cancel);
  if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(x=>x.stop());ac?.close().catch(()=>{});
  btn.textContent=label;info.textContent=message
 }
 function cancel(){cleanup('Recording cancelled.')}
 function hide(){if(document.hidden)cancel()}
 cancelExport=cancel;document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',cancel);
 btn.textContent='Cancel recording';info.textContent='Preparing your preview…';
 try{
  if(p.music!=='none'){ac=new AudioContext();await ac.resume();if(done)return}
  await loadAssets(t,p);if(done)return;
  if(!ready(t)||settings(t).some(key=>!assetCache[key])||(p.photo&&!photoCache[p.photo]))throw Error('Artwork unavailable');
  stream=out.captureStream(24);
  if(ac){
   const dest=ac.createMediaStreamDestination();stream.addTrack(dest.stream.getAudioTracks()[0]);
   if(p.music==='upload'&&p.musicData){
    source=ac.createBufferSource();source.buffer=await ac.decodeAudioData(Uint8Array.from(atob(p.musicData.split(',')[1]),ch=>ch.charCodeAt(0)).buffer);
    if(done)return;source.loop=true;source.connect(dest)
   }else synth(ac,dest,p.music,len)
  }
  rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  rec.onerror=()=>cleanup('Recording failed. Try a different browser.');
  rec.onstop=()=>{
   if(done)return;
   if(!parts.length)return cleanup('No video was recorded. Try another browser.');
   const type=rec.mimeType||mime,url=URL.createObjectURL(new Blob(parts,{type})),a=document.createElement('a');
   a.href=url;a.download='SNERA-'+t.id+'-preview.'+(type.includes('mp4')?'mp4':'webm');a.textContent='Save recorded preview';
   cleanup('Your preview is ready. ');info.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},300000)
  };
  rec.start();source?.start();const start=performance.now();
  timer=setTimeout(cancel,(len+15)*1000);
  function tick(now){
   if(done)return;
   try{
    const sec=Math.max(0,now-start)/1000;
    if(sec>=len){rec.stop();return}
    paintFrame(view,out.width,out.height,t,p,sec);
    view.save();view.font='bold 17px sans-serif';view.fillStyle='#24152cbb';view.fillRect(10,10,180,31);view.fillStyle='white';view.fillText('SNERA · PREVIEW',21,32);view.restore();
    const msg='Recording · '+Math.ceil(len-sec)+'s left. Keep this tab visible.';
    if(info.textContent!==msg)info.textContent=msg;
    raf=requestAnimationFrame(tick)
   }catch{cleanup('Recording interrupted. Please retry.')}
  }
  tick(start)
 }catch{cleanup('Could not record this preview. Check your audio or try another browser.')}
}

function downloadBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function safeName(){return (draft.names||'invitation').normalize('NFKD').replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'invitation'}
function downloadStill(){pausePreview();if(ready(activeTemplate)){const pic=document.createElement("canvas");pic.width=canvas.width;pic.height=canvas.height;palaceFrame(pic.getContext("2d"),pic.width,pic.height,activeTemplate,{...draft,headline:[draft.headline,formatDate(draft.date),timeLabel(draft.time),draft.venue].filter(Boolean).join(" · ")},0);pic.toBlob(b=>{if(b)downloadBlob(b,safeName()+".png")},"image/png");return}const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;const g=out.getContext('2d'),w=out.width,h=out.height,t=activeTemplate,p=draft,sc=Math.min(w,h)/720,tw=w*.8,xx=w/2,words=tr(p.language);g.fillStyle=t.bg;g.fillRect(0,0,w,h);const im=assetCache[t.art];if(im)cover(g,im,w,h);g.fillStyle=p.color==='#fff3d5'||p.color==='#ffffff'?'#21160e55':'#fff7e77a';g.fillRect(0,0,w,h);g.fillStyle=p.color;g.strokeStyle=p.color;g.lineWidth=2*sc;g.strokeRect(27*sc,27*sc,w-54*sc,h-54*sc);let y=h*.18;y=drawText(g,words.invite,xx,y,22*sc,tw,'center',2,'Arial')+14*sc;y=drawText(g,p.names,xx,y,55*sc,tw,'center',2)+7*sc;y=drawText(g,p.headline,xx,y,29*sc,tw,'center',2)+21*sc;y=drawText(g,formatDate(p.date)+' · '+timeLabel(p.time),xx,y,27*sc,tw,'center',2,'Arial')+15*sc;y=drawText(g,p.venue,xx,y,30*sc,tw,'center',2)+14*sc;if(p.rsvp)drawText(g,'RSVP: '+p.rsvp,xx,y,22*sc,tw,'center',2,'Arial');out.toBlob(b=>{if(b){downloadBlob(b,safeName()+'.png');toast('Invitation image downloaded')}else toast('Could not export image')},'image/png')}
let sampleFrame=0;function previewTemplate(id){if(illustrated(findTemplate(id))){location.hash=productPath(findTemplate(id));return}cancelAnimationFrame(sampleFrame);let t=findTemplate(id),p=fresh(t);modal(headModal(t.name)+`<div style="display:flex;justify-content:center;background:#eee6dc;padding:14px;border-radius:12px"><canvas id="sampleCanvas" width="540" height="960" style="height:min(45vh,390px);max-width:100%;border-radius:8px"></canvas></div><p>${esc(t.category)} · ${esc(t.style)} · 12-second animated invite</p><div class="modal-actions"><button class="btn outline" id="sampleReplay">Replay preview</button><a class="btn" href="#editor/${t.id}" id="sampleEdit">Customize this design</a></div>`);const can=$('#sampleCanvas');let g=can.getContext('2d');let start=performance.now();function animate(now){if(!can.isConnected)return;let s=(now-start)/1000;s=s%12;paintFrame(g,540,960,t,p,s);sampleFrame=requestAnimationFrame(animate)}loadAssets(t,p).then(()=>{if(can.isConnected){start=performance.now();sampleFrame=requestAnimationFrame(animate)}});$('#sampleReplay').onclick=()=>{cancelAnimationFrame(sampleFrame);start=performance.now();sampleFrame=requestAnimationFrame(animate)};$('#sampleEdit').onclick=closeModal}
function globalSearch(){modal(headModal('Find an invitation')+'<div class="search" style="max-width:none"><input id="modalSearch" aria-label="Search templates" placeholder="Try wedding, birthday, floral…"></div><div class="search-results" id="searchResults"></div>');const inp=$('#modalSearch');function results(){const s=inp.value.trim().toLowerCase();const data=templates.filter(t=>[t.name,t.category,t.style,t.language].some(v=>v.toLowerCase().includes(s))).slice(0,8);$('#searchResults').innerHTML=data.length?data.map(t=>`<a href="#editor/${t.id}" class="search-result"><img src="${imagePath(t.art)}" alt=""><div><strong>${esc(t.name)}</strong><small>${esc(t.category)} · ${esc(t.language)}</small></div></a>`).join(''):'<p>No matching designs.</p>';$$('.search-result').forEach(a=>a.onclick=closeModal)}inp.oninput=results;results();inp.focus()}
function route(){cancelExport?.();cancelAnimationFrame(sampleFrame);pausePreview();canvas=ctx=null;draft=null;activeTemplate=null;closeModal();$('#mainnav').classList.remove('open');$('#occasionMenu').hidden=true;let h=location.hash.slice(1)||'home',parts=h.split('/'),page=parts[0],id;try{id=decodeURIComponent(parts[1]||'')}catch{id=''}
 if(['wedding','design'].includes(page)&&templates.some(t=>t.id===id&&illustrated(t))){palaceProduct(findTemplate(id));window.scrollTo(0,0);return}if(page==='editor'){if(!templates.some(t=>t.id===id)){app.innerHTML='<div class="wrap page empty"><h2>Template unavailable</h2><a class="btn" href="#templates">Explore templates</a></div>';return}openEditor(id);document.title='Customize your invitation · SNERA';window.scrollTo(0,0);return}if(page==='project'){window.InviteCommerce.openProject(id);return}if(['account','orders','admin','reset','projects','pricing','privacy','terms'].includes(page)){window.InviteCommerce.renderPage(page,id);window.scrollTo(0,0);return}
 app.innerHTML=page==='home'?home():page==='templates'?catalog():page==='category'?catalog(id):page==='projects'?projects():page==='pricing'?pricing():page==='help'?faq():page==='privacy'||page==='terms'?legal(page):home();if(page==='templates'||page==='category')bindCatalog();document.title=(page==='home'?'Invitations made for your story':page==='category'?id+' invitations':page.charAt(0).toUpperCase()+page.slice(1))+' · SNERA Invitations';window.scrollTo(0,0)}
document.addEventListener('click',e=>{const el=e.target.closest('[data-preview],[data-duplicate],[data-delete],[data-billing],[data-plan]');if(!el)return;if(el.dataset.preview)previewTemplate(el.dataset.preview);if(el.dataset.duplicate)window.InviteCommerce.duplicate(el.dataset.duplicate);if(el.dataset.delete)window.InviteCommerce.removeProject(el.dataset.delete);if(el.dataset.billing){billing=el.dataset.billing;window.InviteCommerce.renderPage('pricing')}if(el.dataset.plan)window.InviteCommerce.buyPlan(el.dataset.plan)});
$('#occasionMenu').innerHTML=allCats.slice(1).map(c=>`<a href="#category/${encodeURIComponent(c)}">${esc(c)}</a>`).join('');$('#occasionToggle').onclick=()=>$('#occasionMenu').hidden=!$('#occasionMenu').hidden;$('#mobileMenu').onclick=()=>$('#mainnav').classList.toggle('open');$('#searchOpen').onclick=globalSearch;window.addEventListener('hashchange',route);window.addEventListener('pagehide',pausePreview);window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!recording)closeModal()});window.addEventListener('DOMContentLoaded',()=>window.InviteCommerce.init());

// Only render onscreen samples. Free their pixel buffers when they leave the viewport.
function installMotion(){
 if(!('IntersectionObserver' in window))return;
 const visible=new Map(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,last=0,paused=reduce.matches;
 const control=document.createElement('button');
 control.className='btn outline small';control.type='button';control.id='motionToggle';
 const label=()=>control.textContent=paused?'Play animations':'Pause animations';
 label();control.style.cssText='position:fixed;bottom:14px;left:14px;z-index:9;background:#fffaf3;box-shadow:0 3px 16px #0002;font-size:12px';document.body.append(control);
 function tick(now){
  frame=0;
  if(paused||document.hidden||!visible.size||document.querySelector('#sampleCanvas'))return;
  if(now-last>55){
   last=now;
   for(const [el,item] of visible){
    if(!el.isConnected){visible.delete(el);continue}
    if(illustrated(item.t)?!ready(item.t):!assetCache[item.t.art])continue;
    const seconds=((now-item.start)/1000+item.offset)%duration(item.t,item.p);
    paintFrame(item.g,el.width,el.height,item.t,item.p,seconds);
    el.style.opacity='1'
   }
  }
  frame=requestAnimationFrame(tick)
 }
 function wake(){if(!frame&&visible.size&&!paused&&!document.hidden)frame=requestAnimationFrame(tick)}
 const observer=new IntersectionObserver(entries=>{
  for(const {target:el,isIntersecting} of entries){
   if(!isIntersecting||!el.isConnected){
    visible.delete(el);el.style.opacity='0';el.width=el.height=1;continue
   }
   const t=findTemplate(el.dataset.motion),p=fresh(t);
   const ratio=el.parentElement.getBoundingClientRect();
   el.width=Math.max(360,Math.min(720,Math.round(ratio.width*(window.devicePixelRatio||1))));el.height=Math.round(el.width*(ratio.height/ratio.width||1.5));
   const offset=el.closest('.hero-card.main')?0:(t.variant%4)*.35;
   visible.set(el,{t,p,offset,start:performance.now(),g:el.getContext('2d')});
   loadAssets(t,p).then(()=>{
    if(!visible.has(el))return;
    paintFrame(el.getContext('2d'),el.width,el.height,t,p,0);el.style.opacity='1';wake()
   })
  }
  wake()
 },{threshold:.08});
 const tracked=new Set();
 function scan(){
  for(const el of tracked)if(!el.isConnected){observer.unobserve(el);tracked.delete(el);visible.delete(el)}
  for(const el of document.querySelectorAll('canvas[data-motion]'))if(!tracked.has(el)){tracked.add(el);observer.observe(el)}
  control.style.display=tracked.size?'inline-flex':'none';wake()
 }
 control.addEventListener('click',()=>{paused=!paused;label();wake()});
 reduce.addEventListener?.('change',e=>{paused=e.matches;label();wake()});
 document.addEventListener('visibilitychange',wake);
 new MutationObserver(scan).observe(app,{childList:true,subtree:true});
 new MutationObserver(wake).observe(document.querySelector('#modalRoot'),{childList:true});
 scan()
}
window.addEventListener('DOMContentLoaded',installMotion);

function bindScenes(){$$('[data-scene]').forEach(b=>b.onclick=()=>{pausePreview();elapsed=Number(b.dataset.scene);drawFrame(elapsed);updateTimeline(elapsed);$$('[data-scene]').forEach(x=>x.classList.toggle('active',x===b))});}
