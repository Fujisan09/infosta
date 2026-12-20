'use strict';

(() => {
  if (typeof TeianSite === 'undefined') return;
  const site=TeianSite;
  const get=id=>document.getElementById(id);
  const album=get('album');
  const board=get('album-pages');
  const photos=Array.from(board.querySelectorAll('figure'));
  const note=get('album-note');
  const auto=get('album-auto');
  const count=note.querySelector('.album-number');
  const caption=note.querySelector('.album-tag');
  const tools=album.querySelector('.album-tools');
  const turns=Array.from(album.querySelectorAll('[data-turn]'));
  const number=n=>String(n).padStart(2,'0');
  let current=0;
  let stopped=false;
  let seen=false;
  let overPhoto=false;
  let start=null;
  let timer=0;
  let clickWhen=null;

  function ready() {
    return site.active() && !stopped;
  }

  function advance() {
    clearTimeout(timer);
    if (!ready() || document.hidden || !seen || overPhoto || document.querySelector('dialog[open]')) return;
    timer=setTimeout(()=>{
      if (!document.hidden && seen && ready() && !document.querySelector('dialog[open]')) step(1,false);
    },7800);
  }

  function reflect() {
    const on=ready();
    auto.hidden=!site.active();
    auto.setAttribute('aria-label',on?'写真の自動切り替えを停止':'写真の自動切り替えを再開');
    auto.querySelector('use').setAttribute('href',on?'#i-stop':'#i-play');
    auto.title=auto.getAttribute('aria-label');
    album.classList.toggle('auto-off',!on);
    advance();
  }

  function step(offset,manual=true) {
    const next=(current+offset+photos.length)%photos.length;
    if (next===current) return;
    const pending=photos[next];
    const image=pending.querySelector('img');
    if (!image.complete || !image.naturalWidth) {
      if (manual) get('album-description').textContent='写真を読み込めませんでした。';
      advance();
      return;
    }
    if (manual) stopped=true;
    current=next;
    board.style.setProperty('--turn',offset>0?'10px':'-10px');
    photos.forEach((p,n)=>{p.hidden=n!==current;});
    caption.textContent=pending.dataset.caption;
    count.querySelector('b').textContent=number(current+1);
    if (manual) get('album-description').textContent=photos.length+'枚のうち'+(current+1)+'枚目。'+pending.dataset.caption;
    reflect();
  }

  photos.forEach((photo,n)=>{
    photo.setAttribute('aria-label',(n+1)+'枚目、全'+photos.length+'枚');
  });
  turns.forEach(button=>button.addEventListener('click',()=>step(Number(button.dataset.turn))));
  auto.addEventListener('pointerdown',()=>{clickWhen=ready();});
  auto.addEventListener('pointercancel',()=>{clickWhen=null;});
  auto.addEventListener('click',event=>{
    const wasPlaying=event.detail && clickWhen!==null ? clickWhen : ready();
    stopped=wasPlaying;
    clickWhen=null;
    reflect();
    get('album-description').textContent=stopped?'写真の自動切り替えを停止しました。':'写真の自動切り替えを再開しました。';
  });
  album.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    step(event.key==='ArrowLeft'?-1:1);
  });
  album.addEventListener('focusin',event=>{
    if (event.target.matches(':focus-visible') && !album.contains(event.relatedTarget)) {
      stopped=true;
      reflect();
    }
  });
  board.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){overPhoto=true;advance();}});
  board.addEventListener('pointerleave',()=>{overPhoto=false;advance();});
  board.addEventListener('pointerdown',event=>{
    if (!event.isPrimary || event.button) return;
    start={id:event.pointerId,x:event.clientX,y:event.clientY};
    board.setPointerCapture?.(event.pointerId);
    clearTimeout(timer);
  });
  board.addEventListener('pointerup',event=>{
    if (!start || event.pointerId!==start.id) return;
    const x=event.clientX-start.x;
    const y=event.clientY-start.y;
    start=null;
    if (Math.abs(x)>38 && Math.abs(x)>Math.abs(y)*1.5) step(x<0?1:-1);
    else advance();
  });
  board.addEventListener('pointercancel',()=>{start=null;advance();});
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>{
      seen=entries[0].isIntersecting && entries[0].intersectionRatio>=.2;
      advance();
    },{threshold:[0,.2]});
    observer.observe(album);
    const journey=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if (!entry.isIntersecting) return;
        journey.unobserve(entry.target);
        if (site.active()) entry.target.classList.add('arrived');
      });
    },{rootMargin:'0px 0px -6% 0px'});
    const watchTrip=()=>{
      journey.disconnect();
      if (site.active()) document.querySelectorAll('.journey li:not(.arrived)').forEach(item=>journey.observe(item));
    };
    watchTrip();
    document.addEventListener('teian-motion',watchTrip);
  } else {
    // 古いブラウザでは手動で切り替える。
    stopped=true;
    seen=true;
  }
  const observer=new MutationObserver(advance);
  document.querySelectorAll('dialog').forEach(panel=>observer.observe(panel,{attributes:true,attributeFilter:['open']}));
  document.addEventListener('visibilitychange',advance);
  window.addEventListener('pagehide',()=>clearTimeout(timer));
  window.addEventListener('pageshow',advance);
  document.addEventListener('teian-motion',reflect);
  tools.hidden=false;
  count.hidden=false;
  reflect();
})();
