import React from 'react';
import './snera-loader.css';
export default function SneraLoader({label='Loading products…', skeleton=false, compact=false}) {
 return <div className={"snera-loading"+(compact?" snera-loading-compact":"")} role="status" aria-live="polite" aria-busy="true">
   <div className="snera-loading-brand"><span aria-hidden="true">SNERA</span><div className="snera-loading-line" aria-hidden="true"/><small>{label}</small></div>
   {skeleton && <div className="snera-loading-grid" aria-hidden="true">{Array.from({length:4},(_,i)=><div key={i}><div className="snera-loading-photo"/><div className="snera-loading-text"/><div className="snera-loading-text short"/></div>)}</div>}
 </div>;
}
