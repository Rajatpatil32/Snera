// Shared with the independently deployed Invitation Studio. Enhance its public
// catalogue and use its native account, review and payment actions unmodified.
(() => {
  'use strict';
  const studio = window.InviteCommerce;
  const root = document.getElementById('app');
  if (!studio || !root || !/^\/invitations\/[a-z0-9-]+\.html$/.test(location.pathname) ||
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

  // First-time shoppers can choose registration directly. The existing login
  // button and the registration callback both return to the original review.
  // Never create an order here, or copy any form values or project data.
  function enhance() {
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
