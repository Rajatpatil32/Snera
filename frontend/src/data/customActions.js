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

module.exports = { customActions };
