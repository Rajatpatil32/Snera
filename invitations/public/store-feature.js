// Compatibility for the currently deployed storefront until its next React build.
(()=>{
 const template=document.getElementById('sn-invite-feature');
 if(!template)return;
 function mount(){
  const hero=document.querySelector('.ap-home-hero .ap-hero');
  if(!hero||hero.parentElement.querySelector('.sn-invite'))return;
  hero.after(template.content.cloneNode(true));
 }
 mount();
 const root=document.getElementById('root');
 if(root)new MutationObserver(mount).observe(root,{childList:true,subtree:true});
})();
