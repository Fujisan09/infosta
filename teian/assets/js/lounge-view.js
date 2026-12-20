/* 理事の談話室 | 表示部品。書いた内容は必ず文字列として置く。 */
'use strict';

const createLoungeViews = store => {
  const svgNS = 'http://www.w3.org/2000/svg';
  const attr = (node, values) => {
    Object.entries(values).forEach(([key, value]) => {
      if (value !== false && value != null) node.setAttribute(key, value === true ? '' : String(value));
    });
    return node;
  };

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    attr(el, typeof props === 'string' ? { class: props } : props);
    children.flat(Infinity).forEach(child => {
      if (child !== null && child !== false && child !== undefined) el.append(child);
    });
    return el;
  }

  function icon(name) {
    const el = attr(document.createElementNS(svgNS, 'svg'), {
      'aria-hidden': 'true', class: 'icon', focusable: 'false', viewBox: '0 0 24 24'
    });
    el.append(attr(document.createElementNS(svgNS, 'use'), { href: '#i-' + name }));
    return el;
  }

  const txt = (className, ...children) => h('span', className, children);
  const p = (className, ...children) => h('p', className, children);
  const sr = (...children) => txt('sr-only', children);
  const focusTitle = (text, id = 'view-title') => h('h2', { id, tabindex: '-1' }, text);
  const link = (route, className, ...children) => h('a', {
    href: '#' + route, class: className, 'data-route': route, tabindex: '0'
  }, children);
  const action = (name, className, ...children) => h('button', {
    type: 'button', 'data-lounge-action': name, class: className
  }, children);
  const topicLink = id => 'topic-' + id;
  const names = { 'こまどり': 'robin', 'しおり': 'tab', 'どんぐり': 'oak', 'あなた': 'self' };
  const handle = who => who === 'あなた' ? who : who + 'さん';
  const displayDate = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  function timeText(value) {
    const minutes = Math.max(0, Math.floor((Date.now() - value) / 60000));
    if (minutes < 1) return 'たった今';
    if (minutes < 60) return minutes + '分前';
    if (minutes < 1440) return Math.floor(minutes / 60) + '時間前';
    return displayDate.format(value);
  }

  function at(value) {
    return h('time', {
      datetime: new Date(value).toISOString(), 'data-stamp': value, title: displayDate.format(value)
    }, timeText(value));
  }

  function avatar(who) {
    return h('span', { class: 'avatar avatar-' + names[who], 'aria-hidden': 'true' },
      who === 'あなた' ? icon('person') : who.substring(0, 1));
  }

  function topicMark(topic) {
    const symbols = { parcel:'box', rain:'umbrella', moon:'lamp', leaf:'leaf' };
    return txt('topic-kind mark-' + topic.art,
      icon(symbols[topic.art]), topic.kind);
  }

  function count(n) {
    return txt('reply-count', icon('chat'), sr('コメント'), n + '件');
  }

  function titleWords(topic) {
    const at = topic.wrapAt && topic.title.indexOf(topic.wrapAt);
    if (!at || at < 0) return topic.title;
    return [txt('phrase', topic.title.slice(0, at)), txt('phrase', topic.title.slice(at))];
  }

  function topicCard(topic, marked) {
    const latest = topic.comments[topic.comments.length - 1];
    const hasDraft = store.getDraft('reply:' + topic.id);
    const excerpt = latest?.body || topic.note;
    const author = latest?.by || topic.by;
    const dest = topicLink(topic.id);
    const date = h('span', 'card-time', sr('更新 '), at(topic.updated));
    const card = link(dest, 'topic-link',
      h('div', 'card-meta', topicMark(topic),
        hasDraft && txt('has-draft', '下書きあり'), date),
      h('h3', 'topic-title', titleWords(topic)),
      excerpt ? p('topic-excerpt',
        sr(latest ? '最新のひと言　' : '補足　'),
        txt('quote-author' + (author === 'あなた' ? ' self-label' : ''), handle(author)),
        '　', excerpt) : p('topic-excerpt', '最初のひと言を書けます。'),
      h('div', 'topic-row-foot', count(topic.comments.length),
        txt('join-topic', hasDraft ? '下書きの続きを書く' : 'この話題にひと言', icon('next')))
    );
    card.dataset.focus = dest;
    const item = h('li', { class: 'topic-item' + (marked ? ' just-visited' : ''), 'data-topic': topic.id }, card);
    if (marked) card.prepend(sr('いま確認した話題　'));
    return item;
  }

  function messageCard(result) {
    if (!result) return null;
    const { type, detail } = result;
    const label = {
      'missing': 'この話題は今の画面にはありません。体験用の話題を一覧から選べます。',
      'remove-topic': '話題を削除しました。',
      'remove': 'ひと言を削除しました。',
      'reset': '体験をリセットし、最初の3件に戻しました。',
      'undo': '削除を取り消しました。',
      'rename': '話題の内容を更新しました。',
      'discard': '作成をやめました。新しい話題は追加されていません。',
      'create': '新しい話題を作りました。続けて最初のひと言を書けます。',
      'fail': '画面に反映できませんでした。もう一度お試しください。',
      'cancel-edit': '編集をやめました。もとの内容のままです。'
    }[type] || detail;
    const undo = (type === 'remove' || type === 'remove-topic') && store.canUndo();
    return label ? h('div', { class: 'room-result', id: 'room-result', tabindex: '-1' },
      icon(type === 'missing' || type === 'fail' ? 'info' : 'check'),
      p('result-text', label),
      undo && action('undo', 'text-link undo-link', '元に戻す')) : null;
  }

  function topics(word, marker, result) {
    const rows = store.list(word);
    const writing = store.getDraft('new');
    const newButton = link('new', 'btn start-topic', icon(writing ? 'edit' : 'add'),
      writing ? '新しい話題の続きを書く' : '新しい話題を始める');
    newButton.dataset.focus = 'start';
    const filtered = word && h('div', 'filter-message',
      p('', '「', word, '」を含む話題　', rows.length + '件'),
      action('unfilter', 'text-link', icon('close'), '絞り込みを解除'));
    const list = h('ul', { class: 'topics-list', role: 'list' }, rows.map(item => topicCard(item, marker === item.id)));
    return h('section', { class: 'all-topics', 'aria-labelledby': 'view-title' },
      h('h2', { id: 'view-title', class: 'sr-only', tabindex: '-1' }, 'みんなの話題'),
      h('div', 'start-row',
        h('div', {}, p('tabs-description', '相談やアイデア、手伝いの呼びかけに。'),
          p('sample-note', '話題も名前も架空の例です。')),
        newButton),
      messageCard(result), filtered, list);
  }

  function tools(word, open) {
    const stats = store.totals();
    const words = store.keywords().map(({ word: choice, count: matches }) => {
      const button = action('filter', 'word-chip', choice, sr('がある話題 '), txt('chip-count', matches + '件'));
      button.dataset.word = choice;
      button.setAttribute('aria-pressed', String(word === choice));
      return button;
    });
    return h('details', { class: 'room-filter', open: open || Boolean(word), id: 'keywords' },
      h('summary', {}, icon('search'), 'よく出る言葉で探す', icon('expand')),
      h('div', 'filter-content',
        p('small-copy', '言葉を選ぶと、会話も含めて絞り込めます。'),
        h('div', 'word-list', words),
        word && action('unfilter', 'text-link', icon('close'), '絞り込みを解除'),
        h('h2', 'micro-title', 'この体験での直近7日間'),
        p('week-count', '話題 ', h('strong', {}, stats.weekTopics), '件　ひと言 ', h('strong', {}, stats.weekComments), '件'),
        p('small-copy', '最初の架空の例も含みます。')));
  }

  function news() {
    return h('section', { class: 'news-list', 'aria-labelledby': 'view-title' },
      h('h2', { id: 'view-title', tabindex: '-1', class: 'sr-only' }, 'お知らせ'),
      p('tabs-description', '事務局からの連絡を読む場所です。', h('br', {}), '以下は架空のお知らせです。'),
      store.announcements().map(n => h('article', 'notice',
        p('notice-by', icon('news'), '事務局（例）', at(n.created)), h('h3', {}, n.title), p('', n.body))),
      link('topics','text-link', icon('back'), 'みんなの話題へ'));
  }

  function toList(label = '話題一覧へ') {
    return action('list', 'text-link back-topics', icon('back'), label);
  }

  function displayName() {
    return p('visibility', icon('person'), txt('alias', 'あなた（体験用）'),
      txt('audience', 'この画面だけに表示'));
  }

  function editorField({ key, label, value, required, rows, hint, placeholder }) {
    const id = 'room-' + key;
    const limit = store.limits[key];
    const mark = required ? '必須' : '任意';
    const control = h(rows ? 'textarea' : 'input', {
      'type': !rows && 'text', 'id': id, 'rows': rows, 'data-field': key,
      'required': required, maxlength: limit, placeholder,
      'aria-describedby': [hint ? id + '-hint' : '', id + '-count', id + '-error'].filter(Boolean).join(' '),
      'autocomplete': 'off', 'autocapitalize': 'off', 'spellcheck': 'false'
    });
    control.value = value || '';
    return h('div', 'write-field',
      h('div', 'field-title',
        h('label', { for: id }, label, txt('field-mark', mark)),
        h('span', { class: 'char-counter', id: id + '-count', 'data-count': key },
          String(control.value.length), ' / ', limit.toLocaleString('ja-JP'), '字')),
      hint && h('p', { class: 'small-copy', id: id + '-hint' }, hint),
      control,
      h('p', { class: 'input-error', id: id + '-error', hidden: true }));
  }

  // 題名を自分で書き始めたら、例は参照用に変えて上書きを防ぐ。
  function syncTitleExample(form) {
    if (form.dataset.edit !== 'create') return;
    const current = form.querySelector('[data-field="title"]').value;
    const chip = form.querySelector('[data-lounge-action="use-title"]');
    const same = current === store.topicExample;
    const state = same ? 'clear' : current ? 'read' : 'insert';
    chip.disabled = state === 'read' || form.getAttribute('aria-busy') === 'true';
    if (state === chip.dataset.exampleState) return;
    chip.dataset.exampleState = state;
    chip.querySelector('.example-tag').textContent = same ? '例を消す' : current ? '題名の例' : '例を入れる';
    chip.querySelector('use').setAttribute('href', same ? '#i-close' : '#i-add');
  }

  function editor({ type, topic, post }) {
    const ownTopic = type === 'rename';
    const first = type === 'create';
    const reply = type === 'reply';
    const titleEditor = first || ownTopic;
    const key = first ? 'new' : type + ':' + (post?.id || topic.id);
    const old = store.getDraft(key);
    const initial = old || (ownTopic ? topic : post || {});
    const fields = titleEditor ? [
      editorField({ key:'title', label:'話題の名前', required:true, value:initial.title,
        placeholder:'質問や相談など' }),
      first && h('div','suggestion-row title-starter',
        action('use-title','example-chip',txt('example-tag','例を入れる'),txt('example-text',store.topicExample),icon('add'))),
      editorField({ key:'note', label:'補足', rows:3, value:initial.note,
        placeholder:'背景や、もう少し聞いてみたいことなど' })
    ] : [
      editorField({ key:'body', label:reply ? 'あなたのひと言' : 'ひと言を編集', rows:3,
        required:true, value:initial.body,
        placeholder:reply ? '短くても大丈夫です。' : '' })
    ];
    const captions = {
      reply:'この話題に書き込んでみる', create:'話題を作ってみる',
      edit:'変更を反映する', rename:'変更を反映する'
    };
    const cancel = first ? '作成をやめる' : '編集をやめる';
    const examples = reply && h('div', 'suggestion-row',
      action('insert', 'example-chip', txt('example-tag','例文'), txt('example-text', topic.suggestion), icon('add'),
        sr('を入力する。書き込みはまだ行いません。')));
    const feedback = h('div', { class:'editor-note', 'role':'status', 'aria-atomic':'true', hidden: true });
    if (old) {
      feedback.textContent = '書きかけの内容を表示しています。';
      feedback.hidden = false;
    }
    const form = h('form', { class: 'room-editor editor-' + type, 'data-edit': type, 'data-key': key,
      'aria-labelledby': titleEditor ? 'view-title' : 'write-title', novalidate: true, autocomplete: 'off' },
      !titleEditor && h('h3',{ id:'write-title',tabindex:'-1' },
        reply ? (topic.comments.length ? 'この話題にひと言' : '最初のひと言') : '書いた内容を直す'),
      !titleEditor && p('writing-in', '「', topic.title, '」'),
      displayName(), fields, examples, feedback,
      h('div', 'editor-actions',
        h('button', { type: 'submit', class:'btn post-button' }, icon(first ? 'add' : 'check'), captions[type]),
        !reply && action('cancel-editor','text-link cancel-editor', cancel)));
    if (post) form.dataset.post = post.id;
    if (first) syncTitleExample(form);
    return form;
  }

  function newTopic(topic) {
    return h('section', { class:'single-room make-topic', 'aria-labelledby':'view-title' },
      toList(), focusTitle(topic ? '話題の内容を直す' : '新しい話題を始める'),
      !topic && p('new-intro', '一覧に新しい話題ができ、続けて最初のひと言を書けます。'),
      editor({ type:topic ? 'rename' : 'create', topic }),
      p('privacy-hint', icon('info'), '実名や連絡先は入れずにお試しください。'));
  }

  function postCard(topic, post, state) {
    const mine = post.own;
    const edit = state.editing === post.id;
    const result = state.result;
    const changed = result && result.id === topic.id && result.post === post.id;
    const success = changed && ['edit','reply','undo'].includes(result.type);
    const editingDraft = mine && store.getDraft('edit:' + post.id);
    const ownControls = mine && !state.editing && h('div', 'mine-controls',
      action('edit', 'mini-action', icon('edit'), editingDraft ? '編集を続ける' : '編集'),
      action('remove', 'mini-action', icon('trash'), '削除'));
    const updated = result?.type === 'edit' ? 'ひと言を修正しました。' :
      result?.type === 'undo' ? '削除を取り消しました。' : '「' + topic.title + '」の一番下に表示しました。';
    const successNode = success && h('div', { class:'posted-message', tabindex:'-1', id:'room-result' },
      p('post-summary', icon('check'), txt('', updated + ' ほかの人には届いていません。')),
      action('check-list', 'text-link', '話題一覧で確かめる', icon('arrow')));
    return h('li', {
      class:'post' + (mine?' post-mine':'') + (success?' post-just-added':''),
      'data-entry':post.id, tabindex:'-1'
    },
    h('div', 'post-by', avatar(post.by), h('strong', 'author', handle(post.by)),
      post.edited && txt('was-edited','編集済み'), at(post.edited || post.created)),
    edit ? editor({type:'edit', topic, post}) : [
      p('post-body',post.body), ownControls, successNode
    ]);
  }

  function thread(topic, state) {
    const posts = topic.comments;
    const editing = Boolean(state.editing);
    const postResult = state.result?.post && ['reply','edit','undo'].includes(state.result.type);
    return h('article', { class:'single-room conversation', 'aria-labelledby':'view-title', 'data-thread':topic.id },
      h('div', 'thread-tools', toList(), !editing && action('write','text-link',icon('edit'),'ひと言を書く')),
      h('div','topic-lead',
        h('div', 'card-meta', topicMark(topic), count(posts.length)),
        focusTitle(titleWords(topic)),
        topic.note && p('thread-note', topic.note),
        h('div', 'thread-author', avatar(topic.by), txt('who-posted', handle(topic.by)),
          txt('started-at', 'が開始'), at(topic.created)),
        topic.own && !editing && h('div','mine-controls',
          action('rename','mini-action',icon('edit'),store.getDraft('rename:' + topic.id) ? '話題の編集を続ける' : '話題を編集'),
          action('remove-topic','mini-action',icon('trash'),'話題を削除'))),
      posts.length > 0 && h('ol', { class:'post-list', role:'list', 'aria-label':'みんなのやり取り。古い順' },
        posts.map(item => postCard(topic, item, state))),
      !postResult && messageCard(state.result),
      !editing && editor({type:'reply', topic}),
      h('div','thread-end', toList('話題一覧に戻る'), action('top','text-link',icon('up'),'最初から読む')));
  }

  return Object.freeze({
    topics, tools, news, newTopic, thread, timeText, topicLink, link, syncTitleExample
  });
};
