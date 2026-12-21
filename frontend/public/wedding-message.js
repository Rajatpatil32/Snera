// Written in one place so a guest without JavaScript reads the same examples.
(function () {
  'use strict';
  const languages = {
    en: {
      name: 'English', lang: 'en-IN', join: ' and ', fallback: ['[First name]', '[Second name]', '[Date]', '[Venue, city]'],
      events: ['Wedding', 'Save the date', 'Engagement', 'Haldi', 'Mehndi', 'Sangeet', 'Reception'],
      welcome: [
        'We’re getting married! It would mean so much to celebrate with you.',
        'With great joy, we invite you and your family to celebrate with our children.',
        'You’ve been there for so many of our stories. Come be part of this one too!',
        'Dear colleagues, we’d be delighted if you could join us for this special occasion.'
      ],
      ending: ['Please let us know if you can join us.', 'We look forward to your presence and blessings.', 'Let us know if you can make it. We can’t wait to see you!', 'Please let us know if you can attend.'],
      later: 'Please keep this date free. The full invitation will follow.'
    },
    hi: {
      name: 'हिन्दी', lang: 'hi-IN', join: ' और ', fallback: ['[पहला नाम]', '[दूसरा नाम]', '[तारीख]', '[स्थान, शहर]'],
      events: ['शुभ विवाह', 'शादी की तारीख याद रखिए', 'सगाई', 'हल्दी', 'मेहंदी', 'संगीत संध्या', 'विवाह का स्वागत समारोह'],
      welcome: [
        'हम अपने जीवन की नई शुरुआत आपके साथ मनाना चाहते हैं।',
        'हमारे बच्चों की इस खुशी में आप सपरिवार सादर आमंत्रित हैं।',
        'दोस्तों, अब मिलकर जश्न मनाने की बारी है। तुम्हारे बिना रौनक अधूरी रहेगी!',
        'प्रिय साथियों, इस खास अवसर पर आपकी उपस्थिति हमें बहुत खुशी देगी।'
      ],
      ending: ['आप ज़रूर आइए और हमें बताइए कि आप आ पाएँगे या नहीं।', 'कृपया पधारकर बच्चों को अपना आशीर्वाद दें।', 'कौन-कौन आ रहा है? हमें ज़रूर बताना।', 'कृपया अपने आने की सूचना दें।'],
      later: 'यह तारीख हमारे लिए खाली रखिए। पूरा निमंत्रण जल्द भेजेंगे।'
    },
    hinglish: {
      name: 'Hinglish', lang: 'hi-Latn-IN', join: ' aur ', fallback: ['[Pehla naam]', '[Doosra naam]', '[Date]', '[Jagah, sheher]'],
      events: ['Shaadi', 'Save the date', 'Sagai', 'Haldi', 'Mehndi', 'Sangeet', 'Reception'],
      welcome: [
        'Hamaari shaadi ki khushi aapke saath baantna chahte hain. Zaroor aaiyega!',
        'Namaste! Hamaare bachchon ki khushi mein aap poori family ke saath shaamil hon.',
        'Doston, ab group chat se nikal kar milne ka time aa gaya hai. Tumhare bina maza nahi aayega!',
        'Dear team, is khaas din par aap sab saath honge toh hamein bahut khushi hogi.'
      ],
      ending: ['Aa paayenge? Hamein zaroor bataiyega.', 'Aapka aashirvaad hamaare liye bahut maayne rakhta hai.', 'Kaun kaun aa raha hai? Jaldi batao!', 'Please apni availability bata dijiyega.'],
      later: 'Date abhi se save kar lijiye. Baaki details jald bhejenge.'
    },
    mr: {
      name: 'मराठी', lang: 'mr-IN', join: ' आणि ', fallback: ['[पहिले नाव]', '[दुसरे नाव]', '[दिनांक]', '[स्थळ, शहर]'],
      events: ['शुभविवाह', 'लग्नाची तारीख राखून ठेवा', 'साखरपुडा', 'हळद', 'मेहंदी', 'संगीत सोहळा', 'विवाह स्वागत समारंभ'],
      welcome: [
        'आमच्या आयुष्यातील हा आनंदाचा क्षण तुमच्यासोबत साजरा करायचा आहे.',
        'आमच्या मुलांच्या या आनंदसोहळ्याला आपण सहकुटुंब उपस्थित राहावे, ही नम्र विनंती.',
        'मित्रांनो, तुमच्याशिवाय या सोहळ्याला रंगच चढणार नाही. नक्की या!',
        'प्रिय सहकाऱ्यांनो, या खास प्रसंगी तुमची उपस्थिती आमचा आनंद द्विगुणित करेल.'
      ],
      ending: ['तुम्ही येणार आहात ना? आम्हाला नक्की कळवा.', 'आपण उपस्थित राहून मुलांना शुभाशीर्वाद द्यावेत.', 'कोण कोण येणार ते लवकर कळवा!', 'कृपया आपल्या उपस्थितीबद्दल आम्हाला कळवा.'],
      later: 'ही तारीख आमच्यासाठी राखून ठेवा. सविस्तर आमंत्रण लवकरच पाठवू.'
    }
  };
  function message({language='en', audience=0, event=0, first='', second='', date='', time='', place='', note=''}) {
    const l = languages[language];
    const [left, right, when, where] = l.fallback;
    const locale = language === 'hinglish' ? 'en-IN' : l.lang;
    const format = (day, options) => new Intl.DateTimeFormat(locale, {...options, timeZone:'UTC'}).format(day);
    const calendar = new Date(date+'T12:00:00Z');
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(calendar.getTime()) && calendar.toISOString().slice(0,10) === date;
    const day = valid ? format(calendar,{day:'numeric',month:'long',year:'numeric'}) : when;
    const clock = new Date('2000-01-01T'+time+'Z');
    const hour = time && Number.isFinite(clock.getTime()) ? format(clock,{hour:'numeric',minute:'2-digit',hour12:true}) : '';
    const names = (first.trim() || left) + l.join + (second.trim() || right);
    const invitation = event === 1 ? l.later : (language==='en' && audience===0 && event!==0 ?
      'We’d love you to join us for this celebration.' : l.welcome[audience]);
    return [
      names + ' · ' + l.events[event], invitation,
      [day, hour].filter(Boolean).join(' · '), place.trim() || (event === 1 ? '' : where),
      note.trim() || (event === 1 ? '' : l.ending[audience])
    ].filter(Boolean).join('\n');
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = {languages, message};
    return;
  }
  const el = id => document.getElementById(id);
  const panel = el('composer');
  const result = el('message');
  const status = el('copy-status');
  const fields = ['first','second','date','time','place','note'];
  const sample = () => Object.fromEntries(fields.map(id=>[id,el(id).value]));
  const selected = () => ({language:el('language').value, audience:+el('audience').value, event:+el('occasion').value});
  function update() {
    const options = selected();
    const details = sample();
    result.lang = languages[options.language].lang;
    result.textContent = message({...options,...details});
    status.textContent = '';
    el('occasion-preview').textContent = languages.en.events[options.event];
    el('audience').disabled = options.event===1;
    const pending = ['first','second','date', ...(options.event===1 ? [] : ['place'])].filter(k=>!details[k].trim());
    el('tip').textContent = !el('date').validity.valid ? 'Enter a valid four-digit year.' : pending.length ? 'Replace the bracketed details before sharing.' : 'Read it once more before sending.';
    el('place-label').textContent = options.event===1 ? 'City (optional)' : 'Venue and city';
    const related = document.querySelectorAll('[data-events]');
    for (const link of related) link.hidden = !link.dataset.events.split(',').includes(String(options.event));
  }
  panel.addEventListener('input',update);
  panel.addEventListener('change',update);
  el('reset').addEventListener('click',()=>{
    fields.forEach(k=>{el(k).value='';});
    update();
    el('first').focus();
  });
  el('copy-message').addEventListener('click',async()=>{
    const text=result.innerText;
    try {
      await navigator.clipboard.writeText(text);
      if(result.innerText===text)status.textContent='Copied. Paste into WhatsApp.';
    } catch {
      const range=document.createRange();
      range.selectNodeContents(result);
      const selection=window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent='Message selected. Use Copy on your device.';
    }
  });
  // Example links also work as in-page navigation when scripts are disabled.
  for (const link of document.querySelectorAll('[data-wording]')) {
    link.hidden=false;
    link.addEventListener('click',event=>{
      event.preventDefault();
      el('language').value=link.dataset.wording;
      el('audience').value=link.dataset.audience;
      el('occasion').value=link.dataset.occasion;
      update();
      panel.scrollIntoView({block:'start'});
      el('first').focus({preventScroll:true});
    });
  }
  window.addEventListener('pageshow', update);
  panel.hidden=false;
  update();
}());
