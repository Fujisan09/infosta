/* 大宮台の3枚。元の公開写真のまま、手動操作で順に読む。 */
'use strict';

(() => {
  const dialog=document.getElementById('photo-panel');
  const photos=Array.from(document.querySelectorAll('.house-photo')).sort((a,b)=>Number(a.dataset.view)-Number(b.dataset.view));
  const box=dialog.querySelector('.photo-display');
  const indicator=document.getElementById('position-photo');
  const caption=document.getElementById('photo-note');
  const zoom=document.getElementById('zoom-photo');
  const zoomNote=document.getElementById('zoom-note');
  const size=photos.length;
  const staged=new Map();
  let index=0;
  let start=null;
  let enlarged=false;

  function centerMagnified() {
    if (!enlarged || !dialog.open) return;
    const frame=box.firstElementChild;
    const photo=frame?.querySelector('img');
    if (!photo?.naturalWidth || photo.hidden) return;
    const ratio=photo.naturalWidth/photo.naturalHeight;
    const width=2*Math.min(box.clientWidth,box.clientHeight*ratio);
    photo.style.width=Math.round(width)+'px';
    photo.style.height=Math.round(width/ratio)+'px';
    frame.scrollLeft=(frame.scrollWidth-frame.clientWidth)/2;
    frame.scrollTop=(frame.scrollHeight-frame.clientHeight)/2;
  }
  function setSize(large) {
    const frame=box.firstElementChild;
    const photo=frame?.querySelector('img');
    if (!photo) return;
    enlarged=Boolean(large && !photo.hidden && photo.naturalWidth);
    box.classList.toggle('enlarged',enlarged);
    zoom.textContent=enlarged?'元に戻す':'2倍に拡大';
    zoomNote.textContent=enlarged?'拡大中。指で動かすか、写真にフォーカスして矢印キーで移動できます。':'';
    if (enlarged) {
      frame.setAttribute('role','region');
      frame.setAttribute('aria-label','拡大した写真');
      frame.tabIndex=0;
      centerMagnified();
    } else {
      photo.style.removeProperty('width');
      photo.style.removeProperty('height');
      for (const key of ['role','aria-label','tabindex']) frame.removeAttribute(key);
      frame.scrollLeft=frame.scrollTop=0;
    }
  }
  zoom.addEventListener('click',()=>setSize(!enlarged));
  dialog.addEventListener('close',()=>setSize(false));
  if (typeof ResizeObserver==='function') new ResizeObserver(centerMagnified).observe(box);
  else window.addEventListener('resize',centerMagnified);

  function blank() {
    const note=document.createElement('p');
    note.className='missing-photo';
    note.textContent='写真を読み込めませんでした。掲載元のページもご覧ください。';
    return note;
  }
  function fallback(frame,photo) {
    if (frame.querySelector('.missing-photo')) return;
    photo.hidden=true;
    frame.append(blank());
    if (frame===box.firstElementChild) {
      setSize(false);
      zoom.disabled=true;
    }
  }

  function select(number) {
    setSize(false);
    index=(number+size)%size;
    const card=photos[index];
    const original=card.querySelector('img');
    const label=card.querySelector('figcaption span').textContent;
    if (!staged.has(index)) {
      const frame=document.createElement('div');
      frame.className='photo-pane';
      const copy=original.cloneNode(false);
      copy.addEventListener('error',()=>fallback(frame,copy));
      copy.addEventListener('load',()=>{if (frame===box.firstElementChild) zoom.disabled=false;});
      copy.alt='';
      copy.loading='eager';
      copy.removeAttribute('fetchpriority');
      frame.append(copy);
      if (original.hidden) fallback(frame,copy);
      staged.set(index,frame);
    }
    const frame=staged.get(index);
    box.replaceChildren(frame);
    const display=frame.querySelector('img');
    zoom.disabled=display.hidden || !display.naturalWidth;
    indicator.textContent=(index+1)+' / '+size;
    caption.textContent=(index+1)+'枚目　'+label+'。'+original.alt+'。';
  }

  for (const [i,fig] of photos.entries()) {
    const image=fig.querySelector('img');
    const frame=fig.querySelector('.photo-frame');
    const missing=()=>{
      fallback(frame,image);
      const trigger=frame.querySelector('button');
      if (trigger) trigger.hidden=true;
    };
    image.addEventListener('error',missing);
    if (image.complete && !image.naturalWidth) { missing();continue; }
    if (typeof dialog.showModal!=='function') continue;
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='photo-trigger';
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-controls',dialog.id);
    trigger.setAttribute('aria-label','写真を開く　'+fig.querySelector('figcaption span').textContent);
    const badge=document.createElement('span');
    badge.textContent='写真を開く';
    trigger.append(badge);
    frame.append(trigger);
    trigger.addEventListener('click',()=>{
      select(i);
      TeianSite.present(dialog,trigger);
    });
  }
  document.getElementById('previous-photo').addEventListener('click',()=>select(index-1));
  document.getElementById('next-photo').addEventListener('click',()=>select(index+1));
  dialog.addEventListener('keydown',event=>{
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (enlarged && box.contains(event.target)) return;
    if (event.key==='ArrowLeft' || event.key==='ArrowRight') {
      event.preventDefault();
      select(index+(event.key==='ArrowRight'?1:-1));
    }
  });
  box.addEventListener('touchstart',event=>{
    const p=event.touches[0];
    start=!enlarged && event.touches.length===1 && p.clientX>=35 && innerWidth-p.clientX>=35?{x:p.clientX,y:p.clientY}:null;
  },{passive:true});
  box.addEventListener('touchcancel',()=>{start=null;});
  box.addEventListener('touchend',event=>{
    const p=event.changedTouches[0];
    if (!start || !p) return;
    const dx=p.clientX-start.x;
    const dy=p.clientY-start.y;
    start=null;
    if (Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.7) select(index+(dx<0?1:-1));
  },{passive:true});
})();
