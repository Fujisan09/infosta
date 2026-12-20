/* このタブのメモリだけで動く談話室。画面、通信、端末への保存に依存しない。 */
'use strict';

const createLounge = (examples, now = () => Date.now()) => {
  const limits = Object.freeze({ title: 60, note: 200, body: 2000 });
  const me = 'あなた';
  let topics, notices, undoEntry;
  let serial = 0;
  let revision = 0;
  const drafts = new Map();

  function reset() {
    const origin = now();
    const at = minutes => origin - minutes * 60000;
    topics = examples.topics.map(({ minutes, comments, ...item }) => ({
      ...item, own: false, created: at(minutes), updated: at(comments.at(-1)?.[1] ?? minutes), order: 0,
      comments: comments.map(([by, elapsed, body], i) => ({
        id: item.id + '-' + (i + 1), own: false, by, body, created: at(elapsed)
      }))
    }));
    notices = examples.notices.map(({ minutes, ...item }) => ({ ...item, created: at(minutes) }));
    drafts.clear();
    revision++;
    undoEntry = null;
    // 作成番号を使い回さない。リセット前の履歴は、新しい話題に結びつけない。
  }

  function find(id) {
    return topics.find(item => item.id === id);
  }

  function byUpdate(a, b) {
    return b.updated - a.updated || b.order - a.order;
  }

  function list(word = '') {
    return topics.filter(topic => searchable(topic).includes(word)).sort(byUpdate);
  }

  function searchable(topic) {
    return [topic.title, topic.note, ...topic.comments.map(item => item.body)].join('\n');
  }

  // 自分で書いた語句は候補にしない。表示用に決めた言葉だけを数える。
  function keywords() {
    const texts = topics.map(searchable);
    return examples.words.map(word => ({
      word, count: texts.filter(text => text.includes(word)).length,
      hits: texts.reduce((sum, text) => sum + text.split(word).length - 1, 0)
    })).filter(item => item.hits > 0).sort((a,b) => b.hits - a.hits).slice(0, 8);
  }

  function totals() {
    const cutoff = now() - 7 * 24 * 60 * 60000;
    return {
      topics: topics.length, comments: topics.reduce((n,t) => n+t.comments.length,0),
      weekTopics: topics.filter(t => t.created >= cutoff).length,
      weekComments: topics.reduce((n,t) => n+t.comments.filter(p => p.created >= cutoff).length,0)
    };
  }

  function remember(key, data) {
    // 編集中にいったん全文を消した場合も、意図的にやめるまで編集前の文と区別する。
    if (/^(edit|rename):/.test(key) || Object.values(data).some(value => typeof value === 'string' && value !== '')) {
      drafts.set(key, { ...data });
    } else {
      drafts.delete(key);
    }
  }

  function clean(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    return /[^\s\p{Cf}]/u.test(trimmed) ? trimmed : '';
  }

  // maxlength は既存フォームと同じUTF-16の単位。補足は空欄でもよい。
  function validate(data, fields) {
    for (const field of fields) {
      const text = clean(data[field]);
      if (field !== 'note' && !text) return { error: 'empty', field };
      if ((data[field] || '').length > limits[field]) return { error: 'limit', field };
    }
    return null;
  }

  function apply(action) {
    const { type, id, post, data = {}, key } = action;
    const topic = find(id);
    const stamp = now();
    let next, result, undo = null;
    if (type !== 'create' && !topic) return { error: 'missing' };
    if (type === 'create' || type === 'rename') {
      if (type === 'rename' && !topic.own) return { error: 'permission' };
      const error = validate(data, ['title', 'note']);
      if (error) return error;
      const title = clean(data.title);
      const note = clean(data.note);
      const existing = topics.find(item => item.id !== id && item.title === title);
      if (existing) return { error: 'duplicate', field: 'title', existing: existing.id };
      if (type === 'create') {
        const item = {
          id: 'new-' + (++serial), kind: 'あなたの話題', art: 'leaf', own: true,
          title, note, by: me, created: stamp, updated: stamp, order: revision + 1,
          suggestion: 'まずは皆さんの考えを聞かせてください。', comments: []
        };
        next = [...topics, item];
        result = { type, id: item.id };
      } else {
        const item = { ...topic, title, note, edited: stamp, updated: stamp, order: revision + 1 };
        next = topics.map(t => t === topic ? item : t);
        result = { type, id };
      }
    } else if (type === 'remove-topic') {
      if (!topic.own) return { error: 'permission' };
      next = topics.filter(t => t !== topic);
      result = { type, id };
      undo = { type, id, topic, keys:['reply:' + id, 'rename:' + id, ...topic.comments.map(p => 'edit:' + p.id)] };
    } else if (type === 'reply' || type === 'edit' || type === 'remove') {
      let comments;
      const original = topic.comments.find(p => p.id === post);
      if (type !== 'reply' && !original?.own) return { error: 'permission' };
      if (type !== 'remove') {
        const error = validate(data, ['body']);
        if (error) return error;
      }
      if (type === 'reply') {
        const item = { id: 'mine-' + (++serial), by: me, own: true, created: stamp, body: clean(data.body) };
        comments = [...topic.comments, item];
        result = { type, id, post: item.id };
      } else if (type === 'edit') {
        comments = topic.comments.map(p => p === original ? { ...p, body: clean(data.body), edited: stamp } : p);
        result = { type, id, post };
      } else {
        comments = topic.comments.filter(p => p !== original);
        result = { type, id, post };
        undo = { type, id, post, topic, keys:['edit:' + post] };
      }
      let updated = stamp;
      if (type === 'remove') {
        updated = Math.max(topic.edited || topic.created, ...comments.map(p => p.edited || p.created));
      }
      const changed = { ...topic, comments, updated, order: revision + 1 };
      next = topics.map(t => t === topic ? changed : t);
    } else return { error: 'action' };

    // 全ての入力と権限を確認してから、一度だけ確定する。
    topics = next;
    undoEntry = undo;
    revision++;
    if (key) drafts.delete(key);
    if (undo) {
      undo.pending = undo.keys.filter(k => drafts.has(k)).map(k => [k, drafts.get(k)]);
      undo.keys.forEach(k => drafts.delete(k));
    }
    return result;
  }

  function undo() {
    if (!undoEntry) return null;
    const { id, post, topic, pending, type } = undoEntry;
    if (type === 'remove-topic') {
      topics = [...topics, topic];
    } else topics = topics.map(t => t.id === id ? topic : t);
    pending.forEach(([key, value]) => drafts.set(key, value));
    undoEntry = null;
    revision++;
    return { type: 'undo', id, post };
  }

  reset();
  return Object.freeze({
    limits, find, list, totals, keywords, remember, reset, undo, validate,
    topicExample: examples.topicExample,
    announcements: () => notices.slice(),
    getDraft: key => drafts.get(key) ? { ...drafts.get(key) } : null,
    forget: key => drafts.delete(key),
    canUndo: () => Boolean(undoEntry),
    version: () => revision,
    // 確定待ちのあいだにリセット・再操作があった場合は古い結果を反映しない。
    commit: (action, expected) => expected === revision ? apply(action) : { error: 'stale' }
  });
};
