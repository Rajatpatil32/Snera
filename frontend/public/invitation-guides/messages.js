'use strict';
const hindi=document.documentElement.lang==='hi-IN';
for(const button of document.querySelectorAll('section button')){
  const field=button.previousElementSibling,caption=button.textContent;
  let timer;
  button.hidden=false;
  button.addEventListener('click',async()=>{
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(field.value);
      button.textContent=hindi?'कॉपी हो गया':'Copied';
    } catch {
      field.focus();
      field.select();
      button.textContent=hindi?'चुना हुआ संदेश कॉपी करें':'Copy the selected text';
    }
    timer=setTimeout(()=>button.textContent=caption,2500);
  });
}
