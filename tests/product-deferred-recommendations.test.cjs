'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
test('product data is returned without optional recommendations; legacy and deferred calls still return them',async()=>{
 const product={slug:'fixture',name:'Fixture',category:'Gifts',price:199,privateNote:'private',toObject(){return {...this};}};
 const peer={slug:'peer',name:'Peer',price:299,images:[]};
 let lookups=0, blocked=false;
 const chain=value=>({select(){return this;},slice(){return this;},sort(){return this;},limit(){return this;},maxTimeMS(){return this;},lean(){return Promise.resolve(value);},then(resolve,reject){return Promise.resolve(value).then(resolve,reject);}});
 const router={get(path,...fn){routes[path]=fn.at(-1);},post(){},put(){},patch(){},delete(){}},routes={};
 const deps={
   express:{Router:()=>router},
   '../models/Product':{ findOne:({slug})=>chain(slug==='fixture'?product:null),
     find(){lookups++;if(blocked)throw Error('peer lookup failed');return chain([peer]);} },
   '../models/Collection':{findOne:()=>chain({slug:'gifts',name:'Gifts'})},
   '../services/catalogueCards':require('../backend/services/catalogueCards'),
   '../services/establishedUrls':{previousProductSlugs:{}},
   '../services/seo':{buildProductSeo:()=>({title:'Fixture'})},
   '../services/seoRender':{relatedProducts:peers=>()=>peers},
   '../services/searchCollections':{definitions:[]},
 };
 vm.runInNewContext(fs.readFileSync(require.resolve('../backend/routes/products.js'),'utf8'),{require:n=>deps[n]??{},module:{exports:{}},console});
 async function get(route,query={}){const res={code:200,json(data){this.data=data;return this;},status(code){this.code=code;return this;}};await routes[route]({params:{slug:'fixture'},query},res);return res;}
 let res=await get('/:slug',{related:'false'});assert.equal(res.code,200);assert.equal(res.data.price,199);assert.ok(!Object.hasOwn(res.data,'privateNote'));assert.equal(res.data.relatedProducts.length,0);assert.equal(lookups,0);
 res=await get('/:slug');assert.equal(res.code,200);assert.equal(res.data.relatedProducts[0].slug,'peer');assert.equal(lookups,1);
 res=await get('/:slug/related');assert.equal(res.code,200);assert.equal(res.data.relatedProducts[0].slug,'peer');assert.equal(lookups,2);
 blocked=true;res=await get('/:slug',{related:'false'});assert.equal(res.code,200);assert.equal(lookups,2);
 res=await get('/:slug/related');assert.equal(res.code,200);assert.equal(res.data.relatedProducts.length,0);
});
