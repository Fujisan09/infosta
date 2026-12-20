/* 条件は画面上のラジオボタンとチェック欄だけで扱い、保存・送信しない。 */
'use strict';

(() => {
  const get=id=>document.getElementById(id);
  const picker=get('picker');
  const area=()=>picker.querySelector('input[name="area"]:checked');
  const amount=()=>picker.querySelector('input[name="amount"]:checked');
  const difficult=get('difficult');
  const reset=get('clear-choice');
  const result=get('result');
  const results=Array.from(result.querySelectorAll('[data-result]'));
  const eligibility=Array.from(document.querySelectorAll('[data-eligibility]'));
  const jump=document.querySelector('#quick-links a[href="#guide"]');
  const status=get('picker-status');
  const prompt=get('question-hint');
  const areaLabel=input=>input.closest('label').querySelector('span').textContent;

  function recommendation(place,count,needHelp) {
    if (!place || !count) return 'empty';
    if (place==='other') return needHelp || count==='large' ? 'shipping' : 'library';
    if (needHelp) return 'pickup';
    if (count==='large') return 'bulk';
    return count==='small' ? 'bench' : 'library';
  }

  function update(announce=true) {
    const place=area();
    const count=amount();
    const selected=recommendation(place?.value,count?.value,difficult.checked);
    const complete=selected!=='empty';
    const eligible=!place?'unknown':place.value==='other'?'outside':'eligible';
    for (const state of eligibility) state.hidden=state.dataset.eligibility!==eligible;
    for (const panel of results) panel.hidden=panel.dataset.result!==selected;
    result.dataset.state=selected;
    result.querySelector('.revise-choice').hidden=!complete;
    reset.disabled=!place&&!count&&!difficult.checked;
    const advice=place?'おおよその冊数を選んでください。':count?'本がある地域を選んでください。':'地域と冊数を選んでください。';
    if (!complete) prompt.textContent=advice;
    const heading=results.find(el=>el.dataset.result===selected).querySelector('h3').textContent;
    if (announce) {
      status.textContent=complete?
        areaLabel(place)+'、'+areaLabel(count)+'。'+heading+'。この下で手順を確認できます。':advice;
    }
    if (jump) {
      const icon=jump.querySelector('svg');
      jump.href=complete?'#result':'#guide';
      icon.querySelector('use').setAttribute('href',complete?'#i-down':'#i-box');
      jump.replaceChildren(icon,document.createTextNode(complete?'結果を見る':'方法を選ぶ'));
    }
  }

  picker.addEventListener('change',()=>update());
  reset.addEventListener('click',()=>{
    for (const input of picker.querySelectorAll('input')) input.checked=false;
    update();
    status.textContent='条件を解除しました。地域と冊数を選んでください。';
    const start=get('funabashi');
    TeianSite.focus(start);
    TeianSite.fit(start.closest('fieldset'));
  });
  window.addEventListener('pageshow',()=>update(false));
  reset.hidden=false;
  update(false);
  document.body.classList.add('donate-ready');
})();
