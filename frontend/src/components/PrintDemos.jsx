import React, { useRef, useState } from 'react';
import demos from '../data/printDemos.json';
import './PrintDemos.css';

export const bookSlug = demos.slug;

export function printVideoSchemas(bookOnly = false) {
  return (bookOnly ? [demos.book] : [demos.book,demos.printer]).map(clip => ({
    '@context':'https://schema.org', '@type':'VideoObject',
    name:clip.name, description:clip.description, duration:clip.duration,
    uploadDate:clip.uploadDate, thumbnailUrl:'https://snera.in/demos/'+clip.file+'.jpg',
    contentUrl:'https://snera.in/demos/'+clip.file+'.mp4'
  }));
}

function Clip({clip,onPlay}) {
  const [failed,setFailed]=useState(false);
  const path='/demos/'+clip.file;
  return <figure>
    <video controls playsInline muted preload="none" width="270" height="480"
      aria-label={clip.name} poster={path+'.jpg'} src={path+'.mp4'}
      onPlay={onPlay} onError={()=>setFailed(true)}>
      <a href={path+'.mp4'}>Open {clip.title}</a>
    </video>
    <figcaption>
      <span>{clip.time} · Silent video</span>
      <strong>{clip.title}</strong>
      <p>{clip.description}</p>
      {failed && <a href={path+'.mp4'}>Open video separately</a>}
    </figcaption>
  </figure>;
}

export default function PrintDemos({bookOnly=false}) {
  const playing=useRef(null);
  function play({currentTarget}) {
    if (playing.current && playing.current!==currentTarget) playing.current.pause();
    playing.current=currentTarget;
  }
  return <section id="print-videos" aria-label={bookOnly?'Mini book video':'Mini book and 3D printer videos'}
      className={'sn-print-demos'+(bookOnly?' sn-print-book':'')}>
    <Clip clip={demos.book} onPlay={play}/>
    {!bookOnly && <Clip clip={demos.printer} onPlay={play}/>}
    {!bookOnly && <p className="sn-print-note">The first video shows a customer’s finished mini book. The second shows a separate print in progress. The ₹150 ZIP contains digital files only. Check the digital previews for the supplied design.</p>}
  </section>;
}
