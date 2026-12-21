// 使用キューブの選択 (確認画面)
// PuzzlePicker.mount(el, { options, eventType, initial, minYear, onChange })
//   options   : [{ key, id, short, vendor, logo, year, smart, clear, ev: [種類] }]  選択肢の一覧
//   eventType : パズルの種類 ('333', 'sq1' など)
//   initial   : { type: 'database', id } | { type: 'unknown' } | null   前回の選択
//   minYear   : 発売年の絞り込みの初期値 (0 = すべて)。省略すると去年 (今年 - 1)
//   onChange  : function({ type: 'database', id, option } | { type: 'unknown' } | null)
(function () {
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var logo = function (o) { return o && o.logo ? '<img class="pzp-logo" src="' + esc(o.logo) + '" alt="">' : '<span class="pzp-logo-none"></span>'; };

  // 名前の順。GAN だけは「GAN11 … GAN356」のような番号つきを先に、その後に「GAN MONSTER GO」のような GAN + 空白の名前を並べる
  var group = function (o) { return /^GAN\d/.test(o.short) ? 0 : 1; };
  var byName = function (a, b) { return group(a) - group(b) || a.short.localeCompare(b.short, 'en', { numeric: true, sensitivity: 'base' }); };

  function mount(el, cfg) {
    var all = (cfg.options || []).filter(function (o) { return o.ev.indexOf(cfg.eventType) >= 0; });
    var st = { sel: null, other: false, fromLast: false, open: false, maker: '', minYear: cfg.minYear == null ? new Date().getFullYear() - 1 : cfg.minYear, ai: false, clear: false };
    if (cfg.initial && cfg.initial.type === 'unknown') { st.other = true; st.fromLast = true; }
    else if (cfg.initial && cfg.initial.id) {
      st.sel = (cfg.options || []).filter(function (o) { return (o.ids || [o.id]).map(String).indexOf(String(cfg.initial.id)) >= 0; })[0] || null;
      st.fromLast = !!st.sel;
    }
    if (!st.sel && !st.other) st.open = true;
    var thisYear = new Date().getFullYear(), years = [];
    for (var y = thisYear; y >= 2010; y--) years.push(y);

    el.innerHTML = '<p class="pzp-label">使用キューブ</p><div class="pzp-current"></div>' +
      '<div class="pzp-panel"><div class="pzp-filters">' +
      '<label>発売年 <select class="pzp-year"><option value="0">すべて</option>' + years.map(function (y) { return '<option value="' + y + '">' + y + '年以降</option>'; }).join('') + '</select></label>' +
      '<label><input type="checkbox" class="pzp-ai"> AIパズルを表示</label>' +
      '<label><input type="checkbox" class="pzp-clear"> 透明パズルを表示</label></div>' +
      '<div class="pzp-makers"></div><div class="pzp-list"></div></div>' +
      '<p class="pzp-other"><a class="pzp-to-other">その他・不明にする</a></p>';
    var $ = function (q) { return el.querySelector(q); };
    $('.pzp-year').value = String(st.minYear);

    function emit() { if (cfg.onChange) cfg.onChange(st.other ? { type: 'unknown' } : st.sel ? { type: 'database', id: st.sel.id, option: st.sel } : null); }
    function drawCurrent() {
      var name, sub = '', btn;
      if (st.other) { name = '<div class="pzp-name">その他・不明</div>'; sub = st.fromLast ? '前回と同じです' : ''; btn = 'キューブを選ぶ'; }
      else if (st.sel) { name = '<div class="pzp-name">' + esc(st.sel.short) + '</div>'; sub = st.fromLast ? '前回と同じキューブです' : ''; btn = '変える'; }
      else { name = '<div class="pzp-name pzp-empty">まだ選んでいません</div>'; btn = '選ぶ'; }
      if (st.open) btn = '閉じる';
      $('.pzp-current').innerHTML = (st.other ? '<span class="pzp-logo-none"></span>' : logo(st.sel)) + '<div>' + name + (sub ? '<div class="pzp-sub">' + sub + '</div>' : '') + '</div>' +
        (st.sel || st.other ? '<button type="button" class="pzp-toggle">' + btn + '</button>' : '');   // 未選択のあいだは開いたままにする
    }
    function drawPanel() {
      $('.pzp-panel').style.display = st.open ? '' : 'none';
      if (!st.open) return;
      var F = all.filter(function (o) { return (!st.minYear || o.year >= st.minYear) && (st.ai || !o.smart) && (st.clear || !o.clear); });
      var seen = {}, makers = [];
      F.forEach(function (o) { if (!seen[o.vendor]) { seen[o.vendor] = 1; makers.push({ v: o.vendor, logo: o.logo }); } });
      makers.sort(function (a, b) { return a.v.localeCompare(b.v, 'en', { sensitivity: 'base' }); });
      if (st.maker && !seen[st.maker]) st.maker = '';   // 絞り込みで 0 件になったメーカーは選択も外す
      $('.pzp-makers').innerHTML = makers.map(function (m) {
        return '<span class="pzp-maker' + (st.maker === m.v ? ' pzp-on' : '') + '" data-v="' + esc(m.v) + '">' + (m.logo ? '<img src="' + esc(m.logo) + '" alt="">' : '') + esc(m.v) + '</span>';
      }).join('');
      var list = $('.pzp-list');
      if (!makers.length) { list.innerHTML = '<div class="pzp-note">ありません。発売年を広げるか、「その他・不明」にしてください</div>'; return; }
      if (!st.maker) { list.innerHTML = '<div class="pzp-note">メーカーを選んでください</div>'; return; }
      var L = F.filter(function (o) { return o.vendor === st.maker; }).sort(byName);
      list.innerHTML = L.map(function (o) {
        return '<div class="pzp-row" data-k="' + esc(o.key) + '">' + logo(o) + '<span class="pzp-name">' + esc(o.short) + '</span>' +
          (o.smart ? '<span class="pzp-tag">AI</span>' : o.clear ? '<span class="pzp-tag">透明</span>' : '') + '</div>';
      }).join('');
      list.scrollTop = 0;
    }
    function draw() { drawCurrent(); drawPanel(); }

    el.addEventListener('click', function (e) {
      var t = e.target, m = t.closest('.pzp-maker'), r = t.closest('.pzp-row');
      if (t.closest('.pzp-toggle')) { st.open = !st.open; draw(); }
      else if (m) { st.maker = st.maker === m.getAttribute('data-v') ? '' : m.getAttribute('data-v'); drawPanel(); }
      else if (r) { st.sel = all.filter(function (o) { return o.key === r.getAttribute('data-k'); })[0]; st.other = false; st.fromLast = false; st.open = false; draw(); emit(); }
      else if (t.closest('.pzp-to-other')) { st.other = true; st.sel = null; st.fromLast = false; st.open = false; draw(); emit(); }
    });
    el.addEventListener('change', function (e) {
      if (e.target.closest('.pzp-filters')) { st.minYear = +$('.pzp-year').value; st.ai = $('.pzp-ai').checked; st.clear = $('.pzp-clear').checked; drawPanel(); }
    });
    draw(); emit();
    return { state: st };
  }
  window.PuzzlePicker = { mount: mount };
})();
