// Keep the original product results and filters. Offer a useful destination
// when the customer's words differ from the catalogue name.
function shoppingGuide(value, topics = [], spotlight = []) {
  const q = String(value || '').toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return null;
  const topic = (slug, label) => topics.some(t => t.slug === slug) ? ['/collection/' + slug, label] : null;
  const item = slug => {
    const found = spotlight.find(t => t.slug === slug);
    return found ? ['/product/' + slug, found.name] : null;
  };
  if (/\b(?:stl|s t l)\b/.test(q) && /\b(?:scale|scaling|resize|enlarge|shrink|percentage)\b/.test(q)) {
    return ['/stl-files#scale','Calculate the scale for a 3D print'];
  }
  const nfc = /\b(?:nfc|n f c)\b|एनएफसी/.test(q);
  if (nfc && /\b(?:key ?chains?|key ?rings?|packs?)\b/.test(q)) {
    return ['/build-your-nfc-pack','Choose a personalised NFC keychain pack'];
  }
  if (/\b(?:stl|s t l)\b/.test(q)) return ['/stl-files', 'Request a custom STL file for 3D printing'];
  // Only fixed product IDs go into links, even if a search includes personal details.
  const reviewStand = /\bgoogle reviews?\b/.test(q) && /\b(?:stands?|cards?|plaques?|displays?)\b/.test(q);
  if (nfc || reviewStand) {
    if (reviewStand || /\breviews?\b/.test(q)) return ['/personalised-nfc#nfc-review', 'Customise a Google review stand'];
    if (/\b(?:weddings?|rsvp|invites?|invitations?|shaadi|shadi)\b|शादी/.test(q)) return ['/personalised-nfc#nfc-wedding', 'Personalise a wedding NFC tag'];
    if (/\b(?:photos?|frames?|memory|memories|keepsakes?)\b/.test(q)) return ['/personalised-nfc#nfc-memory', 'Personalise an NFC photo frame or memory gift'];
    if (/\b(?:instagram|insta|social|whatsapp|facebook|youtube)\b/.test(q)) return ['/personalised-nfc#nfc-social', 'Customise a social NFC card'];
    if (/\b(?:business|visiting|contact|vcard|portfolio)\b/.test(q)) return ['/personalised-nfc#nfc-business', 'Personalise an NFC business card'];
    if (/\b(?:key ?fobs?|key ?tags?)\b/.test(q)) return ['/personalised-nfc#nfc-keychain', 'Customise an NFC keychain'];
    return ['/personalised-nfc', 'Explore personalised NFC cards, review stands and gifts'];
  }
  if (/\b(?:convert(?:er|or)?|conversion)\b/.test(q) && /\biphone|\b1[3-8]\b/.test(q)) {
    return topic('browse-iphone-converter-kits', 'Compare iPhone converter styles and check which models fit');
  }
  if (/\bbmw\b/.test(q) && /\bframes?\b/.test(q) && !/\b(?:bikes?|motorcycles?|[ms]1000rr)\b/.test(q)) {
    return topic('browse-bmw-car-frames', 'Compare BMW 3D car frames by model and finish');
  }
  if (/\bfortuner\b/.test(q) && /\bframes?\b/.test(q)) return topic('browse-fortuner-car-frames','Compare Fortuner 3D car frames');
  if (/\bsuction\b/.test(q) && /\b(?:stickers?|pads?|phone|mirror)\b/.test(q)) return item('multi-color-silicone-suction-pads');
  if (/\b(?:iphone )?camera rings?\b/.test(q) && !/samsung|galaxy|android|oneplus/.test(q)) return item('luxury-iphone-diamond-camera-ring');
  if (/\bgifts?\b/.test(q)) {
    const routes = [
      [/\b(?:mum|mom|mother)\b/, 'personalised-gifts-for-mom', 'Personalised gifts for Mom'],
      [/\b(?:dad|father)\b/, 'personalised-gifts-for-dad', 'Personalised gifts for Dad'],
      [/\bboyfriend\b/, 'gift-ideas-for-boyfriend', 'Gift ideas for your boyfriend'],
      [/\bgirlfriend\b/, 'gift-ideas-for-girlfriend', 'Gift ideas for your girlfriend'],
      [/\banniversary\b/, 'anniversary-gift-ideas-personalised', 'Personalised anniversary gifts'],
      [/\bcouples?\b/, 'gift-ideas-for-couples', 'Personalised couple gifts'],
      [/\b(?:women|her|wife|sister)\b/, 'personalised-gifts-for-women', 'Personalised gifts for her'],
      [/\b(?:men|him|husband|brother)\b/, 'personalised-gifts-for-men', 'Personalised gifts for him'],
      [/\bfriends?\b/, 'personalised-gifts-for-friends', 'Personalised gifts for friends'],
      [/\bbirthday\b/, 'birthday-gift-ideas-personalised', 'Personalised birthday gifts'],
    ];
    const match = routes.find(([pattern]) => pattern.test(q));
    if (match) return ['/custom/' + match[1], match[2]];
  }
  if (/\bt ?shirts?\b/.test(q) && /\b(?:custom(?:i[sz]ed)?|print\w*|bulk|220 gsm|own design)\b/.test(q)) {
    return /\bbulk\b/.test(q) ? ['/custom/bulk-tshirt-printing', 'Ask about bulk T-shirt printing']
      : ['/custom/custom-tshirt-printing', 'Print your own design on a T-shirt'];
  }
  if (/\bcustom(?:i[sz]ed)? clothing\b/.test(q)) return ['/custom/customised-clothing-online-india', 'Explore custom clothing options'];
  return null;
}
module.exports = { shoppingGuide };
