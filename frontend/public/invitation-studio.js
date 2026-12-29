// Shared with the independently deployed Invitation Studio. Enhance its public
// catalogue and use its native account, review and payment actions unmodified.
(() => {
  'use strict';
  const studio = window.InviteCommerce;
  const root = document.getElementById('app');
  if (!studio || !root || !/^\/invitations\/(?:[a-z0-9-]+\.html)?$/.test(location.pathname) ||
      new URLSearchParams(location.search).has('invite')) return;

  // app.js exposes the same matcher to the lookup page, the header search
  // dialog and the catalogue. Leave the occasion and language filters intact.
  const match = window.invitationMatcher;
  if (typeof match === 'function') {
    window.invitationMatcher = query => match(String(query || '')
      .replace(/(^|[^\p{L}\p{M}\p{N}])(?:digital|e[ -]?(?:invites?|invitations?|cards?)|डिजिटल)(?=$|[^\p{L}\p{M}\p{N}])/giu, '$1'));
    const field = document.querySelector('#find-invite, #modalSearch, #catalogSearch');
    if (field?.value) field.dispatchEvent(new Event('input'));
  }

  // Studio loads its public catalogue and config before updating #accountLink.
  // Its built-in preview fixtures have a variant field and no reliable prices.
  // Reuse only the active API rows. Never read a project or make a second request.
  let grid;
  const gridObserver = new MutationObserver(enhanceCatalogue);
  function enhanceCatalogue() {
    const current = document.getElementById('catalogGrid');
    if (current !== grid) {
      gridObserver.disconnect();
      grid = current;
      if (grid) gridObserver.observe(grid, { childList:true });
    }
    const landing = root.querySelector('.studio-landing');
    const config = studio.config;
    if ((!landing && !grid) || typeof config?.checkoutEnabled !== 'boolean' ||
        typeof templates === 'undefined' || !Array.isArray(templates)) return;
    const designs = new Map(templates.filter(t => t?.active === true && !('variant' in t) &&
      /^[a-z0-9-]+$/.test(t.id)).map(t => [t.id, t]));
    if (!designs.size) return;
    function addPrice(node, id) {
      const design = designs.get(id);
      if (!design || !node || node.querySelector('[data-invite-cost]')) return;
      const paise = design.pricePaise ?? config.singlePricePaise;
      if (config.checkoutEnabled && (!Number.isSafeInteger(paise) || paise <= 0)) return;
      const label = document.createElement('small');
      label.dataset.inviteCost = '';
      label.textContent = config.checkoutEnabled ? 'HD MP4 ₹' + (paise / 100).toLocaleString('en-IN') : 'Preview only';
      const button = node.querySelector('a.btn');
      if (button) button.before(label);
      else node.append(label);
    }
    if (grid) {
      for (const card of grid.querySelectorAll('article.template')) {
        addPrice(card.querySelector('.template-meta'),
          card.querySelector('button[data-preview]')?.dataset.preview);
      }
    }
    if (!landing) return;
    for (const card of landing.querySelectorAll('a.sample')) {
      // The new server renderer already supplies a second <small> for price.
      if (card.querySelectorAll('small').length !== 1) continue;
      addPrice(card, /^create-([a-z0-9-]+)\.html$/.exec(card.getAttribute('href'))?.[1]);
    }
    const intro = landing.querySelector('.lookup > h1 + p');
    if (intro && landing.querySelector('[data-invite-cost]')) {
      const message = 'Compare the sample length and starting language. Personalise and preview any design free. ' +
        (config.checkoutEnabled ? 'Each price is for one finished HD MP4.' : 'Checkout is currently unavailable.');
      if (intro.textContent !== message) intro.textContent = message;
    }
    const id = /^\/invitations\/create-([a-z0-9-]+)\.html$/.exec(location.pathname)?.[1];
    const name = designs.get(id)?.name;
    const email = landing.querySelector('.invite-guide p a[href^="mailto:contact@snera.in"]');
    if (typeof name !== 'string' || !name || !email || email.parentElement.querySelector('a[href^="https://wa.me/"]')) return;
    const link = document.createElement('a');
    link.textContent = 'Ask on WhatsApp';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.href = 'https://wa.me/919009651839?text=' + encodeURIComponent(
      'Hi SNERA! Can you help me personalise ' + name + ' for my event? https://snera.in/invitations/create-' + id + '.html');
    email.before(link, ' or ');
  }

  // First-time shoppers can choose registration directly. The existing login
  // button and the registration callback both return to the original review.
  // Never create an order here, or copy any form values or project data.
  function enhance() {
    enhanceCatalogue();
    const buy = document.getElementById('downloadVideo');
    if (!buy || !root.contains(buy) || !/^#editor\/[a-z0-9-]+(?:\/media)?$/.test(location.hash)) return;
    const panel = buy.closest('.actions-panel');
    if (!panel || !studio.config?.checkoutEnabled || studio.user?.role === 'admin') return;
    const template = typeof activeTemplate !== 'undefined' && activeTemplate;
    if (!template) return;
    const paise = template.pricePaise ?? studio.config.singlePricePaise;
    if (!Number.isSafeInteger(paise) || paise <= 0) return;
    const price = '₹' + (paise / 100).toLocaleString('en-IN', {maximumFractionDigits:2});
    const guest = !studio.user && typeof studio.authModal === 'function';
    if (buy.dataset.inviteStep === (guest ? 'guest' : 'member')) return;
    buy.dataset.inviteStep = guest ? 'guest' : 'member';
    panel.querySelector('[data-invite-register]')?.remove();
    let note = panel.querySelector('[data-invite-review]');
    if (!note) {
      note = document.createElement('p');
      note.dataset.inviteReview = '';
      note.style.cssText = 'width:100%;margin:0 0 6px;line-height:1.5;font-size:14px';
      panel.prepend(note);
    }
    note.textContent = 'Preview free · HD MP4 ' + price + ' for one video. ' +
      (guest ? 'Use an account to save your design and download the video. Review before paying.' :
        'Review your design and any plan benefits before confirming.');
    buy.textContent = guest ? 'Sign in to continue' : 'Review HD video';
    if (!guest) {
      buy.className = 'btn primary';
      return;
    }
    const register = document.createElement('button');
    register.type = 'button';
    register.dataset.inviteRegister = '';
    register.className = 'btn primary';
    register.textContent = 'Create account & review';
    register.addEventListener('click', () => {
      if (studio.user) return buy.click();
      studio.authModal('register', () => {
        if (buy.isConnected && studio.user?.role === 'customer') {
          enhance();
          buy.click();
        }
      });
    });
    buy.before(register);
    buy.className = 'btn outline small';
    buy.style.minHeight = '44px';
  }
  const observer = new MutationObserver(enhance);
  observer.observe(root, { childList:true });
  const account = document.getElementById('accountLink');
  if (account) observer.observe(account, { childList:true });
  enhance();
})();
