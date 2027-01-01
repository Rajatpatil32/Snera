// Shared by the custom printing pages and the static renderer during prerender.
const gifts = ['/collection/gifts', 'Browse personalised gifts'];
const tees = ['/collection/browse-oversized-graphic-tshirts', 'Browse oversized tees'];
const sizing = ['/size-guide', 'Check your size'];
const services = {
  'custom-phone-case-printing': ['Custom phone case printing', ['/collection/browse-personalised-phone-cases', 'Browse personalised cases']],
  'custom-keychain-printing': ['Custom keychain printing', ['/collection/gifts?section=keychains', 'Browse keychains']],
  'custom-mug-printing': ['Custom mug printing', gifts],
  'custom-tote-bag-printing': ['Custom tote bag printing', gifts],
  'custom-hoodie-printing': ['Custom hoodie printing', ['/collection/outerwear', 'Browse outerwear'], sizing],
  'custom-tank-top-printing': ['Custom tank top printing', sizing],
  'polo-tshirt-printing': ['Custom polo shirt printing', sizing],
  'name-and-text-tshirt-printing': ['Custom text T-shirt printing', ['/collection/just-mind-things', 'Browse quote tees'], sizing],
};

function customActions(page) {
  const message = page
    ? `Hi SNERA, I'm interested in “${page.h1}”. Can I share my design idea and get a quote?`
    : 'Hi SNERA, can I share a custom design idea and get a quote?';
  const specialised = page && services[page.slug];
  let serviceType = 'Custom T-shirt printing';
  let links = [tees, sizing];
  if (!page) links = [tees, gifts];
  else if (specialised) [serviceType, ...links] = specialised;
  else if (page.group === 'gift') {
    serviceType = 'Personalised gift printing';
    links = [gifts];
  } else if (page.group === 'wear') serviceType = 'Custom clothing printing';
  return { message, serviceType, links };
}

// Only the public, canonical products in this build can be recommended.
const ideas = {
  'personalised-gifts-for-men': [
    ['personalised-vehicle-number-plate-keychain', 'Number plate keychain', 'For someone who just bought a car, check the exact registration and spacing before you order.'],
    ['personalised-3d-printed-name-pen-holder', '3D printed name pen holder', 'For a new job, use the name he puts on his desk and check how much room he has beside the monitor.'],
  ],
  'personalised-gifts-for-women': [
    ['personalised-spotify-photo-nfc-keychain', 'Spotify photo keychain', 'Pair a favourite photo with the song you both remember. Test the share link before sending it.'],
    ['personalized-led-acrylic-name-lamp-1', 'LED acrylic name lamp', 'For a bedside shelf, measure the available width and choose the spelling she uses every day.'],
  ],
  'gift-ideas-for-boyfriend': [
    ['personalised-kettlebell-keychain', 'Personalised kettlebell keychain', 'Choose this for a gym bag and confirm which letters will fit on the miniature.'],
    ['personalised-spotify-photo-nfc-keychain', 'Spotify photo keychain', 'Turn a concert memory into a small gift using a photo from the night and a link to the song.'],
  ],
  'gift-ideas-for-girlfriend': [
    ['mini-polaroid-photo-collage-personalized-phone-case', 'Photo collage phone case', 'Check the phone model first and keep faces clear of the camera opening.'],
    ['personalized-led-anniversary-lamp', 'Personalised anniversary lamp', 'Pick the date you celebrate together and confirm the order of the names.'],
  ],
  'gift-ideas-for-couples': [
    ['heart-shaped-led-wedding-photo-frame-1', 'Heart-shaped wedding photo frame', 'Choose a picture with space around both faces so the curved edges leave them visible.'],
    ['personalized-couple-name-phone-case-custom-romantic-couple-cover-for-iphone-android', 'Couple name phone case', 'Check both names and the exact handset. If buying two covers, select each phone separately.'],
  ],
  'birthday-gift-ideas-personalised': [
    ['personalised-name-tag-keychain', 'Name tag keychain', 'Use a nickname for a birthday surprise that can go straight onto a school or travel bag.'],
    ['personalized-led-acrylic-name-lamp-1', 'LED name lamp', 'For a room makeover, ask about the base size and power connection before choosing a spot.'],
  ],
  'anniversary-gift-ideas-personalised': [
    ['personalized-led-anniversary-lamp', 'Anniversary lamp', 'Write the month in words when sending the date to avoid a day and month mix-up.'],
    ['personalised-spotify-photo-nfc-keychain', 'Photo and music keychain', 'Pair a wedding photo with your first dance song. Check that the recipient can open the link on their phone.'],
  ],
  'personalised-gifts-for-friends': [
    ['custom-meme-face-keychain', 'Custom meme face keychain', 'Pick a clear close-up that your friend would be happy to carry in public.'],
    ['personalised-name-tag-keychain', 'Personalised name tag', 'For a group trip, give each bag its own name tag. Double-check the spelling for every person.'],
  ],
  'personalised-gifts-for-mom': [
    ['mini-polaroid-photo-collage-personalized-phone-case', 'Family photo phone case', 'Use photos with clear faces and similar lighting so the smaller pictures work together.'],
    ['personalized-led-acrylic-name-lamp-1', 'Acrylic name lamp', 'Decide between her name and the family nickname she loves. Confirm the lettering before production.'],
  ],
  'personalised-gifts-for-dad': [
    ['personalised-vehicle-number-plate-keychain', 'Personalised number plate keychain', 'Use the number of a favourite family vehicle and check every digit against a photograph.'],
    ['personalised-3d-printed-name-pen-holder', 'Desk name pen holder', 'For a study or home office, ask about the opening size if he uses wide fountain pens.'],
  ],
  'custom-keychain-printing': [
    ['personalised-name-tag-keychain', 'Name tag keychain', 'For text only, send the spelling and capitalisation you want on the tag.'],
    ['personalised-spotify-photo-nfc-keychain', 'NFC photo keychain', 'For a gift that opens music, prepare a photo and a shareable Spotify track or playlist link.'],
  ],
};

function giftIdeas(page, allowed = new Set()) {
  return (ideas[page?.slug] || []).filter(([slug]) => allowed.has(slug)).map(([slug, label, tip]) => {
    const price = allowed.get?.(slug);
    return [slug, price ? label + ' · ' + price : label, tip];
  });
}
module.exports = { customActions, giftIdeas };
