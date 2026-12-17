'use strict';
// Original arrangements shared by browser playback and offline MP4 rendering.
function invitationScore(style,seconds){
 const parts={
  grace:[.5,[62,66,69,73,71,69,66,64,59,62,66,69,71,66,64,62,67,71,74,76,74,71,69,67,64,69,73,76,73,69,66,64],[50,47,43,45]],
  festive:[.375,[64,67,69,71,76,74,71,69,67,71,74,76,79,76,74,71,69,72,76,79,76,74,72,69,71,74,78,76,74,71,67,66],[40,43,45,47]],
  dream:[.75,[72,79,83,86,83,79,76,74,69,76,79,84,88,84,79,76,65,72,76,79,81,79,76,72,67,74,79,83,86,83,79,74],[48,45,41,43]]
 };
 const [step,notes,bass]=parts[style]||parts.grace,events=[];
 for(let i=0;i*step<seconds;i++){
  const root=bass[Math.floor(i/8)%4],note=notes[i%32];
  const add=(pitch,offset,length,volume)=>events.push([i*step+offset,440*2**((pitch-69)/12),length,volume]);
  add(note,0,step*1.85,i%4===0?.16:.115);
  add(note+12,.012,step*.9,.032);
  if(i%4===0){add(root,0,step*4,.108);add(root+7,step,step*3,.06)}
  if(i%2===0)add(root+12,step*.5,step*1.4,.05);
  if(style==='festive')add(i%2?50:38,0,.14,.12);
 }
 return events;
}
if(typeof module!=='undefined')module.exports=invitationScore;
