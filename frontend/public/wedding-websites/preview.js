(() => {
  'use strict';
  if (new URLSearchParams(location.search).has('invite')) return;

  // Support the separately deployed gallery until its HTML includes the price.
  const root = document.getElementById('root');
  if (location.pathname === '/invitations/weddings.html' && root && !root.querySelector('.website-price')) {
    const addPrice = () => {
      const heading = root.querySelector('#designs');
      if (heading && !root.querySelector('.website-price')) {
        heading.insertAdjacentHTML('afterend',
          '<p class="website-price"><b>₹1,599</b> per website · One-time payment<br>Preview any design for free.</p>');
      }
    };
    addPrice();
    // Back to designs restores a copy of the original markup.
    new MutationObserver(addPrice).observe(root, {childList:true});
  }

  // The studio creates its preview on document click. Enhance sample previews
  // only, leaving order management, editor previews and guest pages untouched.
  window.addEventListener('click', event => {
    const source = event.target.closest('[data-do="demo"]');
    const preview = document.querySelector('body > .full');
    if (!source || !preview?.querySelector('.useDesign')) return;
    const close = preview.querySelector('[data-do="back"]');
    const frame = preview.querySelector('iframe');
    preview.setAttribute('role', 'dialog');
    preview.setAttribute('aria-modal', 'true');
    preview.setAttribute('aria-label', frame.title);
    const background = [...document.querySelectorAll('body > :is(header, main, footer, aside, .wedding-return):not([inert])')];
    for (const el of background) el.inert = true;
    close.focus({preventScroll:true});
    const escape = e => {
      if (e.key === 'Escape') close.click();
    };
    preview.addEventListener('keydown', escape);
    frame.addEventListener('load', () => frame.contentDocument?.addEventListener('keydown', escape));
    preview.addEventListener('click', e => {
      const action = e.target.closest('button')?.dataset.do;
      if (action !== 'back' && action !== 'use') return;
      for (const el of background) el.inert = false;
      // The studio removes the overlay and creates the editor synchronously.
      requestAnimationFrame(() => {
        if (action === 'back') source.focus({preventScroll:true});
        else {
          const title = root.querySelector('h2');
          if (title) {
            title.tabIndex = -1;
            title.focus({preventScroll:true});
          }
        }
      });
    });
  });
})();
