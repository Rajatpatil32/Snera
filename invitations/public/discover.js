'use strict';
(() => {
  const controls = document.querySelector('.lookup-controls');
  if (controls) {
    const query = document.getElementById('find-invite');
    const lang = document.getElementById('find-language');
    const count = document.getElementById('design-count');
    const groups = Array.from(document.querySelectorAll('.lookup-group'));
    const update = () => {
      const matches = invitationMatcher(query.value);
      let visible = 0;
      for (const group of groups) {
        let matched = 0;
        for (const card of group.querySelectorAll('.sample')) {
          const design = {
            id:card.getAttribute('href').slice(7,-5), name:card.querySelector('strong').textContent,
            category:card.querySelector('small').textContent.split(' · ')[0],
            language:card.dataset.lang, style:card.dataset.style
          };
          card.hidden = !matches(design) || (!!lang.value && design.language!==lang.value);
          if (!card.hidden) matched++;
        }
        group.hidden = !matched;
        visible += matched;
      }
      count.textContent = visible ? visible + (visible===1?' design':' designs') : 'No match. Try another occasion or language.';
    };
    controls.hidden = false;
    query.addEventListener('input',update);
    lang.addEventListener('change',update);
    window.addEventListener('pageshow',update);
    update();
  }
  for(const button of document.querySelectorAll('.copy-example')) {
    const message = button.previousElementSibling;
    const original = button.textContent;
    const hindi = document.documentElement.lang==='hi-IN';
    let timer;
    button.hidden = false;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(message.textContent);
        button.textContent = hindi?'कॉपी हो गया':'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(message);
        const selected = window.getSelection();
        selected.removeAllRanges();
        selected.addRange(range);
        button.textContent = hindi?'चुना हुआ संदेश कॉपी करें':'Copy selected text';
      }
      clearTimeout(timer);
      timer = setTimeout(()=>button.textContent=original,2800);
    };
  }
})();
