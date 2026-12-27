'use strict';

// Reviewed against SNERA's published product artwork descriptions on 28 Dec IST.
// The names identify graphic designs even when their product title omits "graphic".
const revision = '2026-12-27T20:00:00Z';
const designs = {
  'out-of-time-oversized-t-shirt': {
    title: 'Out of Time Melting Clock Oversized T-Shirt',
    description: 'Surreal melting-clock artwork on a relaxed oversized T-shirt. Compare the print and available sizes before ordering from SNERA in India.',
    focus: 'melting clock oversized t-shirt',
    q: 'What is the artwork on the Out of Time tee?',
    a: 'The artwork is a surreal melting clock, a visual reference to passing time. Choose it for the illustration rather than a text-only motivational quote.',
  },
  'learn-more-earn-more-oversized-t-shirt': {
    title: 'Learn More Earn More Motivational Oversized Tee',
    description: 'A Learn More Earn More typography tee for students, creators and graduation gifts. Compare available sizes on SNERA before ordering.',
    focus: 'learn more earn more motivational t-shirt',
    q: 'Is Learn More Earn More a quote or an illustrated design?',
    a: 'It is a typography-led motivational design about learning and earning. It is a suitable casual gift for a course milestone or study group.',
  },
  'believe-beyond-limits-oversized-t-shirt': {
    title: 'Believe Beyond Limits Cosmic Oversized T-Shirt',
    description: 'A floating figure in a cosmic scene illustrates the Believe Beyond Limits message. Shop the oversized graphic tee from SNERA in India.',
    focus: 'cosmic motivational oversized t-shirt',
    q: 'How is Believe Beyond Limits different from a slogan-only tee?',
    a: 'The design uses a figure floating in the universe with arms spread. The cosmic illustration conveys the message visually rather than relying on wording alone.',
  },
  'ae-zindagi-gala-daba-de-oversized-t-shirt': {
    title: 'Ae Zindagi Gala Daba De Hindi Graphic T-Shirt',
    description: 'Ae Zindagi Gala Daba De is an oversized Hindi dark-humour tee with vintage-style distressed lettering and artwork. View the design at SNERA.',
    focus: 'ae zindagi gala daba de hindi t-shirt',
    q: 'What kind of print is on the Ae Zindagi tee?',
    a: 'This design combines distressed vintage-style artwork with expressive Hindi typography. It uses dark humour about everyday frustration; check the wording before gifting.',
  },
  'venom-strike-oversized-t-shirt': {
    title: 'Venom Strike Spider Graphic Oversized T-Shirt',
    description: 'A spider-inspired graphic with red accents for dark streetwear. Compare the Venom Strike oversized T-shirt in its available colours at SNERA.',
    focus: 'spider graphic oversized t-shirt',
    q: 'What makes the Venom Strike artwork distinctive?',
    a: 'The spider-inspired artwork has bold red accents. Compare the colour options and product photos to choose the contrast you prefer.',
  },
  'snera-never-settle-oversized-graphic-tee': {
    title: 'Never Settle Roaring Tiger Oversized Tee | SNERA',
    description: 'Roaring tiger art and vintage lettering on the Never Settle heavyweight cotton oversized tee. View the back graphic and sizes at SNERA.',
    focus: 'roaring tiger never settle oversized tee',
    q: 'Is the Never Settle tee a back-print design?',
    a: 'Yes. The listing describes a detailed roaring tiger back graphic paired with vintage typography. A backpack or closed jacket will conceal much of the back artwork.',
  },
  'born-to-be-winner-oversized-t-shirt': {
    title: 'Born To Be Winner Trophy Graphic Oversized Tee',
    description: 'An athlete lifting a trophy under stadium lights on an oversized graphic tee. A sports-inspired design for football fans and milestone gifts.',
    focus: 'trophy football graphic oversized tee',
    q: 'Does Born To Be Winner feature a trophy?',
    a: 'Yes. The listed illustration shows an athlete lifting a trophy under stadium lights. It celebrates achievement without requiring the buyer to choose a specific team.',
  },
  'beast-mustang-oversized-t-shirt': {
    title: 'BEAST Mustang Muscle Car Oversized T-Shirt',
    description: 'A Mustang-inspired muscle car graphic on an oversized streetwear tee. Compare sizes and the car artwork before ordering from SNERA India.',
    focus: 'mustang muscle car oversized t-shirt',
    q: 'Who is the BEAST Mustang tee designed for?',
    a: 'It is a muscle-car-inspired clothing design for automotive fans. If the recipient prefers home decor, compare SNERA’s 3D car frames instead.',
  },
};
const reviewed = new Set([...Object.keys(designs), 'waiting-for-my-perfect-time-oversized-tee']);
module.exports = { designs, reviewed, revision };
