import React, { useEffect, useState } from 'react';

export const cubeId = '6b37917891236b4771839e92';
export const cubeSlug = 'jai-shri-ram-hanuman-folding-photo-cube-keychain';
const poster = '/demos/hanuman-chalisa-cube-v3.jpg';
const animation = '/demos/hanuman-chalisa-cube-v3.gif';

export default function ChalisaCubeV3() {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
        !window.navigator.connection?.saveData) setPlaying(true);
  }, []);
  return <figure style={{margin:'16px auto',width:'100%',maxWidth:540}}>
    <img src={playing ? animation : poster} alt="Hanuman Chalisa V3 cube with a hinged lid, five photo panels and folding pages"
      width="540" height="384" loading="lazy" decoding="async"
      onError={() => { if (playing) {setPlaying(false); setFailed(true);} }}
      style={{display:'block',width:'100%',height:'auto',borderRadius:12,background:'#e0dad3'}}/>
    <figcaption style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',marginTop:8,fontSize:13,color:'#64402c'}}>
      <span>V3 · Mechanical prototype</span>
      <button type="button" onClick={()=>{ setFailed(false); setPlaying(p=>!p); }}
        style={{font:'inherit',fontWeight:600,color:'#742611',background:'#fff',border:'1px solid #dec9b8',borderRadius:20,padding:'8px 14px',cursor:'pointer'}}>
        {playing ? 'Stop animation' : failed ? 'Retry animation' : 'Play animation'}
      </button>
    </figcaption>
  </figure>;
}
