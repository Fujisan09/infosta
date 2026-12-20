/* 年代は利用者が選ぶ。静的な4場面と年表を、タブとしおりに拡張する。 */
'use strict';

(() => {
  const list=document.querySelector('.scene-choices');
  const options=Array.from(list.querySelectorAll('.scene-choice'));
  const cards=options.map(link=>document.getElementById(link.hash.slice(1)));
  const entries=Array.from(document.querySelectorAll('.year-item'));
  const expand=document.getElementById('all-years');
  if (!options.length || !cards.every(Boolean)) return;
  const cardIndex=hash=>cards.findIndex(card=>'#'+card.id===hash);
  let current=-1;

  function stopArt() {
    for (const card of cards) card.classList.remove('ink-on');
  }
  function choose(index, animate=false) {
    if (!cards[index]) return;
    const same=current===index;
    if (!same) stopArt();
    current=index;
    for (let i=0;i<cards.length;i++) {
      const chosen=i===index;
      options[i].setAttribute('aria-selected',String(chosen));
      options[i].tabIndex=chosen ? 0 : -1;
      cards[i].hidden=!chosen;
    }
    if (animate && TeianSite.active()) cards[current].classList.add('ink-on');
  }

  function useTab(i) {
    const changed=i!==current;
    choose(i,true);
    TeianSite.focus(options[i]);
    if (!changed && location.hash===options[i].hash) return;
    // 選ぶたびにページがスクロールしないよう、ハッシュだけを書き換える。
    try {
      const state={...history.state, teianScene:cards[i].id};
      history.pushState(state,'',options[i].hash);
    } catch { /* 履歴が利用できない場合も選択できる */ }
  }

  function syncWithAddress() {
    const selected=cardIndex(location.hash);
    const stored=cardIndex('#'+(history.state?.teianScene || ''));
    if (selected!==-1) choose(selected);
    else if (stored!==-1) choose(stored);
    else if (current<0 || !location.hash) choose(0);
    const entry=entries.find(item=>'#'+item.id===location.hash);
    if (entry) entry.open=true;
  }

  list.setAttribute('role','tablist');
  list.setAttribute('aria-label','あの日の図書館の年代');
  for (const [i,option] of options.entries()) {
    const card=cards[i];
    option.setAttribute('role','tab');
    option.setAttribute('aria-controls',card.id);
    card.setAttribute('role','tabpanel');
    card.setAttribute('aria-labelledby',option.id);
    card.tabIndex=0;
    for (const part of card.querySelectorAll('[data-at]')) {
      part.style.animationDelay=part.dataset.at+'s';
    }
    card.addEventListener('animationend',event=>{
      if (event.animationName!=='print-seal') return;
      // 押し終わった図を通常の静止画に戻す。
      card.classList.remove('ink-on');
    });
    option.addEventListener('click',event=>{
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button!==0) return;
      event.preventDefault();
      useTab(i);
    });
    option.addEventListener('keydown',event=>{
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const length=options.length;
      const destination={ArrowRight:(i+1)%length,ArrowLeft:(i+length-1)%length,Home:0,End:length-1};
      if (Object.hasOwn(destination,event.key)) {
        event.preventDefault();
        TeianSite.focus(options[destination[event.key]]);
      } else if (event.key===' ') {
        event.preventDefault();
        if (!event.repeat) useTab(i);
      }
    });
  }

  function updateLabel() {
    const allOpen=entries.every(item=>item.open);
    expand.querySelector('span').textContent=allOpen?'年表をすべて閉じる':'年表をすべて開く';
  }
  for (const entry of entries) entry.addEventListener('toggle',updateLabel);
  expand.hidden=false;
  expand.addEventListener('click',()=>{
    const next=!entries.every(item=>item.open);
    for (const entry of entries) entry.open=next;
    updateLabel();
  });

  // マウス、タップ、キーボードのどれでも、同じアンカーをもう一度たどれる。
  document.querySelectorAll('main a[href^="#"]:not(.scene-choice)').forEach(link=>{
    link.addEventListener('click',event=>{
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button!==0) return;
      const index=cardIndex(link.hash);
      if (index>=0) choose(index,true);
      const item=entries.find(entry=>entry.id===link.hash.slice(1));
      if (item) item.open=true;
    });
  });
  document.addEventListener('teian-motion',stopArt);
  window.addEventListener('hashchange',syncWithAddress);
  window.addEventListener('popstate',syncWithAddress);
  window.addEventListener('pageshow',event=>{ if (event.persisted) syncWithAddress(); });
  syncWithAddress();
  updateLabel();

  // 紙に残すときは未選択の年代や資料も含める。画面上での選択は保持する。
  let printing=null;
  window.addEventListener('beforeprint',()=>{
    if (printing) return;
    stopArt();
    printing=Array.from(document.querySelectorAll('main details:not([open])'));
    for (const item of printing) item.open=true;
  });
  window.addEventListener('afterprint',()=>{
    for (const item of printing || []) item.open=false;
    printing=null;
    updateLabel();
  });
})();
