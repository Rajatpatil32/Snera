const test=require('node:test');
const assert=require('node:assert/strict');
const {buildManifest}=require('../backend/services/seoRender');
test('public phone topic links and frame metadata stay distinct from the archived menu',()=>{
 const products=Array.from({length:16},(_,i)=>({_id:String(i),slug:'case-'+i,category:'Phone Cases & Accessories',name:(i<8?'iPhone':'Samsung')+' Case '+i,price:299}));
 products.push({_id:'car',slug:'car-frame',category:'3D Car Frames',name:'Car frame',price:1999});
 const {pages}=buildManifest(products,[{slug:'3d-car-frames',name:'3D Car Frames'}]);
 const page=path=>pages.find(p=>p.path===path);
 assert.match(page('/collection/3d-car-frames').head,/Automotive Wall Art/);
 assert.match(page('/collection/browse-iphone-cases').body,/href="\/collection\/phone-cases-accessories"/);
 assert.match(page('/collection/phone-cases-accessories').body,/href="\/collection\/browse-iphone-cases"/);
 for(const path of ['/','/shop'])assert.match(page(path).body,/href="\/invitations\/invitation-templates.html"/);
});
