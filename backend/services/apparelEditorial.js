// Search snippets and answers for the four reviewed active designs. Keep seller overrides.
const reviewed = {
  "my-bodyguard-since-2001-raksha-bandhan-oversized-t-shirt": {
    "oldTitle": "My Bodyguard Since 2001 Raksha Bandhan | SNERA",
    "oldDescription": "My Bodyguard Since 2001 Raksha Bandhan. Explore Outerwear at SNERA. Material: 100% Premium Cotton 240 GSM Bio-Washed Fabric Oversized Fit.",
    "title": "My Bodyguard Since 2001 Rakhi Oversized T-Shirt | SNERA",
    "description": "Black My Bodyguard Since 2001 Rakhi oversized T-shirt with a line-art sibling design. A 240 GSM cotton tee for a brother or sister.",
    "question": "How is this Rakhi tee different from the cartoon version?",
    "answer": "This black tee uses a line-art illustration of a sister tying a rakhi. The separate cartoon design is on a white tee. The year 2001 is part of the print.",
    "photo": "https://cdn.snera.in/images/snera_1784718187439_929445.webp"
  },
  "my-bodyguard-since-2001-cartoon-raksha-bandhan-oversized-t-shirt": {
    "oldTitle": "My Bodyguard Since 2001 Cartoon Raksha | SNERA",
    "oldDescription": "My Bodyguard Since 2001 Cartoon Raksha. Explore Outerwear at SNERA. Material: Cute cartoon artwork Premium oversized fit Soft 100% cotton fabric.",
    "title": "My Bodyguard Since 2001 Cartoon Rakhi T-Shirt | SNERA",
    "description": "White My Bodyguard Since 2001 cartoon Rakhi T-shirt with a playful brother-and-sister print. Compare the black line-art edition before choosing.",
    "question": "Which design does the cartoon Rakhi T-shirt show?",
    "answer": "This white oversized T-shirt features the My Bodyguard Since 2001 cartoon artwork. The black line-art tee is a different design. The year is part of the artwork.",
    "photo": "https://cdn.snera.in/images/snera_1784719123833_517975.webp"
  },
  "still-stuck-with-you-raksha-bandhan-oversized-t-shirt": {
    "oldTitle": "Still Stuck With You Raksha Bandhan | SNERA",
    "oldDescription": "Still Stuck With You Raksha Bandhan. Explore Outerwear at SNERA. Material: 100% Premium Cotton 240 GSM Bio-Washed Fabric Oversized Fit. Colours",
    "title": "Still Stuck With You Rakhi Oversized T-Shirt | SNERA",
    "description": "White Still Stuck With You Rakhi oversized T-shirt with a playful sibling message. A 240 GSM cotton tee for a light-hearted Raksha Bandhan gift.",
    "question": "Is Still Stuck With You the same as the Bodyguard cartoon tee?",
    "answer": "No. This white tee shows the Still Stuck With You message. The My Bodyguard Since 2001 cartoon tee is a separate design.",
    "photo": "https://cdn.snera.in/images/snera_1784719566041_614373.webp"
  },
  "snera-overthinking-expert-oversized-t-shirt-or-sochna-mera-kaam-hai-tension-aapka-or-hindi-graphic-tee-or-black-unisex-streetwear": {
    "oldTitle": "SNERA \"Overthinking Expert\" Oversized | SNERA",
    "oldDescription": "SNERA \"Overthinking Expert\" Oversized. Explore Outerwear at SNERA. Material: 100% Premium Heavyweight Cotton, 240 GSM. Colours: Black. Options: S, M, L. Shop",
    "title": "Overthinking Expert Hindi Oversized T-Shirt | SNERA",
    "description": "Overthinking Expert black oversized T-shirt in 240 GSM cotton with the Hindi quote “Sochna Mera Kaam Hai Tension Aapka”. Check sizes and photos.",
    "question": "What does the Overthinking Expert T-shirt say?",
    "answer": "The black oversized tee features “OVERTHINKING EXPERT” and “SOCHNA MERA KAAM HAI TENSION AAPKA” with an illustrated desk scene. It is a Hindi quote design, separate from the Don’t Overthink tee.",
    "photo": "https://cdn.snera.in/images/snera_1779009771387_393405.webp"
  }
};
module.exports = function apparelEditorial(product, seo) {
  const d = Object.hasOwn(reviewed, product.slug) && reviewed[product.slug];
  if (!d || product.images?.[0] !== d.photo) return;
  const raw = product.seo || {};
  let changed = false;
  if (raw.metaTitle === d.oldTitle) {
    seo.title = d.title;
    if (!raw.ogTitle || raw.ogTitle === d.oldTitle) seo.og.title = d.title;
    changed = true;
  }
  if (raw.metaDescription === d.oldDescription) {
    seo.description = d.description;
    if (!raw.ogDescription || raw.ogDescription === d.oldDescription) seo.og.description = d.description;
    seo.faq.unshift({ q: d.question, a: d.answer });
    changed = true;
  }
  if (changed) seo.editorialRevision = '2026-12-28T00:15:00Z';
};
