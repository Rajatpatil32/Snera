const test=require('node:test');
const assert=require('node:assert/strict');
const {buildManifest}=require('../backend/services/seoRender');
test('public phone topic links and frame metadata stay distinct from the archived menu',()=>{
 const products=Array.from({length:16},(_,i)=>({_id:String(i),slug:'case-'+i,category:'Phone Cases & Accessories',name:(i<8?'iPhone':'Samsung')+' Case '+i,price:299}));
 products.push({_id:'car',slug:'car-frame',category:'3D Car Frames',name:'Car frame',price:1999});
 const {pages}=buildManifest(products,[{slug:'3d-car-frames',name:'3D Car Frames'}]);
 const page=path=>pages.find(p=>p.path===path);
 assert.match(page('/collection/3d-car-frames').head,/Automotive Wall Art/);
 assert.match(page('/collection/browse-iphone-cases').body,/href="\/collection\/phone-cases-accessories"/);
 assert.match(page('/collection/phone-cases-accessories').body,/href="\/collection\/browse-iphone-cases"/);
 for(const path of ['/','/shop'])assert.match(page(path).body,/href="\/invitations\/invitation-templates.html"/);
});

test('collection guides, covers and related pages use active catalogue data', () => {
  const cars = { slug: '3d-car-frames', name: '3D Car Frames' };
  const products = ['BMW M4', 'BMW M8', 'BMW M3', 'BMW M2', 'Thar', 'Defender'].map((name, i) => ({
    _id: String(i), slug: 'car-' + i, category: cars.name, name: name + ' Car Frame', price: 1999,
    images: ['https://cdn.snera.in/images/car-' + i + '.webp'],
  }));
  const shirts = { slug: 'just-mind-things', name: 'Just Mind Things' };
  products.push({ _id: 'tee', slug: 'tee', name: 'Ek Din Zaroor', category: shirts.name, price: 1299, updatedAt: '2026-12-22T12:30:00Z' });
  const {pages, discovery} = buildManifest(products, [cars, shirts]);
  const page = slug => pages.find(p => p.path === '/collection/' + slug);
  assert.match(page('browse-bmw-car-frames').body, /href="\/collection\/3d-car-frames"/);
  assert.deepEqual(discovery.relatedSlugs['browse-bmw-car-frames'], [cars.slug]);
  assert.match(page(cars.slug).body, /mounted miniature/);
  assert.deepEqual(page(cars.slug).images, [products[0].images[0]]);
  assert.equal(page(cars.slug).lastmod, '2026-12-24T10:30:00.000Z');
  assert.match(page(cars.slug).head, /VideoObject/);
  assert.match(page(cars.slug).body, /car-frames\.mp4/);
  assert.match(page(shirts.slug).body, /href="\/size-guide"/);
  assert.equal(page(shirts.slug).lastmod, '2026-12-22T12:30:00.000Z');
  const hidden = buildManifest(products, [{ ...cars, seo: { noIndex: true } }]);
  assert.doesNotMatch(hidden.pages.find(p => p.path === '/collection/browse-bmw-car-frames').body, /href="\/collection\/3d-car-frames"/);
});
