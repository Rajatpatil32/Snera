const test=require('node:test');
const assert=require('node:assert/strict');
const {buildManifest,esc}=require('../backend/services/seoRender');
const {buildProductSeo}=require('../backend/services/seo');
const questions=require('../backend/services/buyerQuestions');
test('unique shopping answers survive static rendering without duplication',()=>{
  const rows=Object.keys(questions).map((slug,i)=>({_id:String(i),slug,name:slug.replaceAll('-',' '),price:399,category:'Gifts'}));
  assert.ok(rows.length>=50);
  assert.equal(new Set(Object.values(questions).map(x=>x[1])).size,rows.length);
  const pages=buildManifest(rows,[]).pages;
  for(const p of rows){
    const s=buildProductSeo(p);
    assert.equal(s.buyerTip.q,questions[p.slug][0]);
    const page=pages.find(x=>x.path===s.path);
    assert.equal(page.body.split('<summary>').length,2);
    assert.equal(page.body.split(esc(questions[p.slug][1])).length,2,p.slug);
    assert.equal(page.directoryCategory,'Gifts');
  }
});
test('public keywords do not include internal workflow labels',()=>{
  const s=buildProductSeo({name:'Car Keychain',slug:'car-keychain',price:100,category:'Gifts',tags:['rights-review','keychains-source-v2'],seo:{keywords:['back-print-pair']}});
  assert.doesNotMatch(s.keywords.join(' '),/rights-review|source-v2|back-print-pair/);
});
test('shopping advice excludes unavailable phone models',()=>{
  const s=buildProductSeo({name:'Clear Case',slug:'case',price:500,category:'Phone Cases & Accessories',sizes:['iPhone 15','iPhone 16'],soldSizes:['iPhone 15']});
  assert.match(s.buyerTip.a,/iPhone 16/);
  assert.doesNotMatch(s.buyerTip.a,/iPhone 15/);
});
