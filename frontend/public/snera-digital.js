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
      intro: 'Print your own mini book with a hinged cover and five sliding plates. The ZIP includes both nozzle editions, six Hindi inserts and an assembly guide.',
      detail: 'Personal licence · 0.4 mm and 0.2 mm editions',
      photos: [
        ['/demos/chalisa-model-v1.jpg', 'Cover', 'Digital preview of the closed Hanuman Chalisa mini book with its raised portrait'],
        ['/demos/chalisa-slides-v1.jpg', 'Sliding plates', 'Open mini book with two Hindi inserts on the sliding plates']
      ],
      ratio: 'wide',
      followup: 'the licence and how I’ll receive the ZIP',
      questions: [
        ['What files are included?', 'Each nozzle edition has 13 STL parts, four main 3MF layouts and a rail fit test. The download also includes six printable Hindi inserts and an illustrated assembly guide.'],
        ['How do I check the fit?', 'Print the included test rail first. Check that the slider moves smoothly before printing the other parts. Fit depends on your printer, filament and settings.'],
        ['Can I sell prints?', 'The personal licence lets you print for yourself and give finished prints as gifts. Selling prints requires separate permission. You may not share or resell the files.']
      ]
    },
    {
      slug: 'invitations', nav: 'Invitations', category: 'Invitation Studio',
      title: 'Personalised Video Invitation',
      intro: 'Choose your occasion and ask us about a personalised HD invitation with your names, event date and venue. We’ll help you find a design to share with your guests.',
      detail: 'HD MP4 video · Share by message or email',
      photos: [['/demos/invitation-cover-v1.webp', 'Invitation themes', 'Floral, palace and pastel video invitation themes']],
      label: 'Occasion', options: ['Wedding', 'Birthday', 'Baby shower'],
      followup: 'available designs and the delivery time for an HD MP4',
      questions: [
        ['What details should I share?', 'Start with the occasion, language and preferred delivery date. Confirm the design with our team before sharing your event details or photos.'],
        ['Can I see a preview?', 'Ask for a sample on WhatsApp and confirm the preview and revision process with SNERA before you order.']
      ]
    },
    {
      slug: 'wedding-websites', nav: 'Wedding websites', category: 'Invitation Studio',
      title: 'Wedding Website',
      intro: 'Share a personalised wedding website with your guests. Keep the schedule, venue directions and RSVP form together in a single link.',
      detail: 'Hosted invitation · Online RSVP',
      photos: [['/wedding-collection.webp', 'Wedding themes', 'Three illustrated wedding themes with couples in festive settings']],
      ratio: 'wide',
      followup: 'the hosting period and RSVP features',
      questions: [
        ['How will my guests receive it?', 'You’ll receive a website link to share with guests. They can open it in a browser to see the event details and respond.'],
        ['Is a video included?', 'A wedding website and a video invitation are separate digital products. Ask for a combined quote if you’d like both.']
      ]
    },
    {
      slug: 'custom-stl', nav: 'Custom STL', category: '3D design service',
      title: 'Custom STL Design',
      intro: 'Have a photo, sketch or part to recreate? Tell us the size and how it should work. We’ll check the requirements for a downloadable STL file that you can print locally.',
      detail: 'Digital model · Print on your own 3D printer',
      photos: [['/demos/stl-print-v1.jpg', 'Printing example', 'A 3D printer laying down a layer of filament']],
      ratio: 'crop',
      label: 'Project', options: ['Image to STL', 'Replacement part STL', 'Keychain STL', 'Other STL'],
      followup: 'the measurements you need and the design turnaround time',
      questions: [
        ['What should I send for a quote?', 'Share a reference image and the desired dimensions in millimetres. For a fitted part, include the mating dimensions and photos from multiple angles.'],
        ['What will I receive?', 'You’ll receive a digital STL model. Discuss tolerances, print orientation and any extra file formats with SNERA when you request a quote.']
      ]
    },
    {
      slug: 'greetings', nav: 'Greetings', category: 'Made to order',
      title: 'Custom Video Greeting',
      intro: 'Turn a personal message into a video for a wedding, birthday or celebration. Choose a sample style for inspiration or tell us what you have in mind.',
      detail: 'Personalised video · Digital delivery',
      photos: [
        ['/films/heritage-wedding.jpg', 'Heritage wedding', 'Heritage wedding sample with red drapery and floral details'],
        ['/films/garden-wedding.jpg', 'Garden wedding', 'Garden wedding sample with the couple beneath illuminated trees']
      ],
      ratio: 'tall', useStyle: true,
      followup: 'the customisation options and the turnaround time',
      questions: [
        ['Can I request a different occasion?', 'Yes. Tell us the occasion, preferred language and date you need the video. Our team will confirm the creative options with your quote.']
      ]
    }
  ];

  const escape = value => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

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
    const where = country.currency ? 'I’m in ' + (country === markets.US ? 'the ' : '') + country.title + '. ' : '';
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
    return `<img src="${escape(photo[0])}" alt="${escape(photo[2])}" decoding="async" ${eager?'fetchpriority="high"':'loading="lazy"'}>`;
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

  let removeDockListeners;
  function render(config) {
    if (removeDockListeners) removeDockListeners();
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
              <p class="snd-hint">Review the message and press Send in WhatsApp.</p>
            </div>
            <p class="snd-terms">${icon('digital')}${escape(item.detail)}</p>
            <details><summary>How digital delivery works</summary>
              <p>Our team will confirm the price, timing and delivery method on WhatsApp before you decide. Opening the chat does not place an order.</p>
            </details>
            ${item.questions.map(([q,a])=>`<details><summary>${escape(q)}</summary><p>${escape(a)}</p></details>`).join('')}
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
        const tokens = input.value.trim().toLowerCase().split(/\s+/);
        const matches = items.filter(entry => {
          const text = [entry.title,entry.category,entry.intro,entry.nav,entry.detail,...(entry.options||[])]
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
    if (window.addEventListener) {
      const dock = one('.snd-dock');
      const inlineQuote = one('.snd-offer .snd-quote');
      // Show the shortcut only until the in-page quote comes into view.
      function syncDock() {
        const hide = window.innerWidth > 760 || inlineQuote.getBoundingClientRect().bottom <= window.innerHeight;
        if (dock.hidden !== hide) dock.hidden = hide;
      }
      syncDock();
      window.addEventListener('scroll', syncDock, { passive: true });
      window.addEventListener('resize', syncDock);
      removeDockListeners = () => {
        window.removeEventListener('scroll', syncDock);
        window.removeEventListener('resize', syncDock);
      };
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {items, whatsapp, markets};
  else window.SneraDigital = Object.freeze({render});
})(typeof window === 'undefined' ? null : window);
