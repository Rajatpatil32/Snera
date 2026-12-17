'use strict';
// Public design preview only. No requests, credentials, payments or persistent personal data.
window.InviteCommerce = (() => {
  const C = { projects: [] };
  const unavailable = () => toast('Online checkout and cloud accounts are not available during the design preview.');
  const refresh = () => updateCount();
  C.init = () => { refresh(); route(); };
  C.saveDraft = draft => {
    if (!draft || !draft.templateId) return;
    if (!draft.id) draft.id = crypto.randomUUID();
    const copy = structuredClone(draft);
    const old = C.projects.findIndex(p => p.id === draft.id);
    if (old >= 0) C.projects[old] = copy;
    else if (C.projects.length >= 10) { toast('Keep up to 10 drafts in this tab. Remove an old draft first.'); return; }
    else C.projects.push(copy);
    refresh();
    toast('Draft kept in this tab. It will be lost when you reload or close the page.');
  };
  C.openProject = id => openEditor(id, true);
  C.duplicate = id => {
    const p = C.projects.find(project => project.id === id);
    if (!p) return;
    C.saveDraft({...structuredClone(p), id: crypto.randomUUID()});
    C.renderPage('projects');
  };
  C.removeProject = id => {
    C.projects = C.projects.filter(p => p.id !== id);
    refresh(); C.renderPage('projects');
  };
  C.orderDraft = unavailable;
  C.buyPlan = unavailable;
  C.renderPage = page => {
    if (page === 'projects') { app.innerHTML = projects(); return; }
    if (page === 'privacy') {
      app.innerHTML = '<div class="wrap page"><h1>Preview privacy</h1><p>Your event details, media and drafts remain in this browser tab. This preview does not send them to SNERA or save them to an account. Reload or close the page to clear them.</p><a href="/privacy-policy">SNERA store privacy policy</a></div>';
      return;
    }
    if (page === 'terms') {
      app.innerHTML = '<div class="wrap page"><h1>Preview terms</h1><p>The design editor is provided for preview. Only use photos and music you have permission to use. No payment or MP4 order is accepted here.</p><a href="/terms">SNERA store terms</a></div>';
      return;
    }
    app.innerHTML = '<div class="wrap page empty"><h2>Design preview only</h2><p>Online purchases, cloud accounts and MP4 rendering will be available after the production services are verified.</p><a class="btn" href="#templates">Explore designs</a></div>';
  };
  return C;
})();
