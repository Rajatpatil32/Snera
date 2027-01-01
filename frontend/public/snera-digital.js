/* Standalone digital catalogue. This bundle never mounts the domestic shopping cart. */
(function (window) {
  'use strict';

  const markets = {
    IN: { title: 'India' },
    US: { title: 'United States', currency: 'USD' },
    CA: { title: 'Canada', currency: 'CAD' },
    WORLD: { title: 'Worldwide' }
  };

  // An explicit digital catalogue keeps unrelated products, amounts and availability out of search.
  const items = [
    {
      slug: 'stl-kit', nav: 'STL kit', category: 'STL + 3MF download',
      title: 'Hanuman Chalisa Mini Book STL',
      intro: 'Download the STL and 3MF files to 3D print a Hanuman Chalisa mini book with a hinged cover and five sliding plates. The ZIP includes six Hindi inserts to print on paper.',
      detail: 'Personal licence · 0.4 mm and 0.2 mm editions',
      photos: [
        ['/demos/chalisa-model-v1.jpg', 'Cover', 'Digital preview of the closed Hanuman Chalisa mini book with its raised portrait', 1280, 720],
        ['/demos/chalisa-slides-v1.jpg', 'Sliding plates', 'Open mini book with two Hindi inserts on the sliding plates', 1280, 720]
      ],
      ratio: 'wide',
      followup: 'the licence and how I’ll receive the ZIP',
      questions: [
        ['What comes in the ZIP?', 'Each nozzle edition includes 13 STL parts, four main 3MF layouts, a rail test and an illustrated guide. You’ll need a 3D printer, filament, paper and adhesive. No parcel is shipped.', 'answer-zip-contents'],
        ['How big is the finished mini book?', 'At full scale the closed book measures about 69.5 × 67.2 × 25.1 mm, including the latch and pins. Leave another 190 mm to extend all five plates.', 'answer-mini-book-size'],
        ['Which nozzle size should I use?', 'Choose 0.4 mm for bolder lettering or 0.2 mm for a finer portrait. Use parts from the same edition. Print the test rail first and check that it slides back smoothly.', 'answer-nozzle-sizes'],
        ['Can I give the book as a gift or sell prints?', 'You can print for yourself and give finished books as gifts under the personal licence. Selling prints requires separate permission. You may not share or resell the files.', 'answer-personal-licence']
      ]
    },
    {
      slug: 'invitations', nav: 'Invitations', category: 'Invitation Studio',
      title: 'Personalised Video Invitation',
      intro: 'Invite guests by WhatsApp with an HD MP4 video featuring your names, event date and venue. Choose an occasion to ask for matching designs.',
      detail: 'Personalised invitation · Share by message or email',
      photos: [['/demos/invitation-cover-v1.webp', 'Invitation themes', 'Floral, palace and pastel video invitation themes', 1000, 1000]],
      label: 'Occasion', options: ['Wedding', 'Birthday', 'Baby shower'],
      followup: 'available designs and the delivery time for an HD MP4',
      questions: [
        ['What do I need for an invitation quote?', 'Start with the occasion, preferred language and date you need the video. You can choose a design before sharing personal photos or the exact address.', 'answer-invitation-quote'],
        ['Can I send a save the date before booking a venue?', 'Yes. Use your names, confirmed date and city. Add “Venue details to follow” where the address would go.', 'answer-save-the-date'],
        ['Can I include several wedding events?', 'Yes. List the time and venue for each event, such as the mehndi, sangeet and reception. Ask which designs can fit your schedule.', 'answer-wedding-events'],
        ['What should I check in the preview?', 'Check spellings, dates, local times and addresses on your phone. Ask how to request any changes before the final MP4 is prepared.', 'answer-video-preview']
      ]
    },
    {
      slug: 'wedding-websites', nav: 'Wedding websites', category: 'Invitation Studio',
      title: 'Wedding Website',
      intro: 'Send guests one link for your wedding schedule, venue directions and RSVP form. Guests can open it on their phones and reply in a browser.',
      detail: 'Hosted invitation · Online RSVP',
      photos: [['/wedding-collection.webp', 'Wedding themes', 'Three illustrated wedding themes with couples in festive settings', 950, 475]],
      ratio: 'wide',
      followup: 'the hosting period and RSVP features',
      questions: [
        ['How do wedding RSVPs work?', 'Guests enter their name and answer yes or no for the whole invitation. You can review replies in My websites. Ask guests separately if you need a headcount for each event.', 'answer-wedding-rsvp'],
        ['Can I list ceremonies at different venues?', 'The map shows the main venue. Choose a design with editable event notes to add the other addresses. Confirm each local time and time zone with SNERA.', 'answer-venue-directions'],
        ['How long will our website stay online?', 'Tell us when you plan to send the link and the date of your last event. Confirm the hosting period and how long you can access replies before you order.', 'answer-hosting-period'],
        ['Does the website include an invitation video?', 'A video invitation is a separate order. Ask for both in your WhatsApp message if you want an MP4 to send with the website link.', 'answer-invitation-video']
      ]
    },
    {
      slug: 'chalisa-cube', nav: 'Photo cube', category: 'STL + 3MF download',
      title: 'Hanuman Chalisa Photo Cube V3 STL',
      intro: 'Make a keychain with five photo panels and a folded paper insert or 11 hinged pages. The ZIP contains 16 STL files, four 3MF plates, printable inserts and a guide. This prototype awaits a physical print test.',
      detail: 'Personal licence · 0.4 mm nozzle · Digital files only',
      photos: [
        ['/demos/hanuman-chalisa-cube-v3.jpg','Closed cube','CAD preview of the Hanuman Chalisa photo cube keychain',540,384],
        ['/demos/hanuman-chalisa-cube-v3.gif','Watch it open','Animated V3 folding photo cube with eleven pages',540,384]
      ],
      ratio:'wide', followup:'the personal licence and how I’ll receive the V3 ZIP',
      questions:[
        ['Is the assembled cube shipped?', 'Only the digital files are supplied outside India. You can print the keychain locally.', 'answer-download'],
        ['What supplies will I need?', 'Use a 0.4 mm nozzle, filament, 1.75 mm hinge pins, paper, adhesive and a metal ring with a 20 mm inner diameter. Start with the fit test.', 'answer-materials'],
        ['May I sell my prints?', 'The personal licence allows prints for yourself or as gifts. Selling prints requires separate permission. Do not redistribute the files.', 'answer-personal']
      ]
    },
    {
      slug: 'custom-stl', nav: 'Custom STL', category: '3D design service',
      title: 'Custom STL Design',
      intro: 'Your idea. Our 3D design skills. Describe what you want to print or send a sketch or photo on WhatsApp. Include any sizes you know in millimetres for a custom STL quote.',
      detail: 'Downloadable 3D model · Print locally',
      photos: [['/demos/stl-print-v1.jpg', 'Printing example', 'A 3D printer laying down a layer of filament', 450, 800]],
      ratio: 'crop',
      label: 'Project', options: ['Image to STL', 'Replacement part STL', 'Keychain STL', 'Other STL'],
      followup: 'the measurements you need and the design turnaround time',
      questions: [
        ['Can you turn one photo into an STL file?', 'One clear image may be enough for a flat outline. For a 3D object, add a side view and one known measurement so we can judge depth and scale.', 'answer-photo-to-stl'],
        ['Which measurements matter for a replacement part?', 'Mark the hole spacing, wall thickness and surfaces that need to fit. For a moving part, show where it starts and stops.', 'answer-replacement-part-measurements'],
        ['What should I send for a logo keychain design?', 'Send a clear PNG or JPG, the finished width and the ring hole diameter. Tell us whether you want the letters raised or engraved.', 'answer-logo-keychain'],
        ['Can I use the design for commercial printing?', 'Tell us if you plan to sell prints. We’ll check the rights for your design and confirm permitted uses in the quote. Ask separately if you need editable CAD files.', 'answer-commercial-printing']
      ]
    },
    {
      slug: 'greetings', nav: 'Greetings', category: 'Made to order',
      title: 'Custom Video Greeting',
      intro: 'Send a personal video wish for a birthday, wedding or family celebration. Choose a sample to include its style in your WhatsApp request.',
      detail: 'Personalised video · Digital delivery',
      photos: [
        ['/films/heritage-wedding.jpg', 'Heritage wedding', 'Heritage wedding sample with red drapery and floral details', 720, 1280],
        ['/films/garden-wedding.jpg', 'Garden wedding', 'Garden wedding sample with the couple beneath illuminated trees', 720, 1280]
      ],
      ratio: 'tall', useStyle: true,
      followup: 'the customisation options and the turnaround time',
      questions: [
        ['What should I write in a video greeting?', 'Start with the recipient’s name, one memory or wish and a short sign-off. Let us know how you want each name spelled.', 'answer-greeting-message'],
        ['Can I request a different occasion or style?', 'Yes. The wedding scenes are examples. For a birthday, festival or family announcement, describe the occasion and mood you have in mind.', 'answer-greeting-styles'],
        ['Can I include a photo or my own language?', 'Tell us which language you prefer and whether you want a photo included. We’ll confirm what works with the chosen style before you send any images.', 'answer-photos-and-language'],
        ['When should I request my greeting?', 'Share the date, local time and time zone when you plan to send it. Ask about the preview and leave time to check names and wording before delivery.', 'answer-greeting-delivery']
      ]
    }
  ];

  const escape = value => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

  const delivery = 'Our team will confirm the price, delivery date and how you’ll receive your file or link before you order. Opening WhatsApp does not place an order.';
  const quoteHint = country => country.currency
    ? 'Review the message and press Send in WhatsApp.'
    : 'Include your country when you send the message in WhatsApp.';

  function siteLink(value) {
    const url = new URL(value, 'https://snera.in');
    if (url.origin !== 'https://snera.in' || url.username || url.password || url.pathname.startsWith('//')) {
      throw new Error('Invalid catalogue link');
    }
    return url.pathname + url.search + url.hash;
  }

  function whatsapp(item, country, selected, view, route) {
    // Only the catalogue URL generated for a known slug belongs in a draft.
    // Never copy the visitor's URL, order references, search terms or invitation tokens.
    const publicUrl = new URL(route, 'https://snera.in');
    publicUrl.hash = '';
    publicUrl.search = '';
    const where = country.currency ? 'I’m in ' + (country.currency === 'USD' ? 'the ' : '') + country.title + '. ' : '';
    const price = country.currency ? 'the price in ' + country.currency : 'the price and currency';
    const option = item.options ? item.options[selected] : item.useStyle ? item.photos[view][1] + ' style' : '';
    const text = [
      'Hi SNERA! ' + where + 'I’d like a quote for ' + item.title + (option ? ' (' + option + ')' : '') + '.',
      publicUrl.href,
      'Please confirm ' + price + ', ' + item.followup + '.'
    ].join('\n\n');
    return 'https://wa.me/919407104122?text=' + encodeURIComponent(text);
  }

  const shapes = {
    search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    zoom:'<path d="M9 3H3v6M15 3h6v6M9 21H3v-6m12 6h6v-6"/>',
    next:'<path d="m9 5 7 7-7 7"/>',
    digital:'<path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    wa:'<path d="M21.6 11.8A9.55 9.55 0 0 1 7.4 20.2L2 21.7l1.5-5.2a9.6 9.6 0 1 1 18.1-4.7Z"/><path fill="currentColor" stroke="none" d="M8.1 6.9q1.1-.6 1.5.4l1.1 2.2c.3.7-1.2 1.4-1 2 .6 1.3 1.9 2.5 3.3 3 .7.2 1.2-1.7 2-1.4l2.3 1.1c1.3.6-.1 3.2-2 3.3-3.8 0-8.7-4.6-8.7-8.1.1-1.2.8-2.1 1.5-2.5Z"/>',
    close:'<path d="m5 5 14 14M5 19 19 5"/>',
  };
  const icon = k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">${shapes[k]}</svg>`;
  const flagBody = {
    IN:'<path fill="#f59537" d="M0 0h36v8H0z"/><path fill="#108145" d="M0 16h36v8H0z"/><circle cx="18" cy="12" r="3.25" fill="none" stroke="#173271"/><circle fill="#173271" cx="18" cy="12" r="1.3"/>',
    US:Array.from({length:7},(_,i)=>`<rect fill="#b22138" x="0" y="${i*48/13}" width="36" height="1.85"/>`).join('')+'<path fill="#243e76" d="M0 0h16v13H0z"/>'+Array.from({length:20},(_,n)=>`<circle fill="white" cx="${1.8+n%5*3.05}" cy="${2+Math.floor(n/5)*3}" r=".75"/>`).join(''),
    CA:'<path fill="#d72533" d="M0 0h8v24H0zM28 0h8v24h-8zM18 3l2.15 4.1 2-1.1-.8 5.4 2.45-2.1.65 1.6 2.18-.3-1.15 3.2 1.2.5-5 4 .4 1.16-3.6-.35.1 2.85h-1.2l.13-2.85-3.85.35.5-1.35-5-3.8 1.3-.6-1.3-3.2 2.35.39.6-1.6 2.5 2.1L14 6l2 1.1Z"/>'
  };
  const flag = k=>k==='WORLD'?'<svg class="snd-globe" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.4" ry="10"/><path d="M2 12h20"/></svg>':`<svg class="snd-flag" viewBox="0 0 36 24" aria-hidden="true"><path fill="#fff" d="M0 0h36v24H0z"/>${flagBody[k]}</svg>`;

  function image(photo, eager) {
    return `<img src="${escape(photo[0])}" alt="${escape(photo[2])}" width="${photo[3]}" height="${photo[4]}" decoding="async" ${eager?'fetchpriority="high"':'loading="lazy"'}>`;
  }

  function answerDetails(item) {
    const project = item.slug === 'custom-stl'
      ? '<p><a class="snd-answer" href="/stl-files/pocket-5-cable-winder">Pocket 5 snap-fit cable winder STL · See the 1 m reel and ask for local pricing</a></p>' : '';
    const gravity = item.slug === 'custom-stl'
      ? '<h3>Gravity phone holder V2 · STL and 3MF</h3>'+
        '<p>Personal-use digital files for a 0.4 mm nozzle. Hardware and assembly required. Physical testing is pending.</p>'+
        '<p><a class="snd-answer" href="/gravity-v2/preview.mp4">Watch the V2 simulation</a> · '+
        '<a class="snd-answer" target="_blank" rel="noopener noreferrer" href="'+escape(whatsapp({title:'Gravity phone holder V2 STL and 3MF files',followup:'the personal licence and file delivery'},markets.WORLD,0,0,'/digital/custom-stl'))+'">Ask for the V2 file price on WhatsApp</a></p>' : '';
    const everyday = item.slug === 'custom-stl'
      ? '<p><a class="snd-answer" href="/stl-files/daily-use">Explore 45 daily use STL concepts and ask for a file quote</a></p>' : '';
    const video = ['stl-kit','chalisa-cube','custom-stl'].includes(item.slug)
      ? '<details><summary>Inside SNERA · Watch 3D printing (8 sec)</summary><video muted playsinline controls preload="none" width="225" height="400" style="max-width:100%;height:auto" poster="/demos/stl-print-v1.jpg" src="/demos/stl-print-v1.mp4"></video><p>Studio example showing a separate print.</p></details>' : '';
    return video + everyday + gravity + project + item.questions.map(([q,a,id])=>
      `<details id="${escape(id)}"><summary>${escape(q)}</summary><p>${escape(a)}</p><a class="snd-answer" href="#${escape(id)}" aria-label="Link to this answer — ${escape(q)}">Link to this answer</a></details>`
    ).join('');
  }

  function customerPrint() {
    return `<section id="customer-print" class="snd-print" aria-labelledby="snd-print-title">
      <div><h2 id="snd-print-title">Printed by a SNERA Customer</h2>
        <p><span class="snd-stars" aria-hidden="true">★★★★★</span> <strong>Buyer’s rating for the STL kit · 5/5</strong></p>
        <p>Shared with permission. The cover and inserts in this print differ from the ones in the ZIP. <a href="#kit-previews">See the ZIP previews</a>.</p>
        <p>The orange cover opens and the pages slide out and back into the book.</p>
      </div>
      <video controls muted playsinline preload="none" width="270" height="480" aria-label="Customer’s mini book with sliding plates, silent video"
        poster="/demos/chalisa-in-hand-v1.jpg" src="/demos/chalisa-in-hand-v1.mp4">
        <a href="/demos/chalisa-in-hand-v1.mp4">Watch the customer’s print</a>
      </video>
    </section>`;
  }

  let removeListeners;
  function render(config) {
    if (removeListeners) removeListeners();
    const code = ['US','CA','WORLD'].includes(config.market) ? config.market : 'WORLD';
    const country = markets[code];
    const item = items.find(entry => entry.slug === config.slug) || items[0];
    const route = product => siteLink(config.url(product.slug));
    const home = escape(siteLink(config.homeUrl || config.url('stl-kit')));
    const current = product => product === item ? ' aria-current="page"' : '';
    let selected = 0;
    let view = 0;
    const href = () => whatsapp(item, country, selected, view, route(item));
    const quote = `<a class="snd-quote" href="${escape(href())}" rel="noopener noreferrer" target="_blank">${icon('wa')}Get price on WhatsApp</a>`;
    const root = document.createElement('div');
    root.id = 'snd';
    const one = selector => root.querySelector(selector);
    const all = selector => Array.from(root.querySelectorAll(selector));

    function productLink(entry) {
      return `<a class="snd-card" href="${escape(route(entry))}"${current(entry)}>
        ${image(entry.photos[0])}
        <span><strong>${escape(entry.title)}</strong><small>${escape(entry.category)}</small></span>
      </a>`;
    }

    const thumbs = item.photos.length > 1 ? `<div class="snd-thumbs" role="group" aria-label="Choose a view">
      ${item.photos.map((photo, i) => `<button type="button" data-view="${i}" aria-label="${escape(photo[1])}" aria-pressed="${i===0}">${image(photo)}</button>`).join('')}
    </div>` : '';
    const choices = item.options ? `<fieldset><legend>${escape(item.label)}</legend>
      <div class="snd-options">${item.options.map((option, i) => `<button type="button" data-option="${i}" aria-pressed="${i===0}">${escape(option)}</button>`).join('')}</div>
    </fieldset>` : '';

    root.innerHTML = `
      <a class="snd-skip" href="#snd-content">Skip to digital products</a>
      <header>
        <div class="snd-wrap snd-top">
          <a class="snd-brand" href="${home}" aria-label="SNERA home">SNERA</a>
          <div class="snd-markets" role="group" aria-label="Shopping country">
            ${Object.entries(markets).map(([key,market]) => `<button type="button" data-market="${key}" aria-pressed="${code===key}" aria-label="${market.title}">
              ${flag(key)}${key==='US'?'<span class="snd-long">United States</span><span class="snd-short">USA</span>':market.title}
            </button>`).join('')}
          </div>
          <button type="button" class="snd-search" aria-haspopup="dialog" aria-label="Search digital products">${icon('search')}<span>Search</span></button>
        </div>
        <nav aria-label="Digital products">
          ${items.map(entry => `<a href="${escape(route(entry))}"${current(entry)}>${escape(entry.nav)}</a>`).join('')}
        </nav>
      </header>
      <main class="snd-wrap" id="snd-content" tabindex="-1">
        <div class="snd-banner">Digital products only · Get pricing on WhatsApp</div>
        <div class="snd-crumbs"><a href="#digital-catalogue">Digital shop</a>${icon('next')}<span>${escape(item.title)}</span></div>
        <div class="snd-hero">
          <div id="kit-previews">
            <button type="button" class="snd-photo snd-${item.ratio||'square'}" aria-haspopup="dialog" aria-label="Enlarge ${escape(item.title)} image">
              ${image(item.photos[0],true)}<span>${icon('zoom')}</span>
            </button>
            ${thumbs}
          </div>
          <div class="snd-info">
            <p class="snd-kicker">${escape(item.category)}</p>
            <h1>${escape(item.title)}</h1>
            ${item.slug==='stl-kit'?'<a href="#customer-print" class="snd-jump" aria-label="Watch the buyer’s print. This buyer rated the STL kit 5 out of 5."><span class="snd-stars" aria-hidden="true">★★★★★</span> Watch the buyer’s print</a>':''}
            <p>${escape(item.intro)}</p>
            ${choices}
            <div class="snd-offer">
              <h2>Digital delivery</h2>
              <p>Ask SNERA for ${country.currency?'a quote in '+country.currency:'a quote in your currency'} and ${item.slug==='stl-kit'?'download details':'the delivery time'}.</p>
              ${quote}
              <p class="snd-hint">${escape(quoteHint(country))}</p>
            </div>
            <p class="snd-terms">${icon('digital')}${escape(item.detail)}</p>
            <details><summary>How digital delivery works</summary>
              <p>${escape(delivery)}</p>
            </details>
            ${answerDetails(item)}
          </div>
        </div>
        ${item.slug==='stl-kit'?customerPrint():''}
        <section class="snd-explore" id="digital-catalogue" aria-labelledby="snd-more">
          <h2 id="snd-more">More digital products</h2>
          <div class="snd-grid">${items.filter(entry => entry !== item).map(productLink).join('')}</div>
        </section>
      </main>
      <footer>
        <h2>Already ordered?</h2>
        <div><a href="/track-order">Track an order</a><a href="/invitations/#orders">My invitations</a><a href="mailto:contact@snera.in">Get download help</a></div>
        <p>Email contact@snera.in with your order reference. Keep access codes and payment details private.</p>
      </footer>
      <div class="snd-dock" hidden>${quote}</div>
      <dialog aria-labelledby="snd-dialog-title">
        <div class="snd-dialog-head"><h2 id="snd-dialog-title"></h2>
          <button type="button" class="snd-close" aria-label="Close">${icon('close')}</button>
        </div>
        <div class="snd-dialog-body"></div>
      </dialog>`;

    const dialog = one('dialog');
    const panel = one('.snd-dialog-body');
    function openDialog(title, markup, mode) {
      one('#snd-dialog-title').textContent = title;
      panel.innerHTML = markup;
      dialog.className = mode;
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    function closeDialog() {
      if (dialog.close) dialog.close();
      else dialog.removeAttribute('open');
    }
    one('.snd-close').addEventListener('click', closeDialog);
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog();
    });
    one('.snd-photo').addEventListener('click', () => openDialog(item.title, image(item.photos[view],true), 'snd-zoom'));
    one('.snd-search').addEventListener('click', () => {
      openDialog('Search digital products', `
        <input type="search" aria-label="Search" maxlength="90" placeholder="Search files, designs or events" autocomplete="off">
        <div class="snd-results"></div><div class="snd-status" role="status"></div>`, 'snd-find');
      const input = one('input');
      function find() {
        const tokens = input.value.trim().toLowerCase().replace(/personaliz/g,'personalis').split(/\s+/);
        const matches = items.filter(entry => {
          const text = [entry.title,entry.category,entry.intro,entry.nav,entry.detail,...(entry.options||[]),
            ...entry.questions.map(([question])=>question)]
            .join(' ').toLowerCase();
          return tokens.every(token => text.includes(token));
        });
        one('.snd-results').innerHTML = matches.map(productLink).join('');
        one('.snd-status').textContent = matches.length ? '' : 'No digital products match. Try “STL” or “invitation”.';
      }
      find();
      input.addEventListener('input', find);
      input.focus();
    });
    const links = all('.snd-quote');
    function updateQuote() {
      for (const link of links) link.href = href();
    }
    links.forEach(link => link.addEventListener('click', () => window.dispatchEvent(new Event('snera:whatsapp'))));
    function toggle(selector, handler) {
      const buttons = all(selector);
      buttons.forEach((button,index) => button.addEventListener('click', () => {
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        handler(index);
        updateQuote();
      }));
    }
    toggle('[data-option]', index => { selected = index; });
    toggle('[data-view]', index => {
      view = index;
      const hero = one('.snd-photo img');
      hero.src = item.photos[view][0];
      hero.alt = item.photos[view][2];
    });
    all('[data-market]').forEach(button => button.addEventListener('click', () => config.setMarket(button.dataset.market)));
    document.body.classList.add('snd-page');
    document.body.textContent = '';
    document.body.appendChild(root);
    const nav = one('nav'), active = one('nav [aria-current="page"]');
    nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.clientWidth)/2);
    // The prerendered details are replaced on startup. Only open a known FAQ
    // on this product, even if the URL contains markup or selector syntax.
    function openAnswer() {
      const hash = window.location && window.location.hash;
      if (!hash || !item.questions.some(([, , id]) => hash === '#' + id)) return;
      const answer = document.getElementById(hash.slice(1));
      if (!answer) return;
      answer.open = true;
      answer.scrollIntoView({block:'start'});
    }
    openAnswer();
    if (window.addEventListener) {
      const dock = one('.snd-dock');
      const inlineQuote = one('.snd-offer .snd-quote');
      // Show the shortcut only until the in-page quote comes into view.
      function syncDock() {
        const hide = window.innerWidth > 760 || inlineQuote.getBoundingClientRect().bottom <= window.innerHeight;
        if (dock.hidden !== hide) dock.hidden = hide;
      }
      syncDock();
      window.addEventListener('hashchange', openAnswer);
      window.addEventListener('scroll', syncDock, { passive: true });
      window.addEventListener('resize', syncDock);
      removeListeners = () => {
        window.removeEventListener('hashchange', openAnswer);
        window.removeEventListener('scroll', syncDock);
        window.removeEventListener('resize', syncDock);
      };
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {
    items, whatsapp, markets, quoteHint, delivery, customerPrint, image, answerDetails
  };
  else window.SneraDigital = Object.freeze({render});
})(typeof window === 'undefined' ? null : window);
