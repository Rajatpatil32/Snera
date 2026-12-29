'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const templates=require('../server/catalog.json');
const {discover,design,preview,curated}=require('../server/discovery');
const {landing}=require('../server/landing');
const directory='invitation-templates';

test('each public invitation has a correctly priced card, preview, editor and design-specific help',()=>{
  const rows=curated(templates).map((t,i)=>({...t,pricePaise:i%2 ? 12950 : null}));
  const list=discover(directory,rows,19900,true);
  for(const t of rows){
    const card=list.match(new RegExp('class="sample"[^>]+href="'+design(t)+'\\.html">([\\s\\S]+?)</a>'));
    assert.ok(card,t.id);
    assert.ok(card[1].includes(t.pricePaise ? 'HD MP4 ₹129.5' : 'HD MP4 ₹199'),t.id);
    const html=discover(design(t),rows,19900,true);
    assert.ok(html.includes('href="'+preview(t)+'"'),t.id);
    assert.ok(html.includes('href="index.html#editor/'+t.id+'"'),t.id);
    const url=new URL(html.match(/href="(https:\/\/wa.me\/919009651839\?text=[^"]+)"/)[1]);
    const draft=url.searchParams.get('text');
    assert.ok(draft.includes(t.name) && draft.endsWith('/invitations/'+design(t)+'.html'),t.id);
  }
});
test('a discounted starting price never replaces the default on other cards, and disabled checkout hides all prices',()=>{
  const rows=templates.map(t=>({...t, pricePaise:t.id==='rajput-saga' ? 12950 : null}));
  const html=landing('index',rows,19900,true);
  assert.ok(html.includes('From ₹129.5'));
  assert.ok(html.includes('HD MP4 ₹129.5'));
  assert.ok(html.includes('HD MP4 ₹199'));
  for(const render of [()=>landing('index',rows,19900,false),()=>discover(directory,rows,19900,false)]){
    const disabled=render();
    assert.ok(disabled.includes('Preview only'));
    assert.ok(!disabled.includes('₹') && !disabled.includes('"offers"'));
  }
  assert.ok(!discover(directory,rows.map(t=>({...t,active:false})),19900,true).includes('class="sample"'));
});
