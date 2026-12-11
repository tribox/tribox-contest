// 使用キューブの一覧
// tribox SELECT の商品から毎日作られるファイルを読む。
// ページに /js/products.js が入っていれば、そこに埋め込まれた一覧 (window.TriboxContestPuzzleFile) を使う。
// なければ自分で取りに行き、読めないときは同梱の控え (public/data/puzzles.json) を使う。
//   TriboxContest.Puzzles.load()  -> Promise<catalog>
//   TriboxContest.Puzzles.get()   -> catalog | null   (埋め込まれた一覧があるときだけ。すぐ返る)
//   catalog.options               … 選択肢 (PuzzlePicker に渡す形)
//   catalog.find(product)         … 記録の puzzle.product (旧ストアの商品番号でも SELECT の商品IDでもよい) から選択肢を返す。
//                                    見つからない、または「その他・不明」に読み替えるものは null
//   catalog.eventType(eid)        … 種目 ('333oh' など) で使うパズルの種類 ('333' など)
//
// ファイルの形: { options: [{ id 代表の商品ID, ids まとめた商品ID, n 名前, s 表示名, v メーカー, a 商品追加日, e 種類, f 1=選択肢 2=AI 4=透明 }],
//                 old: { 旧ストアの商品番号: 代表の商品ID | 0 } }
window.TriboxContest = window.TriboxContest || {};
(function () {
  var SOURCE = 'https://wm-id-452476801115.asia-northeast1.run.app/id/contest/puzzles.json';
  var FALLBACK = '/assets/data/puzzles.json';
  var TIMEOUT = 4000;
  var STORE = 'https://select.tribox.com';
  var OLD_ID_MAX = 999999999;   // これ以下は旧ストアの商品番号 (SELECT の商品IDは14桁)

  var EVENT_TYPE = { '333': '333', '333oh': '333', '333bf': '333', '333fm': '333', '333mbf': '333', '333ft': '333',
    '222': '222', '444': '444', '444bf': '444', '555': '555', '555bf': '555', '666': '666', '777': '777',
    minx: 'minx', pyram: 'pyram', skewb: 'skewb', sq1: 'sq1', clock: 'clock', fto: 'fto' };

  // メーカー -> ロゴ (images/brand_logo/<名前>.png)
  var VENDOR_ICONS = { 'GANCUBE': 'GANCUBE', 'MoYu': 'MoYu', 'QiYi': 'QiYi', 'YJ': 'YJ', 'DaYan': 'DaYan', 'YuXin': 'YUXIN',
    'Cubing Classroom': 'CubingClassroom', 'X-Man Design': 'XMD', 'ShengShou': 'ShengShou', 'DianSheng': 'DianSheng',
    'Picube': 'Picube', "Cuber's Home": 'CubersHome', 'TheCubicle': 'TheCubicle', 'FANXIN': 'FANXIN', 'Maru Cube': 'MaruCube',
    'ESCube': 'ESCube', 'Vin Cube': 'VinCube', 'WitEden': 'WitEden', "Meffert's": "Meffert's", 'mf8': 'mf8', "Rubik's": "Rubik's",
    'Z-CUBE': 'Z-CUBE', 'Eastsheen': 'Eastsheen', 'GiiKER': 'GiiKER', 'Cube4You': 'Cube4You', 'LanLan': 'LanLan',
    "Calvin's": "Calvin's", 'Lefun': 'Lefun', 'CubeTwist': 'CubeTwist', 'ZEPUZZLES': 'ZEPUZZLES', 'V-CUBE': 'V-CUBE',
    'tribox': 'tribox', 'TORIBO': 'TORIBO', 'Ayi': 'Ayi', "Oliver's Stickers": "Oliver's-Stickers", 'Puzzle Master': 'Puzzle-Master',
    'Speed Stacks': 'SpeedStacks', 'VeryPuzzle': 'VeryPuzzle', 'FangShi': 'FangShi', 'Cyclone Boys': 'CycloneBoys', 'MFG': 'MFG', 'Other Brands': 'Other' };
  var logoOf = function (vendor) { return VENDOR_ICONS[vendor] ? '/assets/images/brand_logo/' + encodeURIComponent(VENDOR_ICONS[vendor]) + '.png' : ''; };

  function getJson(url, timeout) {
    var opt = {}, timer = null;
    if (timeout && window.AbortController) { var c = new AbortController(); opt.signal = c.signal; timer = setTimeout(function () { c.abort(); }, timeout); }
    return fetch(url, opt).then(function (r) { if (timer) clearTimeout(timer); if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  function prepare(file, source) {
    var byId = {};
    var all = file.options.map(function (o) {
      var x = { key: o.n, id: o.id, ids: o.ids, name: o.n, short: o.s, vendor: o.v, icon: VENDOR_ICONS[o.v] || '', logo: logoOf(o.v), added: o.a,
        url: o.h ? STORE + '/products/' + o.h : STORE + '/search?q=' + encodeURIComponent(o.n),
        year: Number(String(o.a || '').slice(0, 4)) || 0, ev: o.e, selectable: !!(o.f & 1), smart: !!(o.f & 2), clear: !!(o.f & 4) };
      o.ids.forEach(function (id) { byId[id] = x; });
      return x;
    });
    return {
      source: source, at: file.at,
      all: all,
      options: all.filter(function (x) { return x.selectable; }),
      find: function (product) {
        if (product === undefined || product === null || product === '') return null;
        var id = String(product);
        if (Number(id) <= OLD_ID_MAX) { id = file.old[id]; if (!id) return null; }
        return byId[id] || null;
      },
      eventType: function (eid) { return EVENT_TYPE[eid] || eid; }
    };
  }

  var promise = null, embedded = null;
  var get = function () {
    if (!embedded && window.TriboxContestPuzzleFile) embedded = prepare(window.TriboxContestPuzzleFile, 'embedded');
    return embedded;
  };
  window.TriboxContest.Puzzles = {
    get: get,
    load: function () {
      if (get()) return Promise.resolve(embedded);
      if (!promise) {
        promise = getJson(SOURCE, TIMEOUT).then(function (f) { return prepare(f, 'live'); })
          .catch(function () { return getJson(FALLBACK).then(function (f) { return prepare(f, 'bundled'); }); });
      }
      return promise;
    },
    prepare: prepare
  };

  // 記録の puzzle.product から表示に使うものを返す (一覧が読めていないとき、読み替え先がないときは「なし」)
  var find = function (product) { var c = get(); return c ? c.find(product) : null; };
  window.TriboxContest.puzzleId = function (product) { var o = find(product); return o ? o.id : -1; };       // まとめた先の代表の商品ID
  window.TriboxContest.puzzleName = function (product) { var o = find(product); return o ? o.short : ''; };  // 表示名
  window.TriboxContest.puzzleIcon = function (product) { var o = find(product); return o ? o.icon : ''; };   // ロゴ (images/brand_logo/<名前>.png)
  window.TriboxContest.puzzleUrl = function (product) { var o = find(product); return o ? o.url : ''; };     // tribox SELECT の商品ページ
})();
