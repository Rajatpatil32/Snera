const assert=require('assert');const {auditHealth}=require('../services/seoHealth');
const p={_id:'1',name:'BMW M4 miniature car frame',slug:'bmw-m4',category:'3D Car Frames',price:1999,description:'A miniature diecast car displayed inside a decorative frame.',images:['https://example.com/car.jpg'],sizes:['Standard'],isActive:true};
const c={_id:'2',name:p.category,slug:'car-frames',isActive:true};
let a=auditHealth([p],[c]);assert.equal(a.total,2);assert(a.rows.every(r=>r.title&&r.description));assert(a.rows.every(r=>r.checks.find(x=>x.label==='Product / collection image').ok));assert(!a.rows.find(r=>r.type==='product').manual);
a=auditHealth([{...p,images:[]}],[c]);assert(a.rows.every(r=>r.issues.some(x=>x.label==='Product / collection image')));
a=auditHealth([p,{...p,_id:'3',slug:'bmw-other'}],[]);assert(a.rows.every(r=>r.issues.some(x=>x.label==='Unique title')));
assert.equal(auditHealth([{...p,isActive:false}],[]).excluded,1);
const catalogue=require('../data/imported-catalogue.json');a=auditHealth(catalogue.map((p,i)=>({...p,_id:String(i)})),[]);console.log(JSON.stringify({products:a.total,average:a.average,complete:a.complete,missingImages:a.rows.filter(r=>r.issues.some(i=>i.label==='Product / collection image')).length}));console.log('SEO health assertions passed');
