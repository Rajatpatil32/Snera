'use strict';
(() => {
  const controls = document.querySelector('.lookup-controls');
  if (controls) {
    const query = document.getElementById('find-invite');
    const lang = document.getElementById('find-language');
    const count = document.getElementById('design-count');
    const groups = Array.from(document.querySelectorAll('.lookup-group'));
    const synonyms = {shaadi:'wedding', shadi:'wedding', vivah:'wedding', marriage:'wedding',
      griha:'house', pravesh:'warming', housewarming:'house warming', nikkah:'nikah', mehendi:'mehndi',
      sagai:'engagement', शादी:'wedding', जन्मदिन:'birthday', हल्दी:'haldi', मेहंदी:'mehndi'};
    const update = () => {
      const terms = query.value.toLowerCase().split(/\s+/)
        .filter(part => part && !/^(invitation|invitations|invite|video|online|maker|for|cards?|templates?|का|की|निमंत्रण|वीडियो)$/.test(part))
        .map(x=>Object.hasOwn(synonyms,x)?synonyms[x]:x);
      let visible = 0;
      for (const group of groups) {
        let matched = 0;
        for (const card of group.querySelectorAll('.sample')) {
          const words = (card.textContent + ' ' + card.dataset.style + ' ' + card.getAttribute('href').slice(7,-5).replaceAll('-',' ')).toLowerCase();
          card.hidden = !(terms.every(part=>words.includes(part)) &&
            (!lang.value || card.dataset.lang===lang.value));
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
