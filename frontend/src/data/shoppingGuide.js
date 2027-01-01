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
  const printFile = /\b(?:stl|s t l|3 ?m ?f)\b|एस ?टी ?एल|[3३] ?एम ?एफ/.test(q);
  if (printFile && /\b(?:scale|scaling|resize|enlarge|shrink|percentage)\b/.test(q)) {
    return ['/stl-files#scale','Calculate the scale for a 3D print'];
  }
  const nfc = /\b(?:nfc|n f c)\b|एनएफसी/.test(q);
  if (nfc && /\b(?:key ?chains?|key ?rings?|packs?)\b/.test(q)) {
    return ['/build-your-nfc-pack','Choose a personalised NFC keychain pack'];
  }
  // The finished keychain and the digital kit are separate purchases. A
  // physical product search or a request for a PDF alone stays in the shop.
  const chalisa = /\b(?:hanuman ?)?chal(?:i|ee)sa\b|चालीसा/.test(q);
  const digitalModel = /\b(?:digital|download|zip)\b|डिजिटल|डाउनलोड/.test(q) &&
    /\b(?:mini book|key ?chain|3d model|3d print|printable)\b|कीचेन|मिनी बुक|3डी/.test(q);
  if (chalisa && (printFile || digitalModel)) {
    return ['/stl-files/hanuman-chalisa-mini-book','Hanuman Chalisa mini book STL & 3MF download · ₹250'];
  }
  if (chalisa && /\b(?:key ?chains?|key ?rings?|mini book)\b|कीचेन|मिनी बुक/.test(q) &&
      !/\b(?:pdf|download|file|digital|lyrics)\b|डाउनलोड|डिजिटल/.test(q)) {
    return item('3d-printed-hanuman-chalisa-mini-book-keychain');
  }
  // Requests for a printable model may not mention the file extension.
  const modelRequest = /\b(?:3 ?d print(?:ing|able)? (?:files?|models?)|custom 3 ?d model(?:ling|ing)?|3 ?d model(?:s)? for (?:3 ?d )?printing)\b/.test(q)
    || /(?:3|३)डी प्रिंटिंग (?:की |के लिए )?(?:फाइल|फ़ाइल|मॉडल)/.test(q);
  if (printFile || modelRequest) {
    if (/\b(?:replacement|spare|knob|spacer)\b|पुर्जा/.test(q)) return ['/stl-files/replacement-parts', 'Measure a replacement part for an STL quote'];
    if (/\b(?:key ?chains?|key ?rings?)\b|कीचेन/.test(q)) return ['/stl-files/keychains', 'Plan a printable keychain and request an STL file'];
    if (/\b(?:png|jpe?g|images?|photos?|logo|sketch)\b|फोटो|तस्वीर/.test(q)) return ['/stl-files/image-to-stl', 'Turn a photo, sketch or logo into a custom STL'];
    return ['/stl-files', 'Explore 3D printing files and request a custom STL'];
  }
  // Only fixed product IDs go into links, even if a search includes personal details.
  const multiLink = /\b(?:multi ?links?|multiple links?|all (?:my |our )?links?|all in one|link in bio)\b/.test(q);
  if ((multiLink && (nfc || /\b(?:social|qr|cards?|stands?)\b/.test(q))) ||
      (/\b(?:social (?:media )?(?:nfc )?cards?|instagram (?:and )?whatsapp|whatsapp (?:and )?instagram)\b/.test(q) && (nfc || /\b(?:cards?|qr)\b/.test(q)))) {
    return ['/personalised-nfc/multi-link-social-card','Preview the Multi-Link Social NFC Card with QR'];
  }
  const reviewStand = /\bgoogle reviews?\b/.test(q) && /\b(?:stands?|cards?|plaques?|displays?)\b/.test(q);
  if (nfc || reviewStand) {
    if (nfc && /\b(?:demo|preview|simulat(?:e|or))\b/.test(q) && !/\b(?:for|doctor|clinic|cafe|salon|photographer)\b/.test(q)) {
      return ['/personalised-nfc#nfc-live', 'Preview an NFC tap for your profession'];
    }
    // Preserve precise product requests. A profession search opens a matching sample profile.
    if (nfc && !reviewStand && !/\b(?:reviews?|wedding tags?|photo frames?)\b/.test(q)) {
      const role = [
        [/\b(?:doctors?|clinics?|dentists?|physicians?)\b/,'doctor','a clinic'],
        [/\b(?:advocates?|lawyers?)\b/,'advocate','an advocate'],
        [/\b(?:ca|chartered accountants?)\b/,'ca','a chartered accountant'],
        [/\bphotographers?\b/,'photographer','a photographer'],
        [/\b(?:interior designers?|interiors?)\b/,'interior','an interior designer'],
        [/\b(?:graphic )?designers?\b/,'designer','a designer'],
        [/\b(?:real estate|realtors?|property agents?)\b/,'real-estate','a property agent'],
        [/\b(?:teachers?|tutors?)\b/,'teacher','a teacher'],
        [/\b(?:trainers?|fitness|gyms?)\b/,'fitness','a trainer'],
        [/\b(?:salons?|barbers?|hairdressers?)\b/,'salon','a salon'],
        [/\b(?:cafes?|restaurants?|chefs?)\b|café/,'cafe','a café'],
        [/\b(?:musicians?|bands?|singers?)\b/,'musician','a musician'],
        [/\b(?:creators?|influencers?)\b/,'creator','a creator'],
        [/\b(?:event|wedding) planners?\b/,'events','an event planner'],
        [/\b(?:developers?|freelancers?|programmers?)\b/,'it-freelancer','a freelancer'],
        [/\b(?:retailers?|shop owners?)\b/,'retailer','a shop owner']
      ].find(([pattern])=>pattern.test(q));
      if (role) return ['/personalised-nfc#nfc-for-'+role[1], 'Try the NFC demo for '+role[2]];
    }
    if (reviewStand || /\breviews?\b/.test(q)) return ['/personalised-nfc/google-review-stand', 'Customise a Google review stand'];
    if (/\b(?:weddings?|rsvp|invites?|invitations?|shaadi|shadi)\b|शादी/.test(q)) return ['/personalised-nfc#nfc-wedding', 'Personalise a wedding NFC tag'];
    if (/\b(?:photos?|frames?|memory|memories|keepsakes?)\b/.test(q)) return ['/personalised-nfc#nfc-memory', 'Personalise an NFC photo frame or memory gift'];
    if (/\b(?:instagram|insta|social|whatsapp|facebook|youtube)\b/.test(q)) return ['/personalised-nfc#nfc-social', 'Customise a social NFC card'];
    if (/\b(?:business|visiting|contact|vcard|portfolio)\b/.test(q)) return ['/personalised-nfc/business-card', 'Personalise an NFC business card'];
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
  if (/\bx ?mart\b/.test(q) && /\b(?:glass|8k)\b/.test(q) && !/\b(?:1[0-7]|samsung|android)\b/.test(q)) {
    return item('xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max');
  }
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
    if (/\b(?:custom(?:i[sz](?:ed|ation))?|personali[sz]ed|photo|name)\b/.test(q)) {
      return ['/collection/gifts', 'Compare personalised gifts and keychains'];
    }
  }
  if (/\bt ?shirts?\b/.test(q) && /\b(?:custom(?:i[sz]ed)?|print\w*|bulk|220 gsm|own design)\b/.test(q)) {
    return /\bbulk\b/.test(q) ? ['/custom/bulk-tshirt-printing', 'Ask about bulk T-shirt printing']
      : ['/custom/custom-tshirt-printing', 'Print your own design on a T-shirt'];
  }
  if (/\bcustom(?:i[sz]ed)? clothing\b/.test(q)) return ['/custom/customised-clothing-online-india', 'Explore custom clothing options'];
  return null;
}
module.exports = { shoppingGuide };
