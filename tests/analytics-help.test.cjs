'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createRequire}=require('node:module');
const {JSDOM}=createRequire(require.resolve('../frontend/package.json'))('jsdom');
const script=readFileSync(require.resolve('../frontend/public/snera-help.js'),'utf8');
const choices='<aside aria-label="Optional analytics"><button>Include Google</button><button>Decline</button></aside>';

function page(ctx, body, url='/stl-files') {
  const {window:w}=new JSDOM('<body>'+body+'</body>',{url:'https://snera.in'+url, runScripts:'outside-only',pretendToBeVisual:true});
  ctx.after(()=>w.close());
  let tick;
  w.setTimeout=(cb,delay)=>{if(delay===1400)tick=cb;return 1};
  w.requestAnimationFrame=cb=>{cb();return null;};
  w.navigator.globalPrivacyControl=true;
  w.eval(script);
  const root=w.document.getElementById('snera-help').shadowRoot;
  const toggle=root.querySelector('button');
  return {w,toggle,timer:()=>tick(),expanded:()=>toggle.getAttribute('aria-expanded')};
}
test('shop choices take precedence over automatic help, with manual help still available',ctx=>{
  for(const body of [choices,choices.replace('Optional analytics','Optional shop analytics')]){
    const {timer,toggle,expanded}=page(ctx,body);
    timer();
    assert.equal(expanded(),'false');
    toggle.click();
    assert.equal(expanded(),'true');
    toggle.click();
    assert.equal(expanded(),'false');
  }
});
test('late consent controls collapse an automatic invitation but leave the NFC shortcut intact',ctx=>{
  const shop=page(ctx,'');
  shop.timer();
  assert.equal(shop.expanded(),'true');
  shop.w.document.body.insertAdjacentHTML('afterbegin',choices);
  shop.w.dispatchEvent(new shop.w.Event('resize'));
  assert.equal(shop.expanded(),'false');
  const nfc=page(ctx,choices,'/personalised-nfc');
  nfc.timer();
  assert.equal(nfc.expanded(),'true');
  const root=nfc.toggle.getRootNode();
  const contacts=readFileSync(require.resolve('../frontend/src/utils/whatsapp.js'),'utf8');
  const tech=contacts.match(/NFC_TECH_NUMBER = '(\d+)'/)[1];
  assert.equal(root.querySelector('a').pathname,'/'+tech);
  assert(root.querySelector('section').hasAttribute('data-nfc-prompt'));
});
