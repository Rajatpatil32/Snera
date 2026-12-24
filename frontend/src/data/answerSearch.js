// Match only published questions and answers. Keep shopper input on the device.
const intents = [
  [/\b(?:delivery|shipping|courier)\s+(?:charge\w*|fees?|kitn[ai]|free|cost)|free (?:delivery|shipping)|how much (?:is |for )?(?:shipping|delivery)|delivery ke saath|डिलीवरी (?:चार्ज|फ्री)|शिपिंग चार्ज/, /standard shipping|delivery charge|shipping cost|pay with delivery/],
  [/\b(?:nfc|tap|instagram|spotify|insta|song link|gaana)\b|एनएफसी|गाना|लिंक/, /nfc|instagram|spotify|tap|kitten|six dog|link should/],
  [/\b(?:gsm|g s m)\b|जीएसएम/, /gsm|fabric/],
  [/\b(?:shaadi|wedding website|rsvp|video or website)\b|शादी/, /wedding|website/],
  [/\b(?:kab tak|kitne din|kitne dino|how soon|how long|when will)\b|कितने दिन|कब तक/, /how long|delivery take|receive|download/],
  [/\b(?:stl|3d file|digital file)\b|एसटीएल/, /stl|digital file/],
  [/\b(?:return\w*|refund\w*|exchange\w*|wapas|vapas)\b|वापस|रिटर्न/, /return|refund|exchange/],
  [/\b(?:total|delivered|shipping cost|with delivery|including delivery|delivery charge\w*|shipping charge\w*)\b|कुल/, /with standard shipping|pay with delivery/],
  [/\b(?:shipping|ship|delivery|arrive|kab|days?|time)\b|कब|डिलीवरी/, /how long|delivery take|receive|download/],
  [/\b(?:cost\w*|prices?|how much|kitne|kitna|kitne ka|kitne ki|paisa|daam|rate|kimat|keemat)\b|कीमत|दाम|कितने/, /cost|price|how much|stock/],
  [/\b(?:fit\w*|model\w*|compatible|iphone|samsung|phone|size\w*|dimensions?|measurements?|width|height|kitni)\b|साइज|साइज़|मॉडल/, /dimensions|phone|size|models|fit|wall|measure|large|wide|hang/],
  [/\b(?:custom\w*|personali\w*|print my|my name|apna)\b|नाम/, /personal|custom|prepare/],
  [/\b(?:material|fabric|cotton|kapda)\b|कपड़ा/, /made of|fabric|material/],
  [/\b(?:available|availability|stock|available hai|kharid|order now)\b|स्टॉक/, /stock|can i order|available|order this design/],
  [/\b(?:download|mp4|whatsapp|send|video)\b/, /download|share|whatsapp|video/]
];
function matchingAnswers(rows, input) {
  const query = String(input || '').slice(0,120).toLowerCase().replace(/[?!.,]/g,' ').replace(/\s+/g,' ').trim();
  if (!query) return rows;
  if (/\b(?:price|cost|kitne ka|kitne ki|kimat|keemat)\b|कीमत|दाम/.test(query) && !/shipping|delivery|डिलीवरी/.test(query)) {
    const pricing = rows.filter(r=>/how much does|what is the price|how does the price|included in the price/i.test(r.q));
    if (pricing.length) return pricing;
  }
  if (query === 'size') return rows.filter(r=>/\bsizes?\b/i.test(r.q));
  const words = query.split(' ').filter(w=>w.length>2 && !/^(how|the|can|you|with|this|does|what|for|and|are|hai|kya|will|that|please)$/.test(w));
  const exact = rows.filter(r=>words.length && words.every(w=>(r.q+' '+r.a).toLowerCase().includes(w)));
  if (exact.length) return exact;
  for (const [pattern,topic] of intents) {
    if (!pattern.test(query)) continue;
    const hits = rows.filter(r=>topic.test(r.q.toLowerCase()));
    if (hits.length) return hits;
  }
  return [];
}
module.exports = {matchingAnswers};
