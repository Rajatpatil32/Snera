'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {discover} = require('../server/landing');
const templates = require('../server/catalog.json');
const source = fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
const matcher = vm.runInNewContext(source.slice(source.indexOf('const invitationAliases'),source.indexOf('let catalogCategory'))+'\ninvitationMatcher');

test('regional buyer phrases return relevant invitation designs without widening unmatched searches', () => {
  for (const [query, id] of [
    ['office opening invitation', 'inauguration'], ['shop opening invitation video', 'inauguration'],
    ['50th wedding anniversary', 'anniversary-gold'], ['baby naming ceremony', 'naming'],
    ['marathi engagement invitation', 'sakharpuda'], ['Hindi Ganesh puja', 'divine-light'],
    ['Diwali invitation in English', 'festive-glow'], ['Nikah Walima', 'nikah-noor'],
    ['grih pravesh', 'house'], ['गृहप्रवेश निमंत्रण', 'house'], ['नामकरण', 'naming'],
    ['Hindu wedding invitation video with photo and music','hindu-mandap']
  ]) {
    assert.ok(templates.filter(matcher(query)).some(t=>t.id===id),query);
  }
  assert.equal(templates.filter(matcher('marathi shop opening')).length,0);
  assert.equal(templates.filter(matcher('digital car frames')).length,0);
  assert.equal(templates.filter(matcher('50th wedding anniversary')).length,1);
});

test('product titles retain invitation intent and HTML, social and schema titles match', () => {
  for (const t of templates) {
    const page=discover('create-'+t.id,templates,24900,true);
    const title=page.match(/<title>([^<]+)<\/title>/)[1];
    const graph=JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
    assert.match(title,/invitation/i,t.id);
    assert.match(title,/video/i,t.id);
    assert.ok(page.includes('property="og:title" content="'+title+'"'),t.id);
    assert.equal(graph[0].name,title.replaceAll('&amp;','&').replaceAll('&#39;',"'"),t.id);
  }
});

test('copyable invitation captions and language-specific titles follow the template', () => {
  for (const [id, expected] of [['inauguration','Shop &amp; Office Opening'],['anniversary-gold','50th Wedding Anniversary'],['house','Griha Pravesh'],['divine-light','Ganesh Puja'],['festive-glow','Diwali Party'],['sakharpuda','Marathi Engagement'],['naming','Baby Naming Ceremony']]) {
    const render = rows=>discover('create-'+id,rows,24900,true);
    const page=render(templates);
    assert.ok(page.includes('<title>'+expected),id);
    assert.ok(page.includes('WhatsApp message to send with the video'),id);
    assert.ok(page.includes('class="copy-example"'),id);
    const edited=render(templates.map(t=>t.id===id?{...t,language:'Tamil'}:t));
    assert.ok(!edited.includes('<title>'+expected),id);
    assert.ok(!edited.includes('WhatsApp message to send with the video'),id);
  }
});
