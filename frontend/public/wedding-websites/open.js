// The studio resolves API requests against the base URL and guest links against location.href.
if(new URLSearchParams(location.search).has('invite')){
 location.replace('/invitations/weddings.html'+location.search);
}else{
 document.addEventListener('click',event=>{
  if(event.target.closest('[data-do="choose"],[data-do="use"]')){
   history.replaceState(null,'','/invitations/weddings.html');
   document.title='Personalise your wedding website | SNERA';
  }
 },true);
 for(const file of ['themes.js','studio.js?v=6']){
  const script=document.createElement('script');
  script.async=false;
  script.src='/invitations/wedding/'+file;
  script.onerror=()=>location.assign('/invitations/weddings.html#designs');
  document.body.append(script);
 }
}
