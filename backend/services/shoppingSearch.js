'use strict';

// Only used after a literal search has no results. Keep each meaningful
// word, including model numbers. Never accept a caller-supplied pattern.
const aliases = new Map([
  ['cover','(?:case|cover)s?'], ['case','(?:case|cover)s?'],
  ['converter','convert(?:er|or)s?'], ['convertor','convert(?:er|or)s?'],
  ['personalized','personali[sz]ed'], ['personalised','personali[sz]ed'],
  ['silicon','silicone?'], ['silicone','silicone?'],
  ['tshirt','(?:t[ -]?shirt|tee)s?'], ['tee','(?:t[ -]?shirt|tee)s?'],
  ['keychain','key[ -]?(?:chain|ring)s?'], ['keyring','key[ -]?(?:chain|ring)s?'],
  ['gift','gifts?'], ['frame','frames?'], ['sticker','stickers?'], ['pad','pads?'],
]);
// Only a trailing INR limit is accepted. Do not drop model numbers,
// ranges, other currencies or unsupported conditions to force a match.
function budgetQuery(query) {
  if (typeof query !== 'string' || query.length>100) return null;
  const found = query.trim().match(/^(.+?)\s+(under|below|less than|up to|upto|at most)\s*(?:₹|rs\.?|inr)?\s*([1-9]\d{0,5}|[1-9]\d{0,2},\d{3})(?:\s*(?:rupees|rs\.?|inr))?\??$/i);
  if (!found) return null;
  return {subject: found[1], amount:Number(found[3].replace(',','')), inclusive:/^(?:up|at)/i.test(found[2])};
}
// The shared department includes bike and devotional frames. Only narrow
// results when the buyer explicitly requests a car frame.
function carFrameFilter(query) {
  if (typeof query !== 'string' || query.length>100 ||
      !/(?:^|[ -])(?:cars?|कार)(?:[ -]|$)/i.test(query) ||
      !/(?:^|[ -])(?:frames?|फ्रेम)(?:[ ?-]|$)/i.test(query) ||
      /\b(?:(?:super|motor)[ -]?)?bikes?\b|\bmotor[ -]?cycles?\b/i.test(query)) return {};
  return {$nor:[{name:/\b(?:(?:super|motor)[ -]?)?bikes?\b|\bmotor[ -]?cycles?\b/i},{tags:'devotional'}]};
}
function shoppingSearch(query) {
  const input = String(query || '').trim().toLowerCase();
  if (input.length > 100) return null;
  const dictionary = new Map(Object.entries({
    'कार':'car','फ्रेम':'frame','कवर':'cover','केस':'case','आईफोन':'iphone','टीशर्ट':'tshirt',
    'कीचेन':'keychain','चाबी':'keychain','हनुमान':'hanuman','चालीसा':'chalisa','गिफ्ट':'gift',
    'शादी':'wedding','निमंत्रण':'invitation','वीडियो':'video','फोटो':'photo','कीमत':'price',
    'का':'','की':'','के':'','है':'','चाहिए':'','मुझे':'','कितने':'','में':''
  }));
  const raw = input.replace(/[०-९]/g, n => String(n.charCodeAt(0)-2406))
    .split(/\s+/).map(w => dictionary.get(w) ?? w).join(' ').trim()
    .replace(/\bshaadi\b/g,'wedding')
    .replace(/\bx mart\b/g,'xmart').replace(/\bconvert(?= (?:to |1[78]\b))/g,'converter').replace(/\b(?:ki|ka) (?:keemat|daam|rate)\b/g,'price');
  if (!raw || raw.length > 100 || /[^a-z0-9 ?,.'’&-]/.test(raw)) return null;
  const terms = raw.replace(/\b(?:i am|i'm|im) (?:looking|searching) for\b/g,' ')
    .replace(/\b(?:how much (?:is|does)|do you (?:have|sell)|where (?:can|do) i (?:get|find|order)|i (?:need|want)|can you (?:show|find) me)\b/g,' ')
    .replace(/\b(?:cost|costs|ki price|ka price|kitne ka hai|kitna hai|chahiye|mujhe|kahan milega)\??$/,' ')
    .replace(/\b(?:three d|3 d)\b/g,'3d').replace(/\bi phone\b/g,'iphone')
    .replace(/\b(?:mujhe|chahiye)\b/g,' ')
    .replace(/\bb m w\b/g,'bmw').replace(/\bt[ -]+shirts?\b/g,'tshirt').replace(/\bkey[ -]+(chain|ring)s?\b/g,'key$1')
    .replace(/\biphone(?=\d)/g,'iphone ').split(/[^a-z0-9]+/).filter(Boolean);
  const words = [...new Set(terms.filter(t => !/^(?:where|can|i|buy|online|price|of|a|the|in|india|for|to|is|what|please|show|me)$/.test(t)))];
  if (!words.length || words.length > 7 || !words.some(w=>w.length >= 3)) return null;
  const hasFrame = words.some(w=>/^frames?$/.test(w)) && words.includes('bmw');
  const filters = words.filter(w => !(w === 'photo' && hasFrame)).map(w => {
    const singular = w.replace(/s$/,'');
    const token = words.includes('suction') && /^(?:pad|sticker)$/.test(singular)
      ? '(?:pad|sticker)s?' : aliases.get(w) || aliases.get(singular) || w;
    const pattern = '(?:^|[^a-z0-9])' + token + '(?:$|[^a-z0-9])';
    return { $or: ['name','category','sizes','slug'].map(field=>({[field]:{$regex:pattern,$options:'i'}})) };
  });
  return { $and: filters };
}
module.exports = { shoppingSearch, budgetQuery, carFrameFilter };
