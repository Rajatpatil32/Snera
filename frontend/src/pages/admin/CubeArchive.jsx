import React, {useEffect, useState} from 'react';
import API from '../../utils/api';
import ChalisaCubeV3, {cubeId} from '../../components/ChalisaCubeV3';

const url = '/products/admin/' + cubeId + '/cube-v3';
export default function CubeArchive() {
  const [info,setInfo] = useState(null);
  const [file,setFile] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(()=>{
    let active = true;
    API.get(url).then(({data})=>{ if (active) setInfo(data); })
      .catch(()=>{ if (active) setError('Could not check the V3 ZIP. Reload to check again.'); });
    return ()=>{active=false;};
  },[]);
  async function transfer() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (info.ready) {
        const {data} = await API.get(url+'/download',{responseType:'blob'});
        if (data.size !== info.bytes) throw Error();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(data); a.download = info.file;
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      } else {
        const {data} = await API.post(url,file,{headers:{'Content-Type':'application/zip'}});
        if (!data.ready) throw Error();
        setInfo(data); setFile(null);
      }
    } catch (e) {
      setError(e.response?.data?.error || 'Transfer failed. Reload to verify the stored file.');
    } finally {setBusy(false);}
  }
  return <section className="admin-card" aria-label="Hanuman Chalisa cube V3">
    <h3>V3 · Store and STL preview</h3>
    <ChalisaCubeV3/>
    <p>Private print files · 0.4 mm nozzle · Admin only</p>
    {info?.ready && <p role="status" style={{overflowWrap:'anywhere'}}>Verified · {info.file} · 16 STL files and 4 3MF plates</p>}
    {info?.ready === false && <label>Choose the original V3 ZIP
      <input type="file" accept=".zip" disabled={busy} style={{display:'block',maxWidth:'100%',margin:'12px 0'}}
        onChange={e=>setFile(e.target.files[0])}/>
    </label>}
    {info && <button className="admin-btn" type="button" disabled={busy || (!info.ready && !file)} onClick={transfer}
      style={{padding:'10px 16px',borderRadius:6,background:'#342315',color:'white',cursor:'pointer'}}>
      {busy ? 'Checking…' : info.ready ? 'Download verified V3 ZIP' : 'Attach private V3 ZIP'}
    </button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
