'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildManifest } = require('../backend/services/seoRender');
const { buildProductSeo, buildCollectionSeo } = require('../backend/services/seo');

const invitation = {
  _id: 'a', slug: 'personalized-video-invitation', productType: 'digital-invitation',
  name: 'Personalized Video Invitation', category: 'Digital Video Invitations', price: 249,
  images: ['/invitations/assets/product-cover.webp'], gender: 'Unisex', isActive: true,
};
const collection = {
  name: invitation.category, slug: 'digital-video-invitations', group: 'gifts',
  description: 'Personalized digital invitation videos for every celebration.', products: ['a'],
};

test('the digital product and collection link directly to the studio and templates in HTML', () => {
  const { pages } = buildManifest([invitation], [collection]);
  const page = pages.find(p => p.path === '/product/' + invitation.slug);
  const list = pages.find(p => p.path === '/collection/' + collection.slug);
  for (const { head, body, indexable } of [page, list]) {
    assert.equal(indexable, true);
    assert.match(body, /href="\/invitations\/index\.html"/);
    assert.match(body, /href="\/invitations\/invitation-templates\.html"/);
    assert.match(body, /href="\/invitations\/whatsapp-invitation-message\.html"/);
    for (const slug of ['save-the-date','engagement-invitations','haldi-mehndi-invitations',
      'baby-shower-invitations','create-announcement','create-chhathi','create-naming','create-dhund',
      'wedding-invitation-wording','birthday-invitation-wording','hindi-invitation-maker']) {
      assert.equal(body.split('href="/invitations/' + slug + '.html"').length, 2, slug);
    }
    assert.doesNotMatch(body, /href="\/invitation-guides\//);
    assert.match(body, /₹249/);
    assert.doesNotMatch(head + body, /Unisex|standard shipping|before shipping|business days|shipping-policy|at checkout|shippingDetails|MerchantReturnPolicy/i);
  }
  assert.match(list.head, /WhatsApp/);
  assert.match(page.body, /My video orders/);
  assert.match(page.body, /no shipping charge/);
  assert.match(page.head, /DeliveryModeDirectDownload/);
});

test('new digital slugs and legacy records both describe direct download and use catalogue pricing', () => {
  for (const product of [{ ...invitation, slug: 'new-invitation' }, { ...invitation, productType: undefined }]) {
    const metadata = buildProductSeo(product, { collection });
    const { offers } = metadata.jsonLd.product;
    assert.equal(offers.price, 249);
    assert.equal(offers.priceCurrency, 'INR');
    assert.equal(offers.availableDeliveryMethod, 'http://purl.org/goodrelations/v1#DeliveryModeDirectDownload');
    assert.equal(offers.shippingDetails, undefined);
    assert.equal(offers.hasMerchantReturnPolicy, undefined);
    assert.match(metadata.faq[0].a, /₹249/);
  }
  const edited = buildCollectionSeo({ ...collection, description: 'Edited intro.', seo: { metaTitle: 'Edited title' } }, [invitation]);
  assert.equal(edited.intro, 'Edited intro.');
  assert.equal(edited.title, 'Edited title');
});

test('ordinary personalised gifts keep their shipping policies and checkout guidance', () => {
  const mug = { ...invitation, productType: 'physical', slug: 'custom-mug', name: 'Custom Mug', category: 'Gifts' };
  const gifts = { name: mug.category, slug: 'gifts', group: 'gifts' };
  const page = buildManifest([mug], [gifts]).pages.find(p => p.path === '/product/custom-mug');
  assert.match(page.body, /instructions at checkout/);
  assert.match(page.head, /shippingDetails/);
  assert.match(page.head, /hasMerchantReturnPolicy/);
  assert.doesNotMatch(page.body, /href="\/invitations\//);
});

test('retired invitation guide paths consolidate to the exact canonical guide', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '../frontend/public');
  const guides = ['wedding-invitation-wording', 'birthday-invitation-wording', 'whatsapp-invitation-message', 'hindi-invitation-maker'];
  const discovery = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
  assert.ok(discovery.includes('https://snera.in/invitations/invitation-templates.html'));
  assert.doesNotMatch(discovery, /https:\/\/snera\.in\/invitation-guides\//);
  for (const guide of guides) {
    const html = fs.readFileSync(path.join(root, 'invitation-guides', guide + '.html'), 'utf8');
    const target = 'https://snera.in/invitations/' + guide + '.html';
    assert.ok(html.includes('<meta http-equiv="refresh" content="0; url=' + target + '">'));
    assert.ok(html.includes('<link rel="canonical" href="' + target + '">'));
    assert.ok(html.includes('<a href="' + target + '">'));
    assert.doesNotMatch(html, /content="noindex/);
    assert.ok(discovery.includes(target));
  }
});

test('the video maker explains the free preview and paid download, preserving new editorial changes', () => {
  const old = { metaTitle:'Personalized Video Invitations Online | SNERA',
    metaDescription:'Customize original video invitation templates for weddings, birthdays and more. Add event details, preview, and download your MP4 invitation online.' };
  for(const price of [199,249]) {
    const product = {...invitation,price,seo:old};
    const s=buildProductSeo(product);
    assert.match(s.title,/Video Invitation Maker for WhatsApp/);
    for (const field of [s.title,s.description,s.og.title,s.og.description]) assert.ok(field.includes('₹'+price));
    assert.match(s.description,/Preview free/);
    assert.ok(s.description.length<=160);
    const c=buildCollectionSeo(collection,[product]);
    assert.ok(c.description.includes('₹'+price));
    assert.deepEqual(c.designChoices.map(x=>x.occasion), ['Wedding','Engagement','Birthday','Baby shower']);
    const {body}=buildManifest([product],[collection]).pages.find(page=>page.path==='/collection/'+collection.slug);
    for(const option of c.designChoices) assert.ok(body.includes('href="'+option.path+'"'));
  }
  const edited = buildProductSeo({...invitation,seo:{metaTitle:'My new title | SNERA',metaDescription:'A new description.'}});
  assert.equal(edited.title,'My new title | SNERA');
  assert.equal(edited.description,'A new description.');
});

test('invitation shopping answers match the studio handoff, with Hindi guidance and no physical-product spillover', () => {
  const { pages } = buildManifest([invitation], [collection]);
  const product = buildProductSeo(invitation, {collection});
  const group = buildCollectionSeo(collection, [invitation]);
  assert.match(product.studioAnswers[0].q, /without signing in/);
  assert.match(product.studioAnswers[0].a, /Sign in or create an account/);
  assert.match(group.studioAnswers[0].a, /separate quote/);
  assert.equal(group.studioAnswers[1].lang, 'hi');
  assert.equal(group.studioAnswers[1].path, '/invitations/create-hindi-royal.html');
  for (const meta of [product,group]) {
    const {body} = pages.find(page=>page.path===meta.path);
    for (const answer of meta.studioAnswers) {
      assert.equal(body.split(answer.q).length,2);
      assert.ok(body.includes(answer.a));
      if (answer.path) assert.ok(body.includes('href="'+answer.path+'">'+answer.label+'</a>'));
      if (answer.lang) assert.ok(body.includes('<section lang="hi"><h2>'+answer.q+'</h2>'));
    }
  }
  assert.equal(buildCollectionSeo({...collection,slug:'gifts'},[]).studioAnswers,undefined);
  assert.equal(buildProductSeo({...invitation,slug:'mug',name:'Mug',category:'Gifts',productType:'physical'}).studioAnswers,undefined);
});
