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
    assert.match(body, /href="\/invitations\/index\.html#templates"/);
    assert.match(body, /href="\/invitation-guides\/whatsapp-invitation-message\.html"/);
    assert.doesNotMatch(body, /href="\/invitations\/invitation-templates\.html"/);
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
