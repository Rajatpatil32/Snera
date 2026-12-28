const {test}=require('node:test');
const assert=require('node:assert/strict');
const {details}=require('../server/weddings');
const themes=require('../public/wedding/themes');
const fs=require('node:fs');
const path=require('node:path');
test('validate design, plan, gallery and audio for each wedding',async()=>{
 const photo='data:image/jpeg;base64,'+(await require('sharp')({create:{width:40,height:40,channels:3,background:'pink'}}).jpeg().toBuffer()).toString('base64');
 for(const [theme,{sample}] of Object.entries(themes)){
  const audio='data:audio/mpeg;base64,'+fs.readFileSync(path.join(__dirname,'../public/wedding',theme+'.mp3')).toString('base64');
  const photos=Object.fromEntries(Array.from({length:6},(_,i)=>[i,photo]));
  for(const plan of ['website','premium','custom']){
   const d=await details({...sample,photos,audio},plan);
   assert.equal(d.theme,theme);assert.equal(Object.keys(d.photos).length,6);assert.equal(d.audio,audio);
  }
  for(const bad of [{theme:'__proto__'},{theme:'missing'},{theme:[]},{audio},{photos},{event1:''},{when0:''},{date:'2027-02-29'}])await assert.rejects(details({...sample,...bad},'basic'));
 }
});

test('the wedding collection offers direct customisation and a WhatsApp enquiry without tier cards',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/weddings.html'),'utf8');
 assert.doesNotMatch(html,/data-plan=|#plans|Self-service|Premium/);
 assert.match(html,/<p class="website-price"><b>₹1,599<\/b> per website · One-time payment/);
 assert.match(html,/Preview any design for free/);
 assert.ok(html.includes('/wedding-websites/preview.js'));
 assert.match(html,/wa\.me\/919009651839/);
 for(const key of ['royal',...Object.keys(themes)])assert.ok(html.includes('data-do=choose data-id="'+key+'"'));
});
