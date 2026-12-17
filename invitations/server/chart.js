'use strict';
const url='https://rss.marketingtools.apple.com/api/v2/in/music/most-played/50/songs.json';
function parseChart({feed}){
 if(feed?.country!=='in'||!Array.isArray(feed.results)||!Number.isFinite(Date.parse(feed.updated)))throw Error('Invalid chart');
 const songs=[];
 feed.results.forEach((s,i)=>{
  if(s.kind!=='songs'||!s.genres?.some(g=>g.genreId==='1263'||g.name==='Bollywood')||!/^https:\/\/music\.apple\.com\/in\//.test(s.url))return;
  songs.push({rank:i+1,title:String(s.name).slice(0,120),artist:String(s.artistName).slice(0,120),url:s.url});
 });
 return {updated:new Date(feed.updated).toISOString(),songs:songs.slice(0,10)};
}
let saved,expires=0,pending;
async function chart(){
 if(Date.now()<expires)return saved;
 if(!pending)pending=(async()=>{
  try{
   const response=await fetch(url,{signal:AbortSignal.timeout(6000),redirect:'error'});
   if(!response.ok)throw Error('Feed unavailable');
   saved=parseChart(await response.json());expires=Date.now()+3600000;
  }catch{expires=Date.now()+60000}
  finally{pending=null}
  return saved;
 })();
 return pending;
}
module.exports={chart,parseChart};
