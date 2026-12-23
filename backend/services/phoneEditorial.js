'use strict';

// Match specific accessories before cases. The design name alone is never
// evidence of stock, dimensions, charging speed or included hardware.
const guides = [
  [/converter.*side bumper/i, 'Match the bumper to your current iPhone.', 'Check the side buttons and charging port against your current phone. The newer model in the design name describes the look only.', 'current iPhone model and bumper colour'],
  [/converter.*camera ring|camera ring.*converter/i, 'Check the camera layout on your current iPhone.', 'Select your existing iPhone, then compare the rear camera openings. If you already use lens guards, check clearance before combining them with the ring.', 'current iPhone model and existing lens guards'],
  [/converter|to 17 pro style/i, 'Choose your current iPhone for this cosmetic conversion.', 'Read Model Name under Settings → General → About. The newer style changes the outside of the phone only. Check the model and finish together before ordering.', 'current iPhone model and preferred finish'],
  [/charger|cable protector/i, 'A protective cover for an existing charger.', 'Check the wattage and shape printed on your adapter. A phone model alone cannot identify the charging brick. Compare the cable exit and plug orientation too.', 'adapter wattage, plug shape and cable type'],
  [/airpods/i, 'Match the charging case and AirPods generation.', 'Check the generation in Bluetooth settings and compare the charging port, hinge and speaker openings on your charging case. A phone model cannot determine the fit.', 'AirPods generation and charging port'],
  [/watch strap/i, 'Check the case size on the back of your Apple Watch.', 'Use the millimetre marking on the watch body and the series name to confirm the connector. Wrist circumference measures strap length, a separate check.', 'Apple Watch series, case size and wrist measurement'],
  [/wallet/i, 'Check the attachment against your phone case.', 'Ask how the wallet attaches to your current cover and check whether its top edge will clear the camera bump. Confirm the card capacity before ordering.', 'phone model and current cover'],
  [/suction/i, 'Check the phone surface and mounting area.', 'Check for a smooth, flat area clear of the camera bump. Test the grip over a soft surface before letting go of your phone.', 'case texture and mounting surface'],
  [/lens protector|camera ring/i, 'Match the rear lenses and check case clearance.', 'Compare the number and spacing of the rear lenses. A tight case opening may leave too little room around each lens for an extra ring.', 'phone model and case camera opening'],
  [/privacy/i, 'Check screen size and privacy viewing angle.', 'Match the full model name and ask which viewing directions are shaded. Check whether the edges will clear the lip of your case.', 'phone model and preferred viewing direction'],
  [/screen protector|tempered glass|borderless glass/i, 'Check display edges and the front camera cutout.', 'Use the full model name to match the display and front sensors. If your case wraps over the screen edge, check the clearance so it does not lift the protector.', 'phone model and case edge'],
  [/photo|polaroid/i, 'Plan your photo crop around the camera opening.', 'Use the original photos and keep faces away from the upper corner. Confirm the crop for your exact camera layout before placing the order.', 'phone model, number of photos and layout'],
  [/custom|personali[sz]ed|brother sister/i, 'Check the artwork position against your camera cutout.', 'Confirm the phone model separately from the artwork choice. Check where the illustration will sit and confirm spelling if the design includes a name.', 'phone model and artwork details'],
  [/stand|kickstand/i, 'Check stand position and camera clearance.', 'Decide whether you need portrait or landscape viewing. Ask which angles the stand supports and whether it folds clear of the camera area.', 'phone model and viewing orientation'],
  [/camshield|slide camera/i, 'Check the sliding camera guard against your lenses.', 'Confirm the full Galaxy model in Settings → About phone. If you use lens rings, check that the slider can move over them without contact.', 'Galaxy model and lens protectors'],
  [/magsafe|magnetic|magfit/i, 'Check the camera opening and magnetic accessory fit.', 'Compare the space below the camera with the size of your wallet, grip or charging puck. A magnetic ring alone cannot add wireless charging to a phone.', 'phone model and magnetic accessory'],
  [/bumper|metal frame/i, 'Compare the button positions and port openings.', 'Check which edges the frame covers and whether your charging plug will fit through the opening. Confirm back coverage if that matters to you.', 'phone model and preferred coverage'],
  [/leather|fabric|woven|stone|glitter|charm|heart/i, 'Check the finish and how the case sits in your hand.', 'Compare the texture and any raised detailing with the way you use your phone. If you use a clamp mount, ask about the case thickness at the sides.', 'phone model and preferred finish'],
  [/silicone|grip/i, 'Match the volume buttons and camera cutout.', 'Check the exact model before choosing a colour. A matching colour or screen diagonal alone does not confirm the position of the buttons and camera opening.', 'phone model and colour'],
  [/.*/, 'Check the camera layout and side buttons.', 'Compare the rear camera shape and the location of the side controls. Confirm the full model name before choosing the design, especially when only a finish is listed.', 'phone model and preferred design'],
];

module.exports = function phoneEditorial(s, name, models, range, fields) {
  if (!s.inStock || !name) return;
  const [,hint, detail, request] = guides.find(([pattern]) => pattern.test(name));
  const fit = models.length === 1 ? 'Listed model: ' + models[0].model + '. '
    : models.length > 1 ? 'Options include ' + models.slice(0,3).map(m=>m.model).join(', ') + '. ' : '';
  const q = 'What should I check before ordering ' + name + '?';
  s.faq.unshift({q, a: fit + detail});
  if (s.sizes.some(value=>/\biPhone 13 Plus\b/i.test(value))) {
    s.buyerTip = {q:'Which iPhone 13 option should I choose?', a:'Check Model Name in Settings → General → About. Skip the “iPhone 13 Plus” label. Ask SNERA to verify the fit for your exact model before ordering.'};
  } else if (!models.length && !s.madeToOrder) s.buyerTip = {q:'How do I check the fit?', a:hint + ' Ask SNERA to confirm your ' + request + '.'};
  const prefix = name + (range ? ' · ' + range : '') + '. ';
  const model = /converter/i.test(name) && models.some(m=>m.model === 'iPhone 13 Pro') ? 'iPhone 13 Pro option listed. ' : '';
  if (!fields.metaDescription?.trim() && (prefix + hint).length <= 160) {
    s.description = prefix + ((prefix + model + hint).length <= 160 ? model : '') + hint;
    if (s.description.length < 109) s.description += ' Shop online in India from SNERA.';
    if (!fields.ogDescription?.trim()) s.og.description = s.description;
  }
  s.enquiry = { label:'Check fit on WhatsApp', message:'Hi SNERA, could you confirm the fit and price for ' + name + '?\n' + 'I can share my ' + request + '.\n' + s.url };
  s.phoneGuide = true;
  if (!(Date.parse(s.editorialRevision) >= Date.parse(module.exports.revision))) s.editorialRevision = module.exports.revision;
};
module.exports.revision = '2026-12-23T19:05:00Z';
