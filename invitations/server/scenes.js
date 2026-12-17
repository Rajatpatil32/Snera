'use strict';
const portraits={"royal-vows":[0,0],"blush-bloom":[18,1],"emerald-elegance":[0,2],"heritage-wedding":[0,3],"garden-wedding":[1,0],"nikah":[1,1],"ring-affair":[1,2],"golden-promise":[1,3],"enchanted-rings":[2,0],"birthday-dream":[2,1],"little-party":[2,2],"birthday-royal":[2,3],"little-miracle":[3,0],"moon-and-stars":[18,2],"godh-bharai":[3,2],"date-in-bloom":[3,3],"mark-the-date":[4,0],"reception":[4,1],"mehndi":[4,2],"haldi":[4,3],"roka":[18,3],"anniversary":[5,1],"naming":[5,2],"house":[5,3],"mundan":[6,0],"thread":[6,1],"inauguration":[6,2],"retirement":[6,3],"annaprashan":[7,0],"cradle":[7,1],"rajput-saga":[7,2],"bengali-shubho":[7,3],"punjabi-phulkari":[8,0],"tamil-temple":[8,1],"south-indian":[8,2],"christian-garden":[8,3],"nikah-noor":[9,0],"hindi-royal":[9,1],"gujarati-ganesh":[9,2],"marathi-mangal":[9,3],"buddhist-mandala":[10,0],"hindu-mandap":[19,3],"mayra":[10,2],"chandla":[10,3],"kanku":[19,0],"jal":[19,1],"sakharpuda":[11,2],"gol-dhana":[11,3],"baat-pakki":[12,0],"seemantham":[12,1],"simant":[12,2],"godh":[12,3],"ear-piercing":[13,0],"half-saree":[13,1],"announcement":[13,2],"dhoti":[13,3],"dhund":[19,2],"chhathi":[14,1],"upnayan":[14,2],"anniversary-gold":[14,3],"roka-punjabi":[15,0],"reception-luxe":[15,1],"divine-light":[15,2],"festive-glow":[15,3],"janmashtami":[16,0],"rath-yatra":[16,1],"teej":[16,2],"onam":[16,3],"ganesh":[17,0],"mata":[17,1],"akhand":[17,2],"pooja":[17,3],"diwali":[18,0]};
function poseFor(t,p,i){
 if(i===0)return 0;
 const event=p.events[i-2];
 if(rituals(t).includes('Haldi')){
  if(i===1)return p.events.some(v=>/haldi|mehndi|pithi|हल्दी|मेहंदी/i.test(v.title))?2:1;
  if(i===duration(t,p)/6-1)return 2;
  if(!event&&i===p.events.length+2)return 0;
  if(/sangeet|dance|संगीत/i.test(event?.title))return 2;
  if(/haldi|pithi|हल्दी|meh[n]?di|henna|मेहंदी/i.test(event?.title))return 1;
 }
 return i%3
}
const backdrop=t=>t.id==='roka-punjabi'?'christian':t.id==='diwali'?'royal':t.id==='divine-light'?'south':t.id==='rajput-saga'?'rajasthani':t.id==='royal-vows'?'court':t.id==='house'?'festival':t.art==='garden'?'christian':t.art;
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
function settings(t){
 const custom={
 'royal-vows':['court','royal','court','court'],
 'blush-bloom':['christian','christian','rajasthani','christian'],
 'emerald-elegance':['emerald','nikah','emerald','emerald'],
 'garden-wedding':['christian','south','christian','court'],
 'rajput-saga':['rajasthani','festival','rajasthani','royal'],
 'punjabi-phulkari':['punjabi','festival','punjabi','court'],
 'hindi-royal':['royal','rajasthani','royal','royal'],
 'gujarati-ganesh':['festival','south','festival','festival'],
 'marathi-mangal':['rajasthani','festival','rajasthani','festival'],
 'hindu-mandap':['festival','bengali','festival','south']
 };
 if(custom[t.id]){
  const palettes={'royal-vows':'emerald','blush-bloom':'court','emerald-elegance':'royal','garden-wedding':'rajasthani','rajput-saga':'court','hindi-royal':'court','gujarati-ganesh':'rajasthani','marathi-mangal':'south'};
  if(palettes[t.id])custom[t.id][3]=palettes[t.id];
  return custom[t.id]
 }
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
 const e=p.events[i-2],sets=settings(t),last=duration(t,p)/6-1;
 const title=e?.title||'';
 let kind=-1;
 const familiar=t.id==='heritage-wedding';
 if(familiar){
  if(i===2&&/haldi|pithi|हल्दी/i.test(title))kind=0;
  else if(i===3&&/meh[n]?di|henna|मेहंदी/i.test(title))kind=1;
  else if(i===4&&/sangeet|dance|संगीत/i.test(title))kind=2;
  else if(!e&&i===2+p.events.length)kind=familiar?3:({haldi:0,mehndi:1,reception:2})[t.id]
 }
 const bg=kind>=0?locations[kind]:sets[i===0?0:i===1?1:i===last?3:e?(i%3)+1:i===last-1&&separateVenue(t)?1:2];
 return {kind,bg,last,e}
}

function grand(t){return Object.hasOwn(portraits,t.id)}
function scenePlan(t,p){
 const events=p.events||[];
 if(events.length>4)throw Error('Too many events');
 const data={...p,events};
 return Array.from({length:duration(t,data)/6},(_,i)=>{
  const [book,column]=portraits[Object.hasOwn(portraits,p.characterId)?p.characterId:t.id];
  const {bg,e,last}=stage(t,data,i);
  return {book,column,row:poseFor(t,data,i),bg,e,last};
 });
}
module.exports={grand,scenePlan,duration,rituals,separateVenue};
