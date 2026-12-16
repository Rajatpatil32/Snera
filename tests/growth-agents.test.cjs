'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { plan } = require('../backend/services/growth/agents');
const { suggest, readiness } = require('../backend/services/growth/ai');
const now = new Date('2026-12-16T20:00:00Z');
const item = {
  _id: '121212121212121212121212', name:'Rose Phone Case', category:'Phone Cases & Accessories',
  slug:'rose-phone-case', description:'Test floral phone case with one printed rose on its back.',
  price:450, isActive:true, images:['https://cdn.snera.in/images/rose.jpg'],
  sizes:['Phone X'], updatedAt:now,
};
const mug = {...item, _id: '123123123123123123123123', name:'Name Mug', category:'Gifts',slug:'name-mug',
  sizes:[], images:['https://cdn.snera.in/images/name.webp']};
const source = {gsc:{status:'ok', rows:[{page:'https://snera.in/product/rose-phone-case',
  query:'rose case',impressions:228,clicks:2}]}, ga4:{status:'ok'},
  competitors:{status:'ok',rows:[{title:'Rose Print Case',price:510,previousPrice:530,
    currency:'INR',offerType:'from',observedAt:now.toISOString(),url:'https://example.test/rose'}]}};
const fixtures = {
  metrics:{paidOrders:3,attributedOrders:2,unverifiedOrders:2,abandonedCarts:4,visitors:70,repeatCustomers:1,
    pipeline:{checkout:9,paid:3},products:[{productId:mug._id,paidOrders:3}],
    channels:[{channel:'paid_search',paidOrders:3},{channel:'instagram',paidOrders:1}],
    productFunnel:[{productId:item._id,visitors:12,carts:0,conversions:0}]},
  lifetime:{paidOrders:14}, previous:{paidOrders:1}, products:[item,mug],sources:source,now,
};

// No test may ever contact a provider, including when production env vars exist.
test.beforeEach(t => {
  const keys = ['OPENAI_API_KEY','GROWTH_OPENAI_MODEL','GROWTH_OPENAI_ENABLED','GROWTH_OPENAI_ALLOW_SPEND'];
  for (const key of keys) {
    const old = process.env[key];
    delete process.env[key];
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
  }
  t.mock.method(globalThis,'fetch',async () => { throw Error('No network'); });
});

test('no provider access, catalogue or evidence produces no invented results or external requests',async () => {
  const result = await plan({now});
  assert.equal(result.agents.length,8);
  assert.equal(result.audit.queries,null);
  assert.equal(result.ai,'off');
  assert.match(result.strategy,/baseline/);
  assert.ok(result.tasks.every(t => t.kind === 'action'));
  assert.match(result.agents.find(a=>a.id==='competitor').summary,/No current/);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('eight agents prioritise observed payments, content uses stocked products, private data stays out',async () => {
  const result = await plan(fixtures);
  assert.deepEqual(result.agents.map(a=>a.id).sort(), ['acquisition','analytics','competitor','content','conversion','manager','retention','seo']);
  assert.match(result.strategy,/36 more verified orders.*changed by [+]2.*checkout completion/);
  assert.ok(result.tasks.every((t,i)=>t.priority >= 1 && t.priority <= 5 && t.metric &&
    (!i || t.priority <= result.tasks[i-1].priority)));
  const seo = result.tasks.find(t=>t.kind==='seo');
  assert.equal(seo.payload.productId,item._id);
  assert.equal(seo.payload.expectedUpdatedAt, now.toISOString());
  assert.ok(seo.payload.title.length<=70 && seo.payload.description.length<=160);
  assert.match(seo.reason,/228 impressions and 2 clicks/);
  const drafts = result.tasks.filter(t=>t.kind==='social');
  assert.equal(drafts.length,2);
  assert.equal(drafts[0].payload.productId,mug._id);
  assert.equal(drafts[0].scheduledFor.toISOString(),'2026-12-18T13:30:00.000Z');
  assert.equal(drafts[1].scheduledFor.toISOString(),'2026-12-21T13:30:00.000Z');
  assert.match(drafts[1].payload.caption,/Rose Phone Case.*\nhttps:\/\/snera.in\/product\/rose-phone-case\?utm_source=instagram/);
  assert.match(result.tasks.find(t=>t.agent==='competitor').reason,/from INR 510.*Previously 530/);
  assert.match(result.agents.find(a=>a.id==='acquisition').summary,/instagram/);
  assert.ok(result.tasks.some(t=>t.agent==='conversion' && t.title.includes(item.name)));
  assert.ok(result.tasks.some(t=>t.agent==='retention' && t.metric==='repeatCustomers'));
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('retired, out of stock, noindex and external media do not enter content calendar', async () => {
  const products=[{...item,isActive:false},{...item,soldSizes:item.sizes},{...item,seo:{noIndex:true}},
    {...item,images:['https://cdn.snera.in.other.invalid/images/rose.jpg']}];
  const data=await plan({...fixtures,products});
  assert.ok(data.tasks.every(t=>t.kind!=='social' && t.kind!=='seo'));
});

test('clean pages are not rewritten from unrelated queries, unavailable or low-impression signals',async () => {
  const row = source.gsc.rows[0];
  const list=[{...row,query:'<tag>'},{...row,page:'https://evil.test/product/rose-phone-case'},
    {...row,query:'private@email.example'},{...row,impressions:3}];
  const result=await plan({now,products:[item],sources:{gsc:{status:'ok',rows:list}}});
  assert.equal(result.audit.queries,1);
  assert.equal(result.audit.complete,1);
  assert.equal(result.tasks.some(t=>t.kind==='seo'),false);
  assert.ok(!JSON.stringify(result).includes('private@email'));
});

test('manager adapts priorities using comparable post-action evidence and preserves factual totals',async () => {
  const lesson = {agent:'content',kind:'social',metric:'paidOrders',before:3,after:1};
  const result=await plan({...fixtures,history:[lesson],metrics:{...fixtures.metrics,abandonedCarts:0},lifetime:{paidOrders:50}});
  const draft = result.tasks.find(t=>t.kind==='social');
  assert.match(result.strategy,/repeat purchases/);
  assert.equal(draft.priority,3);
  assert.match(draft.reason,/Association only/);
  assert.ok(result.tasks.find(t=>t.agent==='retention').priority>3);
});

function configure() {
  Object.assign(process.env,{GROWTH_OPENAI_ENABLED:'true',GROWTH_OPENAI_ALLOW_SPEND:'true',
    GROWTH_OPENAI_MODEL:'test-model',OPENAI_API_KEY:'local-fixture'});
}
function response(draft) {
  return {ok:true,json:async()=>({status:'completed',output:[
    {type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(draft)}]},
  ]})};
}
test('AI requires both approvals, uses one bounded request with no raw text and cannot change the target',async () => {
  configure();
  delete process.env.GROWTH_OPENAI_ALLOW_SPEND;
  assert.equal(readiness(),false);
  assert.equal((await plan(fixtures)).ai,'off');
  assert.equal(globalThis.fetch.mock.callCount(),0);
  configure();
  const draft={hook:'Which gift suits your desk?',shot:'Film the sample in natural light.',test:'Compare two camera angles.',link:'https://evil.invalid'};
  draft.review = { manager:'prove_demand', acquisition:'buying_question', seo:'https://evil.invalid', conversion:'__proto__' };
  globalThis.fetch.mock.mockImplementation(async()=>response(draft));
  const result=await plan(fixtures);
  assert.equal(result.ai,'enhanced');
  assert.equal(globalThis.fetch.mock.callCount(),1);
  const [url,opts] = globalThis.fetch.mock.calls[0].arguments;
  assert.equal(url,'https://api.openai.com/v1/responses');
  const body = JSON.parse(opts.body);
  assert.equal(body.store,false);
  assert.equal(body.max_output_tokens,650);
  assert.equal(body.text.format.strict,true);
  assert.equal(Object.keys(body.text.format.schema.properties.review.properties).length,7);
  assert.match(body.input,/searchEvidence/);
  assert.match(result.agents.find(a=>a.id==='manager').summary,/AI suggestion for review/);
  assert.match(result.tasks.find(t=>t.agent==='acquisition').payload.steps.at(-1),/community rules/);
  for(const data of [item.name,mug.name,source.gsc.rows[0].query,source.competitors.rows[0].title,item._id,mug._id]) {
    assert.ok(!opts.body.includes(data));
  }
  const social=result.tasks.find(t=>t.kind==='social');
  assert.ok(social.payload.caption.startsWith(draft.hook));
  assert.ok(social.payload.link.startsWith('https://snera.in/'));
  assert.ok(!JSON.stringify(result).includes('evil.invalid'));
});

test('API failure, refusal or ungrounded numeric claim preserves local copy and no metrics change',async () => {
  configure();
  const input={theme:'clothing',objective:'checkout completion'};
  assert.deepEqual(await suggest(input),{mode:'fallback'});
  globalThis.fetch.mock.mockImplementation(async()=>response({hook:'Get 50% off?',shot:'Zoom in slowly.',test:'Compare the frames.'}));
  const result=await plan(fixtures);
  assert.equal(result.ai,'fallback');
  assert.equal(result.tasks.some(t=>t.kind==='social' && t.payload.caption.includes('50%')),false);
  assert.ok(result.strategy.startsWith('36 more'));
  globalThis.fetch.mock.mockImplementation(async()=>({ok:true,json:async()=>({status:'incomplete'})}));
  assert.deepEqual(await suggest(input),{mode:'fallback'});
});

test('repeated audits preserve calendar slots and choose a stocked variant photo', async () => {
  const blue = 'https://cdn.snera.in/images/blue.webp';
  const product = {...item, colorGroups:[
    { name:'Red', images:item.images, soldSizes:item.sizes, isDefault:true },
    { name:'Blue', images:[blue], soldSizes:[] },
  ]};
  const before = new Date('2026-12-16T12:30:00Z');
  const drafts = async date => (await plan({now:date, products:[product]})).tasks.find(t=>t.kind==='social');
  const first = await drafts(before);
  const second = await drafts(new Date(+before + 2*3600000));
  assert.equal(first.payload.imageUrl,blue);
  assert.equal(first.scheduledFor.toISOString(),second.scheduledFor.toISOString());
  assert.equal(first.payload.link,second.payload.link);
});

test('without sales evidence an active cart outranks an untried featured product',async () => {
  const result=await plan({now, products:[item,{...mug,name:'Personalised Mug',isFeatured:true}],
    metrics:{productFunnel:[{productId:item._id,visitors:2,carts:1,conversions:0}]}});
  assert.equal(result.tasks.find(t=>t.kind==='social').payload.productId,item._id);
  assert.ok(result.tasks.find(t=>t.agent==='acquisition').payload.link.includes('utm_medium=social'));
});

const { auditSite } = require('../backend/services/growth/siteAudit');
const { buildManifest } = require('../backend/services/seoRender');

function auditing(t) {
  const old = process.env.GROWTH_SITE_CHECKS;
  t.after(() => {
    if (old === undefined) delete process.env.GROWTH_SITE_CHECKS;
    else process.env.GROWTH_SITE_CHECKS = old;
  });
  process.env.GROWTH_SITE_CHECKS = 'true';
}
const sitemap = slugs => '<urlset><url><loc>https://snera.in</loc></url>' +
  slugs.map(slug => '<url><loc>https://snera.in/product/' + slug + '</loc></url>').join('') + '</urlset>';

test('live checks require opt-in and rotate through canonical storefront products only', async t => {
  auditing(t);
  delete process.env.GROWTH_SITE_CHECKS;
  assert.deepEqual(await auditSite([item], now), {status:'disconnected',checked:0,issues:[]});
  assert.equal(globalThis.fetch.mock.callCount(),0);
  process.env.GROWTH_SITE_CHECKS='true';
  const six = Array.from({length:6},(_,i)=>({...item,_id:String(i+1).padStart(24,'0'),
    name:'Rose & Florals ' + i,slug:'case-' + i}));
  const ignored = [{...item,slug:'retired',isActive:false},{...item,slug:'private',seo:{noIndex:true}},
    {...item,slug:'duplicate',seo:{canonicalUrl:'https://snera.in/product/case-0'}},
    {...item,slug:'../../somewhere-else'},{...item,slug:'//outside.invalid/path'}];
  const {pages} = buildManifest(six,[],[]);
  const called=[];
  globalThis.fetch.mock.mockImplementation(async (url, opts) => {
    assert.equal(opts.redirect,'error');
    assert.ok(opts.signal);
    if (url==='https://snera.in/sitemap.xml') return new Response(sitemap(six.map(p=>p.slug)));
    called.push(url);
    const page = pages.find(p=>'https://snera.in'+p.path===url);
    return new Response('<html><head>'+page.head+'</head><body>'+page.body+'</body></html>');
  });
  for(const time of [now,new Date(+now+86400000)]) {
    assert.deepEqual(await auditSite([...six,...ignored],time),{status:'ok',checked:4,issues:[]});
  }
  assert.equal(new Set(called).size,6);
  assert.equal(globalThis.fetch.mock.callCount(),8);
});

test('sitemap mismatches and invalid published metadata become concrete SEO tasks',async t=>{
  auditing(t);
  globalThis.fetch.mock.mockImplementation(async url=>url.endsWith('sitemap.xml')
    ? new Response(sitemap(['stale','stale']).replace('</urlset>','<url><loc>https://untrusted.invalid/</loc></url></urlset>'))
    : new Response('<head><title>stale</title><script type="application/ld+json">bad</script></head>',
      {headers:{'x-robots-tag':'noindex'}}));
  const site=await auditSite([item],now);
  assert.equal(globalThis.fetch.mock.callCount(),2);
  const issues=site.issues.map(i=>i.problem).join(' ');
  for (const word of ['missing from sitemap','Duplicate','Unexpected host','title','canonical','description','blocked','heading','JSON-LD']) {
    assert.match(issues,new RegExp(word,'i'));
  }
  const result=await plan({now,products:[item],sources:{site}});
  const task=result.tasks.find(t=>t.agent==='seo' && t.title.includes('published'));
  assert.equal(task.priority,5);
  assert.equal(task.kind,'action');
  assert.ok(task.reason.includes(site.issues[0].path));
  assert.ok(!JSON.stringify(task).includes('untrusted.invalid'));
});

test('site check reports partial evidence on redirects and byte limits, without disclosing responses', async t=>{
  auditing(t);
  globalThis.fetch.mock.mockImplementation(async url=>url.endsWith('sitemap.xml')
    ? Response.redirect('https://example.invalid')
    : new Response('x'.repeat(512 * 1024 + 1)));
  const report=await auditSite([item],now);
  assert.equal(report.status,'partial');
  assert.equal(report.checked,0);
  assert.equal(report.issues.length,2);
  assert.equal(globalThis.fetch.mock.callCount(),2);
  assert.ok(!JSON.stringify(report).includes('example.invalid'));
});

