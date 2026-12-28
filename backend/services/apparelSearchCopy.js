'use strict';

// Only the three published sibling designs had imported titles missing the garment.
// Keep each later title, description and social override independent.
const revision = '2026-12-28T04:30:00Z';
const cotton = '100% Premium Cotton 240 GSM Bio-Washed Fabric Oversized Fit';
const cartoon = 'Cute cartoon artwork Premium oversized fit Soft 100% cotton fabric';
const rakhi = new Map([
  ['My Bodyguard Since 2001 Cartoon Raksha Bandhan Oversized T-Shirt', {
    old: 'My Bodyguard Since 2001 Cartoon Raksha',
    material: cartoon, colour: 'White',
    cover: 'snera_1784719123833_517975.webp',
    evidence: 'a playful cartoon illustration of a protective brother and cheerful sister',
    copy: 'My Bodyguard Since 2001 is a cartoon oversized T-shirt for Raksha Bandhan. The artwork pairs a protective brother with his cheerful sister.',
  }],
  ['Still Stuck With You Raksha Bandhan Oversized T-Shirt', {
    old: 'Still Stuck With You Raksha Bandhan',
    material: cotton,
    cover: 'snera_1784719566041_614373.webp',
    evidence: 'a nostalgic childhood-inspired design',
    copy: 'Still Stuck With You is an oversized Raksha Bandhan T-shirt inspired by childhood memories. Compare the size guide with a tee your sibling wears.',
  }],
  ['My Bodyguard Since 2001 Raksha Bandhan Oversized T-Shirt', {
    old: 'My Bodyguard Since 2001 Raksha Bandhan',
    material: cotton, colour: 'Black',
    cover: 'snera_1784718187439_929445.webp',
    evidence: 'a clean line-art illustration of a sister tying a rakhi to her brother',
    copy: 'A sister ties a rakhi to her brother in the line drawing on this My Bodyguard Since 2001 oversized T-shirt for Raksha Bandhan.',
  }],
]);
const graphicTees = new Set([
  'The Master Planner', 'Against All Odds', 'Out of Time', 'Roll The Dice',
  'Everything Is Bullshit', 'Never Stop Learning', 'Stay Independent',
].map(name => name + ' Oversized T-Shirt'));

function reviewed(product) {
  return product.category === 'Outerwear' && product.isActive !== false &&
    typeof product.name === 'string' && product.slug === product.name.toLowerCase().replaceAll(' ', '-');
}

// Remove a complete old importer paragraph only. The live size selector and
// structured offers supersede the frozen size list and placeholder colour.
// Editorial fit advice may follow this paragraph in the rendered description.
function cleanDescription(product, text) {
  if (!reviewed(product) || typeof text !== 'string') return text;
  const row = rakhi.get(product.name);
  const facts = row?.colour ? row.material + '. Colours: ' + row.colour + '. Options: S, M, L.'
    : graphicTees.has(product.name)
      ? '100% Cotton | 240 GSM | Bio-Washed | Pre-Shrunk | Soft Finish. Colours: Default. Options: XS, S, M, L, XL, XXL.'
      : null;
  if (!facts) return text;
  const tail = '\n\n' + product.name + '. Explore Outerwear at SNERA. Material: ' + facts;
  if (!product.description?.endsWith(tail)) return text;
  const start = text.indexOf(tail);
  if (start < 1) return text;
  const rest = text.slice(start + tail.length);
  if (rest && !rest.startsWith('\n\n')) return text;
  return text.slice(0, start) + rest;
}

module.exports = (product, seo) => {
  if (!reviewed(product) || Date.parse(seo.editorialRevision) > Date.parse(revision)) return;
  const cleaned = cleanDescription(product, seo.longDescription);
  let changed = cleaned !== seo.longDescription;
  if (changed) seo.longDescription = cleaned;

  const row = rakhi.get(product.name);
  if (row && seo.image === 'https://cdn.snera.in/images/' + row.cover &&
      product.description?.includes(row.evidence)) {
    const oldTitle = row.old + ' | SNERA';
    const oldCopy = row.old + '. Explore Outerwear at SNERA. Material: ' + row.material +
      (row.colour ? '.' : '. Colours');
    for (const fields of [seo, seo.og]) {
      if (fields?.title === oldTitle) { fields.title = product.name.length > 60 ? product.name.replace(' Oversized T-Shirt', ' T-Shirt') : product.name; changed = true; }
      if (fields?.description === oldCopy) { fields.description = row.copy; changed = true; }
    }
    if (seo.focusKeyword === row.old) { seo.focusKeyword = product.name; changed = true; }
    if (Array.isArray(seo.keywords)) {
      const india = row.old.toLowerCase() + ' india';
      seo.keywords = seo.keywords.map(word => {
        if (word === row.old) { changed = true; return product.name; }
        if (word === india) { changed = true; return product.name.toLowerCase() + ' india'; }
        return word;
      });
    }
  }
  if (changed) seo.editorialRevision = revision;
};
module.exports.cleanDescription = cleanDescription;
