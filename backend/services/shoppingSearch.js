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
  ['frame','frames?'], ['sticker','stickers?'], ['pad','pads?'],
]);
function shoppingSearch(query) {
  const raw = String(query || '').trim().toLowerCase();
  if (!raw || raw.length > 100 || /[^a-z0-9 ?,.'’&-]/.test(raw)) return null;
  const terms = raw.replace(/\bt[ -]+shirts?\b/g,'tshirt').replace(/\bkey[ -]+(chain|ring)s?\b/g,'key$1')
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
module.exports = { shoppingSearch };
