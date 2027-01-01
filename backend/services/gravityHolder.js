'use strict';
const { validateProductFields, validateProductUrl } = require('./productUrls');

const approvedPrice = 1199;
const slug = 'self-centring-gravity-phone-holder-v2';
const category = 'Gifts';
const name = 'Self-Centring Gravity Phone Holder V2';
const gallery = {
  'https://snera.in/gravity-v2/holder.webp': 'CAD preview of the SNERA V2 desk stand with side rollers and two lower support wheels',
  'https://snera.in/gravity-v2/phone.webp': 'A phone standing upright between the rollers of the SNERA V2 desk holder in a CAD preview',
  'https://snera.in/gravity-v2/mechanism.webp': 'CAD cutaway showing the weighted arms, centre slider and lower wheels of the V2 gravity phone holder'
};
const fitNote = 'Enter your phone model, width, height and thickness in the customisation box. Measure in millimetres with the case on, including the camera bump.';

function catalogue(price = approvedPrice) {
  if (price === null) return [];
  if (!Number.isSafeInteger(price) || price < 1) throw Error('A positive physical product price in rupees is required');
  return [{
    name, slug, category, price, productType: 'physical', sizes: ['One Size'],
    tags: ['Desk & Organisers', '3D printed', 'made to order', 'gravity phone holder', 'mobile stand'],
    images: Object.keys(gallery),
    isActive: true, isFeatured: false,
    description: [
      'Pre-order one assembled SNERA V2 gravity phone holder for your desk. The 3D-printed stand includes the bearings, axle pins and fasteners. The phone is shown for scale. Print files are sold separately.',
      'For video calls or reading at your desk, lower the phone upright onto both bottom wheels near the centre. Its weight is designed to bring the side rollers inward and guide it towards the middle. Lift straight up so the counterweights can reopen the arms.',
      'The images are CAD previews of the prototype. Physical fit, load capacity and wear still need testing. For reference, the digital model used a 71 × 150 × 10 mm, 180 g test object. A curved case, uneven base or side buttons can interfere with the rollers.',
      'Use on a stable, level desk in portrait orientation. The rollers provide light contact and the phone can tilt. Keep away from edges and vibration. Never use as a car mount.',
      fitNote + ' Ask SNERA to check fit and confirm dispatch timing before ordering.'
    ].join('\n\n'),
    fabric: '3D-printed PLA with bearings and axle pins',
    careInstructions: 'Wipe with a dry cloth. Keep away from heat and check that both wheels turn freely before use.',
    seo: {
      metaTitle: 'Self-Centring Gravity Phone Holder V2 for Desk | SNERA',
      metaDescription: 'Pre-order the SNERA V2 gravity phone holder in India. See CAD previews of the assembled desk stand and check your phone and case dimensions before ordering.',
      focusKeyword: 'gravity phone holder',
      keywords: ['gravity phone holder', 'mobile stand for desk', '3D printed phone stand India'],
      imageAlt: Object.values(gallery)[0]
    }
  }];
}

// Replace the shared made-to-order frame advice for this one desk product.
function guide(product, seo) {
  if (product.slug !== slug || product.category !== category) return;
  seo.preOrder = true;
  if (product.seo?.imageAlt === Object.values(gallery)[0]) {
    for (const image of seo.images || []) if (Object.hasOwn(gallery, image.url)) image.alt = gallery[image.url];
  }
  const instructions = seo.facts?.find(row => row.label === 'Personalisation');
  if (instructions) Object.assign(instructions, {label: 'Phone fit', value: fitNote});
  seo.buyerTip = {
    q: 'What comes with the V2 desk holder?',
    a: 'You receive one assembled desk holder with its bearings, pins and fasteners. The phone and digital print files are excluded.',
    href: '/stl-files/gravity-phone-holder-v2', label: 'Print your own V2 · ₹' + require('../data/gravityKit.json').price + ' STL and 3MF download'
  };
  seo.preOrderAdvice = 'Prototype pre-order. The images are CAD previews. Physical fit, load and wear checks are pending. Confirm phone fit and dispatch timing before paying.';
  seo.enquiry = { label: 'Check phone fit on WhatsApp', message: 'Hi SNERA, could you check whether my phone and case fit the V2 desk holder and confirm dispatch timing?\n' + seo.url };
  const custom = seo.faq.find(row => row.q.startsWith('How do I personalise'));
  const fit = { q: 'Which measurements should I share?', a: fitNote + ' Mention any buttons near the side rollers.' };
  if (custom) Object.assign(custom, fit);
  else seo.faq.unshift(fit);
}

// Record even a skipped import so an admin archive, rename or removal survives restarts.
async function publish(Product, Collection, migrations, price = approvedPrice) {
  const [row] = catalogue(price);
  if (!row) return;
  const _id = 'snera-gravity-holder-v2';
  if (await migrations.findOne({_id})) return;
  if (!await Collection.exists({slug: 'gifts', name: category, isActive: true})) throw Error('Active Gifts collection required');
  validateProductFields(row);
  validateProductUrl(row.slug, row.slug);
  const existing = await Product.exists({$or: [{slug}, {slugHistory: slug}, {name}]});
  const item = existing || await Product.create(row);
  await migrations.updateOne({_id}, {$setOnInsert: {product: item._id, skipped: !!existing, completedAt: new Date()}}, {upsert: true});
}

module.exports = { catalogue, guide, publish };
