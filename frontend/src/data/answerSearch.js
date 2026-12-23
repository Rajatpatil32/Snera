// Match only published questions and answers. Keep shopper input on the device.
const intents = [
  [/\b(?:return\w*|refund\w*|exchange\w*|wapas|vapas)\b|वापस|रिटर्न/, /return|refund|exchange/],
  [/\b(?:total|delivered|shipping cost|with delivery|including delivery|delivery charge\w*|shipping charge\w*)\b|कुल/, /with standard shipping|pay with delivery/],
  [/\b(?:shipping|ship|delivery|arrive|kab|days?|time)\b|कब|डिलीवरी/, /how long|delivery take|receive|download/],
  [/\b(?:cost\w*|prices?|how much|kitne|kitna|daam|rate|kimat|keemat)\b|कीमत|दाम|कितने/, /cost|price|how much|stock/],
  [/\b(?:fit\w*|model\w*|compatible|iphone|samsung|phone|size\w*|dimensions?|measurements?|width|height|kitni)\b|साइज|साइज़|मॉडल/, /dimensions|phone|size|models|fit|wall|measure|large|wide|hang/],
  [/\b(?:custom\w*|personali\w*|print my|my name|apna)\b|नाम/, /personal|custom|prepare/],
  [/\b(?:material|fabric|cotton|kapda)\b|कपड़ा/, /made of|fabric|material/],
  [/\b(?:available|availability|stock|available hai|kharid|order now)\b|स्टॉक/, /stock|can i order|available|order this design/],
  [/\b(?:download|mp4|whatsapp|send|video)\b/, /download|share|whatsapp|video/]
];
function matchingAnswers(rows, input) {
  const query = String(input || '').slice(0,120).toLowerCase().replace(/[?!.,]/g,' ').replace(/\s+/g,' ').trim();
  if (!query) return rows;
  const words = query.split(' ').filter(w=>w.length>2 && !/^(how|the|can|you|with|this|does|what|for|and|are|hai|kya|will|that|please)$/.test(w));
  const exact = rows.filter(r=>words.length && words.every(w=>(r.q+' '+r.a).toLowerCase().includes(w)));
  if (exact.length) return exact;
  const intent = intents.find(([pattern])=>pattern.test(query));
  return intent ? rows.filter(r=>intent[1].test(r.q.toLowerCase())) : [];
}
module.exports = {matchingAnswers};
