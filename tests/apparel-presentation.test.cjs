const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gallery = require('../backend/services/apparelGallery');
const {publicProduct, card, listingCard} = require('../backend/services/catalogueCards');
const {buildProductSeo} = require('../backend/services/seo');
const {buildManifest} = require('../backend/services/seoRender');
const {buildGoogleFeed} = require('../backend/services/googleFeed');
const base = 'https://cdn.snera.in/images/';
const cartoon = ['snera_1784719123833_517975.webp','snera_1784719142443_680809.webp','snera_1784719158638_209581.webp'].map(x=>base+x);
const stuck = ['snera_1784719566041_614373.webp','snera_1784719581730_471700.webp','snera_1784719601738_386359.webp'].map(x=>base+x);
const sample = (slug,images) => ({
  _id:slug,slug,name:slug.includes('bodyguard')?'My Bodyguard Since 2001 Cartoon Raksha Bandhan Oversized T-Shirt':'Still Stuck With You Raksha Bandhan Oversized T-Shirt',
  category:'Outerwear',isActive:true,price:799,comparePrice:1599,
  fabric:'100% cotton',sizes:['S','M'],soldSizes:[],images,
  colorGroups:[{name:'White',isDefault:true,images,soldSizes:['M']}],
});

test('corrected sibling photos agree across the public gallery, cards, schema and shopping feed without changing options',()=>{
  const rows=[
    [sample('my-bodyguard-since-2001-cartoon-raksha-bandhan-oversized-t-shirt',stuck),cartoon.slice(0,2)],
    [sample('still-stuck-with-you-raksha-bandhan-oversized-t-shirt',cartoon),stuck],
  ];
  for(const [p,expected] of rows){
    const result=publicProduct(p);
    assert.deepEqual(result.images,expected);
    assert.deepEqual(result.colorGroups[0].images,expected);
    assert.deepEqual(result.colorGroups[0].soldSizes,p.colorGroups[0].soldSizes);
    assert.deepEqual(result.sizes,p.sizes);
    assert.equal(result.price,p.price);
    assert.equal(card(p).images[0],expected[0]);
    assert.equal(listingCard(p).images[0],expected[0]);
    assert.equal(buildProductSeo(result).jsonLd.product.image[0],expected[0]);
    assert.ok(buildGoogleFeed([p]).xml.includes('<g:image_link>'+expected[0]+'</g:image_link>'));
    assert.notEqual(p.images[0],expected[0]);
    assert.deepEqual(gallery(result),result);
  }
});
test('gallery correction never overwrites changed admin images or variants',()=>{
  const p=sample('my-bodyguard-since-2001-cartoon-raksha-bandhan-oversized-t-shirt',stuck);
  const edited={...p,images:[...p.images,'https://snera.in/studio/new.webp']};
  assert.equal(gallery(edited),edited);
  const editedGroup={...p,colorGroups:[{...p.colorGroups[0],images:['https://snera.in/studio/new.webp']}]};
  assert.equal(gallery(editedGroup),editedGroup);
});
test('body sizing charts are present in crawlable HTML and match the existing client chart',()=>{
  const page=buildManifest([],[],[]).pages.find(p=>p.path==='/size-guide');
  const source=fs.readFileSync(path.join(__dirname,'../frontend/src/pages/SizeGuidePage.jsx'),'utf8');
  assert.match(page.body,/body circumference reference, not the width of a finished T-shirt/);
  for (const m of source.matchAll(/size:\s*'([A-Z]+)',\s*chest:\[(\d+),(\d+)\]/g)) {
    assert.ok(page.body.includes('<th scope="row">'+m[1]+'</th><td>'+m[2]+'–'+m[3]+'</td>'));
  }
  for (const m of source.matchAll(/size:\s*'([A-Z]+)',\s*waist:\[(\d+),(\d+)\],\s*hips:\[(\d+),(\d+)\]/g)) {
    assert.ok(page.body.includes('<th scope="row">'+m[1]+'</th><td>'+m[2]+'–'+m[3]+'</td><td>'+m[4]+'–'+m[5]+'</td>'));
  }
  assert.equal((page.body.match(/<table>/g)||[]).length,2);
});
test('only exact reviewed photography affects legacy colour filters and front/back labels',async()=>{
  const source=fs.readFileSync(path.join(__dirname,'../frontend/src/data/apparelPresentation.js'),'utf8');
  const {displayColours,colourLabel,verifiedBackFront}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const p={slug:'goku-black-red-graphic-t-shirt-1',images:[base+'snera_1788956467165_519652.webp'],colorGroups:[{name:'Default'}]};
  assert.deepEqual(displayColours(p,'anime'),['White']);
  assert.deepEqual(displayColours({...p,images:[base+'later.webp']},'anime'),['Default']);
  assert.deepEqual(displayColours(p,'gifts'),['Default']);
  assert.deepEqual(displayColours({colorGroups:[{name:'White'},{name:'white'},{name:'muti-colour'}]},'outerwear'),['White','Multicolour']);
  assert.equal(colourLabel('white','outerwear'),'White');
  assert.equal(verifiedBackFront(p),false);
  const pair=JSON.parse(source.match(/const reviewedPairs = ([\s\S]*?);\nconst apparel/)[1]);
  for(const [slug,images] of Object.entries(pair)) {
    assert.ok(verifiedBackFront({slug,images}));
    assert.equal(verifiedBackFront({slug,images:[...images].reverse()}),false);
  }
  assert.equal(Object.keys(pair).length,54);
});
test('the four reviewed snippets change only exact legacy metadata and the reviewed cover',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../backend/services/apparelEditorial.js'),'utf8');
  const reviewed=JSON.parse(source.match(/const reviewed = ([\s\S]*?);\nmodule.exports/)[1]);
  const apply=require('../backend/services/apparelEditorial');
  assert.equal(Object.keys(reviewed).length,4);
  for(const [slug,d] of Object.entries(reviewed)){
    const p={slug,images:[d.photo],seo:{metaTitle:d.oldTitle,metaDescription:d.oldDescription,ogTitle:d.oldTitle,ogDescription:d.oldDescription}};
    const meta={title:d.oldTitle,description:d.oldDescription,og:{title:d.oldTitle,description:d.oldDescription},faq:[]};
    apply(p,meta);
    assert.equal(meta.title,d.title);
    assert.equal(meta.og.title,d.title);
    assert.equal(meta.description,d.description);
    assert.equal(meta.faq[0].a,d.answer);
    const edited={title:'Seller title',description:'Seller text',og:{},faq:[]};
    apply({...p,seo:{metaTitle:edited.title,metaDescription:edited.description}},edited);
    assert.equal(edited.title,'Seller title');
    assert.equal(edited.description,'Seller text');
    assert.equal(edited.faq.length,0);
  }
});
