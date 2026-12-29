'use strict';

// Build-only super-resolution. Learn four subpixel luminance corrections from
// the same photograph at half scale. No stock artwork, generative fill,
// product swaps, text generation or colours learned from other merchandise.
const sharp = require('../../backend/node_modules/sharp');
const WEIGHTS = [77,150,29];
function luma(rgb,i) {
  return (WEIGHTS[0]*rgb[i]+WEIGHTS[1]*rgb[i+1]+WEIGHTS[2]*rgb[i+2])/256;
}
function grey(rgb) {
  const y=new Float32Array(rgb.length/3);
  for(let i=0;i<y.length;i++) y[i]=luma(rgb,3*i);
  return y;
}
// 3x3 neighbourhood around a low-resolution pixel. Group by local edge
// orientation and strength so the smooth-background filter never drives text.
function features(y,i,w,f) {
  const c=y[i];
  f[0]=y[i-w-1]-c; f[1]=y[i-w]-c; f[2]=y[i-w+1]-c;
  f[3]=y[i-1]-c;                     f[4]=y[i+1]-c;
  f[5]=y[i+w-1]-c; f[6]=y[i+w]-c; f[7]=y[i+w+1]-c;
  const x=f[4]-f[3],v=f[6]-f[1],s=Math.abs(x)+Math.abs(v);
  if(s<10) return 0;
  const dir=Math.abs(x)>2*Math.abs(v)?1:Math.abs(v)>2*Math.abs(x)?2:x*v>0?3:4;
  return dir+(s>65?4:0);
}
// Ridge regression for four output phases with the same normal matrix.
function solve(a,n) {
  if(n<96) return null;
  const penalty=n*28;
  for(let k=0;k<8;k++) a[k][k]+=penalty;
  for(let k=0;k<8;k++) {
    const pivot=a[k][k];
    for(let j=k;j<12;j++) a[k][j]/=pivot;
    for(let r=0;r<8;r++) if(k!==r) {
      const multiple=a[r][k];
      for(let j=k;j<12;j++) a[r][j]-=multiple*a[k][j];
    }
  }
  return a.map(row=>row.slice(8));
}
const phases = w=>[0,1,w,w+1];
function train(lo,base,target,w,h) {
  const stats=Array.from({length:9},()=>({n:0,a:Array.from({length:8},()=>new Float64Array(12))}));
  const f=new Float64Array(12), off=phases(w*2);
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){
    const row=stats[features(lo,y*w+x,w,f)];
    row.n++;
    for(let j=0;j<4;j++){
      const k=4*y*w+2*x+off[j];
      f[8+j]=Math.max(-16, Math.min(16,target[k]-base[k]));
    }
    for(let i=0;i<8;i++) for(let j=0;j<12;j++) row.a[i][j]+=f[i]*f[j];
  }
  return stats.map(({a,n})=>solve(a,n));
}
function apply(model,lo,out,w,h){
  const f=new Float64Array(8),off=phases(w*2);
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const weights=model[features(lo,y*w+x,w,f)];
    if(!weights) continue;
    for(let j=0;j<4;j++) {
      const k=3*(y*4*w+2*x+off[j]);
      let detail=0;
      for(let t=0;t<8;t++) detail+=weights[t][j]*f[t];
      // Keep colour channels together, bound corrections, never clip highlights.
      const correction=Math.round(Math.max(-7,-out[k],-out[k+1],-out[k+2],
        Math.min(7,255-out[k],255-out[k+1],255-out[k+2],detail*0.75)));
      for(let c=0;c<3;c++)out[k+c]+=correction;
    }
  }
}
async function render(input,generated){
  const meta=await sharp(input).metadata();
  if (meta.width*meta.height>4000000 || meta.pages>1) throw Error('Unexpected source dimensions');
  const {data,info:{width:w,height:h}}=await sharp(input).rotate().flatten({background:'#fff'}).toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const targetW=2*w, targetH=2*h;
  const ew=w-w%2,eh=h-h%2;
  const raw=(d,width,height)=>sharp(d,{raw:{width,height,channels:3}});
  const target=await raw(data,w,h).extract({left:0,top:0,width:ew,height:eh}).raw().toBuffer();
  const half=await raw(target,ew,eh).resize(ew/2,eh/2,{kernel:'lanczos3'}).raw().toBuffer();
  const base=await raw(half,ew/2,eh/2).resize(ew,eh,{kernel:'cubic'}).raw().toBuffer();
  const model=train(grey(half),grey(base),grey(target),ew/2,eh/2);
  const result=await raw(data,w,h).resize(targetW,targetH,{kernel:'cubic'}).raw().toBuffer();
  apply(model,grey(data),result,w,h);
  let file=raw(result,targetW,targetH);
  if (meta.hasAlpha) {
    // Use premultiplied interpolation at the silhouette. Only opaque areas
    // receive the luminance correction learned above.
    const rgba=await sharp(input).rotate().toColourspace('srgb').ensureAlpha()
      .resize(targetW,targetH,{kernel:'cubic'}).raw().toBuffer();
    for(let i=0;i<w*h*4;i++) if(rgba[4*i+3]===255) {
      for(let c=0;c<3;c++)rgba[4*i+c]=result[3*i+c];
    }
    file=sharp(rgba,{raw:{width:targetW,height:targetH,channels:4}});
  }
  // Retain provenance from the source. Restored preview sheets carry the
  // original generation disclosure even where an earlier crop lost it.
  if(meta.xmp)file=file.withXmp(meta.xmp.toString('utf8'));
  else if(generated)file=file.withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta>');
  return file.webp({quality:91,effort:3,smartSubsample:true}).toBuffer();
}
module.exports={render};
