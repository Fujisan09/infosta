/* 確認版のページ共通部分。理事の談話室には読み込まない。 */
'use strict';

const TeianSite = (() => {
  const doc = document.documentElement;
  const get = id => document.getElementById(id);
  const all = s => Array.from(document.querySelectorAll(s));
  const head = get('site-head');
  const quick = get('quick-links');
  const menu = get('menu-panel');
  const opener = get('menu-link');
  const guide = get('guide-panel');
  const panels = [menu,guide,...all('dialog[data-site-dialog]')];
  const choice = get('guide-choice');
  const preview = get('guide-preview');
  const status = get('guide-status');
  const userMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motionKey = 'infosta-teian-motion';
  const oldMotionKey = 'infosta-preview-motion';
  const rootUrl = 'https://fujisan09.github.io/infosta/teian/';
  const switches = all('[data-motion-switch]');
  const returnTo = new WeakMap();
  const supportsPanel = typeof menu.showModal === 'function';
  const focus = node => { if (node?.isConnected) node.focus({preventScroll:true}); };
  const active = () => !userMotion.matches && doc.dataset.motion !== 'none';

  function applyMotion() {
    const stop = userMotion.matches || optedOut;
    if (stop) doc.dataset.motion = 'none';
    else delete doc.dataset.motion;
    switches.forEach(button => {
      const label = userMotion.matches ? '端末設定で停止中' : stop ? '動きを再開' : '動きを止める';
      button.querySelector('span').textContent = label;
      button.querySelector('use').setAttribute('href', stop && !userMotion.matches ? '#i-play' : '#i-stop');
      button.disabled = userMotion.matches;
      button.hidden = false;
    });
    document.dispatchEvent(new CustomEvent('teian-motion'));
  }

  function preference() {
    try {
      const value = localStorage.getItem(motionKey);
      return value === 'none' || (!value && localStorage.getItem(oldMotionKey) === 'none');
    } catch { return false; }
  }
  let optedOut = doc.dataset.motion === 'none' || preference();
  switches.forEach(button => button.addEventListener('click', () => {
    optedOut = !optedOut;
    // 従来の抑制設定は読むだけ。新しい設定は確認版だけのキーに分ける。
    try { localStorage.setItem(motionKey, optedOut ? 'none' : 'minimal'); } catch { /* このページでは切り替える */ }
    applyMotion();
  }));
  userMotion.addEventListener?.('change', applyMotion);
  window.addEventListener('storage', event => {
    if ([motionKey,oldMotionKey,null].includes(event.key)) {
      optedOut = preference();
      applyMotion();
    }
  });
  applyMotion();

  let resizeTicket=0;
  function geometry() {
    resizeTicket=0;
    const unit=parseFloat(getComputedStyle(doc).fontSize) || 16;
    const vw=doc.clientWidth;
    // 読み込みの途中で固定ヘッダーがまだ測れないときは、CSSの余白を保つ。
    if (!vw || !head.offsetHeight || getComputedStyle(head).position==='static') return;
    const vv=window.visualViewport;
    const keyboard=Boolean(document.activeElement?.matches('input,textarea,select')) &&
      ((vv && innerHeight - vv.height > 120) || vw<760);
    doc.classList.toggle('soft-keyboard',keyboard);
    doc.classList.toggle('large-copy',vw/unit < 18 || (unit>20 && vw/unit<34));
    const gap = getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0;
    const dock = getComputedStyle(quick).position === 'fixed' && !keyboard ? quick.offsetHeight : 0;
    doc.style.setProperty('--top-gap',Math.ceil(gap+14)+'px');
    doc.style.setProperty('--bottom-gap',Math.ceil(dock+18)+'px');
  }
  function queueResize() {
    if (!resizeTicket) resizeTicket = requestAnimationFrame(geometry);
  }
  function inset() {
    return parseFloat(getComputedStyle(doc).getPropertyValue('--top-gap')) || 16;
  }
  function fit(node, preference='nearest') {
    if (!node || node.hidden) return;
    node.scrollIntoView({behavior:'instant',block:preference,inline:'nearest'});
  }
  window.addEventListener('resize',queueResize);
  window.visualViewport?.addEventListener('resize',queueResize);
  document.addEventListener('focusin',queueResize);
  document.addEventListener('focusout',queueResize);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(queueResize);
    observer.observe(head);
    observer.observe(quick);
  }
  geometry();
  document.addEventListener('DOMContentLoaded',geometry,{once:true});

  function isInside(panel, event) {
    const box=panel.getBoundingClientRect();
    return event.clientX>=box.left && event.clientX<=box.right && event.clientY>=box.top && event.clientY<=box.bottom;
  }

  function lockPage() {
    doc.classList.toggle('panel-open',Boolean(document.querySelector('dialog[open]')));
  }
  function openPanel(panel,trigger=undefined) {
    if (!supportsPanel || !panel) return false;
    if (trigger) returnTo.set(panel,trigger);
    if (!panel.open) panel.showModal();
    lockPage();
    panel.scrollTop=0;
    focus(panel.querySelector('[data-panel-close]'));
    return true;
  }
  function closePanel(panel,restore=true) {
    if (!panel?.open) return;
    panel.close();
    lockPage();
    const trigger=returnTo.get(panel);
    if (restore) focus(trigger);
    returnTo.delete(panel);
  }
  function observePanel(panel,onRequest) {
    let fromOutside=false;
    panel.addEventListener('cancel',event => { event.preventDefault();onRequest(); });
    panel.addEventListener('close',lockPage);
    panel.addEventListener('pointerdown',e => { fromOutside=e.target===panel && !isInside(panel,e); });
    panel.addEventListener('click',e => {
      const outside=fromOutside && e.target===panel && !isInside(panel,e);
      fromOutside=false;
      if (outside || e.target.closest('[data-panel-close]')) onRequest();
    });
  }
  function forgetTemporaryPanel() {
    if (!history.state?.teianPanel) return;
    const state={...history.state};
    delete state.teianPanel;
    try { history.replaceState(state,'',location.href); } catch { /* 履歴を使えない埋め込み表示 */ }
  }
  let origin=null;
  let awaitingClose=false;
  function returnFromPanel() {
    const before=origin;
    awaitingClose=false;
    if (!before) return;
    requestAnimationFrame(()=>{
      if (document.querySelector('dialog[open]') || before!==origin) return;
      const source=before.trigger?.getClientRects().length ? before.trigger : head.querySelector('.brand');
      focus(source);
      if (before.width===innerWidth) {
        if (Math.abs(scrollY-before.y)>.8) scrollTo({top:before.y,behavior:'instant'});
      } else fit(source);
    });
  }
  function present(panel,trigger) {
    const wasOpen=panels.find(el=>el.open);
    const before=wasOpen ? returnTo.get(wasOpen) : trigger;
    if (!wasOpen) origin={trigger:before,y:scrollY,width:innerWidth};
    if (wasOpen) closePanel(wasOpen,false);
    if (!openPanel(panel,before)) return;
    try {
      const method=wasOpen?'replaceState':'pushState';
      history[method]({...history.state,teianPanel:panel.id},'',location.href);
    } catch { /* ボタン・Escで閉じられる */ }
  }
  function dismiss(panel) {
    if (!panel.open) return;
    closePanel(panel);
    if (history.state?.teianPanel===panel.id) {
      awaitingClose=true;
      history.back();
    } else returnFromPanel();
  }
  if (supportsPanel) {
    opener.setAttribute('aria-haspopup','dialog');
    opener.setAttribute('aria-controls',menu.id);
    opener.addEventListener('click',e => {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      present(menu,opener);
    });
    panels.forEach(panel=>observePanel(panel,()=>dismiss(panel)));
    menu.addEventListener('click',e => {
      const a=e.target.closest('a[href]');
      if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (a.target==='_blank') return;
      // メニューを閉じてからリンク先に移動し、先ほどのメニューの履歴は置き換える。
      const marked=history.state?.teianPanel===menu.id;
      closePanel(menu,false);
      origin=null;
      if (marked) {
        e.preventDefault();
        forgetTemporaryPanel();
        location.replace(a.href);
      }
    });
    window.addEventListener('popstate',event => {
      const next=panels.find(el=>el.id===event.state?.teianPanel);
      const leaving=awaitingClose || panels.some(el=>el.open);
      panels.forEach(el=>{if (el.open && el!==next) closePanel(el);});
      if (leaving && !next) returnFromPanel();
      if (next && !next.open && !document.querySelector('dialog[open]')) {
        if (next===guide) refreshGuide();
        const fallback=next===menu?opener:all('[data-guide-open]').find(button=>button.getClientRects().length);
        openPanel(next,origin?.trigger || fallback);
      }
    });
    forgetTemporaryPanel();
  }
  // 送信機能は持たず、選択した相手に合う静的な案内をコピーする。
  const suggestions={
    home:['','本をきっかけに、地域の人が出会う民間図書館。船橋で生まれたNPO法人 情報ステーションの活動をご紹介します。'],
    place:['#strength','お店の一角や施設の共有スペースに、小さな図書館を開く方法があります。情報ステーションの選書や本の入れ替え、運営のしくみをご覧ください。'],
    volunteer:['support/#volunteer','寄贈された本を整理したり、地域の図書館に置く本を選んだり。情報ステーションの活動とボランティアの参加方法をご紹介します。'],
    donate:['donate/','読み終えた本を、まちの図書館に寄贈しませんか。絵本や小説、漫画などを受け付けています。BOOKベンチなら1冊から。本のある地域と冊数に合わせて、寄贈方法を調べられます。'],
    akiya:['akiya/','空き家をどう使うか考えている方へ。千葉市の大宮台で、一軒の家をまちの図書館にした事例と相談先をご紹介します。'],
    support:['support/','民間図書館に本を届け、地域の人が集まる場所を支えるために。情報ステーションへの寄付や入会についてのご案内です。'],
    history:['history/','船橋駅前の通路で本を募った日から、まちの図書館を支えてきた人たちの歩みを、当時の記録とともにたどれます。']
  };
  function guideData(key) {
    const [suffix,words]=suggestions[key]||suggestions.home;
    const url=rootUrl+suffix;
    const intro=words+'\n（情報ステーション・確認版）';
    return {url,intro,text:intro+'\n'+url};
  }
  function refreshGuide() {
    const data=guideData(choice.value);
    const span=document.createElement('span');
    span.className='copy-address';
    span.textContent=data.url;
    preview.replaceChildren(document.createTextNode(data.intro),span);
    status.textContent='';
    status.classList.remove('is-error');
  }
  function defaultChoice() {
    // 読んでいる箇所に合う案内を初期選択する。送信はせず、コピー前に選び直せる。
    const point=Math.min(innerHeight*.43,Math.max(inset()+72,innerHeight*.31));
    const reading=all('[data-prefer-guide]').find(el=>{
      const bounds=el.getBoundingClientRect();
      return bounds.top<=point && bounds.bottom>point;
    });
    if (reading && suggestions[reading.dataset.preferGuide]) return reading.dataset.preferGuide;
    return Object.keys(suggestions).find(key=>document.body.classList.contains('page-'+key))||'home';
  }
  if (supportsPanel) {
    all('[data-guide-open]').forEach(button => {
      button.hidden=false;
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-controls',guide.id);
      button.addEventListener('click', () => {
        choice.value=button.dataset.guideOpen||defaultChoice();
        refreshGuide();
        present(guide,button);
      });
    });
    choice.addEventListener('change',refreshGuide);
  }
  const pendingCopies=new WeakMap();
  async function copyText(text,target,source,success='コピーしました。') {
    if (!target || !text) return false;
    const ticket={};
    pendingCopies.set(target,ticket);
    target.classList.remove('is-error');
    target.textContent='';
    try {
      if (!navigator.clipboard?.writeText || !window.isSecureContext) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(text);
      if (pendingCopies.get(target)===ticket) target.textContent=success;
      return true;
    } catch {
      if (pendingCopies.get(target)!==ticket) return false;
      if (source && source.getClientRects().length) {
        const range=document.createRange();
        range.selectNodeContents(source);
        const selection=window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      target.classList.add('is-error');
      target.textContent='自動でコピーできませんでした。表示された文字を長押しするか、選択してコピーしてください。';
      return false;
    }
  }
  all('[data-guide-copy]').forEach(button => {
    button.addEventListener('click',()=>{
      const data=guideData(choice.value);
      const urlOnly=button.dataset.guideCopy==='url';
      copyText(urlOnly?data.url:data.text,status,urlOnly?preview.querySelector('.copy-address'):preview,
        urlOnly?'確認版のURLをコピーしました。':'案内文と確認版のURLをコピーしました。');
    });
  });
  all('[data-copy-value]').forEach(button=>{
    const source=get(button.dataset.copyValue);
    const output=get(button.dataset.copyStatus);
    if (!source || !output) return;
    button.hidden=false;
    button.addEventListener('click',()=>copyText(source.textContent.trim(),output,source,button.dataset.copyDone));
  });

  // 短い動きは本来の配置を保ったまま、初めて見えたときに一度だけ。
  if ('IntersectionObserver' in window && active()) {
    const observer=new IntersectionObserver(items=>{
      for (const entry of items) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (active()) entry.target.classList.add('in-sight');
      }
    },{rootMargin:'0px 0px -4% 0px'});
    all('[data-rise]').forEach(item=>observer.observe(item));
  }
  if (document.body.classList.contains('page-home')) {
    const menuLinks=all('#site-nav a[href^="#"]');
    const relevant=['strength','activities','history','map','join','contact','mission'].map(get).filter(Boolean);
    let scheduled=false;
    const updateMenu=()=>{
      scheduled=false;
      const line=inset()+Math.min(165,innerHeight*.21);
      let section=null;
      for (const block of relevant) {
        if (block.getBoundingClientRect().top<=line) section=block.id;
      }
      menuLinks.forEach(link=>{
        if (link.getAttribute('href')==='#'+section) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      });
    };
    window.addEventListener('scroll',()=>{
      if (!scheduled) {scheduled=true;requestAnimationFrame(updateMenu);}
    },{passive:true});
    updateMenu();
  }
  window.addEventListener('pageshow',event=>{
    if (!event.persisted) return;
    optedOut=preference();
    applyMotion();
    geometry();
  });
  doc.classList.replace('no-js','js');
  return Object.freeze({active,focus,fit,inset,openPanel,closePanel,observePanel,present,copyText,guideData});
})();
