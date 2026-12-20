/* 理事の談話室 | 画面遷移・入力。投稿・下書きはこのクロージャーを出ない。 */
(() => {
  'use strict';

  const store = createLounge(loungeExamples);
  const ui = createLoungeViews(store);
  const get = id => document.getElementById(id);
  const grid = get('room-grid');
  const desk = get('desk');
  const banner = get('room-heading');
  const view = get('lounge-view');
  const tabs = get('room-tabs');
  const tools = get('topic-tools');
  const guide = get('room-guide');
  const status = get('room-status');
  const confirmBox = get('room-confirm');
  const doc = document.documentElement;
  const trial = get('trial-bar');

  // 履歴には画面の通し番号だけを置く。閲覧位置や絞り込みはメモリ内に限る。
  const entries = new Map();
  let sequence = 0;
  let active = null;
  let showing = false;
  let edit = null;
  let pendingAction = null;
  let result = null;
  let composing = false;
  let composeEnd = -Infinity;
  let savedAction = null;
  let announceId = 0;
  let cleared = false;
  let flag = null;
  let renderNo = 0;

  const findCard = id => Array.from(view.querySelectorAll('[data-topic]')).find(el => el.dataset.topic === id);
  const findPost = id => Array.from(view.querySelectorAll('[data-entry]')).find(el => el.dataset.entry === id);
  const isThread = () => active?.route.startsWith('topic-');
  const currentTopic = () => isThread() ? store.find(active.route.slice(6)) : null;
  const insideForm = () => view.querySelector('.room-editor');
  const focus = node => node?.focus({ preventScroll: true });
  const topInset = () => Math.max(0, trial.getBoundingClientRect().height) + 14;
  const scroll = y => window.scrollTo({ left: 0, top: Math.max(0, y), behavior: 'instant' });
  const topOf = node => node.getBoundingClientRect().top + window.scrollY;

  function announce(text) {
    const n = ++announceId;
    status.textContent = '';
    requestAnimationFrame(() => { if (announceId === n) status.textContent = text; });
  }

  function resetTab() {
    store.reset();
    entries.clear();
    result = edit = flag = pendingAction = savedAction = null;
    composing = false;
    status.textContent = '';
    announceId++;
    if (confirmBox.open) confirmBox.close();
    view.replaceChildren();
    tools.replaceChildren();
    get('room-help').open = false;
  }

  function keepLocation() {
    if (!active || showing) return;
    active.y = Math.max(0, Math.round(window.scrollY));
    active.keywordsOpen = Boolean(get('keywords')?.open);
    const focused = document.activeElement.closest?.('[data-focus]');
    if (focused) active.focus = focused.dataset.focus;
  }

  function updateGeometry() {
    const vv = window.visualViewport;
    const unit = parseFloat(getComputedStyle(doc).fontSize) || 16;
    const h = vv?.height || innerHeight;
    const w = doc.clientWidth;
    // 文字の拡大やキーボードで表示領域が狭くなったら、注意書きは要点を常時表示。
    doc.classList.toggle('trial-short', w / unit < 18 || h / unit < 21);
    doc.classList.toggle('large-type', w / unit < 18);
    doc.classList.toggle('shallow', h / unit < 24);
    doc.style.setProperty('--field-height', Math.floor(Math.max(70, Math.min(116, h * .245))) + 'px');
    doc.style.setProperty('--top-gap', Math.ceil(topInset()) + 'px');
    if (vv) {
      const covered = vv.scale > 1.02 ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      doc.style.setProperty('--keyboard', Math.ceil(covered) + 'px');
    }
  }

  function position(node, { align = 'nearest', extra = 0, move = true } = {}) {
    if (!node) return;
    if (move) focus(node);
    const r = node.getBoundingClientRect();
    const vv = window.visualViewport;
    const top = topInset() + (vv?.offsetTop || 0);
    const bottom = (vv?.offsetTop || 0) + (vv?.height || window.innerHeight) - 18;
    const need = r.height + extra;
    if (align === 'nearest' && r.top >= top && r.top + need <= bottom) return;
    if (align === 'start' || need > bottom - top) scroll(window.scrollY + r.top - top);
    else scroll(window.scrollY + r.top - top - (bottom - top - need) * .5);
  }

  function showInput(input) {
    if (!input || !input.isConnected || input !== document.activeElement) return;
    const field = input.closest('.write-field');
    const form = input.form;
    if (!field || !form) return;
    const limit = (window.visualViewport?.height || innerHeight) - topInset() - 20;
    const full = form.querySelector('.post-button').getBoundingClientRect().bottom - topOf(field) + window.scrollY;
    const actions = form.querySelector('.post-button').getBoundingClientRect().bottom - input.getBoundingClientRect().top;
    if (full <= limit) position(field, { move:false, extra:Math.max(0, full - field.offsetHeight) });
    else if (actions <= limit) position(input, { move:false, extra:Math.max(0, actions - input.offsetHeight) });
    else if (field.offsetHeight <= limit) position(field, { move:false });
    else position(input, { move:false });
  }

  function routeFromHash() {
    return location.hash.slice(1) || 'topics';
  }

  function newPage(route, parent = null) {
    const key = ++sequence;
    const entry = { key, route, parent, y:0, focus:null, marker:null, word:'', keywordsOpen:false };
    entries.set(key, entry);
    return entry;
  }

  function storeHistory(entry, replace = false) {
    const hash = entry.route === 'topics' ? '' : '#' + entry.route;
    const path = location.pathname + hash;
    try {
      history[replace ? 'replaceState' : 'pushState']({ lounge: entry.key }, '', path);
    } catch {
      // 一部の埋め込みブラウザで履歴の変更が禁止されていても、画面内は操作できる。
      entry.parent = null;
    }
  }

  function normalise(entry) {
    const permitted = ['topics','new','news'].includes(entry.route);
    const known = entry.route.startsWith('topic-') && store.find(entry.route.slice(6));
    if (!permitted && !known) {
      entry.route = 'topics';
      entry.parent = null;
      entry.word = '';
      result = { type:'missing' };
      storeHistory(entry, true);
    }
    return entry;
  }

  function previousList() {
    const before = entries.get(active.parent);
    return before?.route === 'topics' ? before : null;
  }

  function change(route, config = {}) {
    keepLocation();
    if (pendingAction) pendingAction = null;
    const parent = config.replace ? active?.parent : active?.key;
    result = config.result || null;
    edit = null;
    active = normalise(newPage(route, parent));
    if (config.marker) active.marker = config.marker;
    storeHistory(active, config.replace);
    draw(config);
  }

  function backToList(check, note = null) {
    const id = currentTopic()?.id;
    const before = previousList();
    const marker = note?.type === 'remove-topic' ? null : id;
    if (!before) {
      change('topics', { replace:true, result:note, marker, fresh:true });
      return;
    }
    keepLocation();
    if (check || note || (id && !store.list(before.word).some(item => item.id === id))) {
      before.word = '';
      before.keywordsOpen = false;
    }
    before.marker = marker;
    if (marker) before.focus = ui.topicLink(marker);
    if (note) before.y = 0;
    flag = { key:before.key, note, check };
    history.back();
  }

  function returnByHistory(event) {
    if (confirmBox.open) confirmBox.close();
    savedAction = pendingAction = edit = null;
    composing = false;
    const saved = entries.get(event.state?.lounge);
    const route = routeFromHash();
    result = null;
    if (saved && saved.route === route) {
      active = normalise(saved);
    } else {
      active = normalise(newPage(route));
      storeHistory(active, true);
    }
    const plan = flag?.key === active.key ? flag : null;
    result = plan?.note || result;
    flag = null;
    draw({ restore:true, fresh:plan?.check });
  }

  function place(config, topic) {
    if (config.first) return;
    const note = get('room-result');
    const selected = active.marker && findCard(active.marker)?.querySelector('a');
    const trigger = Array.from(desk.querySelectorAll('[data-focus]')).find(el => el.dataset.focus === active.focus);
    const title = get('view-title');
    const entry = result?.post && findPost(result.post);
    if (edit) {
      position(insideForm()?.querySelector('textarea, input'));
    } else if (entry) {
      position(entry, { align:'center' });
    } else if (note) {
      if (active.route === 'topics' && topOf(note) + note.offsetHeight < window.innerHeight - 20) {
        scroll(0);
        focus(note);
      } else {
        position(note, { align:'start' });
      }
    } else if (config.goPost && findPost(config.goPost)) {
      position(findPost(config.goPost));
    } else if (config.restore && !config.fresh) {
      scroll(active.y);
      if (selected || trigger) position(selected || trigger);
      else focus(title);
    } else if (selected) {
      focus(selected);
      const fits = topOf(selected) + selected.offsetHeight <= window.innerHeight - 15;
      if (fits) scroll(0);
      else if (topOf(selected) + selected.offsetHeight - topOf(tabs) < window.innerHeight - topInset() - 16) {
        scroll(topOf(tabs) - topInset());
      } else position(selected, { align:'center' });
    } else if (config.jumpTools) {
      position(get('keywords')?.querySelector('summary'));
    } else if (config.filter) {
      const current = view.querySelector('.filter-message');
      if (current) {
        focus(current.querySelector('button'));
        position(current, { move:false, align:'start' });
      } else position(view.querySelector('.topic-link'), { align:'start' });
    } else if (config.tab) {
      focus(tabs.querySelector('[aria-current]'));
      if (tabs.getBoundingClientRect().top < topInset()) scroll(topOf(tabs) - topInset());
    } else if (topic) {
      const latest = topic.comments.slice().reverse().find(item => item.own);
      if (latest && !config.readTop) {
        position(findPost(latest.id), { align:'center' });
      } else {
        scroll(0);
        focus(title);
      }
    } else {
      scroll(0);
      focus(title);
    }
    if (note) announce(note.textContent);
  }

  function draw(config = {}) {
    const ticket = ++renderNo;
    const route = active.route;
    const listing = route === 'topics';
    const onNews = route === 'news';
    const landing = listing || onNews;
    const topic = currentTopic();
    showing = true;
    composing = false;
    const title = topic ? '話題を読む' : route === 'new' ? '新しい話題' : onNews ? 'お知らせ' : 'みんなの話題';
    // 入力文や仮タイトルをブラウザの履歴やタブ名に残さない。
    document.title = title + '｜理事の談話室・体験版｜NPO法人 情報ステーション（確認版）';
    banner.classList.toggle('room-title-compact', !landing);
    banner.querySelector('h1').classList.toggle('sr-only', !landing);
    grid.classList.toggle('is-single', !landing);
    tabs.hidden = !landing;
    Array.from(tabs.querySelectorAll('a')).forEach(a => {
      if (a.dataset.route === route) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    guide.classList.toggle('no-tools', !listing);
    tools.replaceChildren();
    tools.hidden = !listing;
    let content;
    if (listing) {
      if (active.word && !store.list(active.word).length) active.word = '';
      tools.append(ui.tools(active.word, active.keywordsOpen));
      content = ui.topics(active.word, active.marker, result);
    } else if (onNews) {
      content = ui.news();
    } else if (route === 'new' || edit?.rename) {
      content = ui.newTopic(topic);
    } else if (topic) {
      content = ui.thread(topic, { editing:edit?.post, result });
    }
    view.replaceChildren(content);
    grid.hidden = false;
    get('room-static').hidden = true;
    updateGeometry();
    if (config.first) showing = false;
    requestAnimationFrame(() => {
      if (ticket !== renderNo) return;
      place(config, topic);
      showing = false;
      keepLocation();
    });
  }

  function read(form) {
    return Object.fromEntries(Array.from(form.querySelectorAll('[data-field]'), input => [input.dataset.field,input.value]));
  }

  function remember(form) {
    store.remember(form.dataset.key, read(form));
  }

  function feedback(form, text, error = false) {
    const target = form.querySelector('.editor-note');
    target.classList.toggle('is-error', error);
    target.textContent = text;
    target.hidden = !text;
    return target;
  }

  function updateField(input) {
    const key = input.dataset.field;
    const form = input.form;
    const counter = get(input.id + '-count');
    const max = store.limits[key];
    counter.textContent = input.value.length + ' / ' + max.toLocaleString('ja-JP') + '字';
    counter.classList.toggle('near-limit', input.value.length >= max * .9);
    input.removeAttribute('aria-invalid');
    get(input.id + '-error').hidden = true;
    if (key === 'title') ui.syncTitleExample(form);
    if (!form.querySelector('.editor-note').hidden) feedback(form, '');
    remember(form);
  }

  function invalid(form, trouble) {
    const input = form.querySelector('[data-field="' + trouble.field + '"]');
    const name = { title:'話題の名前', note:'補足', body:'ひと言' }[trouble.field];
    let text = name + 'を入力してください。空白だけでは書き込めません。';
    if (trouble.error === 'limit') text = name + 'は' + input.maxLength.toLocaleString('ja-JP') + '字以内でお書きください。';
    if (trouble.error === 'duplicate') text = '同じ名前の話題があります。別の名前を入れてください。';
    input.setAttribute('aria-invalid','true');
    const note = get(input.id + '-error');
    note.textContent = text;
    if (trouble.existing) note.append(' ', ui.link(ui.topicLink(trouble.existing),'text-link','同じ名前の話題を見る'));
    note.hidden = false;
    announce(text);
    position(input);
    showInput(input);
  }

  function insertExample(form) {
    const input = form.querySelector('textarea');
    const text = currentTopic()?.suggestion;
    if (!text) return;
    if (input.value.split('\n').includes(text)) {
      feedback(form,'すでに例文が入っています。書き込む前に自由に直せます。');
    } else if ((input.value ? input.value.length + 1 : 0) + text.length > input.maxLength) {
      feedback(form,'例文を加えると2,000字を超えます。今の文はそのままです。', true);
    } else {
      input.value += (input.value ? '\n' : '') + text;
      updateField(input);
      feedback(form,'例文を入れました。自由に直せます。');
    }
    focus(input);
    input.setSelectionRange(input.value.length,input.value.length);
    showInput(input);
  }

  function toggleTitleExample(form) {
    if (form.dataset.edit !== 'create') return;
    const title = get('room-title');
    if (title.value && title.value !== store.topicExample) return;
    title.value = title.value ? '' : store.topicExample;
    updateField(title);
    feedback(form, title.value ? '例を入れました。自由に書き換えられます。' : '例を消しました。');
  }

  function busy(form, value) {
    form.setAttribute('aria-busy', String(value));
    form.querySelectorAll('input, textarea').forEach(el => { el.readOnly = value; });
    form.querySelectorAll('button').forEach(el => { el.disabled = value; });
    if (!value) ui.syncTitleExample(form);
  }

  function retry(form) {
    const text = '反映できませんでした。入力した文は残っています。もう一度お試しください。';
    feedback(form,text,true);
    const button = form.querySelector('.post-button');
    button.textContent = 'もう一度試す';
    position(button);
    announce(text);
  }

  function finish(data) {
    edit = null;
    result = data;
    const parent = previousList();
    if (parent) {
      parent.marker = data.id;
      parent.focus = ui.topicLink(data.id);
      if (parent.word && !store.list(parent.word).some(t => t.id === data.id)) parent.word = '';
    }
    if (data.type === 'create') {
      change(ui.topicLink(data.id), { replace:true, result:data });
    } else draw({ fresh:true });
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.target;
    if (!form.matches('.room-editor') || composing || pendingAction || performance.now() - composeEnd < 100) return;
    const type = form.dataset.edit;
    const key = form.dataset.key;
    const data = read(form);
    const action = { type, key, data, id:currentTopic()?.id, post:form.dataset.post };
    const problem = store.validate(data, Object.keys(data));
    if (problem) return invalid(form, problem);
    const version = store.version();
    const token = {};
    pendingAction = token;
    busy(form,true);
    remember(form);
    let outcome;
    try {
      // 操作の重なりを防ぐ。ネットワーク送信や端末への記録は行わない。
      await new Promise(requestAnimationFrame);
      if (pendingAction !== token || !form.isConnected) return;
      outcome = store.commit(action,version);
    } catch {
      outcome = { error:'failed' };
    } finally {
      if (pendingAction === token) pendingAction = null;
      busy(form,false);
    }
    if (!form.isConnected) return;
    if (outcome.error) {
      if (outcome.field) invalid(form,outcome);
      else retry(form);
      return;
    }
    // 元のフォームを履歴復帰や自動補完に持ち越さない。
    form.querySelectorAll('input, textarea').forEach(el => { el.value = ''; });
    finish(outcome);
  }

  function ask(action) {
    const copy = {
      reset:['体験をリセットしますか？','この画面で作った話題、ひと言、下書きが消え、最初の3件に戻ります。リセットは取り消せません。','リセットする'],
      remove:['ひと言を削除しますか？','あなたがこの話題に書いたひと言を消します。','削除する'],
      'remove-topic':['話題を削除しますか？','あなたが始めたこの話題と、ここに書いたひと言や下書きも消えます。','話題を削除する'],
      discard:['作成をやめますか？','入力中の話題名と補足は消えます。話題は増えません。','作成をやめる']
    }[action.type];
    savedAction = action;
    get('confirm-heading').textContent = copy[0];
    get('confirm-text').textContent = copy[1];
    confirmBox.querySelector('[data-decision="accept"]').textContent = copy[2];
    confirmBox.querySelector('[data-decision="cancel"]').textContent = action.type === 'discard' ? '入力を続ける' : 'やめる';
    confirmBox.showModal();
  }

  function decide(accept) {
    const action = savedAction;
    savedAction = null;
    confirmBox.close();
    if (!accept || !action) return;
    if (action.type === 'reset') {
      resetTab();
      change('topics', { replace:true, result:{ type:'reset' } });
      return;
    }
    if (action.type === 'discard') {
      store.forget('new');
      backToList(false,action);
      return;
    }
    let outcome;
    try {
      outcome = store.commit(action,store.version());
    } catch {
      outcome = { error:'failed' };
    }
    if (outcome.error) {
      result = {type:'fail'};
      draw();
    } else if (outcome.type === 'remove-topic') {
      backToList(true,outcome);
    } else {
      result = outcome;
      draw();
    }
  }

  function cancelEditor(form) {
    if (form.dataset.edit === 'create') {
      if (Object.values(read(form)).some(s => s.length)) ask({type:'discard'});
      else backToList(false, {type:'discard'});
      return;
    }
    const goPost = edit?.post;
    store.forget(form.dataset.key);
    edit = result = null;
    draw({goPost, readTop:!goPost});
    announce('編集をやめました。');
  }

  function act(button) {
    const type = button.dataset.loungeAction;
    const id = currentTopic()?.id;
    const post = button.closest('[data-entry]')?.dataset.entry;
    const form = button.closest('form');
    switch (type) {
      case 'reset':
      case 'remove-topic':
      case 'remove':
        ask({type,id,post});
        break;
      case 'edit':
      case 'rename':
        edit = { rename:type === 'rename',post };
        result = null;
        draw();
        break;
      case 'undo': {
        const undo = store.undo();
        if (!undo) return;
        result = undo;
        if (active.route === 'topics') active.marker = undo.id;
        draw();
        break;
      }
      case 'top':
        scroll(0);
        focus(get('view-title'));
        break;
      case 'write': {
        const body = get('room-body');
        focus(body);
        showInput(body);
        break;
      }
      case 'use-title':
        toggleTitleExample(form);
        break;
      case 'insert':
        insertExample(form);
        break;
      case 'cancel-editor':
        cancelEditor(form);
        break;
      case 'list':
      case 'check-list':
        backToList(type === 'check-list' || Boolean(result && ['reply','create','edit','rename'].includes(result.type)));
        break;
      case 'filter':
      case 'unfilter':
        active.word = type === 'unfilter' || active.word === button.dataset.word ? '' : button.dataset.word;
        active.keywordsOpen = true;
        active.marker = result = null;
        draw({filter:true});
        announce(active.word ? '「' + active.word + '」を含む話題を' + store.list(active.word).length + '件表示しました。' : '絞り込みを解除しました。');
        break;
    }
  }

  function handleClick(event) {
    if (event.target.closest('.skip-link')) {
      event.preventDefault();
      position(get('main'), { align:'start' });
      return;
    }
    const decision = event.target.closest('[data-decision]');
    if (decision) {
      decide(decision.dataset.decision === 'accept');
      return;
    }
    const anchor = event.target.closest('[data-route]');
    const button = event.target.closest('button[data-lounge-action]');
    if (!button && !anchor) return;
    if (anchor && (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button !== 0)) return;
    event.preventDefault();
    if (pendingAction || composing) return;
    if (button) {
      act(button);
      return;
    }
    const route = anchor.dataset.route;
    if (route === active.route) {
      if (route === 'topics' && active.word) {
        active.word = '';
        draw({tab:true});
      }
      return;
    }
    const tab = Boolean(anchor.closest('#room-tabs'));
    if (anchor.dataset.focus) active.focus = anchor.dataset.focus;
    if (route.startsWith('topic-')) active.marker = route.slice(6);
    change(route, {tab});
  }

  function onViewportChange() {
    updateGeometry();
    if (window.visualViewport?.scale > 1.02) return;
    const field = document.activeElement;
    if (field?.matches('[data-field]')) requestAnimationFrame(() => showInput(field));
  }

  function start(first = false) {
    // 読み込みの間にすでに開いた架空の話題は、体験画面でも読み続けられるようにする。
    const reading = first && (document.activeElement?.closest('#room-static details[open]') ||
      get('room-static').querySelector('details[open]:not(:first-of-type)'));
    active = normalise(newPage(reading?.dataset.reading || routeFromHash()));
    storeHistory(active, true);
    draw({ first:first && !result && !reading });
    document.querySelectorAll('[data-lounge-action="reset"]').forEach(button => { button.hidden=false; });
    doc.classList.replace('no-js','js');
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.addEventListener('click', handleClick);
  confirmBox.addEventListener('cancel', () => { savedAction = null; });
  view.addEventListener('submit',submit);
  view.addEventListener('compositionstart', () => { composing = true; });
  view.addEventListener('compositionend', () => { composing = false; composeEnd = performance.now(); });
  view.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input') && !e.isComposing && !composing && e.keyCode !== 229) e.preventDefault();
  });
  view.addEventListener('focusin', e => {
    if (e.target.matches('[data-field]')) requestAnimationFrame(() => showInput(e.target));
  });
  view.addEventListener('input', e => {
    if (e.target.matches('[data-field]')) updateField(e.target);
  });
  view.addEventListener('paste', e => {
    if (!e.target.matches('[data-field]') || !e.clipboardData) return;
    const field = e.target;
    const pasted = e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');
    const after = field.value.length - (field.selectionEnd - field.selectionStart) + pasted.length;
    if (after > field.maxLength) {
      e.preventDefault();
      const text = '文字数の上限を超えるため貼り付けませんでした。あと' +
        (field.maxLength - field.value.length + field.selectionEnd - field.selectionStart).toLocaleString('ja-JP') + '字まで入力できます。';
      feedback(field.form, text, true);
      announce(text);
    }
  });
  window.addEventListener('popstate',returnByHistory);
  window.addEventListener('scroll',keepLocation,{ passive:true });
  window.addEventListener('resize',onViewportChange);
  window.visualViewport?.addEventListener('resize',onViewportChange);
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => requestAnimationFrame(updateGeometry)).observe(trial);
  }
  window.addEventListener('pagehide', () => {
    view.querySelectorAll('textarea, input').forEach(field => { field.value = ''; });
    resetTab();
    active = null;
    cleared = true;
  });
  window.addEventListener('pageshow', () => {
    if (!cleared) return;
    cleared = false;
    start();
  });
  const refreshTimes = () => {
    if (!document.hidden) view.querySelectorAll('time[data-stamp]').forEach(n => {
      n.textContent = ui.timeText(Number(n.dataset.stamp));
    });
  };
  document.addEventListener('visibilitychange',refreshTimes);
  window.setInterval(refreshTimes,60000);
  start(true);
})();
