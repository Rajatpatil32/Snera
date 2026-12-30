'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('public fit-test sample has a closed, consistently oriented mesh and expected dimensions',()=>{
 const file=fs.readFileSync(path.join(__dirname,'../frontend/public/downloads/snera-5mm-fit-test.stl'),'utf8');
 const vertices=[...file.matchAll(/vertex\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)/g)].map(m=>m.slice(1).map(Number));
 assert.equal(vertices.length,1152);
 const edges=new Map();
 for(let i=0;i<vertices.length;i+=3){const [a,b,c]=vertices.slice(i,i+3);for(const [v,w] of [[a,b],[b,c],[c,a]]){const k=v.join(',')+'|'+w.join(',');edges.set(k,(edges.get(k)||0)+1);}}
 for(const [key,count] of edges){const [a,b]=key.split('|');assert.equal(count,1);assert.equal(edges.get(b+'|'+a),1);}
 for(const [i,size] of [[0,20],[1,20],[2,3]])assert.ok(Math.abs(Math.max(...vertices.map(v=>v[i]))-Math.min(...vertices.map(v=>v[i]))-size)<0.001);
 assert.ok(Math.abs(Math.min(...vertices.map(v=>Math.hypot(v[0],v[1])))-2.5)<0.001);
});
