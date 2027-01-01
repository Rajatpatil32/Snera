'use strict';
const {createHash}=require('node:crypto');
// Product-specific review of current SNERA photos and exact option labels.
// Keep later catalogue, cover and seller edits authoritative.
const entries=Object.freeze({
  "mini-polaroid-photo-collage-personalized-phone-case": {
    "name": "Mini Polaroid Photo Collage Personalized Phone Case",
    "cover": "https://snera.in/studio/0f91abd3d5b1c017.webp",
    "hash": "40e22d21c502cdab5cd71d2e29222c20cf21f1bd823fb49313d3e39e046e3b5c",
    "sizes": [
      "Standard"
    ],
    "oldAlt": "Mini Polaroid Photo Collage Personalized Phone Case",
    "oldDescription": "Mini Polaroid Photo Collage Personalized. Explore the listed device and accessory options. Shop online in India.",
    "oldOgDescription": "Mini Polaroid Photo Collage Personalized. Explore the listed device and accessory options. Shop online in India.",
    "alt": "Clear phone-case design preview with white-bordered mini photo collage",
    "notice": "Design preview: the phone and sample photographs illustrate the layout. The finished artwork and camera opening depend on the confirmed phone model.",
    "q": "How do I order a mini Polaroid photo collage case for my phone?",
    "a": "Before paying, ask SNERA on WhatsApp to confirm your exact phone model, the number of photos and the layout. The Standard option is not a phone model. There is no model selector or photo upload on this listing or in its checkout.",
    "copy": "Personalised mini Polaroid-style photo collage phone case with white-bordered photo prints. The listing describes a transparent glitter case design; ask SNERA to confirm the finish and fit for your phone. One personalised phone case is included; the phone in the preview is shown for scale.\n\nChoose original, clear photos of the moments you want to include. Leave space around faces so the collage can fit around the camera opening. Confirm the exact phone model, photo count, layout and available case finish with SNERA on WhatsApp before paying; the Standard option does not select your phone or collect your photos.",
    "meta": "Confirm your exact phone model, photo count and layout on WhatsApp before ordering.",
    "preOrderAdvice": "Before paying, confirm your exact phone model, photo count and layout with SNERA. Standard is not a phone model, and this checkout does not collect your photos.",
    "enquiryLabel": "Confirm model and photos on WhatsApp",
    "revision": "2026-12-28T03:09:00Z"
  },
  "ferrari-silicone-iphone-18-pro-18-pro-max-case": {
    "alt": "Red racing-inspired silicone phone case held in one hand, rear view",
    "second": "https://cdn.snera.in/images/snera_import_2ceaf69e95e3c7625cdeddbdd8ce26b9.webp",
    "secondAlt": "Four case examples in neon green, blue, lavender and yellow, rear views",
    "notice": "The red image and four-colour comparison are examples of the case finish, not individual photos of each phone model and colour. Choose your exact model and colour, and confirm the finish with SNERA if needed.",
    "q": "How do I choose the phone model and colour for this silicone case?",
    "a": "Select iPhone 18 Pro or iPhone 18 Pro Max, then choose Red, Neon Green, Blue, Lavender (listed as Levender), or Yellow. The red photo illustrates Red; the comparison image shows the other four colours. Check Settings → General → About for your model name. Individual model-and-colour photos are not available in this gallery.",
    "append": "For a colour comparison, use the red photo and the four-colour gallery image. A shared colour preview does not establish the camera and button layout for each model. Check the selected option, and ask SNERA to confirm any exact finish or fit details before ordering.",
    "name": "Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case",
    "cover": "https://cdn.snera.in/images/snera_import_c3704f70d27d5dd5e2d4b6991550af5a.webp",
    "hash": "b871902cd894769e1e992ef4fd262c7ec64952dfb6c8ec094373222e97f0fbed",
    "sizes": [
      "iPhone 18 Pro / Red",
      "iPhone 18 Pro / Neon Green",
      "iPhone 18 Pro / Blue",
      "iPhone 18 Pro / Levender",
      "iPhone 18 Pro / Yellow",
      "iPhone 18 Pro Max / Red",
      "iPhone 18 Pro Max / Neon Green",
      "iPhone 18 Pro Max / Blue",
      "iPhone 18 Pro Max / Levender",
      "iPhone 18 Pro Max / Yellow"
    ],
    "oldAlt": "Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case",
    "oldDescription": "Ferrari Silicone iPhone 18 Pro & 18 Pro. Explore the listed device and accessory options. Options: iPhone 18 Pro / Red, iPhone 18 Pro / Neon Green, iPhone 18",
    "oldOgDescription": "Ferrari Silicone iPhone 18 Pro & 18 Pro. Explore the listed device and accessory options. Options: iPhone 18 Pro / Red, iPhone 18 Pro / Neon Green, iPhone 18",
    "meta": "Ferrari Silicone iPhone 18 Pro & 18 Pro Max Case. Compare red, neon green, blue, lavender and yellow examples before choosing your model.",
    "revision": "2026-12-28T02:18:00Z"
  },
  "iphone-13-17-pro-series-to-iphone-18-pro-converter-with-side-bumper-camera-frame-upgrade-kit": {
    "alt": "Black, burgundy, glacier and silver iPhone 18 Pro style side bumper converter examples",
    "notice": "The gallery shows example finishes. Camera openings and button positions vary with the phone model selected.",
    "q": "Should I choose the side bumper or camera ring converter case?",
    "a": "Choose this kit for the side bumper and rear-camera frame format. The separate camera ring converter is a case with a ring around its camera opening. Compare the pieces and select the exact model and the finish you want; neither changes the camera or phone hardware.",
    "append": "Compare the bumper and camera-frame pieces in the gallery with the separate camera ring converter case. For a cosmetic change that also changes the look of the side edges, this is the bumper-format listing. Check whether any existing case or lens protector must be removed before fitting it.",
    "name": "iPhone 13–17 Pro Series to iPhone 18 Pro Converter with Side Bumper | Camera & Frame Upgrade Kit",
    "cover": "https://cdn.snera.in/images/snera_import_ebfdc640bb28dab39809e1061dfb9fee.webp",
    "hash": "6f31f5d8640d8c1c33baeca984f98c28c2a9196abb338e1e6115c7f08798e621",
    "sizes": [
      "Burgundy / iPhone 13 Pro",
      "Burgundy / iPhone 13 Pro Max",
      "Burgundy / iPhone 14 Pro",
      "Burgundy / iPhone 14 Pro Max",
      "Burgundy / iPhone 15 Pro",
      "Burgundy / iPhone 15 Pro Max",
      "Burgundy / iPhone 16",
      "Burgundy / iPhone 16 Pro",
      "Burgundy / iPhone 16 Pro Max",
      "Burgundy / iPhone 17",
      "Burgundy / iPhone 17 Pro",
      "Burgundy / iPhone 17 Pro Max",
      "Glacier / iPhone 13 Pro",
      "Glacier / iPhone 13 Pro Max",
      "Glacier / iPhone 14 Pro",
      "Glacier / iPhone 14 Pro Max",
      "Glacier / iPhone 15 Pro",
      "Glacier / iPhone 15 Pro Max",
      "Glacier / iPhone 16",
      "Glacier / iPhone 16 Pro",
      "Glacier / iPhone 16 Pro Max",
      "Glacier / iPhone 17",
      "Glacier / iPhone 17 Pro",
      "Glacier / iPhone 17 Pro Max",
      "Black / iPhone 13 Pro",
      "Black / iPhone 13 Pro Max",
      "Black / iPhone 14 Pro",
      "Black / iPhone 14 Pro Max",
      "Black / iPhone 15 Pro",
      "Black / iPhone 15 Pro Max",
      "Black / iPhone 16",
      "Black / iPhone 16 Pro",
      "Black / iPhone 16 Pro Max",
      "Black / iPhone 17",
      "Black / iPhone 17 Pro",
      "Black / iPhone 17 Pro Max",
      "Silver / iPhone 13 Pro",
      "Silver / iPhone 13 Pro Max",
      "Silver / iPhone 14 Pro",
      "Silver / iPhone 14 Pro Max",
      "Silver / iPhone 15 Pro",
      "Silver / iPhone 15 Pro Max",
      "Silver / iPhone 16",
      "Silver / iPhone 16 Pro",
      "Silver / iPhone 16 Pro Max",
      "Silver / iPhone 17",
      "Silver / iPhone 17 Pro",
      "Silver / iPhone 17 Pro Max"
    ],
    "oldAlt": "iPhone 13–17 Pro Series to iPhone 18 Pro Converter with Side Bumper | Camera & Frame Upgrade Kit"
  },
  "iphone-13-17-pro-series-to-iphone-18-pro-converter-case-camera-ring-upgrade-adapter": {
    "alt": "Orange iPhone 18 Pro style converter case design preview with camera surround",
    "notice": "The orange image is an example of the design, not a photo of every colour or phone model.",
    "q": "How does the camera ring converter case differ from a side bumper kit?",
    "a": "This listing is a converter case with an integrated rear-camera surround. Choose it for the case format rather than the separate bumper-and-frame kit. The appearance changes; the lenses, software and internal hardware stay the same.",
    "append": "The camera surround is part of the case design. Compare the visible camera openings with your own phone and check clearance if you use separate lens protectors. For a side-edge conversion instead, compare the separate bumper-and-frame listing.",
    "name": "iPhone 13–17 Pro Series to iPhone 18 Pro Converter Case – Camera Ring Upgrade Adapter",
    "cover": "https://snera.in/studio/dbca4235e8f96a4b.webp",
    "hash": "9a5e86437531d17e3c3f56aefb4b0cac2234df484e43cc118e952e70b1f1175d",
    "sizes": [
      "Orange / iPhone 13 Pro",
      "Orange / iPhone 13 Pro Max",
      "Orange / iPhone 14 Pro",
      "Orange / iPhone 14 Pro Max",
      "Orange / iPhone 15 Pro",
      "Orange / iPhone 15 Pro Max",
      "Orange / iPhone 16 Pro",
      "Orange / iPhone 16 Pro Max",
      "Orange / iPhone 17",
      "Orange / iPhone 17 Pro",
      "Orange / iPhone 17 Pro Max",
      "Black / iPhone 13 Pro",
      "Black / iPhone 13 Pro Max",
      "Black / iPhone 14 Pro",
      "Black / iPhone 14 Pro Max",
      "Black / iPhone 15 Pro",
      "Black / iPhone 15 Pro Max",
      "Black / iPhone 16 Pro",
      "Black / iPhone 16 Pro Max",
      "Black / iPhone 17",
      "Black / iPhone 17 Pro",
      "Black / iPhone 17 Pro Max",
      "Silver / iPhone 13 Pro",
      "Silver / iPhone 13 Pro Max",
      "Silver / iPhone 14 Pro",
      "Silver / iPhone 14 Pro Max",
      "Silver / iPhone 15 Pro",
      "Silver / iPhone 15 Pro Max",
      "Silver / iPhone 16 Pro",
      "Silver / iPhone 16 Pro Max",
      "Silver / iPhone 17",
      "Silver / iPhone 17 Pro",
      "Silver / iPhone 17 Pro Max",
      "Blue / iPhone 13 Pro",
      "Blue / iPhone 13 Pro Max",
      "Blue / iPhone 14 Pro",
      "Blue / iPhone 14 Pro Max",
      "Blue / iPhone 15 Pro",
      "Blue / iPhone 15 Pro Max",
      "Blue / iPhone 16 Pro",
      "Blue / iPhone 16 Pro Max",
      "Blue / iPhone 17",
      "Blue / iPhone 17 Pro",
      "Blue / iPhone 17 Pro Max",
      "Burgundy / iPhone 13 Pro",
      "Burgundy / iPhone 13 Pro Max",
      "Burgundy / iPhone 14 Pro",
      "Burgundy / iPhone 14 Pro Max",
      "Burgundy / iPhone 15 Pro",
      "Burgundy / iPhone 15 Pro Max",
      "Burgundy / iPhone 16 Pro",
      "Burgundy / iPhone 16 Pro Max",
      "Burgundy / iPhone 17",
      "Burgundy / iPhone 17 Pro",
      "Burgundy / iPhone 17 Pro Max"
    ],
    "oldAlt": "iPhone 13–17 Pro Series to iPhone 18 Pro Converter Case – Camera Ring Upgrade Adapter"
  },
  "xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max": {
    "alt": "Xmart 8K borderless tempered glass examples in front of red packaging",
    "notice": "The gallery shows the product range; select the glass for your exact display model.",
    "q": "Is the Xmart 8K glass the same size for iPhone 18 Pro and Pro Max?",
    "a": "The catalogue lists separate iPhone 18 Pro and iPhone 18 Pro Max choices. Select the full model name from your phone settings. Compare screen edges and the front sensor opening, especially if you use a case with a raised lip.",
    "copy": "Xmart 8K borderless tempered glass is listed in two model options: iPhone 18 Pro and iPhone 18 Pro Max. Choose the protector for the exact phone you have. The product photos show the packaged glass and its borderless design.\n\nBefore fitting, check whether your case overlaps the edge of the display, and compare the front camera and sensor opening with your phone. The 8K designation is the listing name; applying a protector does not change the display resolution.",
    "name": "Xmart 8K Borderless Tempered Glass for iPhone 18 Pro & 18 Pro Max",
    "cover": "https://cdn.snera.in/images/snera_import_cf2f1ab8aa6fefa8311bfc850f0123f7.webp",
    "hash": "7c6296bddaab9a1fd578572aec157df6ed42834514108780834d77da83f6b449",
    "sizes": [
      "iPhone 18 Pro",
      "iPhone 18 Pro Max"
    ],
    "oldAlt": "Xmart 8K Borderless Tempered Glass for iPhone 18 Pro & 18 Pro Max"
  },
  "multi-color-silicone-suction-pads": {
    "alt": "Multicolour silicone phone suction pad designs with rows of round suction cups",
    "notice": "The image shows assorted colour examples; choose a listed colour before ordering.",
    "q": "Can I use this silicone suction sticker on a mirror or textured phone case?",
    "a": "Use a clean, smooth, flat surface such as glass or a mirror. A textured, curved or dusty case may not grip evenly. Check the fit and test the hold over a soft surface before releasing your phone.",
    "copy": "Choose a silicone suction sticker for a phone grip on a smooth surface. The photo shows multiple pad colours with rows of circular suction cups. Pick a listed colour; the colour examples do not show which items are included in a single order.\n\nFor hands-free filming or video calls, first check that the back of your phone or case has a flat area away from the camera bump. Clean the mounting surface, press the pad against it and test the grip over a soft surface. Do not rely on it over a drop or on uneven or textured surfaces.",
    "name": "Multi-Color Silicone Suction Pads",
    "cover": "https://snera.in/studio/9ecba217be0a18bb.webp",
    "hash": "7f77c6fa5bac2e352493f7aae2e3be65977796a143601a1815525908d0feec7e",
    "sizes": [
      "Purple",
      "Baby Pink",
      "Yellow",
      "Light Pink",
      "Black",
      "Grey",
      "Sky Blue",
      "Royal Blue",
      "White",
      "Orange",
      "Red",
      "Neon Green",
      "Hot Pink",
      "Transparent Beige"
    ],
    "oldAlt": "Multi-Color Silicone Suction Pads"
  },
  "pitaka-magsafe-case-for-iphone-ultra-slim-aramid-fiber-cover": {
    "alt": "Numbered Pitaka slim iPhone case designs 1 to 10 with different patterns",
    "notice": "The numbered collage shows design examples; the camera cutout depends on the model you select.",
    "q": "How do I choose a Pitaka case model and numbered design?",
    "a": "Choose the option that combines your exact iPhone model and the numbered design from the collage. For the combined iPhone 13/14 label, confirm the fit with SNERA before ordering. Do not choose a Pro or Pro Max by matching only the design number.",
    "copy": "This Pitaka slim aramid fiber MagSafe case listing combines a phone-model choice with a numbered pattern choice. The gallery is a collage of ten designs, so compare their numbers, colours and patterns before selecting the corresponding option.\n\nRead Model Name in Settings → General → About and match it to the option in the selector. If the combined iPhone 13/14 label is unclear, send the exact model and design number to SNERA for a fit check. The camera opening can differ between models even when the pattern is the same. Check clearance for a magnetic wallet or charger before choosing an accessory.",
    "name": "Pitaka MagSafe Case for iPhone – Ultra Slim Aramid Fiber Cover",
    "cover": "https://cdn.snera.in/images/snera_import_2005ff57b96959114dc04d8381033836.webp",
    "publicHash": "5685222df153bcc7d7f6f3e88f3677f35176b3e7342ba72e9824fa200e85493b",
    "hash": "8794779d42a158900a2d02642d3c26f13de7eae0eab237121c794acd3a08b873",
    "sizes": [
      "iPhone 13/14 / 1",
      "iPhone 13/14 / 2",
      "iPhone 13/14 / 3",
      "iPhone 13/14 / 4",
      "iPhone 13/14 / 5",
      "iPhone 13/14 / 6",
      "iPhone 13/14 / 7",
      "iPhone 13/14 / 8",
      "iPhone 13/14 / 9",
      "iPhone 13/14 / 10",
      "iPhone 15 / 1",
      "iPhone 15 / 2",
      "iPhone 15 / 3",
      "iPhone 15 / 4",
      "iPhone 15 / 5",
      "iPhone 15 / 6",
      "iPhone 15 / 7",
      "iPhone 15 / 8",
      "iPhone 15 / 9",
      "iPhone 15 / 10",
      "iPhone 15 Pro / 1",
      "iPhone 15 Pro / 2",
      "iPhone 15 Pro / 3",
      "iPhone 15 Pro / 4",
      "iPhone 15 Pro / 5",
      "iPhone 15 Pro / 6",
      "iPhone 15 Pro / 7",
      "iPhone 15 Pro / 8",
      "iPhone 15 Pro / 9",
      "iPhone 15 Pro / 10",
      "iPhone 15 Plus / 1",
      "iPhone 15 Plus / 2",
      "iPhone 15 Plus / 3",
      "iPhone 15 Plus / 4",
      "iPhone 15 Plus / 5",
      "iPhone 15 Plus / 6",
      "iPhone 15 Plus / 7",
      "iPhone 15 Plus / 8",
      "iPhone 15 Plus / 9",
      "iPhone 15 Plus / 10",
      "iPhone 15 Pro Max / 1",
      "iPhone 15 Pro Max / 2",
      "iPhone 15 Pro Max / 3",
      "iPhone 15 Pro Max / 4",
      "iPhone 15 Pro Max / 5",
      "iPhone 15 Pro Max / 6",
      "iPhone 15 Pro Max / 7",
      "iPhone 15 Pro Max / 8",
      "iPhone 15 Pro Max / 9",
      "iPhone 15 Pro Max / 10",
      "iPhone 16 / 1",
      "iPhone 16 / 2",
      "iPhone 16 / 3",
      "iPhone 16 / 4",
      "iPhone 16 / 5",
      "iPhone 16 / 6",
      "iPhone 16 / 7",
      "iPhone 16 / 8",
      "iPhone 16 / 9",
      "iPhone 16 / 10",
      "iPhone 16 Pro / 1",
      "iPhone 16 Pro / 2",
      "iPhone 16 Pro / 3",
      "iPhone 16 Pro / 4",
      "iPhone 16 Pro / 5",
      "iPhone 16 Pro / 6",
      "iPhone 16 Pro / 7",
      "iPhone 16 Pro / 8",
      "iPhone 16 Pro / 9",
      "iPhone 16 Pro / 10",
      "iPhone 16 Pro Max / 1",
      "iPhone 16 Pro Max / 2",
      "iPhone 16 Pro Max / 3",
      "iPhone 16 Pro Max / 4",
      "iPhone 16 Pro Max / 5",
      "iPhone 16 Pro Max / 6",
      "iPhone 16 Pro Max / 7",
      "iPhone 16 Pro Max / 8",
      "iPhone 16 Pro Max / 9",
      "iPhone 16 Pro Max / 10",
      "Samsung S25 Ultra / 1",
      "Samsung S25 Ultra / 2",
      "Samsung S25 Ultra / 3",
      "Samsung S25 Ultra / 4",
      "Samsung S25 Ultra / 5",
      "Samsung S25 Ultra / 6",
      "Samsung S25 Ultra / 7",
      "Samsung S25 Ultra / 8",
      "Samsung S25 Ultra / 9",
      "Samsung S25 Ultra / 10"
    ],
    "oldAlt": "Pitaka MagSafe Case for iPhone – Ultra Slim Aramid Fiber Cover"
  },
  "njoyny-samsung-galaxy-s26-ultra-leather-magsafe-case-aluminum-frame-brown-black": {
    "alt": "Brown NJOYNY Galaxy S26 Ultra case design preview with a silver upper frame",
    "notice": "The main image shows the brown finish; it is not a photo of the black option.",
    "q": "Which colour should I choose for the Galaxy S26 Ultra case?",
    "a": "Brown and Black are the listed choices for this Galaxy S26 Ultra design. The main preview shows a brown back with a silver upper frame. Confirm the black finish and magnetic-accessory clearance before ordering if those details matter to you.",
    "copy": "This NJOYNY case listing pairs a leather-style back with an aluminium frame design for Samsung Galaxy S26 Ultra. Brown and Black are the two listed choices. The main product preview shows the brown back and silver upper camera area.\n\nUse Settings → About phone to match the full Galaxy model before selecting a finish. Compare the camera openings and raised frame with any lens protection you already use. If you use a magnetic charger, wallet or mount, confirm its fit with the case before buying; a magnetic fit does not establish charging performance.",
    "name": "NJOYNY Samsung Galaxy S26 Ultra Leather MagSafe Case – Aluminum Frame | Brown / Black",
    "cover": "https://snera.in/studio/86d46488fdd8c094.webp",
    "hash": "cc790e125a1e589063f4088266834dffdf16cc973d639351b3e1db32bc4ebc99",
    "sizes": [
      "Brown",
      "Black"
    ],
    "oldAlt": "NJOYNY Samsung Galaxy S26 Ultra Leather MagSafe Case – Aluminum Frame | Brown / Black"
  },
  "iphone-17-series-magsafe-transparent-case": {
    "alt": "Four transparent iPhone 17 series cases with different camera cutouts and magnetic ring designs",
    "notice": "The image compares sample camera layouts; select the case for your exact phone.",
    "q": "Will one transparent case fit every iPhone 17 series model?",
    "a": "No. Match your exact phone model to the listed option; different body shapes and camera openings need different cases. If the option label differs from the name displayed on your phone, confirm compatibility with SNERA before ordering.",
    "copy": "This transparent MagSafe case listing for the iPhone 17 series shows several back-cover shapes and magnetic ring designs. Choose the compatible case for your existing phone, not just the transparent finish.\n\nIn Settings → General → About, check the complete model name, then compare the camera opening and button layout with the selected option. If you plan to use a magnetic stand or charger, check the fit with that accessory rather than assuming every transparent case works with it.",
    "name": "iPhone 17 Series MagSafe Transparent Case",
    "cover": "https://cdn.snera.in/images/snera_import_2a317ce00f6907d36ace24a045ba786f.webp",
    "publicHash": "68709f9cbcd193fd7fc832923825e6880a5cb7c52129aaa0f57b5dc9f4d76843",
    "hash": "206d0c3916c8bbbcc70af34c2859ba50828d9a733723a99cf714b29105403ec5",
    "sizes": [
      "iPhone 17",
      "iPhone 17 Air",
      "iPhone 17 Pro",
      "iPhone 17 Pro Max"
    ],
    "oldAlt": "iPhone 17 Series MagSafe Transparent Case"
  }
});
const revision='2026-12-27T23:10:00Z';
function phoneReviewedEditorial(product, s) {
  const row=entries[product.slug];
  if (!row || !s.inStock || product.isActive===false || product.category!=='Phone Cases & Accessories' ||
      product.name!==row.name || product.images?.[0]!==row.cover ||
      (row.second && (product.images.length!==2 || product.images[1]!==row.second)) ||
      (row.preOrderAdvice && product.images.length!==1) || product.designMode || product.colorGroups?.length ||
      JSON.stringify(Array.from(product.sizes||[]))!==JSON.stringify(row.sizes)) return false;
  // A first build can read the public catalogue, which strips obsolete
  // shipping badges. Accept only the exact reviewed text from either source.
  const digest=createHash('sha256').update(String(product.description||'')).digest('hex');
  if (digest!==row.hash && digest!==row.publicHash) return false;
  if (row.copy) s.longDescription=row.copy;
  else if (row.append) s.longDescription += '\n\n' + row.append;
  const answer={q:row.q,a:row.a};
  s.faq.unshift(answer);
  // Retain the existing standard-iPhone-13 compatibility/price answer on converters.
  if (!row.append || row.second) s.buyerTip=answer;
  const raw=product.seo||{};
  if (!raw.imageAlt || raw.imageAlt===row.oldAlt) {
    const cover=s.images.find(im=>im.url===row.cover);
    if (cover) {
      cover.alt=row.alt;
      if (s.images[0]===cover) s.imageAlt=s.og.imageAlt=row.alt;
    }
  }
  if (row.second) {
    // Shared colour comparison, not an individual variant photograph.
    // Never use this map as a Merchant Center variant image.
    s.optionPreviewImages=Object.fromEntries(row.sizes.map(size=>[size,size.endsWith(' / Red') ? row.cover : row.second]));
    const comparison=s.images.find(im=>im.url===row.second);
    if (comparison && (!raw.imageAlt || raw.imageAlt===row.oldAlt)) comparison.alt=row.secondAlt;
    if (!raw.metaDescription || raw.metaDescription===row.oldDescription) s.description=row.meta;
    if (!raw.ogDescription || raw.ogDescription===row.oldOgDescription) s.og.description=s.description;
  }
  if (row.preOrderAdvice) {
    s.preOrderAdvice=row.preOrderAdvice;
    s.enquiry={label:row.enquiryLabel, message:`Hi SNERA, I’m interested in ${product.name}. Could you confirm the exact phone model, number of photos, layout and available case finish before I order?\n${s.url}`};
    if (!raw.metaDescription || raw.metaDescription===row.oldDescription) s.description=row.meta;
    if (!raw.ogDescription || raw.ogDescription===row.oldOgDescription) s.og.description=s.description;
  }
  s.imageNotice=row.notice;
  const updated=row.revision || revision;
  if (!(Date.parse(s.editorialRevision)>=Date.parse(updated))) s.editorialRevision=updated;
  return true;
}
module.exports=phoneReviewedEditorial;
module.exports.revision=revision;
