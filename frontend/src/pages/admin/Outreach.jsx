import React,{useEffect,useState} from 'react';
import API from '../../utils/api';

const root='/admin/growth/outreach';
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const money=n=>'₹'+(n/100).toLocaleString('en-IN');
const due=r=>r.due && r.due<=today();
const blocked=r=>r.stage==='Do not contact';
const normal=s=>s.toLowerCase().replace(/t[- ]?shirts?/g,'tshirt').replace(/[^a-z0-9]+/g,' ').trim();
export function matches(r,products){
 const terms=new Set(normal(r.latest||r.interest).split(' ').filter(x=>x.length>2&&!['and','the','for','want','with','custom'].includes(x)));
 return products.map(p=>({p,score:[...terms].filter(w=>normal(p.name).includes(w.replace(/s$/,''))).length}))
   .filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,4).map(x=>x.p);
}
function Editor({r,products,run,busy}){
 const picks=matches(r,products);
 const draftFor=p=>'Hi '+r.name+', '+(r.source==='Website'?'thanks for contacting SNERA. ':'I’m reaching out from SNERA. ')+
  (p?'Would '+p.name+' suit your plans? https://snera.in/product/'+encodeURIComponent(p.slug)+' ':'We offer personalised gifts and custom apparel. ')+
  (r.stage==='New'?'May I share options and a quote for your preferred quantity and date?':'Would you like a revised quote or any changes to the design?')+'\nSNERA · https://snera.in';
 const [draft,write]=useState(r.proposal||draftFor(picks[0]));
 const [channel,choose]=useState(r.email?'email':'phone');
 const [permission,allow]=useState(false);
 const [link,open]=useState('');
 const clear=()=>{open('');allow(false)};
 if(blocked(r)) return <p>Contact blocked. No outreach or reminders.</p>;
 return <>
 <p>{r.phone} {r.email} · {r.proposal?<a href={r.source} target="_blank" rel="noreferrer">View source ↗</a>:r.source}</p>
 <p>{r.segment? r.segment+" · ":""}{r.interest}</p>{r.latest&&<p>Latest enquiry · {r.latest}</p>}
 <form className="gr-row" onSubmit={e=>{e.preventDefault();run(r,Object.fromEntries(new FormData(e.currentTarget)))}}>
 <label>Stage<select name="stage" defaultValue={r.stage}>{['New','Contacted','Interested','Quoted','Closed','Do not contact'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Follow up (IST)<input type="date" name="due" defaultValue={r.due}/></label>
 <label>Verified order<input name="orderNumber" placeholder="SNR…" defaultValue={r.orderNumber}/></label>
 <label>Notes<input name="notes" maxLength={500} defaultValue={r.notes}/></label>
 <button disabled={busy}>Save progress</button></form>
 <small>Do not contact permanently blocks outreach. Link an order only if you confirmed the sale came from this contact.</small>
 <h3>Review message</h3>
 {r.proposal&&<><p>Suggested offer only. Verify the listing and permission before contact.</p><button disabled={busy} onClick={()=>{clear();write(r.proposal)}}>Restore tailored draft</button></>}
 <p>Catalogue matches by keyword. Choose one to replace the draft.</p>
 <div className="gr-buttons">{picks.map(p=><button disabled={busy} key={p.slug} onClick={()=>{clear();write(draftFor(p))}}>{p.name} · ₹{p.price}</button>)}
 <button disabled={busy} onClick={()=>{clear();write(draftFor(null))}}>General introduction</button></div>
 <textarea disabled={busy} aria-label="Message draft" rows={6} value={draft} maxLength={1200} onChange={e=>{clear();write(e.target.value)}}/>
 {r.callOnly?<p>Phone only · Review the draft as a call script. Verify permission before calling.</p>:<>
 <div className="gr-row"><select disabled={busy} aria-label="Channel" value={channel} onChange={e=>{clear();choose(e.target.value)}}>
 {r.email&&<option value="email">Email</option>}{r.phone&&<option value="phone">WhatsApp</option>}</select>
 <label><input type="checkbox" disabled={busy} checked={permission} onChange={e=>{open('');allow(e.target.checked)}}/> I have permission to contact this recipient on this channel.</label>
 <button disabled={busy||!permission||!draft.trim()} onClick={()=>run(r,{action:'approve',permission,channel,draft},open)}>Approve draft</button>
 {link&&<a href={link} target="_blank" rel="noreferrer">Open {channel==='email'?'email':'WhatsApp'} draft ↗</a>}</div>
 <small>Send manually in your app, then save the stage as Contacted. Approval alone sends nothing.</small>
 </>}
 </>;
}
export default function Outreach(){
 const [data,set]=useState({rows:[],products:[]});
 const [busy,wait]=useState(false),[error,warn]=useState(''),[query,search]=useState(''),[focus,select]=useState(''),[only,filter]=useState(false);
 async function load(){
   wait(true);warn('');
   try{set((await API.get(root)).data)}catch{warn('Could not load outreach. Refresh to retry.')}finally{wait(false)}
 }
 useEffect(()=>{load()},[]);
 async function run(r,body,open){
   wait(true);warn('');
   try{
     const {data:res}=await API.post(root+(r?'/'+r._id:''),{...body,version:r?.version});
     if(open){
       set(old=>({...old,rows:old.rows.map(item=>item._id===r._id?{...item,version:res.version,approvedAt:res.approvedAt}:item)}));
       const msg=encodeURIComponent(res.draft);
       open(res.channel==='email'?'mailto:'+res.email+'?subject=SNERA&body='+msg:'https://wa.me/91'+res.phone+'?text='+msg);
     }else{
       if(!r){search('');filter(false);setReview(false)}
       select('');await load();
     }
   }catch(e){warn(e.response?.data?.error||'Could not save. Refresh and try again.')}finally{wait(false)}
 }
 const {rows,products,discovery}=data;
 const [segment,setSegment]=useState('');
 const searching=discovery?.status==='searching';
 useEffect(()=>{
   if(!searching)return;
   const timer=setTimeout(load,5000);
   return ()=>clearTimeout(timer);
 },[data,searching]);
 async function find(){
   wait(true);warn('');select('');search('');filter(false);setReview(true);
   try{
     await API.post(root+'/discover',{segment},{timeout:20000});
     await load();
   }catch(e){warn(e.response?.data?.error||'Search could not start. Refresh to check.')}
   finally{wait(false)}
 }
 const coverage=new Map();
 for(const p of products)for(const name of p.collections||[])coverage.set(name,(coverage.get(name)||0)+1);
 const [review,setReview]=useState(false);
 const pending=r=>r.proposal&&!r.approvedAt&&r.stage==='New';
 const visible=rows.filter(r=>(!segment||r.segment===segment)&&(!review||pending(r)||focus===r._id)&&(!only||due(r))&&[r.name,r.phone,r.email,r.stage,r.interest,r.segment].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(!!due(b))-Number(!!due(a)));
 const stats=new Map();
 rows.forEach(r=>{const source=r.category==="research"?"ChatGPT research":r.proposal?"Directory":r.source.startsWith('http')?'Public research':r.source;const x=stats.get(source)||{count:0,paid:0};x.count++;if(r.net)x.paid++;stats.set(source,x)});
 return <section className="gr-box outreach">
 <h2>Customer outreach</h2>
 <p>{rows.length} contacts · {rows.filter(due).length} due · {rows.filter(r=>r.net).length} verified linked orders · {money(rows.reduce((s,r)=>s+r.net,0))} net</p>
 {data.more&&<p>Showing the latest 500 contacts only.</p>}
 {[...stats].sort((a,b)=>b[1].paid-a[1].paid).map(([s,x])=><small key={s}>{s} · {x.paid} linked sales / {x.count} contacts　</small>)}
 <article>
 <h3>Daily discovery</h3>
 <p>{products.length} eligible products · {coverage.size} groups. Products can appear in multiple groups. New drafts favour groups with fewer previous matches.</p>
 <label>Choose a collection to search or filter
 <select value={segment} onChange={e=>{setSegment(e.target.value);select('')}}>
 <option value="">All collections</option>
 {[...coverage].map(([name,n])=><option key={name} value={name}>{name} · {n} products · {rows.filter(r=>pending(r)&&r.segment===name).length} pending</option>)}
 </select></label>
 <p>From 9 AM IST · up to 10 new businesses per day · rotating Indian cities</p>
 <button className="gr-main" disabled={busy||searching} onClick={find}>{searching?'Searching…':'Find new prospects'}</button>
 <p>Search uses public listings and catalogue matching. Refresh only reloads saved contacts.</p>
 {discovery?<div role="status">
 <strong>{discovery.segment||'All collections'} · {discovery.city}</strong>
 <p>{new Date(discovery.started).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>
 {searching?'Checking the directory…':discovery.status==='retry'?'Search failed. Automatic retry in one hour.':discovery.status==='failed'?'Directory or import unavailable. Try again later.':
 discovery.checked===undefined?'Previous search · '+discovery.count+' added':
 discovery.checked+' suitable listings · '+discovery.duplicates+' duplicates · '+discovery.count+' new drafts'}
 {discovery.groups?.length>0&&<p>New drafts for {discovery.groups.join(', ')}</p>}
 </div>:<p>Waiting for the first scheduled search.</p>}
 <button aria-pressed={review} onClick={()=>{setReview(!review);filter(false);search('');select('')}}>Review new drafts ({rows.filter(r=>pending(r)&&(!segment||r.segment===segment)).length})</button>
 <p><small>Public listings © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors (ODbL)</a>. Drafts are local suggestions. No messages are sent automatically.</small></p>
 </article>
 <form className="gr-row" key={rows.length} onSubmit={e=>{e.preventDefault();run(null,Object.fromEntries(new FormData(e.currentTarget)))}}>
 {['name','email','interest','source','phone'].map((k,i)=><label key={k}>{['Name','Email','Product interest','Source','Phone'][i]}<input name={k} required={!i} type={k==='email'?'email':'text'}/></label>)}
 <button className="gr-main" disabled={busy}>Add contact</button></form>
 <div className="gr-row"><input type="search" placeholder="Search contacts" aria-label="Search contacts" value={query} onChange={e=>search(e.target.value)}/>
 <button aria-pressed={only} onClick={()=>filter(!only)}>Due today or earlier</button><button disabled={busy} onClick={()=>{select('');load()}}>Refresh</button></div>
 {error&&<p role="alert">{error}</p>}
 {!busy&&!visible.length&&<p>No matching contacts. New website enquiries with a phone number appear here.</p>}
 {visible.map(r=><article key={r._id}><button aria-expanded={focus===r._id} onClick={()=>select(focus===r._id?'':r._id)}>{r.name} · {r.category==="research"?"ChatGPT · ":""}{r.city?r.city+' · ':''}{pending(r)?'Review draft':r.stage} {r.segment&&' · '+r.segment} {r.due&&' · '+r.due} {r.net?money(r.net):''}</button>
 {focus===r._id&&<Editor r={r} products={products} run={run} busy={busy}/>}</article>)}
 </section>
}
