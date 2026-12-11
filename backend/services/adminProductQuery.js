const str = v => typeof v === 'string' ? v.trim().slice(0,120) : '';
const regex = v => ({$regex:str(v).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),$options:'i'});
const imagePaths=['images.0','colorGroups.images.0','designColors.image'];
function build(q={}) {
 const clauses=[]; const add=x=>clauses.push(x);
 if(str(q.q)){const term=str(q.q); const or=['name','slug','category','sizes','tags','colorGroups.name','designColors.name'].map(k=>({[k]:regex(term)}));if(/^[a-f\d]{24}$/i.test(term))or.push({_id:term});add({$or:or});}
 if(str(q.category))add({category:str(q.category)});
 if(['active','inactive'].includes(q.status))add({isActive:q.status==='active'});
 if(['yes','no'].includes(q.featured))add({isFeatured:q.featured==='yes'});
 if(str(q.model))add({$or:['name','sizes','tags'].map(k=>({[k]:regex(q.model)}))});
 const price={};for(const [key,op] of [['min','$gte'],['max','$lte']])if(str(q[key])&&Number.isFinite(Number(q[key]))&&Number(q[key])>=0)price[op]=Number(q[key]);if(Object.keys(price).length)add({price});
 const hasImage={$or:imagePaths.map(k=>({[k]:{$exists:true,$nin:['',null]}}))};if(q.images==='yes')add(hasImage);if(q.images==='no')add({$nor:[hasImage]});
 const seo={$and:[{'seo.metaTitle':{$exists:true,$nin:['',null]}},{'seo.metaDescription':{$exists:true,$nin:['',null]}}]};if(q.seo==='yes')add(seo);if(q.seo==='no')add({$nor:[seo]});
 const sorts={new:{createdAt:-1},updated:{updatedAt:-1},name:{name:1},price:{price:1},priceDesc:{price:-1}};
 return {filter:clauses.length?{$and:clauses}:{},sort:{...(Object.prototype.hasOwnProperty.call(sorts,q.sort)?sorts[q.sort]:sorts.new),_id:1},limit:[10,25,50,100].includes(Number(q.limit))?Number(q.limit):25,page:Math.min(1000000,Math.max(1,parseInt(q.page,10)||1))};
}
module.exports={build};
