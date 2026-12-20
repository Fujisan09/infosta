/* 理事の本棚。全員分の行はHTMLのまま残し、JavaScriptが使える時だけ絞り込み・詳細を有効にする。 */
'use strict';

(() => {
  const el = id => document.getElementById(id);
  const dialog = el('person-dialog');
  if (!dialog || !dialog.showModal || typeof TeianSite === 'undefined') return;
  const site = TeianSite;
  const map = el('map');
  const results = el('map-results');
  const shelf = el('shelf-wall');
  const rackSelect = el('rack-choice');
  const counter = el('rack-counter');
  const query = el('member-query');
  const area = el('member-area');
  const reset = el('member-clear');
  const list = el('list-zone');
  const detail = el('pd-domains');
  const url = el('pd-url');
  const status = el('pd-status');
  const data = JSON.parse(el('map-data').textContent);
  const members = new Map(data.people.map(person=>[person.id, person]));
  const ids = Array.from(members.keys());
  const labels = new Map(data.domains.map(entry=>[entry.id, entry.label]));
  const keys = Array.from(labels.keys());
  const domains = p => p.confirmedDomains?.length ? p.confirmedDomains : p.provisionalDomains;
  const all = selector => Array.from(map.querySelectorAll(selector));
  const areas = all('[data-domain]');
  const spines = all('.spine');
  const rows = all('[data-member]');
  const views = all('[data-view]');
  const paginate = Array.from(dialog.querySelectorAll('[data-person-step]'));
  const narrow = matchMedia('(max-width: 760px)');
  const full = v => v.normalize('NFKC').toLowerCase().replace(/[\s・･]+/g,'');
  const searchFor = new Map(data.people.map(p=>[p.id,full(p.name+p.title+domains(p).map(k=>labels.get(k)).join(''))]));
  const within = key => ids.filter(id=>domains(members.get(id)).includes(key));
  const filtered = () => rows.filter(row=>!row.hidden).map(row=>row.dataset.member);
  const isPlain = event => !(event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey);
  const whichPerson = () => {
    const id = location.hash.split('#person-')[1];
    return members.has(id) ? id : null;
  };
  let selected = keys[0];
  let compact = false;
  let mode = 'books';
  let opener = null;
  let scrollPoint = null;
  let reading = null;
  let sequence = ids;
  let after = null;
  let closing = false;

  function announce(text) {
    el('member-feedback').textContent = text;
  }

  function chooseShelf(key, direction=0) {
    if (!labels.has(key)) return;
    selected=key;
    rackSelect.value=key;
    const n=keys.indexOf(key);
    const count=within(key).length;
    const more=compact && areas.some(rack=>rack.dataset.domain===key && rack.querySelectorAll('.book-run').length>1);
    const tip=el('shelf-tip');
    if (tip) {
      tip.textContent=compact
        ? count+'人　'+(more?'下の段にも続きます':'名前を押すと紹介へ')
        : '名前を押すと紹介が開きます。';
      tip.classList.toggle('more-shelves',more);
    }
    counter.textContent=(n+1)+' / '+keys.length+'　'+count+'人';
    counter.setAttribute('aria-label',labels.get(key)+'、'+count+'人。全'+keys.length+'分野のうち'+(n+1)+'番目'+(more?'。下の段にも続きます。':''));
    areas.forEach(block=>{
      block.hidden=compact && block.dataset.domain!==key;
      block.querySelector('h4 button').tabIndex=compact ? -1 : 0;
      block.classList.remove('entering');
      if (!block.hidden && direction && compact && site.active()) {
        block.style.setProperty('--from',direction>0?'13px':'-13px');
        block.classList.add('entering');
      }
    });
  }

  function layout() {
    const fontSize=parseFloat(getComputedStyle(document.documentElement).fontSize);
    compact=narrow.matches || document.documentElement.clientWidth / fontSize < 35;
    if (compact && !map.classList.contains('compact-shelf')) {
      const source=dialog.open ? opener : document.activeElement;
      const highlighted=source?.closest('[data-domain]')?.dataset.domain;
      if (highlighted) selected=highlighted;
    }
    map.classList.toggle('compact-shelf',compact);
    chooseShelf(selected);
  }

  function search() {
    const term=full(query.value);
    let count=0;
    rows.forEach(row=>{
      const id=row.dataset.member;
      const show=(!area.value || domains(members.get(id)).includes(area.value)) && searchFor.get(id).includes(term);
      row.hidden=!show;
      if (show) count++;
    });
    el('member-count').textContent=count===ids.length?count+'人':count+'人 / '+ids.length+'人';
    el('member-empty').hidden=count>0;
    el('list-tail').hidden=count<3;
    reset.hidden=!area.value && !query.value;
  }

  function setMode(value) {
    mode=value;
    views.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===mode)));
    shelf.hidden=mode!=='books';
    list.hidden=mode!=='list';
    if (mode==='list') search();
    else chooseShelf(selected);
  }

  function goList(key) {
    const k=key || selected;
    chooseShelf(k);
    area.value=k;
    query.value='';
    setMode('list');
    announce(labels.get(k)+'の理事の一覧です。');
    site.focus(results);
    site.fit(results,'start');
  }

  views.forEach(button=>button.addEventListener('click',()=>{
    if (button.dataset.view==='books' && area.value) chooseShelf(area.value);
    setMode(button.dataset.view);
    site.fit(button);
  }));
  all('[data-shift]').forEach(button=>button.addEventListener('click',()=>{
    const amount=Number(button.dataset.shift);
    const index=(keys.indexOf(selected)+keys.length+amount)%keys.length;
    chooseShelf(keys[index],amount);
  }));
  keys.forEach((key,index)=>{ rackSelect.options[index].textContent=labels.get(key); });
  rackSelect.addEventListener('change',()=>chooseShelf(rackSelect.value,1));
  all('[data-to-list]').forEach(button=>button.addEventListener('click',()=>goList(button.dataset.toList)));
  area.addEventListener('change',search);
  el('back-to-books').addEventListener('click',()=>{
    if (area.value) chooseShelf(area.value);
    setMode('books');
    site.focus(views.find(button=>button.dataset.view==='books'));
    site.fit(results,'start');
  });
  // 一覧の後ろから検索に戻った場合、文字の上端だけが固定ヘッダーに入らないようにする。
  function revealSearch(event) {
    const field=event.currentTarget;
    requestAnimationFrame(()=>{
      if (document.activeElement!==field || !compact || list.hidden) return;
      const top=site.inset();
      const height=window.visualViewport?.height || innerHeight;
      // 余裕があれば切り替えと検索条件を一緒に見せる。キーボード表示中は入力を優先。
      const areaBottom=el('results-title').getBoundingClientRect().bottom;
      const groupTop=results.getBoundingClientRect().top;
      const roomNeeded=areaBottom-groupTop+top+95;
      if (height>=roomNeeded && groupTop<top) site.fit(results,'start');
      else if (field.getBoundingClientRect().top<top) site.fit(field,'start');
    });
  }
  query.addEventListener('focus',revealSearch);
  area.addEventListener('focus',revealSearch);
  query.addEventListener('input',e=>{if (!e.isComposing) search();});
  query.addEventListener('compositionend',search);
  query.addEventListener('keydown',event=>{
    if (event.key==='Enter' && !event.isComposing && event.keyCode!==229) {
      event.preventDefault();
      search();
      site.focus(el('results-title'));
      site.fit(el('results-title'),'start');
    }
  });
  reset.addEventListener('click',()=>{
    area.value='';
    query.value='';
    search();
    site.focus(el('results-title'));
    site.fit(results,'start');
    announce('絞り込みを解除し、全員を表示しました。');
  });

  let hoveredBook=null;
  let markedBook=null;
  function matchBooks(target) {
    if (target===markedBook) return;
    markedBook=target;
    spines.forEach(spine=>{
      spine.classList.toggle('is-linked',spine!==target && spine.dataset.person===target?.dataset.person);
    });
  }
  const focusedBook=()=>document.activeElement?.closest('.spine') || null;
  spines.forEach(book=>{
    book.addEventListener('focus',()=>matchBooks(book));
    book.addEventListener('blur',()=>matchBooks(hoveredBook));
    // キーボードで別の棚に移ると、静止したマウスにも出入りが届く。
    // 実際にマウスが動いたときだけ選択をそちらへ移す。
    book.addEventListener('pointerenter',e=>{
      if (e.pointerType!=='mouse') return;
      hoveredBook=book;
      matchBooks(focusedBook() || book);
    });
    book.addEventListener('pointermove',e=>{
      if (e.pointerType==='mouse' && (e.movementX || e.movementY)) matchBooks(book);
    });
    book.addEventListener('pointerleave',()=>{
      if (hoveredBook===book) hoveredBook=null;
      matchBooks(focusedBook() || hoveredBook);
    });
  });

  function showPerson(id, previous=null) {
    const person=members.get(id);
    if (!person) return;
    reading=id;
    const words=person.confirmed.ownWords || person.example;
    el('pd-name').textContent=person.name;
    el('pd-title').textContent=person.title;
    el('pd-check').hidden=!person.nameNeedsCheck;
    el('pd-label').textContent=person.example?'紹介文の見本':'ご紹介';
    el('pd-words').textContent=words || '';
    el('pd-bio').hidden=!words;
    const fields=domains(person).map(key=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=labels.get(key);
      button.dataset.area=key;
      button.setAttribute('aria-label',labels.get(key)+'の理事を一覧で見る');
      return button;
    });
    detail.replaceChildren(...fields);
    status.textContent='';
    status.classList.remove('is-error');
    url.hidden=true;
    url.textContent=site.guideData('home').url+'#person-'+id;
    const pos=sequence.indexOf(id);
    el('pd-position').textContent=(pos+1)+' / '+sequence.length;
    dialog.querySelector('.pd-browse').hidden=sequence.length<2;
    if (!dialog.open) {
      site.openPanel(dialog,opener);
      keepInside();
    }
    else {
      dialog.scrollTop=0;
      if (previous) site.focus(previous);
      if (dialog.scrollHeight>dialog.clientHeight && previous) site.focus(el('pd-name'));
    }
  }

  function keepInside() {
    requestAnimationFrame(()=>{
      if (dialog.open && !dialog.contains(document.activeElement)) {
        site.focus(dialog.querySelector('[data-panel-close]'));
      }
    });
  }

  function pushDetail(id, replace=false) {
    const state={...history.state,teianPerson:true};
    delete state.teianPanel;
    try {
      history[replace ? 'replaceState' : 'pushState'](state,'','#person-'+id);
    } catch { /* 履歴を変更できない環境でもシートは使える */ }
  }

  function fromLink(link) {
    const id=link.dataset.person;
    const origin=link.dataset.origin;
    if (!members.has(id) || closing) return;
    opener=link;
    scrollPoint={x:innerWidth,y:scrollY};
    if (labels.has(origin)) selected=origin;
    sequence=origin==='list' ? filtered() : labels.has(origin) ? within(origin) : ids;
    pushDetail(id);
    showPerson(id);
  }

  function fromURL(initial=false) {
    const id=whichPerson();
    if (!id) return;
    if (initial || !opener || !sequence.includes(id)) {
      const key=domains(members.get(id))[0];
      chooseShelf(key);
      opener=spines.find(link=>link.dataset.person===id && link.dataset.origin===key) || results;
      scrollPoint=null;
      sequence=ids;
      if (initial && !history.state?.teianPerson) {
        // 直リンクでも最初の「戻る」でいったん紹介を閉じる。再読み込みでは項目を増やさない。
        try {
          history.replaceState(history.state,'','#map');
          pushDetail(id);
        } catch { /* 履歴なし */ }
      }
      if (initial) site.fit(map,'start');
    }
    showPerson(id);
  }

  function returnToShelf(link, desired) {
    // WebKit では popstate の次の描画でも #map へ移動することがある。
    // 履歴移動の直後だけ位置を確かめ、次の操作が始まったら利用者に任せる。
    const urlAtClose=location.href;
    const guard=new AbortController();
    const stop=()=>guard.abort();
    for (const name of ['pointerdown','touchstart','wheel','keydown','pagehide']) {
      window.addEventListener(name,stop,{capture:true,passive:true,once:true,signal:guard.signal});
    }
    function restore() {
      if (guard.signal.aborted || location.href!==urlAtClose || document.querySelector('dialog[open]') ||
          !link.isConnected || !link.getClientRects().length) return;
      if (document.activeElement!==link) site.focus(link);
      const inset=site.inset();
      const limit=innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-gap')) || 14);
      const sameScreen=desired?.x===innerWidth;
      if (sameScreen && Math.abs(scrollY-desired.y)>.8) scrollTo({top:desired.y,behavior:'instant'});
      const rect=link.getBoundingClientRect();
      if (sameScreen ? rect.bottom<inset || rect.top>limit : rect.top<inset-1 || rect.bottom>limit+1) site.fit(link,'center');
    }
    site.focus(link);
    window.addEventListener('focusin',e=>{
      if (e.target!==link && e.target!==map && e.target!==document.body) stop();
    },{capture:true,signal:guard.signal});
    window.addEventListener('hashchange',restore,{once:true,signal:guard.signal});
    requestAnimationFrame(()=>{
      restore();
      requestAnimationFrame(()=>{
        restore();
        stop();
      });
    });
  }

  function finishClosing() {
    const task=after;
    after=null;
    closing=false;
    reading=null;
    if (dialog.open) site.closePanel(dialog,!task);
    if (task) {
      requestAnimationFrame(()=>{ if (!dialog.open) task(); });
    } else if (opener) {
      const link=opener.getClientRects().length ? opener : results;
      returnToShelf(link,scrollPoint);
    }
  }

  function dismiss(task=null) {
    if (!dialog.open || closing) return;
    closing=true;
    after=task;
    if (history.state?.teianPerson && whichPerson()) {
      history.back();
      return;
    }
    if (whichPerson()) {
      try { history.replaceState(null,'','#map'); } catch { /* 履歴なし */ }
    }
    finishClosing();
  }

  all('[data-person]').forEach(link=>{
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-controls',dialog.id);
    link.addEventListener('click',event=>{
      if (!isPlain(event)) return;
      event.preventDefault();
      fromLink(link);
    });
  });
  site.observePanel(dialog,()=>dismiss());
  window.addEventListener('popstate',()=>{
    if (whichPerson()) {
      closing=false;
      after=null;
      fromURL();
    } else if (dialog.open || closing) finishClosing();
  });
  paginate.forEach(button=>button.addEventListener('click',()=>{
    if (!reading || closing) return;
    const n=(sequence.indexOf(reading)+Number(button.dataset.personStep)+sequence.length)%sequence.length;
    pushDetail(sequence[n],true);
    showPerson(sequence[n],button);
  }));
  detail.addEventListener('click',e=>{
    const button=e.target.closest('[data-area]');
    if (button) dismiss(()=>goList(button.dataset.area));
  });
  el('pd-contact').addEventListener('click',event=>{
    if (!isPlain(event)) return;
    event.preventDefault();
    dismiss(()=>{
      if (location.hash!=='#contact') location.hash='contact';
      site.focus(el('contact'));
      site.fit(el('contact'),'start');
    });
  });
  el('pd-copy').addEventListener('click',async ()=>{
    const address=url.textContent;
    url.hidden=false;
    const ok=await site.copyText(address,status,url,'この紹介のURLをコピーしました。');
    if (!dialog.open || address!==url.textContent) return;
    url.hidden=ok;
    site.fit(ok?status:url);
  });

  results.querySelector('.view-picker').hidden=false;
  list.querySelector('.list-search').hidden=false;
  map.classList.add('with-shelves');
  layout();
  setMode(mode);
  let resizeFrame=0;
  let measure='';
  function scheduleLayout() {
    if (resizeFrame) return;
    resizeFrame=requestAnimationFrame(()=>{
      resizeFrame=0;
      const root=document.documentElement;
      const size=root.clientWidth+'-'+getComputedStyle(root).fontSize+'-'+narrow.matches;
      if (size===measure) return;
      measure=size;
      layout();
    });
  }
  window.addEventListener('resize',scheduleLayout);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleLayout).observe(document.documentElement);
  window.addEventListener('pageshow',keepInside);
  if (whichPerson()) fromURL(true);
})();
