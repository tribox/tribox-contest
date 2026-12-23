// 使用キューブの変更 (設定 > 使用キューブの変更)
// PuzzleChange.mount(el, { events, catalog, describe, save })
//   events   : [{ id: '333', name, icon, rows: [{ cid, label, result, puzzle }] }]   rows は新しい節から順に
//   catalog  : TriboxContest.Puzzles の一覧
//   describe : function(puzzle) -> { name, logo }   いまの使用キューブの表示
//   save     : function(event, rows, puzzle) -> Promise   保存。成功したら画面の表示も変わる
(function () {
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function mount(el, cfg) {
    var events = cfg.events, cur = events[0], checked = {}, next = null, saving = false, done = {}, message = null;

    el.innerHTML = '<div class="pzc-events"></div><div class="pzc-body"></div>' +
      '<div class="pzc-edit"><div class="pzc-picker"></div>' +
      '<div class="pzc-actions"><button type="button" class="btn pzc-save"></button></div></div>' +
      '<p class="pzc-message" role="status"></p>';
    var $ = function (q) { return el.querySelector(q); };
    var selected = function () { return cur.rows.filter(function (r) { return checked[r.cid]; }); };

    function drawEvents() {
      $('.pzc-events').innerHTML = events.map(function (e) {
        return '<button type="button" class="pzc-event' + (e === cur ? ' pzc-on' : '') + '" data-e="' + esc(e.id) + '" aria-pressed="' + (e === cur) + '">' +
          (e.icon ? '<img src="' + esc(e.icon) + '" alt="">' : '') + esc(e.name) + '</button>';
      }).join('');
    }
    function drawRows() {
      var n = selected().length;
      $('.pzc-body').innerHTML = '<div class="pzc-head"><span>変更する節を選んでください</span>' +
        '<button type="button" class="pzc-link pzc-all">' + (n === cur.rows.length ? '選択をすべて外す' : 'すべて選ぶ') + '</button></div>' +
        cur.rows.map(function (r, i) {
          var d = cfg.describe(r.puzzle);
          return '<div class="pzc-row' + (checked[r.cid] ? ' pzc-checked' : '') + '"><label>' +
            '<input type="checkbox" data-c="' + esc(r.cid) + '"' + (checked[r.cid] ? ' checked' : '') + '>' +
            '<span class="pzc-contest">' + esc(r.label) + '</span><span class="pzc-result">' + esc(r.result) + '</span>' +
            '<span class="pzc-cube">' + (d.logo ? '<img src="' + esc(d.logo) + '" alt="">' : '<i></i>') + '<span>' + esc(d.name) + '</span></span></label>' +
            (done[cur.id + r.cid] ? '<span class="pzc-done">変更済み</span>' : '') +
            (i > 0 ? '<button type="button" class="pzc-link pzc-since" data-i="' + i + '">この節以降</button>' : '<span class="pzc-since"></span>') + '</div>';
        }).join('');
    }
    function drawEdit() {
      var n = selected().length;
      $('.pzc-edit').style.display = n ? '' : 'none';
      var b = $('.pzc-save');
      b.disabled = !next || saving;
      b.textContent = saving ? '変更しています…' : n + '件の使用キューブを変更する';
      $('.pzc-message').textContent = message ? message.text : '';
      $('.pzc-message').className = 'pzc-message' + (message && message.error ? ' color-error' : ' color-success');
    }
    // 選び直しのたびに、選択欄を最初の状態に戻す
    function resetPicker() {
      next = null;
      var box = $('.pzc-picker'), fresh = document.createElement('div');
      fresh.className = 'pzc-picker';
      box.parentNode.replaceChild(fresh, box);
      window.PuzzlePicker.mount(fresh, {
        options: cfg.catalog.options, eventType: cfg.catalog.eventType(cur.id), initial: null,
        onChange: function (v) { next = v; drawEdit(); }
      });
    }
    function draw() { drawEvents(); drawRows(); drawEdit(); }

    el.addEventListener('change', function (e) {
      var c = e.target.getAttribute('data-c');
      if (!c || saving) return;
      checked[c] = e.target.checked; message = null;
      e.target.closest('.pzc-row').classList.toggle('pzc-checked', e.target.checked);
      $('.pzc-all').textContent = selected().length === cur.rows.length ? '選択をすべて外す' : 'すべて選ぶ';
      drawEdit();
    });
    el.addEventListener('click', function (e) {
      if (saving) return;
      var ev = e.target.closest('.pzc-event'), since = e.target.closest('button.pzc-since');
      if (ev) {
        cur = events.filter(function (x) { return x.id === ev.getAttribute('data-e'); })[0];
        checked = {}; message = null; resetPicker(); draw();
      } else if (since) {
        var to = +since.getAttribute('data-i');
        checked = {}; message = null;
        cur.rows.forEach(function (r, i) { if (i <= to) checked[r.cid] = true; });
        drawRows(); drawEdit();
      } else if (e.target.closest('.pzc-all')) {
        var on = selected().length !== cur.rows.length;
        checked = {}; message = null;
        if (on) cur.rows.forEach(function (r) { checked[r.cid] = true; });
        drawRows(); drawEdit();
      } else if (e.target.closest('.pzc-save') && next) { save(); }
    });

    function setBusy(on) {
      saving = on;
      Array.prototype.forEach.call(el.querySelectorAll('.pzc-body input, .pzc-body button, .pzc-event'), function (x) { x.disabled = on; });
      $('.pzc-picker').style.pointerEvents = on ? 'none' : '';
    }
    function save() {
      var rows = selected(), puzzle = next.type === 'database' ? { type: 'database', product: Number(next.id) } : { type: 'unknown' };
      message = null; setBusy(true); drawEdit();
      cfg.save(cur, rows, puzzle).then(function () {
        rows.forEach(function (r) { r.puzzle = puzzle; done[cur.id + r.cid] = true; });
        checked = {}; message = { text: rows.length + '件を変更しました。' };
        setBusy(false); resetPicker(); draw();
      }, function (error) {
        console.error(error);
        message = { error: true, text: '変更できませんでした。時間をおいて、もう一度お試しください。' };
        setBusy(false); drawEdit();
      });
    }

    resetPicker(); draw();
  }
  window.PuzzleChange = { mount: mount };
})();
