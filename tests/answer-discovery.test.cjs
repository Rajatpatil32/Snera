const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {shoppingSearch,budgetQuery}=require('../backend/services/shoppingSearch');
const {shoppingGuide}=require('../frontend/src/data/shoppingGuide');
const {matchingAnswers}=require('../frontend/src/data/answerSearch');
const {buildProductSeo}=require('../backend/services/seo');
const {buildManifest}=require('../backend/services/seoRender');
const item={_id:'123456789012345678901234',name:'Blue T-Shirt',slug:'blue-tee',isActive:true,category:'Anime',sizes:['S','M'],soldSizes:['M'],price:1099,images:['/tee.webp']};
test('answers use the product record, with stable targets after variant changes',()=>{
  const s=buildProductSeo(item);
  const copy=buildProductSeo({...item,price:1199});
  assert.deepEqual(s.faq.map(f=>f.anchor),copy.faq.map(f=>f.anchor));
  assert.equal(new Set(s.faq.map(f=>f.anchor)).size,s.faq.length);
  assert.ok(matchingAnswers(s.faq,'kitna hai?').some(f=>f.a.includes('1,099')));
  assert.ok(matchingAnswers(s.faq,'कब आएगा?').some(f=>f.q.includes('delivery')));
  assert.ok(matchingAnswers(s.faq,'can I exchange this?').some(f=>f.q.includes('return')));
  assert.deepEqual(matchingAnswers(s.faq,'waterproof warranty'),[]);
  assert.ok(!matchingAnswers(buildProductSeo({...item,soldSizes:['S','M']}).faq,'price').some(f=>f.a.includes('1,099')));
});
test('voice phrasing preserves model numbers and product intent',()=>{
  const matches=(q,name)=>shoppingSearch(q).$and.every(term=>new RegExp(term.$or[0].name.$regex,'i').test(name));
  assert.ok(matches('Where can I find a B M W three D photo frame?', 'BMW M4 3D Car Frame'));
  assert.ok(matches('mujhe i phone 17 cover chahiye','iPhone 17 case'));
  assert.ok(!matches('mujhe i phone 17 cover chahiye','iPhone 16 case'));
  assert.ok(matches('how much does a totem of undying keychain cost?', 'Minecraft Totem of Undying Keychain'));
  assert.equal(shoppingGuide('how do I resize an S T L file')[0],'/stl-files#scale');
  assert.equal(shoppingGuide('personalised n f c keychain')[0],'/build-your-nfc-pack');
  assert.equal(shoppingGuide('Fortuner frames'),null);
  assert.equal(shoppingSearch('.*'),null);
});
test('explicit rupee limits preserve the subject and comparison',()=>{
  assert.deepEqual(budgetQuery('3d car frame under 500'),{subject:'3d car frame',amount:500,inclusive:false});
  assert.deepEqual(budgetQuery('iPhone 17 case up to ₹1,299?'),{subject:'iPhone 17 case',amount:1299,inclusive:true});
  for(const q of ['frames under $50','under 600','case under -1','gift below 1,2','frame under 500 and 800','iphone 13 to 18 pro converter']) assert.equal(budgetQuery(q),null);
});
test('machine directory links point to visible questions and exclude noindex items',()=>{
  const m=buildManifest([item,{...item,_id:'b',slug:'hidden',seo:{noIndex:true}}],[]);
  const pages=m.pages.filter(p=>p.path.startsWith('/product/'));
  const page=pages.find(p=>p.path==='/product/blue-tee');
  assert.ok(page.answerLinks.length>=2);
  for(const [q,id] of page.answerLinks) {
    assert.ok(q && /^answer-[a-z0-9-]+$/.test(id));
    assert.ok(page.body.includes('id="'+id+'"'));
  }
  assert.deepEqual(pages.find(p=>p.path==='/product/hidden').answerLinks,[]);
  const source=fs.readFileSync(require.resolve('../frontend/scripts/prerender.js'),'utf8');
  let data;
  require('node:vm').runInNewContext(source.slice(source.indexOf('  const sources = manifest.pages'),source.indexOf('  const withTopics =')),{
    manifest:m,weddings:false,videoDesigns:[],BUILD:'.',__dirname:'.',path:require('node:path'),
    fs:{existsSync:()=>false,writeFileSync:(p,s)=>{if (p.endsWith('product-sources.json')) data=JSON.parse(s)}}
  });
  const stl=require('../backend/data/stl.json');
  assert.equal(data.stlDesign.url,m.siteUrl+stl.path);
  assert.deepEqual(data.stlDesign.guides,stl.guides.map(g=>({
    url:m.siteUrl+g.path,questions:g.questions.map(([q])=>q),
    linkedQuestions:g.questions.map(([question])=>({question,url:m.siteUrl+g.path+'#'+g.answerIds[question]}))
  })));
  assert.equal(data.products.length,1);
  assert.equal(data.products[0].questions.length,page.answerLinks.length);
  assert.ok(!JSON.stringify(data).includes('hidden'));
});
