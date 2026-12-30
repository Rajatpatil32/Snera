'use strict';
const {path:product,h1:name}=require('../data/chalisaKit.json');

// Reviews never inherit the customer's billing name, email or phone. Reject
// obvious contact details and checkout identifiers before the human review.
function clean(value,min,max){
  if(typeof value!=='string'||value.length>1024)return '';
  const text=value.normalize('NFKC').replace(/[\r\n\t ]+/g,' ').trim();
  const size=[...text].length;
  if(size<min||size>max||!/[\p{L}]/u.test(text)||
    /[\p{Cc}\p{Cf}\p{Cs}<>@]|(?:https?|mailto|tel|upi):|www\.|\b(?:order|pay|rzp|rfnd|txn|utr)[_:#-]|\b(?:stl|snr)[ -]?[0-9a-f]{8,}/iu.test(text)||
    /(?:\p{Nd}[\s/().+-]*){6}|[0-9a-f]{20,}/iu.test(text)||
    /(?:[\p{L}\p{N}-]+\.)+(?:in|com|org|net|io|co|me|info|store|app|online|xyz|shop|ly)\b/iu.test(text))return '';
  return text;
}

function submission(body){
  const {stars,consent}=body;
  if(consent!==true||!Number.isInteger(stars)||stars<1||stars>5)return null;
  const author=clean(body.author,2,40), text=clean(body.text,10,200);
  if(!text||!/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(author))return null;
  return {product,name,author,stars,text,state:'pending',consentAt:new Date()};
}

function containsIdentifier(input,values){
  const compact=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
  const words=compact(input.author+' '+input.text);
  return values.some(v=>typeof v==='string'&&v.length>0&&words.includes(compact(v)));
}

async function approved(Review){
  const [result]=await Review.aggregate([
    {$match:{product,state:'approved',consentAt:{$type:'date'},author:{$type:'string'}}},
    {$sort:{createdAt:-1}},
    {$facet:{
      totals:[{$group:{_id:null,count:{$sum:1},sum:{$sum:'$stars'}}}],
      reviews:[{$limit:10},{$project:{_id:0,author:1,stars:1,text:1}}]
    }}
  ]);
  const {count=0,sum=0}=result?.totals[0]||{};
  return {count,average:count?Math.round(sum*100/count)/100:0,reviews:result?.reviews||[]};
}

module.exports={submission,containsIdentifier,approved};
