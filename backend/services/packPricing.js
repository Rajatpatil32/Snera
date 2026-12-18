const packs = require('../data/packs.json');

// Fixed catalogue IDs are shared by the cards and order records. Accept only
// option identifiers from the browser and derive all money and descriptions here.
function packLine(pack, config, qty) {
  if (!config || !Number.isInteger(config.count) || !Object.hasOwn(pack.prices, config.count)) return null;
  const {count, finish, designs, surprise, links, later} = config;
  const nfc = pack.tags.includes('nfc');
  if (typeof surprise !== 'boolean' || typeof later !== 'boolean' ||
      !Array.isArray(designs) || designs.length !== (surprise ? 0 : count) ||
      designs.some(i => !Number.isInteger(i) || i < 0 || i >= pack.designs.length) ||
      !(nfc ? ['Keychain'] : ['Keychain','Pink band','Black band']).includes(finish)) return null;
  if (!nfc && designs.some(i => !pack.finishes[finish].includes(i))) return null;
  if (!Array.isArray(links) || (!nfc && later) ||
      links.length !== (nfc && !later ? count : 0) ||
      links.some(v => typeof v !== 'string' || v.length > 350 || v.trim().length < 2 || /[<>\x00-\x1f\x7f]/.test(v))) return null;
  const names = Array.from({length:count}, (_,i) => surprise ? 'Surprise' : pack.designs[designs[i]]);
  const summary = links.length ? names.map((name,i) => (i+1)+'. '+name+' — '+links[i].trim()).join('\n')
    : surprise ? 'Surprise mix' : names.join(', ');
  return {productId:pack._id, name:pack.name, price:pack.prices[count] + (finish === 'Keychain' ? 0 : count*pack.bandPrice),
    qty, size:'Pack of '+count, colour:nfc ? null : finish, image:pack.images[finish==='Keychain'?0:1], isCustomised:true,
    customisation:summary + (later ? '\nLinks to follow via WhatsApp' : ''), customisationLater:later};
}
module.exports = {packs, packLine};
