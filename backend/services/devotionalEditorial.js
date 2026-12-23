'use strict';
const originals = new Map(require('./devotionalFrames').catalogue().map(p => [p.slug, p]));
const designs = {
  'hanuman-3d-frame': {
    title: 'Hanuman 3D Wall Frame with Ram Naam | Bajrang Bali | SNERA',
    terms: ['Hanuman 3D wall frame', 'Bajrang Bali Ram Naam frame', 'Jai Shri Ram wall art'],
    summary: 'Choose a Hanuman 3D wall frame with raised hands, a flower garland and rings of Ram Naam on red. Compare the figure with the Hanuman Gada design.',
    alt: 'Hanuman in a yellow dhoti with raised hands against red rings of राम',
    questions: [
      ['Which Hanuman frame shows Bajrang Bali with both hands raised?', 'Choose the Hanuman 3D Art Frame for the full figure. The gold crown, red sash and garland sit in front of circles of राम lettering. The Gada frame focuses on the mace and a verse instead.'],
      ['Will the Ram Naam lettering be easy to read from across a room?', 'The largest lettering sits across the middle. The smaller words form a pattern around Hanuman. If you want to read each word from a particular seat, share the viewing distance and ask for the lettering size before ordering.']
    ],
    ask: 'Can you confirm the outer size, lettering size and dispatch date for the red Ram Naam design?'
  },
  'ganesha-3d-frame': {
    title: 'Ganesha 3D Frame with Vakratunda Mahakaya Mantra | SNERA',
    terms: ['Ganesha 3D frame', 'Vakratunda Mahakaya mantra frame', 'Ganpati housewarming gift'],
    summary: 'Explore a Ganpati 3D wall frame with the Vakratunda Mahakaya mantra, a seated Ganesha and a woven panel. Check the prayer layout for a housewarming gift.',
    alt: 'Saffron Ganpati on a woven panel beside the Vakratunda Mahakaya prayer and lotus motifs',
    questions: [
      ['Which Ganpati frame has the Vakratunda Mahakaya mantra?', 'The Ganesha 3D Art Frame pairs a seated Ganpati on the left with the prayer in Devanagari on the right. The ivory panel separates the words from the textured background so you can follow the lines from top to bottom.'],
      ['What should I check before gifting this frame for a griha pravesh?', 'If the recipient plans to read the mantra in a home mandir, confirm the printed text and letter height. Share the housewarming date and delivery PIN code with SNERA to check the expected timing before placing your order.']
    ],
    ask: 'Can you confirm the mantra text, dimensions and delivery estimate for the Ganpati frame?'
  },
  'black-mahadev-3d-frame': {
    title: 'Black Mahadev 3D Frame with Gold Trishul & Prayer | SNERA',
    terms: ['Black Mahadev 3D frame', 'Har Har Mahadev wall art', 'Shiva trishul frame'],
    summary: 'See a full-length Shiva figure holding a gold trishul beside a Har Har Mahadev prayer. Compare this black and gold 3D wall frame with Shiv Tandav.',
    alt: 'Full-length black Shiva with a gold trishul beside gold prayer lettering on black',
    questions: [
      ['Which Shiva frame has a gold trishul and Har Har Mahadev lettering?', 'The Black Mahadev 3D Art Frame has a full-length figure holding a trishul on the right. The prayer on the left ends with हर हर महादेव. Choose Shiv Tandav if you prefer a dance pose against a blue galaxy.'],
      ['How can I see the black figure clearly on a dark wall?', 'Soft light from the side helps the outline and gold details stand out. If your wall receives little light, ask for a closer view of the figure and the prayer before deciding where to display it.']
    ],
    ask: 'Can you confirm the prayer layout, frame depth and dispatch date for the black and gold Shiva design?'
  },
  'hanuman-gada-3d-frame': {
    title: 'Hanuman Gada 3D Wall Frame | Tum Rakshak Verse | SNERA',
    terms: ['Hanuman Gada 3D wall frame', 'Tum Rakshak Hanuman Chalisa frame', 'Bajrang Bali gada wall art'],
    summary: 'See the golden Hanuman Gada 3D frame with the Tum Rakshak verse in raised red lettering. Check the layout and depth of this made-to-order wall art.',
    alt: 'Diagonal golden Hanuman gada on white with raised red Tum Rakshak lettering',
    questions: [
      ['Does the Hanuman Gada frame show the whole Hanuman Chalisa?', 'The preview shows the Tum Rakshak line from the Hanuman Chalisa alongside a golden mace. It features one verse with Jai Shri Ram below, so choose this design for a short devotional reminder.'],
      ['How much space should I leave in front of the gada?', 'The rounded head of the mace projects forward. If the frame will sit inside a recessed shrine or behind a glass door, measure the available depth and confirm the distance from the back of the frame to its highest point.']
    ],
    ask: 'Can you confirm the Tum Rakshak lettering and total depth including the raised gada?'
  },
  'shiv-tandav-3d-frame': {
    title: 'Shiv Tandav 3D Wall Frame | Dancing Shiva in Blue | SNERA',
    terms: ['Shiv Tandav 3D wall frame', 'dancing Shiva wall art', 'Shiva galaxy frame'],
    summary: 'Discover a Shiv Tandav 3D frame with dancing Shiva in a yellow dhoti against a blue galaxy. Compare the pose and inscription with Black Mahadev.',
    alt: 'Dancing Shiva with a raised knee and yellow dhoti against a blue spiral galaxy',
    questions: [
      ['Which 3D frame shows Lord Shiva dancing against a galaxy?', 'The Shiv Tandav frame places a raised dancing Shiva figure in front of a spiral of blue stars. A small gold inscription sits above the raised hand. The Black Mahadev design shows a standing figure holding a trishul.'],
      ['Does this frame include the complete Shiv Tandav Stotram?', 'The preview has a short inscription above the dance scene. The figure and galaxy take up most of the frame. If the wording matters for your gift, confirm the exact line with SNERA before ordering.']
    ],
    ask: 'Can you confirm the gold inscription, outer dimensions and dispatch date for the blue Shiv Tandav frame?'
  }
};

module.exports = function devotionalEditorial(product, seo) {
  const original = originals.get(product.slug);
  if (!original || product.images?.[0] !== original.images[0] || product.name !== original.name) return;
  const d = designs[product.slug];
  if (!d) return;
  const fields = product.seo || {};
  if (fields.metaTitle === original.seo.metaTitle) seo.title = d.title;
  if (fields.metaDescription === original.seo.metaDescription) seo.description = d.summary;
  if (!fields.ogTitle) seo.og.title = seo.title;
  if (!fields.ogDescription) seo.og.description = seo.description;
  if (seo.images[0] && fields.imageAlt === original.seo.imageAlt) {
    seo.imageAlt = seo.og.imageAlt = seo.images[0].alt = d.alt + ' — design preview';
  }
  if (fields.focusKeyword === original.seo.focusKeyword) seo.focusKeyword = d.terms[0];
  seo.keywords = [...new Set([seo.focusKeyword, ...d.terms, ...(fields.keywords || []), 'SNERA'])];
  seo.faq.unshift(...d.questions.map(([q,a]) => ({q,a})));
  if (seo.madeToOrder && seo.buyerTip) {
    seo.buyerTip.href = '/collection/3d-car-frames?section=devotional';
    seo.buyerTip.label = 'Compare devotional frames';
  }
  seo.enquiry = {label:'Check frame details on WhatsApp',message:'Hi SNERA, I’m interested in ' + product.name + '. ' + d.ask + '\n' + seo.url};
  seo.devotional = true;
  seo.editorialRevision = '2026-12-23T18:46:00Z';
};
