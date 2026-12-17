'use strict';
const crypto=require('node:crypto');
const languages=new Set(['English','Hindi','Gujarati','Marathi','Punjabi','Bengali','Tamil','Telugu','Kannada','Urdu','Malayalam','Odia','Assamese']);
const artNames=new Set(['royal','garden','emerald','baby','birthday','festival','rajasthani','bengali','punjabi','south','christian','nikah']);
const idPattern=/^[a-z0-9][a-z0-9-]{1,79}$/i;
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const safeText=(v,max=100)=>typeof v==='string'?v.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
const error=(status,message)=>Object.assign(new Error(message),{status});
const reqId=v=>{if(typeof v!=='string'||!idPattern.test(v))throw error(400,'Invalid identifier');return v};
function email(v){v=safeText(v,254).toLowerCase();if(!emailPattern.test(v))throw error(400,'Enter a valid email');return v}
function password(v){if(typeof v!=='string'||v.length<10||v.length>72||Buffer.byteLength(v)>72)throw error(400,'Password must contain 10 to 72 characters (max 72 UTF-8 bytes)');return v}
function decodeData(v,kind){
 if(!v)return null;if(typeof v!=='string')throw error(400,'Invalid '+kind+' data');
 const m=v.match(/^data:(image\/(?:jpeg|png|webp)|audio\/(?:mpeg|mp3|wav|x-wav|ogg|webm|mp4|aac|x-m4a));base64,([A-Za-z0-9+/=]+)$/);
 if(!m||!m[1].startsWith(kind+'/'))throw error(400,'Unsupported '+kind+' file type');
 const bytes=Buffer.from(m[2],'base64'),limit=kind==='image'?1_500_000:3_000_000;
 if(bytes.length===0||bytes.length>limit)throw error(400,kind+' exceeds the maximum size');
 if(bytes.toString('base64')!==m[2])throw error(400,'Malformed '+kind+' data');
 const type=m[1],b=bytes;
 const isJpeg=b.length>8&&b[0]===0xff&&b[1]===0xd8;
 const isPng=b.length>8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const isWebp=b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP';
 const audioFormats={'audio/mpeg':'mp3','audio/mp3':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'matroska','audio/mp4':'mov','audio/x-m4a':'mov','audio/aac':'aac'};
 const audioFormat=audioFormats[type];
 const valid=kind==='image'?(type==='image/jpeg'?isJpeg:type==='image/png'?isPng:isWebp):
 audioFormat==='mp3'?(b.subarray(0,3).toString()==='ID3'||b[0]===0xff&&(b[1]&0xe0)===0xe0):audioFormat==='wav'?(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WAVE'):
 audioFormat==='ogg'?b.subarray(0,4).toString()==='OggS':audioFormat==='matroska'?b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])):audioFormat==='mov'?b.subarray(4,8).toString()==='ftyp':
 audioFormat==='aac'?b[0]===0xff&&(b[1]&0xf0)===0xf0:false;
 if(!valid)throw error(400,'File content does not match the declared media format');
 return {mime:m[1],bytes,format:kind==='audio'?audioFormat:undefined};
}
function project(input,template){
 if(!input||typeof input!=='object'||Array.isArray(input))throw error(400,'Invalid project');
 const names=safeText(input.names,75);if(!names)throw error(400,'Enter the invitation title');
 const date=safeText(input.date,10);if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw error(400,'Invalid event date');
 const time=safeText(input.time,5);if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw error(400,'Invalid event time');
 const photo=input.photo||'',musicData=input.musicData||'';decodeData(photo,'image');decodeData(musicData,'audio');
 if(photo.length+musicData.length+(input.characterImages&&Array.isArray(input.characterImages)?input.characterImages.reduce((sum,s)=>sum+(typeof s==='string'?s.length:0),0):0)>7100000)throw error(400,'Use smaller photos or a shorter song');
 const lang=languages.has(input.language)?input.language:template.language;
 const out={templateId:template.id,names,headline:safeText(input.headline,60)||template.category,date,time,venue:safeText(input.venue,100),hosts:safeText(input.hosts,95),message:safeText(input.message,180),rsvp:safeText(input.rsvp,80),language:lang,color:/^#[0-9a-f]{6}$/i.test(input.color||'')?input.color:template.txt,format:['portrait','square','landscape'].includes(input.format)?input.format:'portrait',music:['none','grace','festive','dream','upload'].includes(input.music)?input.music:'grace',photo,musicData,events:[]};
 if(input.characterImages!=null){
  const list=input.characterImages;
  if(!Array.isArray(list)||list.length>3||!require('./scenes').grand(template))throw error(400,'Choose up to three character images');
  for(const image of list){
   if(!image||decodeData(image,'image').bytes.length>450000)throw error(400,'Character image too large');
  }
  out.characterImages=list;
 }
 if(input.characterId!=null){
  if(typeof input.characterId!=='string'||!require('./scenes').grand({id:input.characterId})||!require('./scenes').grand(template))throw error(400,'Invalid character');
  out.characterId=input.characterId;
 }
 if(out.music==='upload'&&!musicData)out.music='none';
 if(Array.isArray(input.events))out.events=input.events.slice(0,4).map(e=>({title:safeText(e?.title,50),when:safeText(e?.when,65),where:safeText(e?.where,65)})).filter(e=>e.title||e.when||e.where);
 return out;
}
function template(input,current={}){
 const v={...current,...input};const out={id:reqId(v.id),name:safeText(v.name,100),category:safeText(v.category,100),style:safeText(v.style,60),language:languages.has(v.language)?v.language:'English',names:safeText(v.names,75),art:artNames.has(v.art)?v.art:'royal',bg:/^#[0-9a-f]{6}$/i.test(v.bg)?v.bg:'#672936',txt:/^#[0-9a-f]{6}$/i.test(v.txt)?v.txt:'#fff3d5',duration:undefined,active:v.active!==false};
 if(!out.name||!out.category||!out.names)throw error(400,'Template name, category and sample title are required');
 out.duration=require('./scenes').duration(out);
 if(v.pricePaise!==undefined&&v.pricePaise!==null){if(!Number.isSafeInteger(v.pricePaise)||v.pricePaise<100||v.pricePaise>1e7)throw error(400,'Invalid price');out.pricePaise=v.pricePaise}return out;
}
const digest=v=>crypto.createHash('sha256').update(v).digest('hex');
function verifyHmac(data,signature,secret){if(!secret||typeof signature!=='string'||!(/^[0-9a-f]{64}$/i.test(signature)))return false;const expected=crypto.createHmac('sha256',secret).update(data).digest();return crypto.timingSafeEqual(expected,Buffer.from(signature,'hex'))}
module.exports={languages,artNames,safeText,error,reqId,email,password,decodeData,project,template,digest,verifyHmac};
