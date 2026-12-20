/* 本の寄贈・空き家・支援の共通機能。移動先に含まれる折りたたみだけ開く。 */
'use strict';

(() => {
  const main=document.getElementById('main');
  const find=id=>document.getElementById(id);
  function openDestination(hash) {
    if (!hash || hash.length<2) return;
    let target=find(hash.slice(1));
    if (!target || !main.contains(target)) return;
    while (target && target!==main) {
      if (target.tagName==='DETAILS') target.open=true;
      target=target.parentElement;
    }
  }
  document.addEventListener('click',event=>{
    if (event.defaultPrevented || event.button!==0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link=event.target.closest('a[href^="#"]');
    if (link) openDestination(link.hash);
  });
  window.addEventListener('hashchange',()=>openDestination(location.hash));
  openDestination(location.hash);
  for (const field of main.querySelectorAll('[data-guide-text]')) {
    field.textContent=TeianSite.guideData(field.dataset.guideText).text;
  }

  let list=null;
  window.addEventListener('beforeprint',()=>{
    if (list) return;
    list=Array.from(main.querySelectorAll('details:not([open])'));
    for (const el of list) el.open=true;
  });
  window.addEventListener('afterprint',()=>{
    for (const el of list || []) el.open=false;
    list=null;
  });
})();
