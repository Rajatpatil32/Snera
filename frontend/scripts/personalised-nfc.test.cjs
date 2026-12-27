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

test('tech recipient is scoped to NFC studio, including a trailing slash, and the rest of the store is unchanged', async()=>{
 const {buildWhatsAppUrl,isNfcStudioPath}=await wa;
 for (const p of ['/personalised-nfc','/personalised-nfc/','/Personalised-NFC']) {
  assert.equal(isNfcStudioPath(p),true);
  const url=new URL(buildWhatsAppUrl('A & B',p));
  assert.equal(url.pathname,'/918602086006');
  assert.match(url.searchParams.get('text'),/Hi SNERA Tech Team!/);
  assert.match(url.searchParams.get('text'),/A & B/);
 }
 for (const p of ['/','/product/card','/stl-files','/build-your-nfc-pack','/personalised-nfc-other','/contact','/checkout']) {
  assert.equal(isNfcStudioPath(p),false);
  assert.equal(new URL(buildWhatsAppUrl('Help',p)).pathname,'/919009651839');
 }
});
test('all six product briefs have the tech recipient, correct source and encoded custom details',async()=>{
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
 assert.equal(data.products.length,6);
 assert.equal(new Set(data.products.map(p=>p.id)).size,6);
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
test('the shared public WhatsApp widget selects the tech number only on the NFC route',()=>{
 const vm=require('node:vm');
 const source=read('frontend/public/snera-help.js');
 const start=source.indexOf('  function updateLink() {');
 const end=source.indexOf('\n  function sync()',start);
 assert.ok(start>=0&&end>start);
 const root={querySelector:()=>({textContent:''})},link={};
 const ctx=vm.createContext({root,link,location:{pathname:'/'},sensitive:()=>false,privateRoute:()=>false});
 vm.runInContext(source.slice(start,end),ctx);
 for(const route of ['/personalised-nfc','/personalised-nfc/','/','/stl-files','/build-your-nfc-pack','/personalised-nfc-other']){
  ctx.location.pathname=route;vm.runInContext('updateLink()',ctx);
  const url=new URL(link.href);
  assert.equal(url.pathname,route==='/personalised-nfc'||route==='/personalised-nfc/'?'/918602086006':'/919009651839');
 }
});
