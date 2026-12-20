/* 民間図書館マップ。紙の全国図と館名一覧に、地域の拡大、検索と個別のしおりを加える。 */
'use strict';

(() => {
  const root = document.getElementById('library-map');
  if (!root || typeof TeianSite === 'undefined') return;
  const byId = id => document.getElementById('atlas-'+id);
  const layers = JSON.parse(byId('geography').textContent);
  const canvas = byId('canvas');
  const trail = byId('trail');
  const query = byId('query');
  const pref = byId('pref');
  const year = byId('year');
  const heading = byId('heading');
  const previous = byId('prev');
  const next = byId('next');
  const pager = root.querySelector('.atlas-pages');
  const back = byId('return');
  const clear = byId('clear');
  const regionKey = '#library-map';
  const pageSize = 5;
  const empty = () => ({pref:'', city:'', town:'', query:'', year:'', page:0, key:''});
  let state = empty();
  const plain = e => !e.defaultPrevented && !e.button && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[ヶケ](?=[浦丘崎])/g,'が')
    .replace(/[ァ-ヶ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-96))
    .replace(/[\s・\-.,’'"“”「」()]/g,'');
  const libraries = Array.from(byId('list').children, row => {
    const key = row.id.slice(4);
    const {city,town,aliases} = row.dataset;
    const pref = city.slice(0,2);
    const name = row.querySelector('strong').textContent;
    const place = row.querySelector('.atlas-summary span').textContent;
    const year = row.querySelector('time').dateTime;
    const search=[name,place,...aliases.split(' '),year+'年'].map(normalize);
    return {row,key,name,pref,city,town,year,search};
  });
  const index = new Map(libraries.map(l=>[l.key,l]));
  if (libraries.some(l=>!layers.jp.points[l.key] || !layers[l.pref]?.points[l.key])) return;

  const named = (s) => s.town || (layers[s.city] || layers[s.pref] || layers.jp).title;
  const matching = () => {
    const terms = state.query.trim().split(/\s+/).filter(Boolean).map(normalize);
    return libraries.filter(l=>(!state.year || l.year===state.year) && terms.every(t=>l.search.some(s=>s.includes(t))));
  };
  const within = (l,s) => (!s.pref || l.pref===s.pref) && (!s.city || l.city===s.city) && (!s.town || l.town===s.town);
  const results = () => matching().filter(l=>within(l,state));
  const el = (tag, label, cls) => {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    if (cls) node.className = cls;
    return node;
  };
  function vector(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attributes).forEach(([key,value])=>node.setAttribute(key,value));
    return node;
  }

  function save(push) {
    const hash = state.key ? '#lib-'+state.key : regionKey;
    const old = history.state || {};
    // A search string is kept within this tab. The link to a library only contains its public slug.
    try { history[push?'pushState':'replaceState']({...old,teianAtlas:{...state}},'',hash); }
    catch { /* All controls also work when writing browser history is disabled. */ }
  }
  function reveal(target, frame) {
    TeianSite.focus(target);
    const top=TeianSite.inset();
    const bottom=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-gap')) || 20;
    const box = frame.getBoundingClientRect();
    const visibleHeight = innerHeight-top-bottom;
    if (box.top<top-2 || box.top>top+70 || box.bottom>innerHeight-bottom) {
      TeianSite.fit(frame,'start');
    }
    const dest=target.getBoundingClientRect();
    if (dest.top>=innerHeight-bottom-15 || dest.top<top-3 || dest.height>visibleHeight) TeianSite.fit(target,'nearest');
  }
  function focusResult() {
    const first=byId('list').querySelector('li:not([hidden]) .atlas-open');
    reveal(first || heading,byId('directory'));
  }
  function go(changes,{push=false, focus='map'}={}) {
    state={...state,page:0,key:'',...changes};
    render();
    save(push);
    if (focus==='none') return;
    if (focus==='item') focusResult();
    else reveal(byId('book'),byId('book'));
  }

  function goArea(area, choices) {
    if (choices.length>1) return go(area,{push:true});
    if (state.key===choices[0].key) return reveal(heading,byId('directory'));
    // 一館の地域は紹介に直接進み、「一覧に戻る」でその一つ上の地域へ。
    const parent=area.town ? {...area,town:''} : area.city ? {...area,city:''} : {...area,pref:''};
    go({...parent,key:choices[0].key},{push:true});
  }

  function drawMap(available, current) {
    const area = current || state;
    const key = (area.city && layers[area.city] ? area.city : area.pref) || 'jp';
    const layer=layers[key];
    const national=key==='jp';
    const regional=key.length===2 && !national;
    const groupOf=l=>national?l.pref:regional?l.city:l.town;
    const local=available.filter(l=>Object.hasOwn(layer.points,l.key));
    const p=area.pref;
    const crumb=(title,code) => {
      const last=code===key && !state.town && !current;
      const node=el(last?'span':'button',title);
      if (last) node.setAttribute('aria-current','location');
      else {
        node.type='button';
        node.addEventListener('click',()=>go({pref:code.slice(0,2)==='jp'?'':code.slice(0,2),
          city:code.length===5?code:'',town:''},{push:true}));
      }
      trail.append(node);
    };
    trail.replaceChildren();
    crumb('全国','jp');
    if (!national) crumb(layers[p].title,p);
    if (key.length===5) crumb(layer.title,key);
    if (state.town && !current) trail.append(el('span',state.town));

    const image=el('img');
    image.width=720; image.height=600; image.alt='';
    image.src=layer.image;
    const ink=vector('svg',{viewBox:'0 0 720 600',class:'atlas-ink','aria-hidden':'true'});
    const buttons=[];
    const lines=vector('g',{});
    const pins=vector('g',{});
    ink.append(lines,pins);
    const groups=new Map();
    canvas.setAttribute('aria-label',layer.title+'の地図。地域名を選ぶと、その地域の図書館を表示します。');
    canvas.classList.toggle('atlas-local',!national);
    for (const [code,label,x,y,u,v] of layer.labels) {
      const choices=local.filter(l=>groupOf(l)===code);
      if (!choices.length) continue;
      const active=current ? groupOf(current)===code : (state.town===code || (regional && state.city===code));
      const subarea=national ? {pref:code,city:'',town:''} :
        regional ? {pref:p,city:code,town:''} : {pref:p,city:key,town:code};
      // 年や館名で絞った後も、線の先には表示中の館があるようにする。
      const distance=([u,v])=>Math.hypot(x-u,y-v);
      const closest=choices.map(l=>layer.points[l.key])
        .reduce((a,b)=>distance(a)<=distance(b)?a:b);
      const [a,b]=active && current ? layer.points[current.key] : closest;
      const line=vector('line',{x1:a,y1:b,x2:u,y2:v});
      lines.append(line);
      const button=el('button',label,'atlas-city');
      button.type='button';
      button.style.left=u/7.2+'%';
      button.style.top=v/6+'%';
      button.append(el('b',String(choices.length)));
      const name=national?layers[code].title:label;
      button.setAttribute('aria-label',name+'、'+choices.length+'館を表示');
      button.setAttribute('aria-controls','atlas-directory');
      button.setAttribute('aria-pressed',String(active));
      const activate=()=>goArea(subarea,choices);
      button.addEventListener('click',activate);
      const dots=[];
      const mark=on=>{
        button.classList.toggle('tracing',on);
        line.classList.toggle('tracing',on);
        dots.forEach(dot=>dot.classList.toggle('tracing',on));
      };
      button.addEventListener('focus',()=>mark(true));
      button.addEventListener('blur',()=>mark(false));
      button.addEventListener('mouseenter',()=>mark(true));
      button.addEventListener('mouseleave',()=>mark(false));
      groups.set(code,{activate,mark,dots});
      buttons.push(button);
      if (active) line.classList.add('marked');
    }
    for (const l of local) {
      const [x,y]=layer.points[l.key];
      const circle=vector('circle',{cx:x,cy:y,r:national?4.7:6.8});
      const target=groups.get(groupOf(l));
      circle.addEventListener('click',target.activate);
      circle.addEventListener('mouseenter',()=>target.mark(true));
      circle.addEventListener('mouseleave',()=>target.mark(false));
      target.dots.push(circle);
      pins.append(circle);
    }
    if (current) {
      const [x,y]=layer.points[current.key];
      const point=vector('g',{transform:'translate('+x+' '+y+')',class:'atlas-pin'});
      point.append(vector('circle',{cx:0,cy:0,r:15}),
        vector('path',{d:'M0 0C-4-7-21-23-21-36a21 21 0 1 1 42 0C21-23 4-7 0 0Z'}),
        vector('path',{d:'M0-42q-5-4-12-3v16q7-1 12 3 5-4 12-3v-16q-7-1-12 3Zm0 1v13'}));
      pins.append(point);
    }
    canvas.replaceChildren(image,ink,...buttons);
    byId('tip').textContent=current ? current.name :
      local.length===0 ? '条件に合う館がありません。' :
      national ? '都府県を選ぶと、その地域の地図が開きます。' :
      regional ? '市区町を選ぶと、その地域の図書館が見られます。' : '地名を選ぶと、そのまちの図書館が見られます。';
    byId('tip').classList.toggle('has-selection',!!current);
  }

  function render() {
    const available=matching();
    const list=available.filter(l=>within(l,state));
    const selected=list.findIndex(l=>l.key===state.key);
    const current=list[selected];
    const reading=!!current;
    const pages=Math.max(1,Math.ceil(list.length/pageSize));
    if (!reading) state.key='';
    state.page=reading ? Math.floor(selected/pageSize) : Math.min(state.page,pages-1);
    const start=state.page*pageSize;
    const visible=new Set(reading ? [current] : list.slice(start,start+pageSize));
    for (const l of libraries) {
      l.row.hidden=!visible.has(l);
      l.row.classList.toggle('atlas-active',l===current);
    }
    if (query.value!==state.query) query.value=state.query;
    for (const option of pref.options) {
      if (!option.value) continue;
      const count=available.filter(l=>l.pref===option.value).length;
      const label=layers[option.value].title+'（'+count+'館）';
      if (option.textContent!==label) option.textContent=label;
    }
    pref.value=state.pref;
    year.value=state.year;
    const title=named(state)+'の図書館';
    heading.textContent=reading ? '図書館の紹介' : title;
    if (!reading) heading.append(el('span',list.length+'館'));
    root.classList.toggle('atlas-reading',reading);
    byId('actions').hidden=!reading;
    byId('search').hidden=reading;
    byId('empty').hidden=!!list.length;
    clear.hidden=reading || !(state.pref || state.query || state.year);
    back.hidden=!reading;
    byId('copy-result').textContent='';
    byId('url').hidden=true;
    byId('url').textContent='';
    pager.hidden=reading ? list.length<2 : pages<=1;
    pager.setAttribute('aria-label',reading?'同じ条件のほかの図書館':'一覧のページを移動');
    const position=reading ? selected : state.page;
    const count=reading ? list.length : pages;
    previous.disabled=position===0;
    next.disabled=position===count-1;
    previous.querySelector('span').textContent=reading?'前の館':'前へ';
    next.querySelector('span').textContent=reading?'次の館':'次へ';
    byId('position').textContent=(position+1)+' / '+count+(reading?'館':' ページ');
    byId('feedback').textContent=reading ? current.name+'、'+current.year+'年開設' :
      title+'、'+list.length+'館。'+(pages>1?(state.page+1)+'ページ目。':'');
    drawMap(available,current);
  }

  function filter() {
    const different=pref.value!==state.pref;
    if (!different && query.value===state.query && year.value===state.year) return;
    go({pref:pref.value,city:different?'':state.city,town:different?'':state.town,
        query:query.value,year:year.value},{focus:'none'});
  }
  function turn(step) {
    if (state.key) {
      const list=results();
      const l=list[list.findIndex(l=>l.key===state.key)+step];
      if (l) go({key:l.key},{focus:'map'});
    } else go({page:state.page+step},{focus:'item'});
  }
  function openLibrary(l, local) {
    const options=local && within(l,state) ? {} : empty();
    go({...options,key:l.key},{push:true});
  }
  function address() {
    if (history.state?.teianPanel || document.querySelector('dialog[open]')) return;
    const hash=location.hash;
    const direct=index.get(hash.startsWith('#lib-')?hash.slice(5):'');
    if (!direct && hash!==regionKey) return;
    const saved=history.state?.teianAtlas;
    state=saved && (saved.key||'')===(direct?.key||'') ? {...empty(),...saved} : {...empty(),key:direct?.key||''};
    render();
    if (direct) requestAnimationFrame(()=>{if (state.key===direct.key) reveal(byId('book'),byId('book'));});
  }

  query.addEventListener('input',event=>{ if (!event.isComposing) filter(); });
  query.addEventListener('compositionend',filter);
  query.addEventListener('keydown',event=>{
    if (event.key==='Enter' && !event.isComposing && event.keyCode!==229) {
      event.preventDefault();
      filter();
      focusResult();
    }
  });
  for (const input of [pref,year]) input.addEventListener('change',filter);
  clear.addEventListener('click',()=>go(empty()));
  back.addEventListener('click',()=>{
    const l=index.get(state.key);
    go({page:state.page},{focus:'none'});
    reveal(l.row.querySelector('.atlas-open'),byId('directory'));
  });
  previous.addEventListener('click',()=>turn(-1));
  next.addEventListener('click',()=>turn(1));
  byId('copy').addEventListener('click',async()=>{
    const key=state.key;
    if (!key) return;
    const url=byId('url');
    const link=new URL('#lib-'+key,document.querySelector('link[rel="canonical"]').href).href;
    url.textContent=link;
    url.hidden=false;
    const ok=await TeianSite.copyText(link,byId('copy-result'),url,'この館のURLをコピーしました。');
    if (state.key===key) url.hidden=ok;
  });
  root.querySelector('.atlas-skip').addEventListener('click',e=>{
    if (!plain(e)) return;
    e.preventDefault();
    if (state.key) go({page:state.page},{focus:'none'});
    reveal(query,byId('directory'));
  });
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#lib-"]');
    if (!link || !plain(e)) return;
    const l=index.get(link.hash.slice(5));
    if (!l) return;
    e.preventDefault();
    openLibrary(l,root.contains(link));
  });
  window.addEventListener('popstate',address);
  window.addEventListener('hashchange',address);
  window.addEventListener('pageshow',event=>{ if (event.persisted) address(); });
  if ((location.hash.startsWith('#lib-') && index.has(location.hash.slice(5))) || location.hash===regionKey) address();
  else render();
  root.classList.add('has-atlas');
  canvas.hidden=false;
  root.querySelector('.atlas-bar').hidden=false;
  root.querySelector('.atlas-guide').hidden=false;
})();
