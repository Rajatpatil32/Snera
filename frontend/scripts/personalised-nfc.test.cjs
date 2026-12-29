/* Run without dependencies or network: node --test frontend/scripts/personalised-nfc.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const moduleUrl = source => 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const waUrl = moduleUrl(read('frontend/src/utils/whatsapp.js'));
const wa = import(waUrl);
const enquiry = import(moduleUrl(read('frontend/src/utils/nfcEnquiry.js').replace("'./whatsapp'",JSON.stringify(waUrl))));
const data = JSON.parse(read('frontend/src/data/personalisedNfc.json'));
const fields = {quantity:'20',finish:'Forest green',destination:'Contact profile or website',design:'SNERA & Co',link:'https://example.com/a?x=1&y=2',details:'Optional QR fallback'};

const routes = [
 ['/personalised-nfc/business-card','',true],['/personalised-nfc/business-card/','',true],['/personalised-nfc/business-card-copy','',false],
 ['/personalised-nfc/google-review-stand','',true],['/personalised-nfc/google-review-stand/','',true],['/personalised-nfc/google-review-stand-copy','',false],
 ['/personalised-nfc/multi-link-social-card','',true],['/personalised-nfc/multi-link-social-card/','',true],['/personalised-nfc/multi-link-social-card-other','',false],
 ['/personalised-nfc','',true],['/personalised-nfc/','',true],['/Personalised-NFC','',true],
 ['/build-your-nfc-pack','',true],['/collection/gifts','?section=nfc',true],
 ['/product/instagram-profile-nfc-keychain','?colour=1',true],['/collection/browse-nfc-gifts','',true],
 ['/','',false],['/product/card','',false],['/stl-files','',false],['/build-your-bag-charm-pack','',false],
 ['/collection/gifts','',false],['/collection/gifts','?section=keychains',false],
 ['/collection/gifts','?section=nfc-other',false],['/product/fanciful-gift','',false],['/contact','',false],['/checkout','',false]
];
test('tech recipient is scoped to all NFC routes and leaves other store pages unchanged', async()=>{
 const {buildWhatsAppUrl,isNfcEnquiryPage,isNfcProduct}=await wa;
 for (const [p,search,tech] of routes) {
  assert.equal(isNfcEnquiryPage(p,search),tech,p+search);
  const url=new URL(buildWhatsAppUrl('A & B',p,{search}));
  assert.equal(url.pathname,tech?'/918602086006':'/919407104122',p+search);
  assert.match(url.searchParams.get('text'),/A & B/);
  if(tech)assert.match(url.searchParams.get('text'),/Hi SNERA Tech Team!/);
 }
 const filtered=new URL(buildWhatsAppUrl('Help','/collection/gifts',{search:'?section=nfc&private=not-forwarded'}));
 assert.match(filtered.searchParams.get('text'),/section=nfc/);
 assert.doesNotMatch(filtered.searchParams.get('text'),/not-forwarded/);
 assert.equal(isNfcProduct({slug:'custom-tag',name:'Tap keyring',tags:['NFC']}),true);
 assert.equal(isNfcProduct({slug:'ordinary-keyring',name:'Ordinary keyring',tags:['keychain']}),false);
 assert.equal(new URL(buildWhatsAppUrl('Help','/product/custom-tag',{tech:true})).pathname,'/918602086006');
});
test('all product briefs have the tech recipient, correct source and encoded custom details',async()=>{
 const {nfcEnquiryUrl}=await enquiry;
 for(const p of data.products) {
  const u=new URL(nfcEnquiryUrl(p,fields));
  assert.equal(u.pathname,'/918602086006');
  const message=u.searchParams.get('text');
  for(const detail of [p.name,'Quantity: 20','SNERA & Co',fields.link,fields.details,'/personalised-nfc']) assert.ok(message.includes(detail));
 }
});
test('invalid quantities cannot start a quote; max-length brief preserves the closing text',async()=>{
 const {nfcEnquiryUrl}=await enquiry;
 for(const quantity of ['','0','-1','1.5','100001','Infinity','NaN']) assert.equal(nfcEnquiryUrl(data.products[0],{...fields,quantity}),null);
 const url=new URL(nfcEnquiryUrl(data.products[0],{...fields,quantity:'100000',design:'a'.repeat(80),link:'https://example.com/'+'x'.repeat(221),details:'x'.repeat(240)}));
 assert.match(url.searchParams.get('text'),/Please confirm materials, price and turnaround/);
});
test('client and static snapshots use equal content and local image files',()=>{
 assert.deepEqual(JSON.parse(read('backend/data/personalisedNfc.json')),data);
 assert.equal(data.products.length,7);
 assert.equal(new Set(data.products.map(p=>p.id)).size,7);
 for(const image of [data.image,...data.products.map(p=>p.image)]) {
  const content=fs.readFileSync(path.join(root,'frontend/public'+image));
  assert.equal(content.subarray(0,4).toString(),'RIFF');
  assert.equal(content.subarray(8,12).toString(),'WEBP');
 }
 assert.match(read('frontend/src/App.jsx'),/path="\/personalised-nfc"/);
 assert.match(read('backend/routes/sitemap.js'),/loc: '\/personalised-nfc'/);
 assert.match(read('frontend/scripts/prerender.js'),/'\/personalised-nfc'/);
 assert.match(read('backend/services/seoRender.js'),/wa\.me\/918602086006/);
});
test('shared public WhatsApp widget matches the client routes and tagged products',()=>{
 const vm=require('node:vm');
 const source=read('frontend/public/snera-help.js');
 const start=source.indexOf('  function onNfcPage() {');
 const end=source.indexOf('\n  function sync()',start);
 assert.ok(start>=0&&end>start);
 const root={querySelector:()=>({textContent:''})},link={};
 const document={documentElement:{dataset:{}},querySelector:()=>null};
 const ctx=vm.createContext({root,link,document,URLSearchParams,location:{pathname:'/',search:''},sensitive:()=>false,privateRoute:()=>false});
 vm.runInContext(source.slice(start,end),ctx);
 for(const [route,search,tech] of routes){
  ctx.location.pathname=route; ctx.location.search=search;
  vm.runInContext('updateLink()',ctx);
  assert.equal(new URL(link.href).pathname,tech?'/918602086006':'/919407104122',route+search);
 }
 ctx.location.pathname='/product/custom-tag';document.documentElement.dataset.sneraNfcPath='/product/custom-tag';
 vm.runInContext('updateLink()',ctx);assert.equal(new URL(link.href).pathname,'/918602086006');
 ctx.location.pathname='/product/ordinary-gift';vm.runInContext('updateLink()',ctx);assert.equal(new URL(link.href).pathname,'/919407104122');
});
test('NFC checkout routes include a pack or mixed cart without changing other bags',async()=>{
 const {isNfcCart}=await wa;
 const [nfc,ordinary]=JSON.parse(read('frontend/src/data/packs.json'));
 assert.equal(isNfcCart([]),false);
 assert.equal(isNfcCart([{name:ordinary.name}]),false);
 assert.equal(isNfcCart([{name:nfc.name}]),true);
 assert.equal(isNfcCart([{name:'Gift'},{name:'Kitten NFC Keychain'}]),true);
 assert.equal(isNfcCart([{name:'Personalised tag',nfc:true}]),true);
 assert.equal(isNfcCart([{name:'Gift',customisation:'NFC'}]),false);
});

test('NFC search and checkout widget follow the current route only and never copy search details',()=>{
 const vm=require('node:vm');
 const source=read('frontend/public/snera-help.js');
 const link={},document={documentElement:{dataset:{}},querySelector:()=>null};
 const ctx=vm.createContext({root:{querySelector:()=>({textContent:''})},link,document,URLSearchParams,
   location:{pathname:'/',search:'?q=nfc+confidential'},sensitive:()=>false,privateRoute:()=>false});
 vm.runInContext(source.slice(source.indexOf('  function onNfcPage() {'),source.indexOf('\n  function sync()')),ctx);
 for(const path of ['/collection/gifts','/shop','/checkout']){
   ctx.location.pathname=path;
   document.documentElement.dataset.sneraNfcPath=path;
   vm.runInContext('updateLink()',ctx);
   assert.equal(new URL(link.href).pathname,'/918602086006');
   assert.ok(!decodeURIComponent(link.href).includes('confidential'));
   delete document.documentElement.dataset.sneraNfcPath;
   vm.runInContext('updateLink()',ctx);
   assert.equal(new URL(link.href).pathname,'/919407104122');
 }
});
