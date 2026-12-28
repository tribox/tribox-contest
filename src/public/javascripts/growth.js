// 成長グラフ（マイページにはめ込む独立したページ /user/<id>/growth のスクリプト）。Firebase は読むだけ（.once のみ）
const GROWTH_CFG = window.GROWTH_CFG || {};
firebase.initializeApp({
  apiKey: GROWTH_CFG.apiKey,
  databaseURL: "https://" + GROWTH_CFG.app + ".firebaseio.com",
  projectId: GROWTH_CFG.app
});
const db = firebase.database().ref();   // 読むだけ（.once のみ使う）
// 住所で受け取るのはここに並べたものだけ。ユーザーは住所の /user/<id>/growth から。
// （デザインを詰めるときに使った試し用のスイッチは、どれも決まった値のまま動く）
const qs = (() => { const real = new URLSearchParams(location.search), allow = ['event', 'embed', 'card', 'static', 'pre', 'tabs'];
  const get = k => k === 'user' ? (GROWTH_CFG.user || null) : allow.includes(k) ? real.get(k) : null;
  return { get, has: k => get(k) != null }; })();
const DOT_R = (+qs.get('dot')||6)/2;  // ドットの直径(px)/2
const OP_SINGLE = +(qs.get('op1') || .2);  // 個々の記録の不透明度
const OP_EXCL = +(qs.get('op3') || .05);    // Ao5で除外された最速・最遅の不透明度
const OP_FINAL = +(qs.get('op2') || .5);    // 最終記録の不透明度
const USER = qs.get('user');
const LAST_EV_KEY = `growth-event:${USER}`, TABS_KEY = `growth-tabs:${USER}`;
const lastEvent = (() => { try { return localStorage.getItem(LAST_EV_KEY); } catch (e) { return null; } })();
const EID = 'e' + (qs.get('event') || lastEvent || '333');
if (qs.get('tabs') === '0') document.body.classList.add('notabs');
// 種目を切り替える：住所の event を替えて読み込み直す。読み込み中にカードがつぶれて前後が動かないよう、いまの高さを次のページに渡す
const goEvent = k => { try { localStorage.setItem(LAST_EV_KEY, k); sessionStorage.setItem('growth-minh', String(document.querySelector('.card').offsetHeight)); } catch (e) {}
  const u = new URL(location.href); u.searchParams.set('event', k); location.replace(u); };
const drawEvTabs = list => { const box = document.getElementById('evTabs'); if (!box) return;
  box.innerHTML = list.length > 1 ? list.map(t => `<button type="button" class="${'e' + t.k === EID ? 'on' : t.none ? 'none' : ''}" data-k="${t.k}" title="${t.name}${t.none ? '（参加なし）' : ''}" aria-label="${t.name}${t.none ? '（参加なし）' : ''}"${t.none ? ' aria-disabled="true"' : ''}><span class="ev-svg" style="--ic:url(/assets/images/event-icons/${t.k}.svg)"></span></button>`).join('') : '';
  box.querySelectorAll('button').forEach(b => b.onclick = () => { if ('e' + b.dataset.k !== EID && !b.classList.contains('none')) goEvent(b.dataset.k); }); };
// 読み込みを待たずに、前のページで覚えた種目の並びと高さをすぐ出す
try { const mh = sessionStorage.getItem('growth-minh'); if (mh) { document.querySelector('.card').style.minHeight = mh + 'px'; sessionStorage.removeItem('growth-minh'); }
  const tl = JSON.parse(sessionStorage.getItem(TABS_KEY) || 'null'); if (tl) { drawEvTabs(tl); const me = tl.find(t => 'e' + t.k === EID); if (me) { document.getElementById('who').textContent = USER; document.getElementById('evname').textContent = '#' + me.name; } } } catch (e) {}
const SIM = qs.get('sim') === 'bf';   // 目隠し Bo5 のシミュレーション（下の simBf）
const GAP_DAYS = 56;
// 見た目の案（?style=A〜D）。A=いまの形 B=帯なし・区切り線 C=期間ごとに薄い縞 D=線だけの帯
const STYLE = (qs.get('style') || 'A').toUpperCase();
// 下の帯（全期間の縮小版）の背景は別に選ぶ（?ov=A〜C）。年月の帯は A のまま
const OV = (qs.get('ov') || 'N').toUpperCase();
const LENS_R = 5;

const $ = id => document.getElementById(id);
// 吹き出し：個々の記録は全角スペースで区切る。Ao5（平均で決める形式）は Best と Worst を ( ) で囲む。Mean は囲まない
let PIN = null, CROSS = null, PINMOVE = null;
function unpin() { PIN = null; const t = $('tip'); if (t) { t.classList.remove('pinned'); t.style.display = 'none'; } if (CROSS) CROSS.style('display', 'none'); CROSS = null; }
function tipHTML(d) {
  const avg = AVG_LABEL.startsWith('Ao'), ex = avg ? excluded(d.details) : new Set();
  const det = d.details.map((v, i) => ex.has(i) ? `(${fmt(v)})` : fmt(v)).join('　');
  // 1回だけの種目（Bo1）は個々の記録＝リザルトなので出さない。移動平均・なめらかな線は、その線を出しているときだけ小さく添える
  const sub = [SIM && showFdots && d.ref !== undefined ? `<span>Average</span><span class="v">${fmt(d.ref)}</span>` : '',   // 目隠しの参考 Average（Bo5 の節だけ）
    showMA && d.ma != null ? `<span>移動平均</span><span class="v">${fmt(d.ma)}</span>` : '', showSm && d.sm != null ? `<span>トレンド</span><span class="v">${fmt(d.sm)}</span>` : ''].filter(Boolean);
  // 順位と、比べるもの（帯・ライバル）
  const rk = RANKS[d.cid];
  if (d.place) sub.unshift(`<span>順位</span><span class="v">${d.place}位${rk ? ' / ' + rk.n + '人' : ''}</span>`);
  const bd = RBAND.find(b => b.cid === d.cid);
  if (bd && bd.lo != null) sub.push(`<span>${bandName()}</span><span class="v">${fmt(bd.lo)}〜${fmt(bd.hi)}</span>`);
  shownRivals().forEach(rv => { const v = rivalAt(rv, d.date); if (v != null) sub.push(`<span style="color:${rv.color}">${rivShort(rv)}</span><span class="v">${fmt(v)}</span>`); });
  if (SIM) return `<button class="x" aria-label="閉じる">×</button>${d.name}　<span class="lab">${d.fmt}</span><br><span class="lab">Best</span> <b>${fmt(d.result)}</b><br>${det}`
    + (sub.length ? `<div class="sub">${sub.join('')}</div>` : '');
  const cube = SHOW_CUBE && d.cube ? `<div class="cube">${cubeLogoTag(d.cube)}<span>${d.cube.name}</span></div>` : '';   // 使ったキューブ（ロゴ＋省略した商品名）
  return `<button class="x" aria-label="閉じる">×</button>${d.name}<br><span class="lab">${AVG_WORD}</span> <b>${fmt(d.final)}</b>` + (SINGLE_ONLY ? '' : `<br>${det}`)
    + cube + (sub.length ? `<div class="sub">${sub.join('')}</div>` : '');
}
document.addEventListener('click', ev => { if (PIN && !ev.target.closest('#tip')) unpin(); });
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') unpin();
  if (PIN && PINMOVE && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); PINMOVE(ev.key === 'ArrowLeft' ? -1 : 1); }
});
const IS_FMC = /fm$/.test(EID);   // 最少手数は手数。整数なら小数点以下を書かない（Mo3 などの平均だけ 24.33 のように）
const fmt = t => {
  if (t == null) return 'DNF';
  if (IS_FMC) return Number.isInteger(t) ? String(t) : t.toFixed(2);
  if (t < 60) return t.toFixed(2);
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
};
const indiv = d => d.condition === 'DNF' ? null : (d.condition === '+2' ? d.record + 2 : d.record);
const seasonName = c => `${c.year} ${c.season == 1 ? '前半期' : '後半期'} 第${c.number}節`;

// ===== 使用キューブ（2026-12-02） =====
// 商品名は本番の商品一覧（contest.tribox.com/js/products.js、読むだけ）から引き、コンテストの省略ルール（product-name-rules.js）で短くする。
// ロゴは tribox SELECT のロゴ（Shopify の Files、240px の高さ）。小さく出すので、縦積み版（-v）ではなくマークだけの版を使う（テーマの tribox-vendor-icon の compact と同じ）。
// 見本ではメーカーを商品名から決める（コンテストの BrandIcons の決め方）。本番ではマスターリストで SELECT の商品を特定し、その vendor を正とする予定
// しきい値：縮尺が小さいとき、この節数以上続いたキューブだけロゴを出す。標準は3。歯車で選び、このブラウザに覚える（本番では usersecrets の候補）。0＝出さない
const CUBE_KEY = 'growth-cubemin';
let CUBE_MIN = +(qs.get('cubemin') || (() => { try { return localStorage.getItem(CUBE_KEY); } catch (e) { return null; } })() || 3);
if (qs.get('cube') === '0') CUBE_MIN = 0;
let SHOW_CUBE = CUBE_MIN > 0;
const CUBE_NAME = qs.get('cubename') !== '0';   // 余裕があればロゴの右に商品名
const SEL_CDN = 'https://cdn.shopify.com/s/files/1/0989/7525/2755/files/';
const SEL_LOGO = { GANCUBE: '240GANCUBE.png', CubingClassroom: '240CubingClassroom.png', MoYu: '240MoYu.png', CubersHome: '240CubersHome.png',
  XMD: '240XMD.png', DaYan: '240DaYan.png', QiYi: '240QiYi.png', YJ: '240YJ.png', ShengShou: '240ShengShou.png', DianSheng: '240DianSheng.png',
  FANXIN: '240FANXIN.png', TheCubicle: '240TheCubicle.png', Picube: '240picube.png', SpeedCubeShop: '240SpeedCubeShop.png', YUXIN: '240YuXin.png',
  CubeTwist: '240CubeTwist.png', MaruCube: '240MaruCube.png', LanLan: '240LanLan.png', WitEden: '240WitEden.png', "Rubik's": '240Rubiks.png',
  "Meffert's": '240Mefferts.png', "Calvin's": '240Calvins.png', ESCube: '240ESCube.png', mf8: '240mf8.png', 'V-CUBE': '240V-CUBE.png',
  'Z-CUBE': '240Z-CUBE.png', Cube4You: '240Cube4You.png', ZEPUZZLES: '240ZEPUZZLES.png', VinCube: '240VinCube.png', Lefun: '240Lefun.png',
  GiiKER: '240GiiKER.png', Eastsheen: '240Eastsheen.png', Ayi: '240Ayi.png', VeryPuzzle: '240VeryPuzzle.png', SpeedStacks: '240SpeedStacks.png',
  tribox: '240tribox.png', TORIBO: '240tribox.png', FangShi: '240Fanshi.png', CycloneBoys: '240CycloneBoys.png',
  MFG: '240MFG.png', 'Puzzle-Master': '240PuzzleMaster.png', Other: '240Other.png' };
// 特別な変換リスト：パーツやセット商品など、選択肢として不適切な商品を対応するパズル本体へ（EC-CUBE の商品番号 → 本体の商品番号）。見本では空
const CUBE_CONV = {};
let PRODUCTS_P = null;
const loadProducts = () => PRODUCTS_P || (PRODUCTS_P = new Promise(res => {
  if (window.TriboxContest && TriboxContest.Products && TriboxContest.Products.length) return res();
  const add = (src, done) => { const sc = document.createElement('script'); sc.src = src; sc.onload = done; sc.onerror = done; document.head.appendChild(sc); };
  // /js/products.js が使用キューブの一覧（tribox SELECT の商品）を埋め込む形なら、その読み方（puzzle-catalog.js）も読む
  add('/js/products.js', () => { if (window.TriboxContestPuzzleFile && !(window.TriboxContest && TriboxContest.Puzzles)) add('/assets/javascripts/puzzle-catalog.js', res); else res(); }); }));
const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function shortenName(name) {   // コンテストの basejs の shortenProductName と同じ
  if (!name) return name; const TC = window.TriboxContest || {};
  (TC.ProductNameSpecs || []).forEach(sp => { name = name.split(sp).join(''); });
  (TC.ProductNameBrands || []).forEach(br => { name = name.replace(new RegExp('(^|[\\s(])' + reEsc(br) + '($|[\\s)])', 'g'), '$1$2'); });
  return name.replace(/\s{2,}/g, ' ').trim();
}
function brandIcon(name) {   // コンテストの basejs の productBrandIcon と同じ（いちばん小さいブランド）
  if (!name) return ''; let best = null;
  ((window.TriboxContest || {}).BrandIcons || []).forEach(br => {
    if (!br.match.some(t => new RegExp('(^|[\\s(])' + reEsc(t) + (br.loose ? '' : '($|[\\s)])')).test(name))) return;
    if (!best || br.scale > best.scale || (br.scale == best.scale && br.icon.toLowerCase() < best.icon.toLowerCase())) best = br; });
  return best ? best.icon : '';
}
function cubeOf(pz) {
  if (!pz) return null;
  const catalog = window.TriboxContest && TriboxContest.Puzzles && TriboxContest.Puzzles.get && TriboxContest.Puzzles.get();
  if (pz.type === 'database' && catalog) {   // 使用キューブの一覧があれば、それで読み替える（旧ストアの商品番号も SELECT の商品IDも。色ちがいなどは1つにまとまる）
    const o = catalog.find(pz.product);
    return o ? { key: 'p' + o.id, name: o.short, logo: SEL_LOGO[o.icon] || SEL_LOGO.Other } : { key: 'other', name: 'その他・不明', logo: null }; }
  if (pz.type === 'database') { const pid = CUBE_CONV[pz.product] || pz.product, raw = ((window.TriboxContest || {}).Products || [])[pid];
    if (!raw) return { key: 'p' + pid, name: '商品 ' + pid, logo: null };
    return { key: 'p' + pid, name: shortenName(raw), logo: SEL_LOGO[brandIcon(raw)] || null }; }
  if (pz.type === 'nodatabase') return { key: 'n' + (pz.input || ''), name: pz.input || 'その他', logo: SEL_LOGO[brandIcon(pz.input || '')] || null };
  return { key: 'other', name: 'その他・不明', logo: null };
}
const LOGO_DATA = {};   // ファイル名 → { u: data URL（画像の保存にもそのまま使える）, ar: 横÷縦 }
async function loadLogo(f) {
  if (f in LOGO_DATA) return; LOGO_DATA[f] = null;
  try { const bl = await fetch(SEL_CDN + f).then(r => r.blob());
    const u = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bl); });
    const im = new Image(); await new Promise(r => { im.onload = r; im.onerror = r; im.src = u; });
    if (im.naturalWidth) LOGO_DATA[f] = { u, ar: im.naturalWidth / im.naturalHeight }; } catch (e) {}
}
async function prepCubes(rows) {
  await loadProducts();
  rows.forEach(d => { d.cube = cubeOf(d.puzzle); });
  await Promise.all([...new Set(rows.map(d => d.cube && d.cube.logo).filter(Boolean))].map(loadLogo));
}
const cubeLogoTag = c => { const L = c && c.logo && LOGO_DATA[c.logo]; return L ? `<img src="${L.u}" alt="">` : ''; };

// 種目の表し方（2026-12-02）：NxNxN の by は x で書く（× ではなく）。目隠し・片手は英語、最少手数は伝統的な呼び方の FMC（3x3x3 を省く）
const EV_LABEL = { e333bf: '3x3x3 Blindfolded', e333fm: 'FMC', e333oh: '3x3x3 One-Handed' };
const evLabel = (eid, name) => EV_LABEL[eid] || String(name).replace(/(\d)\s*×\s*(?=\d)/g, '$1x');
if (qs.get('title') === 'grad' && document.querySelector('.title2')) document.querySelector('.title2').classList.add('grad');
let CONTESTS = {}, EVENTS = {}, LOADED = false;
// 「ユーザID #種目名」が長いときは、歯車を押し出さないように文字を小さくする。それでも入らなければ折り返す
function fitTitle() {
  const head = document.querySelector('.head'), t = document.querySelector('.title2'), gear = document.querySelector('.gear-wrap');
  if (!head || !t || !head.clientWidth || qs.get('t2size')) return;
  const room = head.clientWidth - (gear ? gear.offsetWidth + 16 : 0);
  t.classList.remove('wrap2'); let s = 20; head.style.setProperty('--t2size', s + 'px');
  while (s > 14 && t.offsetWidth > room) head.style.setProperty('--t2size', --s + 'px');
  t.classList.toggle('wrap2', t.offsetWidth > room);
}
// ある人のこの種目の記録を、節の一覧から読む（本人もライバルも同じ）
// 一度読んだものを、このタブを開いているあいだだけ覚えておく（sessionStorage。1時間で読み直す）。
// 種目を切り替えるたびに同じものを読み直さないため。置けなかったとき（容量など）は、覚えずに毎回読むだけ
const GC_TTL = 60 * 60 * 1000;
const gcGet = k => { try { const o = JSON.parse(sessionStorage.getItem('gc:' + k) || 'null'); return o && Date.now() - o.t < GC_TTL ? o.v : undefined; } catch (e) { return undefined; } };
const gcSet = (k, v) => { try { sessionStorage.setItem('gc:' + k, JSON.stringify({ t: Date.now(), v })); } catch (e) {} };
const gcOnce = async (k, path) => { const c = gcGet(k); if (c !== undefined) return c; const v = (await path.once('value')).val(); gcSet(k, v); return v; };
// ある種目の、節ごとの記録（生のまま。グラフに使う項目だけ）。覚えている節は読まず、足りない節だけ読む
async function rawResults(uid, eid, cids, progress) {
  const key = `res:${uid}:${eid}`, m = gcGet(key) || {}, todo = cids.filter(c => !(c in m)), batch = 40; let done = cids.length - todo.length;
  for (let i = 0; i < todo.length; i += batch) {
    const part = todo.slice(i, i + batch);
    const vals = await Promise.all(part.map(c => db.child('results').child(c).child(eid).child(uid).once('value').then(s => s.val())));
    vals.forEach((r, j) => { m[part[j]] = r && r.endAt && r.result ? { endAt: 1, place: r.place, result: { condition: r.result.condition, record: r.result.record }, details: r.details || [], puzzle: r.puzzle || null } : 0; });
    done += part.length; if (progress) progress(done);
  }
  if (todo.length) gcSet(key, m);
  return m;
}
// 先回り：いまの種目を描き終えたあと、ほかの種目の記録を裏で読んで覚えておく（切り替えたときに待たせない）。
// 対象は住所の &pre=333,777（トップページからは FAV の種目）。なければ、参加した節が多い順にほかの3種目まで
let PRE_LIST = [];
async function prefetchOthers() {
  for (const k of PRE_LIST) { if ('e' + k === EID) continue;
    try { await rawResults(MY_UID, 'e' + k, PRE_CIDS('e' + k)); } catch (e) { return; } }
}
let PRE_CIDS = () => [];
async function fetchRows(uid, cids, progress) {
  const rows = [], batch = cids.length || 1; let done = 0;
  const raw = await rawResults(uid, EID, cids, progress);
  for (let i = 0; i < cids.length; i += batch) {
    const part = cids.slice(i, i + batch);
    const vals = part.map(c => raw[c] || null);
    vals.forEach((r, j) => {
      if (r && r.endAt && r.result) {
        const c = CONTESTS[part[j]];
        rows.push({
          cid: part[j], date: new Date(c.endAt), name: seasonName(c), place: r.place,
          final: r.result.condition === 'DNF' ? null : r.result.record,
          details: (r.details || []).filter(Boolean).map(indiv),
          puzzle: r.puzzle || null
        });
      }
    });
    done += part.length;
  }
  return rows;
}
async function load() {
  if (!USER) { $('status').textContent = '住所に ?user=ユーザID を付けてください'; return; }
  const un = await gcOnce('un:' + USER, db.child('usernames').child(USER));
  if (!un) { $('status').textContent = 'ユーザーが見つかりません: ' + USER; return; }
  const uid = un.uid; MY_UID = uid;
  const [userData, events, contests, hist] = await Promise.all([
    gcOnce('user:' + uid, db.child('users').child(uid)),
    gcOnce('events', db.child('events')),
    gcOnce('contests', db.child('contests')),
    gcOnce('hist:' + uid, db.child('userhistories').child(uid)).then(v => v || {})
  ]);
  EVENTS = events || {};
  { const cnt = {}; Object.keys(hist).forEach(c => Object.keys(hist[c] || {}).forEach(e => { if (EVENTS[e]) cnt[e] = (cnt[e] || 0) + 1; }));
    const order = ['333', '222', '444', '555', '666', '777', '333bf', '333fm', '333oh', 'clock', 'fto', 'minx', 'pyram', 'skewb', 'sq1', '444bf', '555bf', '333mbf'];
    const ks = Object.keys(cnt).map(e => e.slice(1)), pos = k => { const i = order.indexOf(k); return i < 0 ? 99 : i; };
    ks.sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
    // 種目の列には、いまある種目を全部いつも同じ順に並べる。一度も参加していない種目は薄くして押せなくする
    const allKs = Object.keys(EVENTS).map(e => e.slice(1)).sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
    const list = allKs.map(k => ({ k, name: evLabel('e' + k, EVENTS['e' + k].name), none: !cnt['e' + k] }));
    drawEvTabs(list); try { sessionStorage.setItem(TABS_KEY, JSON.stringify(list)); } catch (e) {}
    { const nowT = Date.now(), pre = (qs.get('pre') || '').split(',').filter(k => cnt['e' + k]);
      PRE_LIST = qs.get('pre') != null ? pre : ks.filter(k => 'e' + k !== EID).sort((a, b) => cnt['e' + b] - cnt['e' + a]).slice(0, 3);
      PRE_CIDS = e => Object.keys(hist).filter(c => hist[c][e] && contests[c] && contests[c].endAt < nowT).sort(); }
    // 住所で種目を指定しておらず、最後に見た種目もないとき：参加した節がいちばん多い種目へ
    if (!qs.get('event') && !lastEvent && ks.length) { const best = ks.slice().sort((a, b) => cnt['e' + b] - cnt['e' + a])[0]; if ('e' + best !== EID) { goEvent(best); return; } } }
  $('who').textContent = USER;
  $('evname').textContent = '#' + evLabel(EID, events[EID] ? events[EID].name : EID);
  fitTitle();
  if (events[EID]) { const ev = events[EID], n = ev.attempts || 5;
    AVG_LABEL = ev.method === 'mean' ? 'Mo' + n : ev.method === 'best' ? 'Bo' + n : 'Ao' + n;
    AVG_FULL = (ev.method === 'mean' ? 'Mean' : ev.method === 'best' ? 'Best' : 'Average') + ' of ' + n;
    // 画面に出す呼び名（2026-11-28）：平均で決める形式（Ao5・Mo3）は Average、ベストで決める形式（Bo1 など）は Result。
    // 補助線のメニューは略さずに書く（Average of 5、Mean of 3、Best of 5。1回だけの種目は Result）
    // 2026-12-01：Result という呼び名はやめ、その記録が Single か Average かが分かる名前にする。
    // 1回だけの種目は Single。ベストで決める形式（いまの目隠し Bo3）は各節のベストなので「Single（ベスト）」
    AVG_WORD = ev.method === 'best' ? (+n === 1 ? 'Single' : 'Best') : 'Average';   // Best＝個々の記録（Single）のうち最も良いもの
    AVG_MENU = ev.method === 'best' ? AVG_WORD : AVG_FULL;
    if (ev.method === 'best') AVG_LABEL = AVG_WORD;   // 凡例も同じ
    // Bo1 の種目は、1節の記録＝Single。記録の種類を言う必要がないので、Single の点・チップ・名札・PB は出さない
    SINGLE_ONLY = ev.method === 'best' && +n === 1; }
  if (SIM) {   // 目隠しの Bo5 のシミュレーション（ほかの種目の記録を使う）
    $('evname').textContent = '#3x3x3 Blindfolded（シミュレーション）';
    AVG_LABEL = 'Best'; AVG_FULL = 'Best'; AVG_WORD = 'Average'; AVG_MENU = 'Best'; SINGLE_ONLY = false;
  }
  document.querySelectorAll('.t-avg').forEach(e => { e.textContent = AVG_LABEL; });
  document.querySelectorAll('.t-word').forEach(e => { e.textContent = AVG_WORD; });
  document.querySelectorAll('.t-menu').forEach(e => { e.textContent = AVG_MENU; });
  updateLegend();
  if (SINGLE_ONLY) { showDots = false; $('showDots').style.display = 'none'; }
  for (const [k, v, u] of [['t2size', '--t2size', 'px'], ['w', '--tw', '']]) if (qs.get(k) != null) document.querySelector('.head').style.setProperty(v, qs.get(k) + u);
  if (qs.get('font')) {   // 種目名の字体を試す。例 &font=Outfit（Google Fonts から読む）
    const f = qs.get('font'), w = qs.get('fw') || '700';
    const ln = document.createElement('link'); ln.rel = 'stylesheet';
    ln.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f)}:wght@${w}&display=swap`;
    document.head.appendChild(ln);
    document.querySelector('.head').style.setProperty('--evfont', `'${f}', sans-serif`);
    document.querySelector('.t2-ev').style.fontWeight = w;
  }
  for (const [k, v] of [['evdy', '--evdy'], ['ugap', '--ugap']]) if (qs.get(k) != null) document.querySelector('.head').style.setProperty(v, qs.get(k) + 'px');
  if (qs.get('usize')) document.querySelector('.head').style.setProperty('--usize', qs.get('usize') + 'px');
  if (qs.get('tsize')) document.querySelector('.head').style.setProperty('--tsize', qs.get('tsize') + 'px');
  if (qs.get('isize')) document.querySelector('.head').style.setProperty('--isize', qs.get('isize') + 'px');
  $('evicon').className = 'cubing-icon event-' + EID.slice(1);
  const now = Date.now();
  let cids = Object.keys(hist).filter(c => hist[c][EID]);
  const via = '参加履歴から';
  cids = cids.filter(c => contests[c] && contests[c].endAt < now).sort();
  CONTESTS = contests;
  const rows = await fetchRows(uid, cids, (done) => { $('status').textContent = `読み込み中… ${done} / ${cids.length} 節（${via}）`; });
  $('status').textContent = '';
  return rows;
}

let fitS = false, fitSW = false, fitA = true, fitMA = true, fitSm = true;   // 枠に収めるもの
let ROWS = [], rangeMonths = 12, showDots = true, showLine = qs.get('line') !== '0', showMA = qs.get('ma') !== '0', showSm = qs.get('smooth') === '1', showPB = qs.get('pbon') === '1', showFdots = qs.get('fdots') !== '0';   // 初期表示は1年
let ALL = [];   // 読み込んだ全部の記録。ROWS は「帯の始まり」より後だけ
// 「全期間の帯の始まり」の設定。見本ではこのブラウザに保存（本番では Firebase のその人の設定に持たせる）
const START_KEY = `growth-start:${USER}:${EID}`;
const loadStart = () => { try { const v = localStorage.getItem(START_KEY); return v ? new Date(+v) : null; } catch (e) { return null; } };
// 縦軸の固定と、最後に押した期間ボタン。見本ではこのブラウザに保存（本番では Firebase の usersecrets）
const YFIX_KEY = `growth-yfix:${USER}:${EID}`, RANGE_KEY = `growth-range:${USER}:${EID}`;
let YFIX = (() => { try { return JSON.parse(localStorage.getItem(YFIX_KEY)) || null; } catch (e) { return null; } })();
const saveYfix = () => { try { YFIX ? localStorage.setItem(YFIX_KEY, JSON.stringify(YFIX)) : localStorage.removeItem(YFIX_KEY); } catch (e) {} };
const loadRange = () => { try { const v = localStorage.getItem(RANGE_KEY); return v == null ? null : +v; } catch (e) { return null; } };
const saveRange = v => { try { localStorage.setItem(RANGE_KEY, String(v)); } catch (e) {} };
let CUR_Y = null;
// 縦軸の刻み。タイムは最大 9:59.999 なので、いちばん粗くて1分
const CLOCK_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 20, 30, 60];
const useClock = hi => !IS_FMC && hi > 60;
const clockStep = span => CLOCK_STEPS.find(n => span / n <= 6) || 60;
// 縦軸の固定の欄：1分を超えるタイムは 1:50 の形で出す。入力は 1:50 でも 110 でも受ける
const fmtEdge = v => { if (IS_FMC || v < 60) return String(+v.toFixed(2));
  const mm = Math.floor(v / 60), ss = +(v - mm * 60).toFixed(2), a = String(ss).split('.');
  return mm + ':' + a[0].padStart(2, '0') + (a[1] ? '.' + a[1] : ''); };
const parseEdge = t => { t = String(t).normalize('NFKC').trim(); if (!t) return NaN;
  const a = t.split(':'); if (a.length > 2) return NaN;
  return a.length === 2 ? (+a[0]) * 60 + (+a[1]) : +t; };
const stepLabel = n => IS_FMC ? String(n) : n >= 60 ? (n / 60) + '分' : n + '秒';
const saveStart = d => { try { d ? localStorage.setItem(START_KEY, String(+d)) : localStorage.removeItem(START_KEY); } catch (e) {} };
// 自己ベスト（PB）：このサイトに残っている全期間の記録で数える（帯の始まりの設定とは関係なく）。1節につき印は1つ
let PB_S = [], PB_A = [], AVG_LABEL = 'Ao5', AVG_FULL = 'Average of 5', AVG_WORD = 'Average', AVG_MENU = 'Average of 5', SINGLE_ONLY = false;
const PB_LINE = +(qs.get('pbline') || 1);   // PB オンのときの階段の線の太さ（px）
const PB_PAST = +(qs.get('pbdot') || 2);   // PB オフのときの、過去の更新の小さな点の直径（px）
function markPB(rows) {
  let bs = Infinity, ba = Infinity; PB_S = []; PB_A = [];
  rows.forEach(d => { d.pbAt = new Set();
    let bi = -1; d.details.forEach((v, i) => { if (v != null && (bi < 0 || v < d.details[bi])) bi = i; });
    if (bi >= 0 && d.details[bi] < bs) { bs = d.details[bi]; d.pbAt.add(bi); PB_S.push({ date: d.date, v: bs }); }
    if (d.final != null && d.final < ba) { ba = d.final; PB_A.push({ date: d.date, v: ba }); }
  });
}
let PB_R = [];   // 目隠しの参考 Average の PB（新 Bo5 の期間だけ）
function applyStart() {
  markPB(ALL);
  PB_R = []; let br = Infinity;
  if (SIM) ALL.forEach(d => { if (d.ref != null && d.ref < br) { br = d.ref; PB_R.push({ date: d.date, v: br }); } });
  const st = loadStart();
  const rows = ALL.filter(d => !st || d.date >= st).map(d => Object.assign({}, d));
  ROWS = addSmooth(addMovingAverage(rows));
  // 記録がある期間より長い期間ボタンは薄くして押せなくする（全期間はいつも押せる）。いま選んでいるものが押せなくなったら全期間に
  const span = ROWS.length ? (ROWS[ROWS.length - 1].date - ROWS[0].date) / (864e5 * 30.44) : 0;
  document.querySelectorAll('#ranges .btn').forEach(bt => { const mm = +bt.dataset.m; bt.disabled = mm > 0 && mm >= span; });
  if (rangeMonths && rangeMonths >= span) { rangeMonths = 0; document.querySelectorAll('#ranges .btn').forEach(bt => bt.classList.toggle('on', +bt.dataset.m === 0)); }
  $('startWhere').textContent = st ? d3.timeFormat('%Y/%m から')(st) + `（${ROWS.length}節）` : `最初から（${ALL.length}節）`;
  const has = st && [...$('startSel').options].some(o => o.value === String(+st));
  $('startSel').value = !st ? '' : (has ? String(+st) : 'other');
  $('monthSel').classList.toggle('hide', !(st && !has));
  if (st && !has) $('monthSel').value = String(+d3.timeMonth.floor(st));
  $('gearBtn').classList.toggle('on', !!st);
}
function buildStartOptions() {
  // 候補は「8節以上休んだあとに戻ってきた節」だけ（週＝節。言い回しは節にそろえる。休んだ節の数＝あいだの週数−1）。当てはまらないときは「ほかの月を選ぶ」
  const fmtD = d3.timeFormat('%Y年%-m月%-d日の節から');
  const rs = [];
  ALL.forEach((d, k) => { if (k && (d.date - ALL[k - 1].date) / 864e5 > GAP_DAYS) rs.push({ d, w: Math.round((d.date - ALL[k - 1].date) / 864e5 / 7) }); });
  $('startSel').innerHTML = '<option value="">最初から（制限なし）</option>' +
    rs.reverse().map(r => `<option value="${+r.d.date}">${fmtD(r.d.date)}（${r.w - 1}節の休みのあと）</option>`).join('') +
    '<option value="other">ほかの月を選ぶ…</option>';
  const months = [...new Set(ALL.map(d => +d3.timeMonth.floor(d.date)))].sort((p, q) => q - p);
  $('monthSel').innerHTML = months.map(t => `<option value="${t}">${d3.timeFormat('%Y年%-m月から')(new Date(t))}</option>`).join('');
}
const MA_N = 8;
function addMovingAverage(rows) {
  // 最終記録（DNF を除く）の直近 MA_N 節の平均。8週以上の空白をまたいだら数え直す
  let win = [], prev = null;
  rows.forEach(d => {
    if (d.final == null) { d.ma = null; return; }
    if (prev && (d.date - prev) / 864e5 > GAP_DAYS) win = [];
    win.push(d.final); if (win.length > MA_N) win.shift();
    d.ma = d3.mean(win); d.maN = win.length; prev = d.date;
  });
  return rows;
}

// なめらかな線：最終記録を、日付の近さで重みをつけて平均する（前後両方を見る）。
// 外れた節は2回目以降の計算で重みを下げるので、1回の大失敗に引っぱられにくい。8週以上の空白で区切る
const GAP_ALWAYS = qs.get('gapline') !== '0';   // 最終記録の線を消しても、休みの破線は残す
// DNF の×：点と同じ大きさ（直径 = ドットの直径）で、線で描く。線は面より色が少ないので、
// 同じ種類の点と同じくらいの濃さに見えるよう不透明度を X_INK 倍にする（平均から外れた DNF は外れた点と同じく薄く）
const X_INK = +(qs.get('xink') || 2);
function drawX(g, cx, cy, stroke, w, op) {
  const h = DOT_R * 0.75;   // 線の太さのぶん少し内側に。見た目の大きさを点にそろえる
  g.append('path').attr('d', `M${cx - h},${cy - h}L${cx + h},${cy + h}M${cx - h},${cy + h}L${cx + h},${cy - h}`)
    .attr('stroke', stroke).attr('stroke-width', w).attr('stroke-linecap', 'round').attr('fill', 'none').attr('opacity', op);
}
const SM_DAYS = +(qs.get('sm') || 35);   // どのくらいの幅でならすか（日）
function addSmooth(rows) {
  const segs = []; let cur = [], prev = null;
  rows.forEach(d => { d.sm = null; if (d.final == null) return;
    if (prev && (d.date - prev) / 864e5 > GAP_DAYS) { segs.push(cur); cur = []; }
    cur.push(d); prev = d.date; });
  if (cur.length) segs.push(cur);
  segs.forEach(seg => {
    const t = seg.map(d => +d.date / 864e5), v = seg.map(d => d.final);
    let rob = v.map(() => 1), fit = v.slice();
    for (let it = 0; it < 3; it++) {
      fit = t.map(ti => { let sw = 0, sv = 0;
        t.forEach((tj, j) => { const w = Math.exp(-0.5 * ((tj - ti) / SM_DAYS) ** 2) * rob[j]; sw += w; sv += w * v[j]; });
        return sw ? sv / sw : NaN; });
      const res = v.map((x, j) => Math.abs(x - fit[j]));
      const mad = d3.median(res) || 1e-9;
      rob = res.map(e => { const u = e / (6 * mad); return u < 1 ? (1 - u * u) ** 2 : 0; });
    }
    seg.forEach((d, j) => { d.sm = isNaN(fit[j]) ? d.final : fit[j]; });
  });
  return rows;
}

// ===== 比べる：順位の帯とライバル =====
// 見本ではこのブラウザに保存（本番では usersecrets）
const FB_URL = 'https://tribox-contest.firebaseio.com';
const BAND_KEY = `growth-band:${USER}:${EID}`, RIV_KEY = `growth-rivals:${USER}`;
let BANDSET = (() => { try { return JSON.parse(localStorage.getItem(BAND_KEY)) || null; } catch (e) { return null; } })() || { mode: 'none', a: 50, b: 100 };
const saveBand = () => { try { localStorage.setItem(BAND_KEY, JSON.stringify(BANDSET)); } catch (e) {} };
let RIVALS = (() => { try { return JSON.parse(localStorage.getItem(RIV_KEY)) || []; } catch (e) { return []; } })();
// グラフに出す名前：自分で付けた呼び名 → その人の表示名 → ユーザID の順。長い表示名はグラフでは短くする
const rivLabel = rv => rv.alias || rv.dname || rv.name;
const rivShort = rv => { const t = rivLabel(rv); return t.length > 16 ? t.slice(0, 15) + '…' : t; };
const shownRivals = () => RIVALS.filter(r => !r.hidden);   // 非表示にした人は一覧に残すが、グラフ・吹き出し・凡例には出さない
const DUMMY = qs.get('dummy') === '1';   // 確認用：&dummy=1 で色見本のダミーのライバル5人（保存しない）
const saveRivals = () => { if (DUMMY) return; try { localStorage.setItem(RIV_KEY, JSON.stringify(RIVALS.map(r => ({ uid: r.uid, name: r.name, dname: r.dname || null, alias: r.alias || null, color: r.color, hidden: !!r.hidden })))); } catch (e) {} };
// ライバルの5つの枠と色（2026-12-01）。
// ライトでもダークでも見分けやすいことを計算で確かめた1組（色覚の違いでも区別しやすい範囲。線の太さと凡例でも区別できる）。
// 色は「何番目の枠か」で決まる。一覧で並び替えると、その人の色も変わる
const RIV_COLORS = ['#cd7d00', '#4767d3', '#d35182', '#e0b000', '#a878db'];   // 2026-12-01 決定：オレンジ・藍・ピンク・イエロー・パープルの順（茶はやめて華やかなイエローに）
for (let k = 1; k <= 5; k++) if (qs.get('c' + k)) RIV_COLORS[k - 1] = '#' + qs.get('c' + k);   // 試し：&c4=5d4dbe のように枠の色を差し替え
function assignRivalColors() { RIVALS.forEach((r, k) => { r.color = RIV_COLORS[k]; }); }
assignRivalColors();
const RIVROWS = {};   // uid → 移動平均つきの記録
let MY_UID = null;
const BAND_OP = +(qs.get('bandop') || .14);   // 帯の不透明度（小さいほど薄く）
let RANKS = {};   // 節 → { n: 参加人数（DNF も含む）, v: 記録のある人の記録を速い順に }
let RBAND = [];    // [{ date, lo, hi, n }]：lo＝帯の速い側（上位の端）、hi＝遅い側
let fitCmp = true;
// 帯に使う位置は、種目と節ごとに決まった数か所だけ（全期間・Result だけ）。本番では節が終わったときにこの数か所の記録を書いておけばよい。
// ％は参加者（DNF を含む）に対する順位。例：300人の節の上位10% は30位
const BAND_POS = { p1: n => 1, p12: n => 12, q5: n => Math.ceil(n * .05), q10: n => Math.ceil(n * .10), q20: n => Math.ceil(n * .20),
  q30: n => Math.ceil(n * .30), q50: n => Math.ceil(n * .50), q75: n => Math.ceil(n * .75) };
const BAND_DEFS = [['prize', '入賞者（1〜12位）', '入賞者', 'p1', 'p12'], ['t5', '上位5%', '上位5%', 'p1', 'q5'], ['t10', '上位5〜10%', '上位5〜10%', 'q5', 'q10'],
  ['t20', '上位10〜20%', '上位10〜20%', 'q10', 'q20'], ['t30', '上位20〜30%', '上位20〜30%', 'q20', 'q30'],
  ['t50', '上位30〜50%', '上位30〜50%', 'q30', 'q50'], ['t75', '上位50〜75%', '上位50〜75%', 'q50', 'q75']];
const bandDef = () => BAND_DEFS.find(d => d[0] === BANDSET.mode);
if (BANDSET.mode !== 'none' && !bandDef()) BANDSET.mode = 'none';   // 前の版の設定（順位を指定など）は消す
function bandName() { const d = bandDef(); return d ? d[2] : ''; }
// 見本：読んだリザルトから、その数か所の記録だけを取り出す（本番ではこれが保存されているもの）
function bandPoints(r) {
  const o = {}; for (const k in BAND_POS) { const i = BAND_POS[k](r.n); o[k] = i >= 1 && i <= r.v.length ? r.v[i - 1] : null; } return o;
}
// 帯を引くために、節ごとの「何位が何秒か」を読む。本番では節が終わったときに順位ごとの記録を1か所にまとめて書いておく想定。
// 見本では節ごとのリザルトを丸ごと読んで（1節 130KB ほど）、記録の並びだけをこのブラウザに保存する。終わった節は変わらないので2回目からは読まない
async function loadRanks() {
  if (!ALL.length) return;
  const from = +ALL[0].date - (MA_N + 1) * 7 * 864e5;   // 移動平均の助走ぶん前から
  const now = Date.now();
  const cids = Object.keys(CONTESTS).filter(c => CONTESTS[c].endAt < now && CONTESTS[c].endAt >= from).sort();
  cids.forEach(c => { if (!(c in RANKS)) try { const v = localStorage.getItem(`growth-ranks:${EID}:${c}`); if (v) RANKS[c] = JSON.parse(v); } catch (e) {} });
  const todo = cids.filter(c => !(c in RANKS));
  const st0 = $('status').textContent;
  let done = 0;
  for (let i = 0; i < todo.length; i += 12) {
    const part = todo.slice(i, i + 12);
    const vals = await Promise.all(part.map(c => fetch(`${FB_URL}/results/${c}/${EID}.json`).then(r => r.json()).catch(() => null)));
    vals.forEach((val, j) => {
      const fin = Object.values(val || {}).filter(r => r && r.result).map(r => r.result.condition === 'DNF' ? null : r.result.record);
      const v = fin.filter(t => t != null).sort((p, q) => p - q).map(t => Math.round(t * 1000) / 1000);
      RANKS[part[j]] = { n: fin.length, v };
      try { localStorage.setItem(`growth-ranks:${EID}:${part[j]}`, JSON.stringify(RANKS[part[j]])); } catch (e) {}
    });
    done += part.length;
    $('status').textContent = `順位の帯を読み込み中… ${done} / ${todo.length} 節（初回だけ。2回目からはこのブラウザに保存した分を使います）`;
  }
  if (todo.length) $('status').textContent = st0;
}
let CMP_OPEN = false, BHOVER = null;   // 比べるメニューを開いている間は全部の帯をうすく出し、マウスを乗せた帯を濃くする
let BROWS = {};   // 帯ごとの計算結果（読み込みが増えたら作り直す）
function computeBand() {
  BROWS = {};
  RBAND = BANDSET.mode === 'none' ? [] : bandRows(BANDSET.mode);
}
function bandRows(mode) {
  if (BROWS[mode]) return BROWS[mode];
  const out = BROWS[mode] = [];
  const [, , , kLo, kHi] = BAND_DEFS.find(d => d[0] === mode), win = [[], []];
  Object.keys(RANKS).filter(c => RANKS[c] && RANKS[c].n && CONTESTS[c]).sort().forEach(c => {
    const r = RANKS[c], n = r.n, pt = bandPoints(r);
    const lo = pt[kLo], hi = pt[kHi];   // その順位の人がいない（参加者が少ない・DNF）節は帯を引かない
    if (lo != null && hi != null) { win[0].push(lo); win[1].push(hi); if (win[0].length > MA_N) { win[0].shift(); win[1].shift(); } }
    out.push({ cid: c, date: new Date(CONTESTS[c].endAt), n, ok: lo != null && hi != null,
      lo: lo != null && hi != null ? d3.mean(win[0]) : null, hi: lo != null && hi != null ? d3.mean(win[1]) : null });
  });
  return out;
}
// 帯の色。重なっても濃くならないように、透けない灰色で目盛りの線より後ろに置く。
// { 塗り, 上位の端の線, 下位の端の線, 名前 }。メニューを開いている間は全部の帯をうすく、マウスを乗せた帯を濃く
// グラフの色（ライト／ダーク）。歯車で選び、このブラウザに覚える（本番では usersecrets。住所の &theme=dark|light がいちばん強い）
const THEME_KEY = 'growth-theme';
let DARK = (qs.get('theme') || (() => { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } })()) === 'dark';
document.body.classList.toggle('dark', DARK);
const BC_LIGHT = { fill: '#ececec', edge: '#c4c4c4', pFill: '#f6f6f6', pEdge: '#e2e2e2', hFill: '#ececec', hEdge: '#c4c4c4', closed: '#f2f2f2' };
const BC_DARK = { fill: '#2b3037', edge: '#4a5058', pFill: '#20242a', pEdge: '#2e333a', hFill: '#2b3037', hEdge: '#4a5058', closed: '#252a30' };   // 暗い地では、帯は地より少し明るい灰色
const BC = Object.assign({}, DARK ? BC_DARK : BC_LIGHT);
function setTheme(dark) {
  DARK = dark; document.body.classList.toggle('dark', dark); Object.assign(BC, dark ? BC_DARK : BC_LIGHT);
  document.body.style.setProperty('--band-closed', BC.closed); document.body.style.setProperty('--band-pedge', BC.pEdge);
  try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) {}
  document.querySelectorAll('#themeSeg .btn').forEach(b => b.classList.toggle('on', (b.dataset.t === 'dark') === dark));
  if (typeof draw === 'function' && ROWS.length) draw();
}
document.body.style.setProperty('--band-closed', BC.closed); document.body.style.setProperty('--band-pedge', BC.pEdge);   // closed：メニューを閉じているときのグラフの帯（2026-12-01 #ececec から少し薄く）。メニューの中の色は前のまま
document.querySelectorAll('#themeSeg .btn').forEach(b => { b.classList.toggle('on', (b.dataset.t === 'dark') === DARK); b.onclick = () => setTheme(b.dataset.t === 'dark'); });
function syncCubeSeg() { document.querySelectorAll('#cubeSeg .btn').forEach(b => b.classList.toggle('on', +b.dataset.n === CUBE_MIN)); }
document.querySelectorAll('#cubeSeg .btn').forEach(b => { b.onclick = () => { CUBE_MIN = +b.dataset.n; SHOW_CUBE = CUBE_MIN > 0;
  try { localStorage.setItem(CUBE_KEY, String(CUBE_MIN)); } catch (e) {} syncCubeSeg(); if (ROWS.length) draw(); }; });
syncCubeSeg();
function bandStyle(m) {
  const focus = CMP_OPEN && BHOVER ? BHOVER : BANDSET.mode, last = m === BAND_DEFS[BAND_DEFS.length - 1][0];
  if (m === focus && CMP_OPEN && BHOVER) return { fill: BC.hFill, lo: BC.hEdge, hi: BC.hEdge, lab: 1 };
  if (m === focus) return { fill: CMP_OPEN ? BC.fill : BC.closed, lo: CMP_OPEN ? BC.edge : 'none', hi: CMP_OPEN ? BC.edge : 'none', lab: 1 };   // 閉じているときは線なし（塗りだけ）
  return { fill: BC.pFill, lo: BC.pEdge, hi: last ? BC.pEdge : 'none', lab: 0 };   // 上位50〜75% の上の線はうすい帯でも引く
}
function applyBandOp() {
  const focus = CMP_OPEN && BHOVER ? BHOVER : BANDSET.mode;
  d3.selectAll('#chart [data-band]').each(function () {
    const el = d3.select(this), st = bandStyle(this.dataset.band), k = this.dataset.part;
    if (k === 'fill') el.style('fill', st.fill); else if (k === 'lo') el.style('stroke', st.lo); else if (k === 'hi') el.style('stroke', st.hi); else el.style('opacity', st.lab);
  });
  // 濃くする帯を前に（線は塗りより前）
  d3.selectAll(`#chart [data-band="${focus}"][data-part="fill"]`).raise();
  d3.selectAll('#chart [data-part="lo"], #chart [data-part="hi"]').raise();
  d3.selectAll(`#chart [data-band="${focus}"][data-part="lo"], #chart [data-band="${focus}"][data-part="hi"]`).raise();
}
// ライバルは uid で覚える（ユーザIDは本人が変えられるため）。表示する名前は、読み込むたびにその人のいまのユーザIDに更新する
async function refreshNames(rv) {   // uid と、いまのユーザID・表示名だけ（記録は読まない。非表示の人にも使う）
  if (!rv.uid) { const un = (await db.child('usernames').child(rv.name).once('value')).val(); if (!un) throw new Error('見つかりません'); rv.uid = un.uid; }
  const [now_name, dname] = await Promise.all(['username', 'displayname'].map(k => db.child('users').child(rv.uid).child(k).once('value').then(s => s.val())));
  if (now_name) rv.name = now_name;   // いまのユーザID
  rv.dname = dname || null;            // いまの表示名（自分で付けた呼び名がなければこれを出す）
  saveRivals();
}
async function loadRival(rv) {
  await refreshNames(rv);
  const un = { uid: rv.uid };
  const hist = (await db.child('userhistories').child(un.uid).once('value')).val() || {};
  const now = Date.now();
  const cids = Object.keys(hist).filter(c => hist[c][EID] && CONTESTS[c] && CONTESTS[c].endAt < now).sort();
  const rows = addMovingAverage(await fetchRows(un.uid, cids));
  if (!rows.length) throw new Error('この種目の記録がありません');
  RIVROWS[rv.uid] = rows;
}
// その日のライバルの移動平均（その日までで最後の値。8節以上あいていたら出さない）
function rivalAt(rv, date) {
  const rows = RIVROWS[rv.uid]; if (!rows) return null;
  let last = null; for (const d of rows) { if (d.date > date) break; if (d.ma != null) last = d; }
  return last && (date - last.date) / 864e5 <= GAP_DAYS ? last.ma : null;
}

// 横軸の期間ラベル：見ている範囲が18か月を超えたら年、それ以下は月
function periodBands(a, b, plotW) {
  const months = (b - a) / (864e5 * 30.44);
  // 月の帯にするか年の帯にするかは、期間の長さと、1か月ぶんの帯の幅（画面の幅で変わる）の両方で決める。
  // 月の帯は「12」が入る幅（1か月ぶん 26px くらい）がないときは使わず、年の帯にする
  const monthPx = plotW / Math.max(months, 1);
  const unit = months > 18 || monthPx < 26 ? 'year' : 'month';
  if (unit === 'month') return { unit, bands: d3.timeMonth.range(d3.timeMonth.floor(a), b).map(s => ({ s, e: d3.timeMonth.offset(s, 1) })) };
  // 年の帯が狭すぎるとき（長い期間・狭い画面）は、2年・5年・10年ごとにまとめる。帯には始まりの年だけ書く
  const yearPx = plotW / Math.max(months / 12, 1);
  const step = [1, 2, 5, 10].find(n => yearPx * n - 6 >= 16) || 10;
  const s0 = d3.timeYear.every(step).floor(a);
  return { unit, step, bands: d3.timeYear.every(step).range(s0, b).concat(s0 >= b ? [] : []).map(s => ({ s, e: d3.timeYear.offset(s, step) })) };
}

let CUR = null;   // いま見ている範囲
const RANGE_MS = +(qs.get('rms') || 450);   // 期間ボタンで範囲が動く時間
let LENS = null;   // いま表示しているレンズ（期間ボタンで先に動かすため）
// グラフを描き直すときの「読み込み直した」感じ：古いグラフ（全期間の帯より上だけ）を白い帯が走って消していく
const WIPE_DIR = qs.get('wipe') || 'fade';   // fade＝新しいグラフを後ろに出してから古いグラフを薄く消す（いまの基本）、lr＝白い帯が左から右、rl＝右から左
const WIPE_MS = +(qs.get('wms') || 500);
function wipe(el, redraw) {
  const old = el.querySelector('svg');
  if (!old || WIPE_MS <= 0) { redraw(); return; }
  const clone = old.cloneNode(true);
  redraw();
  const svg = el.querySelector('svg'), vb = +svg.getAttribute('viewBox').split(' ')[3];
  const H = svg.getBoundingClientRect().height, Wd = svg.getBoundingClientRect().width;
  const top = (window.stripGeom ? window.stripGeom.top : vb) * H / vb - 2;   // 全期間の帯の少し上まで
  const box = document.createElement('div');
  box.style.cssText = `position:absolute;left:0;top:0;width:100%;height:${top}px;overflow:hidden;pointer-events:none;`;
  clone.style.cssText = 'position:absolute;left:0;top:0;width:100%;background:var(--card);';
  const band = document.createElement('div');
  const BW = 70;
  band.style.cssText = `position:absolute;top:0;height:100%;width:${BW}px;background:linear-gradient(to right, transparent, var(--card) 45%, var(--card) 55%, transparent);`;
  if (WIPE_DIR === 'fade') {   // 新しいグラフは後ろにもう全部出ている。手前の古いグラフを薄くしていく（真っ白な瞬間をはさまない）
    box.append(clone); el.append(box);
    const t0 = performance.now();
    const step = now => { const t = Math.min(1, (now - t0) / WIPE_MS);
      box.style.opacity = 1 - d3.easeCubicInOut(t); if (t < 1) requestAnimationFrame(step); else box.remove(); };
    requestAnimationFrame(step);
    return;
  }
  box.append(clone, band); el.append(box);
  const t0 = performance.now();
  const step = now => {
    const t = Math.min(1, (now - t0) / WIPE_MS), e = d3.easeCubicInOut(t);
    // 境目の位置。rl：右端から左端へ。古いグラフは境目より左だけ残す
    const edge = WIPE_DIR === 'lr' ? -BW + (Wd + 2 * BW) * e : Wd + BW - (Wd + 2 * BW) * e;
    const m = WIPE_DIR === 'lr'
      ? `linear-gradient(to right, transparent ${edge}px, #000 ${edge + BW / 2}px)`
      : `linear-gradient(to right, #000 ${edge - BW / 2}px, transparent ${edge}px)`;
    clone.style.webkitMaskImage = clone.style.maskImage = m;
    band.style.left = (edge - BW / 2) + 'px';
    if (t < 1) requestAnimationFrame(step); else box.remove();
  };
  requestAnimationFrame(step);
}
function draw(animate) {
  if (IMG_PREVIEW && !IMG_BUSY) schedulePreview();   // 確認用ページ：描き直すたびに画像も作り直す
  const el = $('chart');
  document.body.classList.toggle('norows', LOADED && !ROWS.length);   // 記録がない人には、操作の段などを出さずにひとことだけ
  if (!ROWS.length) { el.innerHTML = LOADED ? '<p class="norows-msg">まだ記録がありません</p>' : ''; return; }
  const all = ROWS;
  const ext = d3.extent(all, d => d.date);
  // 参加が1節だけ（または数節で期間がごく短い）とき：期間の幅がゼロだと横軸・年月の帯・全期間の帯が作れないので、前後に広げて4週間ぶんの幅をとる
  { const MIN_SPAN = 28 * 864e5, sp = ext[1] - ext[0]; if (sp < MIN_SPAN) { const mid = (+ext[0] + +ext[1]) / 2; ext[0] = new Date(mid - MIN_SPAN / 2); ext[1] = new Date(mid + MIN_SPAN / 2); } }
  let a = ext[0], b = ext[1];
  if (rangeMonths) { a = d3.timeMonth.offset(b, -rangeMonths); if (a < ext[0]) a = ext[0]; }
  // 期間ボタン：いまの範囲から押した期間（いつも最新の節まで）へ、レンズとグラフを一緒になめらかに動かす
  // 期間ボタン：先にレンズだけが、いまの範囲から押した期間へなめらかに動き、動き終わってからグラフが切り替わる
  if (animate && LENS && RANGE_MS > 0 && el.querySelector('svg')) {
    const L = LENS;
    L.bgSel.interrupt().transition().duration(RANGE_MS).ease(d3.easeCubicInOut)
      .call(L.brush.move, [L.xFull(a), L.xFull(b)])
      .on('end', () => { if (LENS === L) wipe(el, () => render(a, b)); });
    return;
  }
  render(a, b);
  // 確認用：&zoomend=1 で移動平均の右端を20倍に拡大して表示（線の端の形を見るため）
  if (qs.get('zoomend')) { const svg = el.querySelector('svg'), ps = [...svg.querySelectorAll('path')].filter(p => p.getAttribute('stroke-width') === '3');
    const last = ps[ps.length - 1]; if (last) { const L = last.getTotalLength(), pt = last.getPointAtLength(L);
      svg.setAttribute('viewBox', `${pt.x - 30} ${pt.y - 10} 40 20`); } }

  function render(a, b) {
    el.innerHTML = ''; CUR = [a, b];
    // 名前の下の期間（画像と同じ書き方。その期間に出た節の数を添える）
    if ($('periodTxt')) $('periodTxt').textContent = periodLabel(a, b);
    const CROW = SHOW_CUBE && all.some(d => d.cube && d.cube.logo && LOGO_DATA[d.cube.logo]) ? +(qs.get('cuberow') || 26) : 0;   // 使用キューブの段の高さ
    const W = el.clientWidth || 900, H = 360 + CROW, OH = 52, BAND = 22, OGAP = +(qs.get('ogap') || 12);   // OGAP：年の枠と全期間の帯のあいだ（月の数字の行。年だけのときは空けておく）
    const m = { t: 22, r: 8, l: 48 };
    // 期間の帯は先に決める（月の帯のときは、帯の上に年の行を足すぶんグラフを少し低くする）
    const { unit, bands, step: ystep } = periodBands(a, b, W - m.l - m.r - (+(qs.get('padx') || 16)) - (+(qs.get('padr') || 16)));
    const YR = 4;   // グラフの下端（6.00 などの線）と年の枠のあいだに足すすき間。月でも年でも同じ
    const plotB = H - BAND - 14 - YR - CROW;   // グラフの下端（使用キューブの段の上）
    const bandY = plotB + 10 + YR + CROW;      // 期間の帯の上端
    const vis = all.filter(d => d.date >= a && d.date <= b);
    { const okv = vis.filter(d => d.final != null), g = okv.some((q, i) => i && (q.date - okv[i - 1].date) / 864e5 > GAP_DAYS);
      if (g !== VIEW_GAP) { VIEW_GAP = g; updateLegend(); } }
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H + OH + 10 + OGAP}`);
    const defs = svg.append('defs');
    const grad = defs.append('linearGradient').attr('id', 'gBrand').attr('gradientUnits', 'userSpaceOnUse')
      .attr('x1', m.l).attr('x2', W - m.r).attr('y1', 0).attr('y2', 0);
    grad.append('stop').attr('offset', 0).attr('stop-color', 'var(--color-brand-1)');
    grad.append('stop').attr('offset', 1).attr('stop-color', 'var(--color-brand-2)');

    const PADX = +(qs.get('padx') || 16);   // いちばん左の点とグラフの左端のあいだ（px）
    const CARDP = parseFloat(getComputedStyle(document.querySelector('.card')).paddingRight) || 0;
    const PADR = +(qs.get('padr') || (showPB ? Math.max(16, 36 - CARDP) : 16));   // 右の余白。PB の名札はこの外（カードの余白）まではみ出してよい。余白が狭いスマホでは、カードの外に出ない分だけ広げる
    const x = d3.scaleTime().domain([a, b]).range([m.l + PADX, W - m.r - PADR]);
    // 縦の範囲：「枠に収める」を選んだもの（表示しているものだけ）が全部入るように
    let vals = [];
    vis.forEach(d => {
      if (fitS && showDots) { let det = d.details.filter(v => v != null);
        if (!fitSW && det.length === d.details.length && det.length > 1) { const w = d3.max(det); det.splice(det.indexOf(w), 1); }   // Worst を除く（DNF があればそれが Worst）
        vals.push(...det); }
      if (fitA && (SIM || showFdots) && d.final != null) vals.push(d.final);
      if (SIM && showFdots && d.ref != null) vals.push(d.ref);   // 目隠しの参考 Average の点も収める
      if (fitMA && showMA && d.ma != null) vals.push(d.ma);
      if (fitSm && showSm && d.sm != null) vals.push(d.sm);
    });
    // 比べるもの（帯・ライバルの線）も、枠に収める（歯車で外せる）
    const cmpVals = [];
    if (fitCmp) {
      // メニューを開いている間は、全部の帯が入るように広げる（閉じると元に戻る）
      (CMP_OPEN && Object.keys(RANKS).length ? BAND_DEFS.map(d => bandRows(d[0])) : [RBAND]).forEach(rows =>
        rows.forEach(d => { if (d.lo != null && d.date >= a && d.date <= b) cmpVals.push(d.lo, d.hi); }));
      // ライバルの線は縦の範囲を決めるのに使わない（飛び出しても気にしない。2026-12-01）
      vals.push(...cmpVals);
    }
    if (!vals.length) vals = vis.map(d => d.final).filter(v => v != null);
    // 下（速いほう）は、表示しているものが全部入るように（Best や PB は切らない）。「枠に収める」で決まるのは上（遅いほう）だけ
    const shown = vis.flatMap(d => [showFdots || showLine ? d.final : null, ...(showDots ? d.details : []), showMA ? d.ma : null, showSm ? d.sm : null]).filter(v => v != null).concat(cmpVals);
    const lo = d3.min(shown.length ? shown : vals) || 0, hi = d3.max(vals) || 1;
    const dnfY = m.t;
    const y = YFIX ? d3.scaleLinear().domain([YFIX.lo, YFIX.hi]).range([plotB, m.t + 20])
                   : d3.scaleLinear().domain([Math.max(0, lo * 0.92), hi * 1.06]).nice().range([plotB, m.t + 20]);
    // 1分を超える範囲は、10進法ではなく時計の区切り（…10・15・20・30秒・1分）で刻む。固定していないときは範囲の端もその区切りにそろえる
    const clockY = useClock(y.domain()[1]);
    if (clockY && !YFIX) { const d0 = [Math.max(0, lo * 0.92), hi * 1.06], st = clockStep(d0[1] - d0[0]);
      y.domain([Math.floor(d0[0] / st) * st, Math.ceil(d0[1] / st) * st]); }
    CUR_Y = y.domain();
    const yStep = YFIX && YFIX.step ? YFIX.step : clockY ? clockStep(CUR_Y[1] - CUR_Y[0]) : 0;
    const yTicks = yStep ? d3.range(Math.ceil(CUR_Y[0] / yStep - 1e-9) * yStep, CUR_Y[1] + 1e-9, yStep) : null;
    const yTop = y.range()[1];

    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`)
      .call((yTicks ? d3.axisLeft(y).tickValues(yTicks) : d3.axisLeft(y).ticks(6)).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l - 6},0)`)
      .call((yTicks ? d3.axisLeft(y).tickValues(yTicks) : d3.axisLeft(y).ticks(6)).tickSize(0).tickFormat(fmt));

    // 期間ラベル（ここからここまで）
    const bg = svg.insert('g', ':first-child');
    const GAPPX = 6;
    const MONTH_FS = +(qs.get('mfs') || 9);   // 月の数字の大きさ
    GEOM = { W, right: W - m.r, bottom: bandY + BAND + (unit === 'month' ? MONTH_FS + 8 : 4) };
    if (document.body.classList.contains('static') && !IMG_BUSY) svg.attr('viewBox', `0 0 ${W} ${GEOM.bottom + 4}`).style('overflow', 'hidden');   // 動かない表示：画像と同じく期間の帯まで   // 画像で保存：グラフと期間の帯まで（全期間の帯とレンズは入れない）
    // 枠はいつも年につける。月の帯のときは、月の数字を枠の上の行に枠なしで並べる（枠の位置は年の帯のときと同じ）
    let boxBands = bands;
    if (unit === 'month') {
      bands.forEach(p => {
        const x0 = Math.max(x(p.s), m.l), x1 = Math.min(x(p.e), W - m.r), w = x1 - x0 - GAPPX;
        const t = String(p.s.getMonth() + 1);
        if (w < t.length * MONTH_FS * 0.6) return;   // 左端で欠けて入らない月は出さない
        bg.append('text').attr('x', x0 + GAPPX / 2 + w / 2).attr('y', bandY + BAND + MONTH_FS + 2).attr('text-anchor', 'middle')
          .attr('font-size', MONTH_FS).attr('fill', 'var(--color-text)').text(t);
      });
      boxBands = d3.timeYear.range(d3.timeYear.floor(a), b).map(s => ({ s, e: d3.timeYear.offset(s, 1) }));
    }
    // 年の目盛り（案3）：その年の始まりに1pxの縦線、右に年。枠の「ここからここまで」の誤解がない。
    // YT=tick：いつも目盛り。YT=mix（いまの基本）：1年の枠に「2026」が入らないときは目盛り。YT=box：いつも枠
    const YT = qs.get('yt') || 'mix';
    const yrPx = (x(d3.timeYear.offset(a, 1)) - x(a));
    const useTick = YT === 'tick' || (YT === 'mix' && yrPx - GAPPX < 30);   // mix：1年の枠に「2026」が入らなくなったら、'26 で粘らずに目盛りへ
    if (useTick) {
      const years = d3.timeYear.range(d3.timeYear.floor(a), b);
      const long = [1, 2, 5, 10].find(n => yrPx * n >= 36), short = [1, 2, 5, 10].find(n => yrPx * n >= 24) || 10;
      const step = long || short, fmt = long ? d3.timeFormat('%Y') : (d => "'" + d3.timeFormat('%y')(d));
      const ty = bandY + BAND / 2 + 4;
      const ticks = years.filter(y => x(y) >= m.l);
      ticks.forEach(y => {
        const lab = y.getFullYear() % step === 0;
        if (!lab && yrPx < 4) return;   // 年がとても細いときは、数字を書く年だけ線を引く
        bg.append('line').attr('x1', x(y) + .5).attr('x2', x(y) + .5).attr('y1', bandY + (lab ? 0 : 6)).attr('y2', bandY + BAND - (lab ? 0 : 6))
          .attr('stroke', lab ? 'var(--color-text-muted)' : 'var(--color-border)').attr('stroke-width', 1);
        if (lab) bg.append('text').attr('x', x(y) + 4).attr('y', ty).attr('font-size', 11).attr('fill', 'var(--color-text)').text(fmt(y));
      });
      // 左端：線が画面の外にある年は、線なしで年だけ（次の目盛りの手前に入るときだけ）
      const first = years[0], nextX = ticks.length ? x(ticks[0]) : W - m.r, lw = fmt(first).length * 6.5;
      if (x(first) < m.l && nextX - m.l >= lw + 10)
        bg.append('text').attr('x', m.l + 2).attr('y', ty).attr('font-size', 11).attr('fill', 'var(--color-text-muted)').text(fmt(first));
      boxBands = [];
    }
    // 年の文字の形は、いちばん広い枠の幅で1つに決めて全部の枠でそろえる
    const fullW = d3.max(boxBands, p => Math.min(x(p.e), W - m.r) - Math.max(x(p.s), m.l)) - GAPPX;
    const fmtY = fullW >= 30 ? d3.timeFormat('%Y') : fullW >= 16 ? (d => "'" + d3.timeFormat('%y')(d)) : null;
    boxBands.forEach((p, k) => {
      const x0 = Math.max(x(p.s), m.l), x1 = Math.min(x(p.e), W - m.r);
      const w = x1 - x0 - GAPPX;
      if (w < 8) return;
      let label = fmtY ? fmtY(p.s) : '';   // 狭い年の枠は「'26」
      if (label && w < label.length * 6.5) label = '';   // 端の欠けた帯に入りきらないときは出さない
      const ly = bandY + BAND / 2 + 4;
      if (STYLE === 'A') {
        bg.append('rect').attr('x', x0 + GAPPX / 2).attr('y', bandY).attr('width', w).attr('height', BAND)
          .attr('rx', 6).attr('fill', 'var(--color-surface-muted)');
      } else if (STYLE === 'B') {
        // 区切りの縦線だけ。期間の始まりに短い線、ラベルは中央
        if (x(p.s) >= m.l) bg.append('line').attr('x1', x(p.s)).attr('x2', x(p.s)).attr('y1', plotB + 8).attr('y2', plotB + 10 + BAND)
          .attr('stroke', 'var(--color-border-light)');
      } else if (STYLE === 'C') {
        // 期間ごとに、グラフの高さいっぱいの薄い縞（1つおき）
        if (k % 2 === 0) bg.append('rect').attr('x', x0).attr('y', m.t - 8).attr('width', x1 - x0).attr('height', plotB + 10 + BAND - (m.t - 8))
          .attr('fill', 'var(--color-surface-muted)');
      } else if (STYLE === 'D') {
        // 線だけの帯（ここからここまで）
        bg.append('path').attr('d', `M${x0 + GAPPX / 2},${plotB + 12}v6h${w}v-6`)
          .attr('fill', 'none').attr('stroke', 'var(--color-border)').attr('stroke-width', 1);
      }
      bg.append('text').attr('x', x0 + GAPPX / 2 + w / 2).attr('y', STYLE === 'D' ? ly + 6 : ly)
        .attr('text-anchor', 'middle').attr('font-size', 11).attr('fill', 'var(--color-text)').text(label);
    });

    const clip = 'clip' + Math.random().toString(36).slice(2);
    svg.append('clipPath').attr('id', clip).append('rect').attr('x', m.l).attr('y', 0).attr('width', W - m.l - m.r).attr('height', plotB + 4);
    const g = svg.append('g').attr('clip-path', `url(#${clip})`);
    const yc = v => v > y.domain()[1] ? yTop : v < y.domain()[0] ? y.range()[0] : y(v);   // はみ出したら上下の端に寄せる（点と DNF の×）
    // 線（移動平均・トレンド・ライバル・順位の帯・PB の階段）は端に寄せず、目盛りの範囲の外は描かない（2026-12-01）
    const lclip = 'lc' + Math.random().toString(36).slice(2);
    // 左右は「点を置く範囲の端で線を描き終える」（cutX）。線の丸い端が見えるように、枠は少しだけ広げておく（2026-12-01）
    const CAPW = 4;
    svg.append('clipPath').attr('id', lclip).append('rect').attr('x', x.range()[0] - CAPW).attr('y', yTop - 1).attr('width', x.range()[1] - x.range()[0] + CAPW * 2).attr('height', y.range()[0] - yTop + 2);
    const LCLIP = `url(#${lclip})`;
    // 使用キューブの段（2026-12-02）：グラフの下端と年の帯のあいだ。キューブを替えた節にだけ、その節の横位置へメーカーロゴを置く。
    // 重なったら新しいほうが上（あとから描く）。ロゴの後ろにカードと同じ色の台を敷き、古いロゴは「一部が隠れる」見え方にする。
    // 縮尺：節と節の間隔がロゴの幅より広ければ全部の持ち替えを出す。狭ければ CUBE_MIN 節以上続いたキューブだけ（短い持ち替えは飛ばし、前後が同じならつなぐ）
    if (CROW) {
      const D = +(qs.get('cubed') || 20), cy = plotB + (10 + YR + CROW) / 2, LH = D;   // ロゴは直径 D の白い円の中に
      const runs = [];
      ALL.filter(d => d.cube).forEach(d => { const r = runs[runs.length - 1];   // 「全期間の帯の始まり」より前も含めて数える（その時点で使っていたキューブを知るため）
        if (r && r.key === d.cube.key) { r.to = d.date; r.n++; } else runs.push({ key: d.cube.key, cube: d.cube, from: d.date, to: d.date, n: 1 }); });
      const wk = x(d3.timeDay.offset(a, 7)) - x(a);
      const th = wk >= D * 1.6 ? 1 : CUBE_MIN;
      const kept = [];
      runs.filter(r => r.n >= th).forEach(r => { const p = kept[kept.length - 1]; if (p && p.key === r.key) { p.to = r.to; p.n += r.n; } else kept.push(Object.assign({}, r)); });
      const fmtM = d3.timeFormat('%Y年%-m月');
      const cg = svg.append('g').attr('class', 'cube-row');
      // 左端が空かないように：見ている範囲の始まりの時点で使っていたキューブを、左端に置く。
      // しきい値で残ったキューブのうち、範囲の始まりより前から続いているもの。それがない（履歴の最初が短い持ち替えばかり）ときは、範囲の最初の節のキューブ
      if (!kept.some(r => r.from <= a) && vis.length && vis[0].cube && vis[0].cube.logo && !(kept.length && kept[0].from <= vis[0].date)) {
        const c = vis[0].cube; kept.unshift({ key: c.key, cube: c, from: a, to: vis[0].date, n: 1, edge: true });
      }
      kept.forEach((r, i) => {
        const nx = kept[i + 1];
        if (r.from > b || (nx && nx.from <= a)) return;   // 見ている範囲の外
        const L = r.cube.logo && LOGO_DATA[r.cube.logo]; if (!L) return;   // ロゴのないもの（その他・不明など）は空けておく
        // 白い円の台（ダークでも白）。ロゴは円に内接する範囲に収め、はみ出す部分（ロゴ自体の白地など）は円で切り抜く。
        // 重なったときは、新しい円がまわりに細いすき間（カードの色）をつけて古いロゴの上に乗る＝古いロゴは円に沿って隠れる
        const cx = Math.max(x(r.from), x.range()[0]), R = D / 2, FIT = +(qs.get('cubefit') || .74);
        const lh = Math.min(D * FIT, D * FIT / L.ar), lw = lh * L.ar;
        const cid = 'cc' + Math.random().toString(36).slice(2);
        defs.append('clipPath').attr('id', cid).append('circle').attr('cx', cx).attr('cy', cy).attr('r', R);
        const gg = cg.append('g').style('cursor', 'default');
        // ロゴに乗せたら：吹き出しに「ロゴ＋商品名」と使った期間、グラフにはその期間をうすく塗る
        // その期間（替えた節〜次に替える前の節）に出た節の数と、そのうちこのキューブを使った節の数。しきい値で省いた短い乗り換えも期間に含む
        const inSpan = ALL.filter(d => d.date >= r.from && d.date <= r.to), used = inSpan.filter(d => d.cube && d.cube.key === r.key).length;
        const pm = fmtM(r.from) === fmtM(r.to) && nx ? fmtM(r.from) : `${fmtM(r.from)}〜${nx ? fmtM(r.to) : ''}`;
        const when = r.edge ? '' : `${pm}（${used === inSpan.length ? used + '節' : inSpan.length + '節のうち' + used + '節'}）`;
        gg.on('mouseenter', ev => {
          if (PIN) return;
          // 塗る範囲は「節と節の中間」から「節と節の中間」まで。となりの節が遠い（お休み）ときは、半週ぶんで止める
          const k0 = ALL.findIndex(d => +d.date === +r.from), k1 = ALL.findIndex(d => +d.date === +r.to);
          const half = 3.5 * 864e5, pv = ALL[k0 - 1], nv = ALL[k1 + 1];
          const t0 = pv ? Math.max((+pv.date + +r.from) / 2, +r.from - half) : +r.from - half;
          const t1 = nv ? Math.min((+r.to + +nv.date) / 2, +r.to + half) : +r.to + half;
          const x0 = Math.max(x(new Date(t0)), x.range()[0] - 4), x1 = Math.min(x(new Date(t1)), x.range()[1] + 4);
          svg.selectAll('.cube-span').remove();
          if (!r.edge) svg.insert('rect', '.grid').attr('class', 'cube-span').attr('x', x0).attr('y', yTop).attr('width', Math.max(0, x1 - x0)).attr('height', plotB - yTop)
            .attr('fill', DARK ? '#fff' : '#000').attr('opacity', +(qs.get('spanop') || (DARK ? .03 : .018)));   // ごく薄く
          const tp = $('tip'); tp.innerHTML = `<div class="cube" style="margin-top:0">${cubeLogoTag(r.cube)}<span>${r.cube.name}</span></div>` + (when ? `<div class="cube-when">${when}</div>` : '');
          tp.style.display = 'block'; const tw = tp.offsetWidth;
          tp.style.left = (ev.clientX + 14 + tw > window.innerWidth - 8 ? ev.clientX - 14 - tw : ev.clientX + 14) + 'px'; tp.style.top = (ev.clientY + 14) + 'px';
        }).on('mouseleave', () => { svg.selectAll('.cube-span').remove(); if (!PIN) $('tip').style.display = 'none'; });
        gg.append('circle').attr('cx', cx).attr('cy', cy).attr('r', R + 1.5).attr('fill', 'var(--card)');   // すき間
        gg.append('circle').attr('cx', cx).attr('cy', cy).attr('r', R).attr('fill', DARK ? '#' + (qs.get('cubebg') || 'c9cdd2') : '#fff')   /* ロゴの PNG は背景が透明。円の色はここで決める。ダークは白だとまぶしいので少し落とした灰色 */.attr('stroke', DARK ? 'none' : 'var(--color-border-light)').attr('stroke-width', .75);
        gg.append('image').attr('href', L.u).attr('x', cx - lw / 2).attr('y', cy - lh / 2).attr('width', lw).attr('height', lh).attr('clip-path', `url(#${cid})`);
        // 場所に余裕があれば、ロゴの右に商品名（次のロゴまでに収まるときだけ。切り詰めはしない）
        if (CUBE_NAME) {
          const tx = cx + R + 5, nxX = nx && nx.from <= b ? Math.max(x(nx.from), x.range()[0]) - R - 8 : W - m.r;
          const tt = gg.append('text').attr('x', tx).attr('y', cy + 4).attr('font-size', 11).attr('fill', 'var(--color-text-muted)').text(r.cube.name);
          if (tx + tt.node().getComputedTextLength() > nxX) tt.remove();
        }
      });
    }
    // 線のデータを、点を置く範囲の左右の端で切りそろえる。端をまたぐ区間は、端の位置の値を直線でおぎなう（step は階段なので前の値のまま）
    const XA = x.invert(x.range()[0]), XB = x.invert(x.range()[1]);
    const cutX = (rows, keys, step) => {
      const out = [], lerp = (p, q, t) => { const o = { date: new Date(+p.date + (q.date - p.date) * t) };
        keys.forEach(k => { o[k] = step || p[k] == null || q[k] == null ? p[k] : p[k] + (q[k] - p[k]) * t; }); return o; };
      for (let i = 0; i < rows.length; i++) {
        const d = rows[i], prev = rows[i - 1], inR = d.date >= XA && d.date <= XB;
        if (prev) {
          if (prev.date < XA && d.date > XA) out.push(lerp(prev, d, (XA - prev.date) / (d.date - prev.date)));
          if (prev.date < XB && d.date > XB) { out.push(lerp(prev, d, (XB - prev.date) / (d.date - prev.date))); }
        }
        if (inR) out.push(d);
      }
      return out;
    };
    // 順位の帯：薄い塗りだけ（線は引かない）。メニューを開いている間は、全部の帯と境目の線をうすく出す
    const bandModes = CMP_OPEN && Object.keys(RANKS).length ? BAND_DEFS.map(d => d[0]) : (RBAND.length ? [BANDSET.mode] : []);
    const bandG = svg.insert('g', '.grid').attr('clip-path', `url(#${clip})`);   // 目盛りの線より後ろ
    bandModes.forEach(mode => {
      const bv = cutX(bandRows(mode).filter(d => d.date >= d3.timeDay.offset(a, -21) && d.date <= d3.timeDay.offset(b, 21)), ['lo', 'hi']);
      const st = bandStyle(mode);
      bandG.append('path').datum(bv).attr('d', d3.area().defined(d => d.lo != null).x(d => x(d.date)).y0(d => y(d.hi)).y1(d => y(d.lo)).curve(d3.curveMonotoneX)).attr('clip-path', LCLIP)
        .attr('data-band', mode).attr('data-part', 'fill').style('fill', st.fill);
      for (const k of ['lo', 'hi']) bandG.append('path').datum(bv).attr('d', d3.line().defined(d => d.lo != null).x(d => x(d.date)).y(d => y(d[k])).curve(d3.curveMonotoneX)).attr('clip-path', LCLIP)
        .attr('fill', 'none').attr('stroke-width', 1).attr('data-band', mode).attr('data-part', k).style('stroke', st[k]);
    });
    { const f = CMP_OPEN && BHOVER ? BHOVER : BANDSET.mode;   // 濃い帯を前に、線は塗りより前に
      bandG.selectAll(`[data-band="${f}"][data-part="fill"]`).raise(); bandG.selectAll('[data-part=lo],[data-part=hi]').raise(); bandG.selectAll(`[data-band="${f}"][data-part=lo],[data-band="${f}"][data-part=hi]`).raise(); }

    if (showDots) {
      vis.forEach(d => { const ex = excluded(d.details); d.details.forEach((v, i) => {
        if (v == null) {
          drawX(g, x(d.date), dnfY, 'var(--ink-dot)', 1.5, Math.min(1, (ex.has(i) ? OP_EXCL : OP_SINGLE) * X_INK));
        } else {
          g.append('circle').attr('cx', x(d.date)).attr('cy', yc(v)).attr('r', DOT_R).attr('fill', 'var(--ink-dot)').attr('opacity', ex.has(i) ? OP_EXCL : OP_SINGLE);
        }
      }); });
    }
    const ok = vis.filter(d => d.final != null);
    for (let i = 1; i < ok.length; i++) {
      const p = ok[i - 1], q = ok[i];
      const gap = (q.date - p.date) / 864e5 > GAP_DAYS;
      // 休みの破線は「Ao5 の線」を消しても、ほかの線（移動平均・なめらかな線）が出ていれば残す。線を全部消したら消える
      if (!showLine && !(gap && GAP_ALWAYS && (showMA || showSm))) continue;
      g.append('line').attr('x1', x(p.date)).attr('y1', yc(p.final)).attr('x2', x(q.date)).attr('y2', yc(q.final))
        .attr('stroke', 'url(#gBrand)').attr('stroke-width', 1).attr('stroke-linecap', 'round')
        .attr('stroke-dasharray', gap ? '3 4' : null).attr('opacity', gap ? .35 : .45);
    }
    if (showFdots && !SIM) ok.forEach(d => g.append('circle').attr('cx', x(d.date)).attr('cy', yc(d.final)).attr('r', DOT_R)
      .attr('fill', 'url(#gBrand)').attr('opacity', OP_FINAL));
    if (SIM) {   // 目隠し：Result の点はいつも（Single のベストに重なる）。参考の Average は白抜きの丸で、チップで出し入れ
      if (showDots) ok.forEach(d => g.append('circle').attr('cx', x(d.date)).attr('cy', yc(d.final)).attr('r', DOT_R).attr('fill', 'url(#gBrand)').attr('opacity', OP_FINAL));
      if (showFdots) vis.filter(d => d.ref != null).forEach(d => g.append('circle').attr('cx', x(d.date)).attr('cy', yc(d.ref)).attr('r', DOT_R - .75)
        .attr('fill', 'var(--card)').attr('stroke', 'url(#gBrand)').attr('stroke-width', 1.5).attr('opacity', .8));
    }
    // 移動平均（主役）。空白の前後は数え直すのでつながない
    let seg = [];
    const flush = () => { seg = cutX(seg, ['ma']); if (showMA && seg.length > 1) g.append('path').datum(seg)
      .attr('d', d3.line().x(d => x(d.date)).y(d => y(d.ma)).curve(d3.curveMonotoneX)).attr('clip-path', LCLIP)
      .attr('fill', 'none').attr('stroke', 'url(#gBrand)').attr('stroke-width', 3).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
      seg = []; };
    ok.forEach((d, i) => { if (i && (d.date - ok[i - 1].date) / 864e5 > GAP_DAYS) flush(); seg.push(d); });
    flush();
    if (showSm) {
      let ss = [];
      const fl = () => { ss = cutX(ss, ['sm']); if (ss.length > 1) g.append('path').datum(ss)
        .attr('d', d3.line().x(d => x(d.date)).y(d => y(d.sm)).curve(d3.curveMonotoneX)).attr('clip-path', LCLIP)
        .attr('fill', 'none').attr('stroke', 'var(--trend)').attr('stroke-width', 2.5).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round').attr('opacity', .85);
        ss = []; };
      ok.forEach((d, i) => { if (i && (d.date - ok[i - 1].date) / 864e5 > GAP_DAYS) fl(); ss.push(d); });
      fl();
    }
    // ライバル・目標：その人の移動平均の線だけ。名前はグラフに重ねず、凡例の2行目に出す（2026-12-01。5人になると線の端が名前で埋まるため）
    shownRivals().forEach(rv => {
      const rows = (RIVROWS[rv.uid] || []).filter(d => d.ma != null); if (!rows.length) return;
      let ss = [];
      const fl = () => { ss = cutX(ss, ['ma']); if (ss.length > 1) g.append('path').datum(ss)
        .attr('d', d3.line().x(d => x(d.date)).y(d => y(d.ma)).curve(d3.curveMonotoneX)).attr('clip-path', LCLIP)
        .attr('fill', 'none').attr('stroke', rv.color).attr('stroke-width', +(qs.get('rivw') || 1)).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round').attr('opacity', .85);
        ss = []; };
      rows.forEach((d, i) => { if (i && (d.date - rows[i - 1].date) / 864e5 > GAP_DAYS) fl(); ss.push(d); });
      fl();
    });
    // 自己ベスト。オフ：最新の Single と Average だけ強調し、過去の更新は小さな点。オン：更新の歴史を階段で結ぶ
    const INK = 'var(--color-text-strong)';
    const tags = svg.append('g');   // 名札はグラフの枠で切らない（カードの右の余白まで使う）
    const lastDate = all.length ? all[all.length - 1].date : b;
    // 白い芯は Average PB（最終記録の PB）の印。Single には付けない
    // オフ：過去の更新は小さな点（Single は黒、Average は白）。最新の Single だけ黒い点（6px）、最新の Average は過去と同じ白い芯
    // オン：更新をすべて同じ大きさの点にして階段の線で結ぶ（白いふちなし。線は点の中へそのまま入る）。右端に名札
    const WHITE_ON = qs.get('pbwhite') !== '0';   // オンのときも白い芯を残すか
    const dot = (cx, cy, r, fill) => g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', r).attr('fill', fill);
    // 最新の PB の右に数値を添える。使えるのは「最新の PB の点の右」から「右端の名札が終わるところ」まで
    const measure = (t, size, bold) => { const el = tags.append('text').attr('font-size', size).attr('font-weight', bold ? 'bold' : null).text(t);
      const w = el.node().getComputedTextLength(); el.remove(); return w; };
    const halo = el => el.attr('stroke', 'var(--card)').attr('stroke-width', 3).attr('paint-order', 'stroke').attr('stroke-linejoin', 'round');
    const placed = [];   // 2つの数値が上下に重ならないように
    const freeY = y0 => { let y = y0; for (const p of placed) if (Math.abs(y - p) < 18) y = p + 18; placed.push(y); return y; };
    // 名札は Ao5・Mo3 の略称のまま（2026-12-01。Average だと右の余白に収まりにくく、略称のほうが厳密）。
    // ベストで決める形式（いまの目隠し Bo3 など）は緑の PB が Single PB と同じ値になるので出さない。目隠し Bo5 は参考の Ao5 の PB
    [[PB_S, INK, 'Single', 'Single'], [SIM ? PB_R : (AVG_LABEL === 'Best' ? [] : PB_A), 'url(#gBrand)', SIM ? 'Ao5' : AVG_LABEL, AVG_FULL]].forEach(([list, col, name, full]) => {   // 目隠しは Result＝Single のベストなので PB は Single だけ
      if (!list.length || (SINGLE_ONLY && col === INK)) return;
      const cur = list[list.length - 1], isS = col === INK;
      const solid = isS ? INK : 'var(--color-brand-1)';
      if (showPB) {
        const pts = cutX(list.concat([{ date: lastDate, v: cur.v }]), ['v'], true);
        var stepPath = g.append('path').datum(pts).attr('d', d3.line().x(p => x(p.date)).y(p => y(p.v)).curve(d3.curveStepAfter)).attr('clip-path', LCLIP)
          .attr('fill', 'none').attr('stroke', col).attr('stroke-width', PB_LINE).attr('opacity', .8);
        list.forEach(p => { const cx = x(p.date), cy = yc(p.v);
          dot(cx, cy, DOT_R, col);
          if (WHITE_ON && !isS) dot(cx, cy, PB_PAST / 2, 'var(--card)'); });
      } else {
        if (!(isS ? showDots : showFdots)) return;   // PB オフの印は点の仲間。その点を消したら一緒に消える
        list.forEach(p => { const cx = x(p.date), cy = yc(p.v);
          if (isS && p === cur) dot(cx, cy, DOT_R, INK);
          else if (SIM && !isS) dot(cx, cy, p === cur ? DOT_R : PB_PAST / 2, p === cur ? 'url(#gBrand)' : 'var(--color-brand-1)');   // 目隠しの Average は白抜きの丸なので、最新は塗りつぶし、過去は緑の小さな点
          else dot(cx, cy, PB_PAST / 2, isS ? INK : 'var(--card)'); });
      }
      // 数値と名札
      const cx = x(cur.date), cy = yc(cur.v), tagX = x(lastDate) + 8;
      const tagW = measure(name, 11);
      const inView = cur.date >= a && cur.date <= b;
      const x0 = cx + DOT_R + 6, room = tagX + tagW - x0;   // 数値を置ける幅
      const num = fmt(cur.v), nw = measure(num, 11, true);
      // 数値は文字だけ（太字、白いふちで点や線と重なっても読める）。オフは名札がないので右端まで、オンは名札の手前まで使う
      const fits = inView && (showPB ? tagX - x0 >= nw + 6 : room >= nw);
      const left = !fits && inView && cx - DOT_R - 6 - nw > m.l;   // 右に置けないとき（いちばん新しい節が自己ベストなど）は、点の左に出す
      if (fits || left) halo(tags.append('text').attr('x', left ? cx - DOT_R - 6 : x0).attr('text-anchor', left ? 'end' : null).attr('y', freeY(cy)).attr('dy', '0.35em')
        .attr('font-size', 11).attr('font-weight', 'bold').attr('fill', solid)).text(num);
      // オン：右端の名札はいつも同じ場所に
      if (showPB && !SINGLE_ONLY) halo(tags.append('text').attr('x', tagX).attr('y', cy).attr('dy', '0.35em').attr('font-size', 11).attr('fill', solid)).text(name);
    });
    // 帯とライバルの名前（白いふちで、線や点と重なっても読める）
    // 帯の名前はグラフに出さない（凡例にあるので。2026-12-01）
    if (showFdots && !SIM) vis.filter(d => d.final == null && !d.noAvg).forEach(d => drawX(g, x(d.date), dnfY, 'url(#gBrand)', 2, Math.min(1, OP_FINAL * X_INK)));

    // 全部消したときのひとこと
    if (!showDots && !showFdots && !showLine && !showMA && !showSm && !showPB) {
      const cx = (m.l + W - m.r) / 2, cy = (m.t + plotB) / 2;
      svg.append('text').attr('x', cx).attr('y', cy).attr('text-anchor', 'middle').attr('font-size', 15)
        .attr('fill', 'var(--color-text)').text('白面完成！');
    }
    // ホバー
    const tip = $('tip');
    unpin();
    const cross = svg.append('line').attr('y1', m.t - 6).attr('y2', plotB).attr('stroke', 'var(--color-border)').attr('stroke-dasharray', '2 3').style('display', 'none');
    svg.append('rect').attr('x', m.l).attr('y', 0).attr('width', W - m.l - m.r).attr('height', plotB).attr('fill', 'transparent')
      .on('mousemove', ev => {
        if (!vis.length || PIN) return;   // 固定している間は動かさない
        const [mx] = d3.pointer(ev);
        const t = x.invert(mx);
        const d = vis.reduce((best, r) => Math.abs(r.date - t) < Math.abs(best.date - t) ? r : best, vis[0]);
        cross.attr('x1', x(d.date)).attr('x2', x(d.date)).style('display', null);
        tip.style.display = 'block';
        tip.style.left = (ev.clientX + 14) + 'px'; tip.style.top = (ev.clientY + 14) + 'px';
        tip.innerHTML = tipHTML(d); tip.dataset.cid = d.cid;
      })
      .on('mouseleave', () => { if (PIN) return; cross.style('display', 'none'); tip.style.display = 'none'; })
      // クリックで固定（もう一度同じ節をクリックすると外れる）。固定している間は文字を選んでコピーできる
      .on('click', ev => {
        if (!vis.length) return;
        const t = x.invert(d3.pointer(ev)[0]);
        const d = vis.reduce((best, r) => Math.abs(r.date - t) < Math.abs(best.date - t) ? r : best, vis[0]);
        if (PIN && PIN === d.cid) { unpin(); return; }
        pinAt(d);
        ev.stopPropagation();
      });
    // 固定した節に吹き出しを出す（位置はその節の点の右下）。矢印キーで前後の節へ（参加していない節は飛ばす＝記録のある節だけを順にたどる）
    function pinAt(d) {
      PIN = d.cid; CROSS = cross;
      cross.attr('x1', x(d.date)).attr('x2', x(d.date)).style('display', null);
      tip.innerHTML = tipHTML(d); tip.classList.add('pinned'); tip.style.display = 'block';
      const pt = svg.node().createSVGPoint(); pt.x = x(d.date); pt.y = d.final != null ? yc(d.final) : dnfY;
      const sp = pt.matrixTransform(svg.node().getScreenCTM());
      const tw = tip.offsetWidth, left = sp.x + 14 + tw > window.innerWidth - 8 ? sp.x - 14 - tw : sp.x + 14;   // 右にはみ出すなら左に出す
      tip.style.left = left + 'px'; tip.style.top = (sp.y + 14) + 'px';
      tip.querySelector('.x').onclick = unpin;
    }
    PINMOVE = dir => {
      const k = vis.findIndex(r => r.cid === PIN);
      if (k < 0) return;
      const n = vis[k + dir];
      if (n) pinAt(n);
    };

    // 全期間の縮小版とドラッグでの範囲選択（すりガラスの枠＝レンズ）   // 全期間の帯は左右ともカードの余白いっぱい（2026-12-01。右だけ 8px 狭かったのをそろえた）
    const G = 12, T = 4, R = LENS_R;                 // つまみの幅、上下の枠の太さ、角の丸み
    // 全期間の帯はカードの幅いっぱい（y軸の目盛りの下も使う）
    const xFull = d3.scaleTime().domain(ext).range([G, W - G]);
    const oy0 = H + 4 + OGAP, oy1 = H + OH + OGAP;
    const fin = all.filter(d => d.ma != null);
    const oy = d3.scaleLinear().domain(d3.extent(fin, d => d.ma)).range([oy1 - 10, oy0 + 10]);
    const ovLine = d3.line().x(d => xFull(d.date)).y(d => oy(d.ma));
    const og = svg.append('g');
    if (OV === 'A') og.append('rect').attr('x', 0).attr('y', oy0).attr('width', W - m.l - m.r).attr('height', OH - 4)
      .attr('fill', 'var(--color-surface-muted)').attr('rx', R);
    else if (OV === 'B') og.append('line').attr('x1', G).attr('x2', W - G).attr('y1', oy1 - 4).attr('y2', oy1 - 4)
      .attr('stroke', 'var(--color-border-light)');
    else og.append('rect').attr('x', 0.5).attr('y', oy0 + 0.5).attr('width', W - 1).attr('height', OH - 5)
      .attr('fill', 'var(--card)').attr('stroke', OV === 'N' ? 'none' : 'var(--color-border-lighter)').attr('rx', R);   // N = 帯の外枠なし
    // 休んだ期間（8週以上）で線を切る。途絶えているのか、悪くなっているのかを見分けられるように
    const ovSegs = []; fin.forEach((d, k) => { if (!k || (d.date - fin[k - 1].date) / 864e5 > GAP_DAYS) ovSegs.push([]); ovSegs[ovSegs.length - 1].push(d); });
    ovSegs.forEach(sg => og.append('path').datum(sg).attr('d', ovLine)
      .attr('fill', 'none').attr('stroke', 'var(--color-text)').attr('stroke-opacity', .55).attr('stroke-width', 1.2));
    // 線の両端と、1節だけの参加に同じ点を置く（途切れ目と孤立した参加が見えるように）
    const ovDots = ovSegs.flatMap(sg => sg.length === 1 ? [sg[0]] : [sg[0], sg[sg.length - 1]]);
    ovDots.forEach(d => og.append('circle').attr('cx', xFull(d.date)).attr('cy', oy(d.ma)).attr('r', 2)
      .attr('fill', 'var(--color-text)').attr('fill-opacity', .7));

    const rr = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${w - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${h - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
    const uid = Math.random().toString(36).slice(2);
    defs.append('filter').attr('id', 'fb' + uid).attr('x', '-5%').attr('y', '-50%').attr('width', '110%').attr('height', '200%')
      .append('feGaussianBlur').attr('stdDeviation', 2.2);
    const ringPath = defs.append('clipPath').attr('id', 'ring' + uid).append('path').attr('clip-rule', 'evenodd');
    // 枠の部分だけ、下の線をぼかして見せる（すりガラス）
    const frost = og.append('g').attr('class', 'lens-part').attr('clip-path', `url(#ring${uid})`).style('pointer-events', 'none');
    frost.append('rect').attr('x', 0).attr('y', oy0 - 2).attr('width', W).attr('height', OH + 4).attr('fill', 'var(--card)').attr('opacity', .6);
    ovSegs.forEach(sg => frost.append('path').datum(sg).attr('d', ovLine).attr('filter', `url(#fb${uid})`)
      .attr('fill', 'none').attr('stroke', 'var(--color-text)').attr('stroke-opacity', .8).attr('stroke-width', 2.5));
    ovDots.forEach(d => frost.append('circle').attr('cx', xFull(d.date)).attr('cy', oy(d.ma)).attr('r', 2.6)
      .attr('fill', 'var(--color-text)').attr('fill-opacity', .8).attr('filter', `url(#fb${uid})`));
    frost.append('rect').attr('x', 0).attr('y', oy0 - 2).attr('width', W).attr('height', OH + 4)
      .attr('fill', 'url(#gBrand)').attr('opacity', .22);
    const lens = og.append('g').attr('class', 'lens-part').style('pointer-events', 'none');
    // レンズのふちの線は引かない（すりガラスの色と白い縦線だけで見せる）
    const outer = lens.append('path').attr('fill', 'none').attr('stroke', 'none');
    const inner = lens.append('path').attr('fill', 'none').attr('stroke', 'var(--lens-inner)')   // 白い地では白いハイライト。暗い地ではごく薄く（はっきりした線にならないように）
     .attr('stroke-opacity', .95).attr('stroke-width', 1);
    const grips = [0, 1].map(() => lens.append('g'));
    grips.forEach(gg => { gg.append('line').attr('class', 'lens-grip'); gg.append('line').attr('class', 'lens-grip'); });
    const hh = OH - 4;
    function placeLens(x0, x1) {
      const o = rr(x0 - G, oy0, x1 - x0 + 2 * G, hh, R);
      const i = rr(x0, oy0 + T, Math.max(x1 - x0, 2), hh - 2 * T, Math.max(R - T, 2));
      ringPath.attr('d', o + i);
      outer.attr('d', o); inner.attr('d', i);
      [x0 - G / 2, x1 + G / 2].forEach((cx, k) => {
        grips[k].selectAll('line').attr('y1', oy0 + hh / 2 - 6).attr('y2', oy0 + hh / 2 + 6)
          .attr('x1', (d, j) => cx + (j ? 1.5 : -1.5)).attr('x2', (d, j) => cx + (j ? 1.5 : -1.5));
      });
    }

    const brush = d3.brushX().extent([[G, oy0], [W - G, oy1]]).handleSize(2 * G)
      .on('brush', ev => { if (ev.selection) placeLens(ev.selection[0], ev.selection[1]); })
      .on('end', ev => {
        if (!ev.sourceEvent || !ev.selection) return;
        const [p, q] = ev.selection.map(xFull.invert);
        document.querySelectorAll('#ranges .btn').forEach(bt => bt.classList.remove('on'));
        render(p, q);
      });
    const bgSel = og.append('g').attr('class', 'brush-wrap').call(brush);
    bgSel.call(brush.move, [xFull(a), xFull(b)]);
    LENS = { bgSel, brush, xFull };
    lens.raise();

    // 帯の位置（光と白い帯を重ねるため）
    window.stripGeom = { top: oy0, h: OH - 4, L: W, R };
  }
}

document.querySelectorAll('#ranges .btn').forEach(bt => bt.onclick = () => {
  document.querySelectorAll('#ranges .btn').forEach(x => x.classList.remove('on'));
  bt.classList.add('on'); rangeMonths = +bt.dataset.m; saveRange(rangeMonths); draw(true);
});
$('showMA').classList.toggle('on', showMA); $('showSm').classList.toggle('on', showSm);
$('showMA').onclick = () => { showMA = !showMA; $('showMA').classList.toggle('on', showMA); draw(); };
$('showFdots').classList.toggle('on', showFdots);
$('showFdots').onclick = () => { showFdots = !showFdots; $('showFdots').classList.toggle('on', showFdots); draw(); };
$('showPB').classList.toggle('on', showPB);
$('showPB').onclick = () => { showPB = !showPB; $('showPB').classList.toggle('on', showPB); draw(); };
$('showSm').onclick = () => { showSm = !showSm; $('showSm').classList.toggle('on', showSm); draw(); };
$('showLine').classList.toggle('on', showLine);
$('showLine').onclick = () => { showLine = !showLine; $('showLine').classList.toggle('on', showLine); draw(); };
$('showDots').onclick = () => { showDots = !showDots; $('showDots').classList.toggle('on', showDots); draw(); };
window.addEventListener('resize', () => { fitTitle(); draw(); });   // 画面の幅が変わったら描き直す（アニメーションなし）
$('gearBtn').onclick = ev => { ev.stopPropagation(); $('gearPop').classList.toggle('hide'); };
document.addEventListener('click', ev => { if (ev.target.isConnected && !ev.target.closest('.gear-wrap')) $('gearPop').classList.add('hide'); });   // 中身を描き直して外れた要素は「外側」と数えない
$('startSel').onchange = () => {
  const v = $('startSel').value;
  if (v === 'other') { $('monthSel').classList.remove('hide'); return; }
  changeStart(v ? new Date(+v) : null);
};
$('monthSel').onchange = () => changeStart(new Date(+$('monthSel').value));
$('startReset').onclick = () => changeStart(null);
// 帯の始まりを変えたときのアニメーション（書き直し版）
//  A（?pulse=A、初期設定）
//   1. ためる：光の芯（いちばん濃いところ）は左端にとどまり、光の広がりだけがイーズで右端まで伸びる
//   2. 抜ける：芯がイーズで右へ動き、右端を越えて出ていく。芯の左側の光は尾としてついていき、最後は全部右へ抜ける
//  B（?pulse=B）：1 と 2 のあいだに「満ちる」を挟む。濃いところが右へ侵食していき、帯全体が一瞬濃くなってから抜ける
//  どちらも、芯から少し遅れて左から順に新しい表示へ切り替わる。全期間の帯の部分だけ、古い表示と新しい表示の間に隙間を置く
const PULSE = (qs.get('pulse') || 'B').toUpperCase();   // B に決定（A は ?pulse=A で見られるが、もう手を入れない）
// Average of 5 のとき、平均から外れる最速と最遅の位置（DNF は最遅として扱う）。5回でなければ外さない
function excluded(det) {
  if (SIM) return new Set();   // 目隠しは Result が Single のベストなので、外れた記録を薄くしない
  if (det.length !== 5) return new Set();
  let lo = -1, hi = -1;
  det.forEach((v, i) => {
    if (v != null && (lo < 0 || v < det[lo])) lo = i;
  });
  const dnf = det.findIndex(v => v == null);
  if (dnf >= 0) hi = dnf;
  else det.forEach((v, i) => { if (i !== lo && (hi < 0 || v > det[hi])) hi = i; });
  return new Set([lo, hi].filter(i => i >= 0));
}
const SLOW = +(qs.get('slow') || 1);   // 確認用のスロー再生。住所に &slow=10 を付けると10倍ゆっくり
const LENS_DELAY = 0 * SLOW;        // 切り替わりが終わってから、新しいレンズが現れはじめるまで
const LENS_FADE = 500 * SLOW;       // 新しいレンズがふわっと現れる時間
const PULSE_MS = (PULSE === 'B' ? 700 : 550) * SLOW;   // 光の時間
const SWAP_LAG = 210 * SLOW;        // 濃いところの左端から、切り替わりの境目が遅れる時間
const SWAP_GAP = 75;                // 全期間の帯での、古い表示と新しい表示の間の隙間（px）
const LIGHT = .35;                  // 光の濃さ
const SHOW_LIGHT = false;           // 光の帯を出すか（いまはスピナーに置き換え）
// スピナーの時間（角度は、欠けが真上にある向きを 0 度とした絶対的な向き）
//  ずっと速く回っていたものが -90度の向きで見えはじめ、そこから一様に減速して +360度に着地する（等減速。最後にぴたりと止まる）
//  見え方：-90度と+360度で透明、+180度（約368ms）でいちばん濃い
const SPIN_START = -90, SPIN_END = 360;
const SPIN_C = 1000 * SLOW;         // +360度に着地する時刻（＝スピナーの長さ）
const spinDeg = ms => { const t = Math.min(1, Math.max(0, ms / SPIN_C)); return SPIN_START + (SPIN_END - SPIN_START) * (1 - (1 - t) * (1 - t)); };
const spinTimeAt = deg => SPIN_C * (1 - Math.sqrt(1 - (deg - SPIN_START) / (SPIN_END - SPIN_START)));   // その角度に来る時刻
const SPIN_PEAK_DEG = 180;           // いちばん濃くなる向き
function spinAt(ms) {
  // 濃さは角度で決める：-90度と+360度で透明、+180度でいちばん濃い。濃くなるときも薄くなるときもイーズをかける
  // 角度は前半ほど速く進むので、現れるのは速く（スッと）、消えるのはゆっくり（なめらか）になる
  const deg = spinDeg(ms);
  const op = deg <= SPIN_PEAK_DEG
    ? d3.easeCubicInOut((deg - SPIN_START) / (SPIN_PEAK_DEG - SPIN_START))
    : d3.easeCubicInOut((SPIN_END - deg) / (SPIN_END - SPIN_PEAK_DEG));
  return { deg, op };
}
function changeStart(d) {
  const chart = $('chart');
  const oldSvg = chart.querySelector('svg');
  const g = window.stripGeom;
  saveStart(d); applyStart(); draw();
  if (!oldSvg || !g) return;
  const newSvg = chart.querySelector('svg');
  // 新しいレンズはいったん隠す。古いレンズは古い表示といっしょに、光に紛れて消えていく
  const lensParts = d3.select(newSvg).selectAll('.lens-part').style('opacity', 0);
  const old = document.createElement('div');
  old.className = 'swap-old';
  old.appendChild(oldSvg);
  // 古いレンズだけは、光のいちばん濃いところが通り過ぎるときに削る（古いグラフより少し早く）
  const OS = d3.select(oldSvg), ovb = oldSvg.getAttribute('viewBox').split(' ').map(Number);
  const olg = OS.select('defs').append('linearGradient').attr('id', 'oldLensGrad').attr('gradientUnits', 'userSpaceOnUse').attr('y1', 0).attr('y2', 0);
  olg.append('stop').attr('offset', 0).attr('stop-color', '#000');
  olg.append('stop').attr('offset', 1).attr('stop-color', '#fff');
  OS.select('defs').append('mask').attr('id', 'oldLensMask').attr('maskUnits', 'userSpaceOnUse')
    .attr('x', -50).attr('y', 0).attr('width', ovb[2] + 100).attr('height', ovb[3])
    .append('rect').attr('x', -50).attr('y', 0).attr('width', ovb[2] + 100).attr('height', ovb[3]).attr('fill', 'url(#oldLensGrad)');
  OS.selectAll('.lens-part').attr('mask', 'url(#oldLensMask)');
  chart.appendChild(old);
  const svgNS = 'http://www.w3.org/2000/svg';
  const fx = document.createElementNS(svgNS, 'svg');
  fx.setAttribute('viewBox', newSvg.getAttribute('viewBox')); fx.setAttribute('class', 'swap-fx');
  chart.appendChild(fx);
  const F = d3.select(fx), defs = F.append('defs');
  defs.append('clipPath').attr('id', 'fxclip').append('rect').attr('x', 0).attr('y', g.top).attr('width', g.L).attr('height', g.h).attr('rx', g.R);
  // グラデーション：尾(0) → 濃いところの左端 → 濃いところの右端 → 先端(0)
  const pg = defs.append('linearGradient').attr('id', 'fxpg').attr('gradientUnits', 'userSpaceOnUse').attr('y1', 0).attr('y2', 0);
  const sTail = pg.append('stop').attr('offset', 0).attr('stop-color', '#0096af');
  const sC0 = pg.append('stop').attr('offset', 0).attr('stop-color', '#0096af').attr('stop-opacity', LIGHT);
  const sC1 = pg.append('stop').attr('offset', 0).attr('stop-color', '#0096af').attr('stop-opacity', LIGHT);
  pg.append('stop').attr('offset', 1).attr('stop-color', '#0096af').attr('stop-opacity', 0);
  const light = F.append('g').attr('clip-path', 'url(#fxclip)').append('rect').attr('y', g.top).attr('height', g.h).attr('fill', 'url(#fxpg)')
    .style('display', SHOW_LIGHT ? null : 'none');   // 光の帯は使わない（動きの計算だけ、切り替わりとレンズの削りに使う）
  // 欠けた円（スピナー）：全期間の帯の真ん中で、エンジンをふかすように一回転する
  //  0ms：透明・-90度の向きで現れはじめる → A：+60度ほどでほぼ見えきる（一瞬）
  //  → B：+180度で速さが最大 → C：急に減速して +360度へふわっと着地。B のあとは少しずつ透明になり、C で消える
  const SP_R = 13, SP_W = 4, SP_GAP = 46;          // 半径、線の太さ、欠けている角度
  const cx = g.L / 2, cy = g.top + g.h / 2;          // 回転の中心は「円の中心」（形の見た目の中心ではない）
  const spin = F.append('g').style('opacity', 0);
  const spinInner = spin.append('g');
  const lerpC = d3.interpolateRgb('#009678', '#0096af');   // 線に沿って緑 → ターコイズ
  const SEG = 72, a0 = -90 + SP_GAP / 2, a1 = 270 - SP_GAP / 2;   // 欠けが上に来る向きを基準に描く
  const pt = deg => [cx + SP_R * Math.cos(deg * Math.PI / 180), cy + SP_R * Math.sin(deg * Math.PI / 180)];
  for (let k = 0; k < SEG; k++) {
    const d0 = a0 + (a1 - a0) * k / SEG, d1 = a0 + (a1 - a0) * Math.min(1, (k + 1.15) / SEG);
    const [x0, y0] = pt(d0), [x1, y1] = pt(d1);
    spinInner.append('path').attr('d', `M${x0},${y0}A${SP_R},${SP_R} 0 0 1 ${x1},${y1}`)
      .attr('fill', 'none').attr('stroke', lerpC(k / (SEG - 1))).attr('stroke-width', SP_W)
      .attr('stroke-linecap', k === 0 || k === SEG - 1 ? 'round' : 'butt');   // 両端は丸く
  }
  [[a0, 0], [a1, 1]].forEach(([d, t]) => { const [x, y] = pt(d); spinInner.append('circle').attr('cx', x).attr('cy', y).attr('r', SP_W / 2).attr('fill', lerpC(t)); });

  const L = g.L, SOFT = 40, TRAIL = L * .35;
  const END = L + TRAIL + SOFT;     // 濃いところの左端がここまで行けば、尾まで含めて全部右へ抜ける
  const ph = PULSE === 'B' ? { hold: .3, fill: .25 } : { hold: .45, fill: 0 };
  // 光の形を時刻から決める（tail〜front が光の範囲、c0〜c1 が濃いところ）
  const shape = ms => {
    const t = Math.min(1, ms / PULSE_MS);
    if (t <= ph.hold) {                                   // ためる
      return { tail: 0, c0: 0, c1: 0, front: d3.easeCubicOut(t / ph.hold) * (L + SOFT), tailOp: LIGHT };
    }
    if (t <= ph.hold + ph.fill) {                         // 満ちる（B だけ）
      const u = d3.easeCubicInOut((t - ph.hold) / ph.fill);
      return { tail: 0, c0: 0, c1: u * L, front: L + SOFT, tailOp: LIGHT };
    }
    const u = (t - ph.hold - ph.fill) / (1 - ph.hold - ph.fill);   // 抜ける
    const c0 = d3.easeCubicInOut(u) * END;
    const c1 = PULSE === 'B' ? Math.max(c0, L) : c0;
    return { tail: Math.max(0, c0 - TRAIL), c0, c1, front: Math.max(c1 + SOFT, L + SOFT), tailOp: 0 };
  };
  const t0 = performance.now();
  const H = newSvg.getBoundingClientRect().height, top = g.top * H / +newSvg.getAttribute('viewBox').split(' ')[3];
  // 片づけは2つに分ける：切り替わりが終わったら古い表示を外して新しいレンズを出しはじめる（スピナーと重なってよい）。
  // スピナーの層は、スピナーが着地してから外す
  let done = false, fxDone = false;
  const finishFx = () => { if (fxDone) return; fxDone = true; fx.remove(); };
  const finish = () => {
    if (done) return; done = true;
    old.remove(); newSvg.style.webkitMaskImage = newSvg.style.maskImage = '';
    // 切り替わりが終わって少ししてから、新しいレンズをゆっくりふわっと出す
    lensParts.transition().delay(LENS_DELAY).duration(LENS_FADE).ease(d3.easeCubicInOut).style('opacity', 1);
  };
  const setMask = (el, layers) => {
    el.style.webkitMaskImage = el.style.maskImage = layers.join(', ');
    el.style.webkitMaskSize = el.style.maskSize = `100% ${top}px, 100% ${H - top}px`;
    el.style.webkitMaskPosition = el.style.maskPosition = `0 0, 0 ${top}px`;
    el.style.webkitMaskRepeat = el.style.maskRepeat = 'no-repeat';
  };
  const frame = now => {
    const ms = now - t0;
    const sp = shape(ms), w = Math.max(1, sp.front - sp.tail);
    light.attr('x', sp.tail).attr('width', ms < PULSE_MS ? w : 0);
    // スピナー
    const sp2 = spinAt(ms);
    spin.style('opacity', sp2.op);
    spinInner.attr('transform', `rotate(${sp2.deg},${cx},${cy})`);   // 描いた形は欠けが真上＝0度
    pg.attr('x1', sp.tail).attr('x2', sp.front);
    sTail.attr('stop-opacity', sp.tailOp);
    sC0.attr('offset', Math.min(1, Math.max(0, (sp.c0 - sp.tail) / w)));
    sC1.attr('offset', Math.min(1, Math.max(0, (sp.c1 - sp.tail) / w)));
    // 古いレンズ：濃いところの左端（c0）が通ったところから消える
    olg.attr('x1', sp.c0 - 8).attr('x2', sp.c0 + 8);
    // 切り替わり：境目は濃いところの左端から SWAP_LAG 遅れてついていく
    const x = ms < SWAP_LAG ? 0 : shape(ms - SWAP_LAG).c0 * (L + SWAP_GAP) / END;
    const o = x / L * 100, n = (x - SWAP_GAP) / L * 100, c = x / L * 100;
    // 上のグラフの部分は隙間なしでなめらかに、全期間の帯の部分だけ隙間を置く
if (!done) {
        setMask(old, [`linear-gradient(to right, transparent ${c}%, #000 calc(${c}% + 16px))`, `linear-gradient(to right, transparent ${o}%, #000 calc(${o}% + 16px))`]);
    // 上のグラフの部分は新しい表示をそのまま下に敷き、古い表示だけを境目で薄くする（両方を薄くすると細い白い線が出るため）
    setMask(newSvg, ['linear-gradient(#000, #000)', `linear-gradient(to right, #000 calc(${n}% - 16px), transparent ${n}%)`]);
    }
    if (ms >= PULSE_MS + SWAP_LAG) finish();
    if (ms >= SPIN_C) finishFx();
    if (!(done && fxDone)) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // 画面が裏にあってアニメーションが止まっても、重ねた層やマスクが残らないように片づける
  setTimeout(() => { finish(); finishFx(); }, Math.max(PULSE_MS + SWAP_LAG, SPIN_C) + 400);
}
// 表示と「枠に収める」の表（スマホではチップの代わり。&menu=1 でパソコンでも）
if (qs.get('menu') !== '0') document.body.classList.add('menu');   // 補助線はパソコンでもドロップダウン（&menu=0 で前のチップ並びに戻せる）
const ST = {
  get showDots() { return showDots; }, set showDots(v) { showDots = v; },
  get showFdots() { return showFdots; }, set showFdots(v) { showFdots = v; },
  get showLine() { return showLine; }, set showLine(v) { showLine = v; },
  get showMA() { return showMA; }, set showMA(v) { showMA = v; },
  get showSm() { return showSm; }, set showSm(v) { showSm = v; },
  get showPB() { return showPB; }, set showPB(v) { showPB = v; },
  get fitS() { return fitS; }, set fitS(v) { fitS = v; },
  get fitSW() { return fitSW; }, set fitSW(v) { fitSW = v; },
  get fitA() { return fitA; }, set fitA(v) { fitA = v; },
  get fitMA() { return fitMA; }, set fitMA(v) { fitMA = v; },
  get fitSm() { return fitSm; }, set fitSm(v) { fitSm = v; },
  get fitCmp() { return fitCmp; }, set fitCmp(v) { fitCmp = v; },
};
function opt(label, key, { sub = false, disabled = false } = {}) {
  const l = document.createElement('label'); l.className = 'opt' + (sub ? ' sub' : '') + (disabled ? ' dis' : '');
  const i = document.createElement('input'); i.type = 'checkbox'; i.checked = ST[key];
  i.onchange = () => { ST[key] = i.checked; syncUI(); draw(); };
  l.append(i, document.createTextNode(label)); return l;
}
// 凡例：いまグラフに出ているものだけを並べる。点と線のどちらが出ているかで見本の形を変える
let VIEW_GAP = false;   // 見ている範囲に8節以上のお休みがあるか（render で決める）
function updateLegend() {
  // 並び（2026-12-01）：点（Average・Single・DNF）→ 補助線（移動平均・トレンド）→ 順位の帯 → お休み
  const it = [];
  const swAvg = (dot, line, ring) => `<i class="sw-avg${dot ? ' dt' : ''}${line ? ' ln' : ''}${ring ? ' ring' : ''}"></i>`;
  if (SIM) {
    if (showDots || showLine) it.push(swAvg(showDots, showLine) + AVG_MENU);   // 各節のベスト（Single）の点と線
    if (showFdots) it.push(swAvg(true, false, true) + 'Average');            // 参考の Average（白抜きの丸）
  } else if (showFdots || showLine) it.push(swAvg(showFdots, showLine) + AVG_WORD);
  if (showDots && !SINGLE_ONLY) it.push('<i class="sw-dot"></i>Single');
  if (showDots || showFdots) it.push('× DNF（グラフ上端）');
  if (showMA) it.push('<i class="sw-ma"></i>移動平均（直近8節）');
  if (showSm) it.push('<i class="sw-sm"></i>トレンド（加重平均）');
  if (RBAND.length) it.push(`<i class="sw-band"></i>${bandName()}（移動平均）`);
  if (VIEW_GAP && (showLine || showMA || showSm)) it.push('<i class="sw-dash"></i>8節以上のお休み');   // お休みが見ている範囲にあるときだけ（2026-12-02）
  // ライバルは2行目（線の色と名前だけ）
  const rv = shownRivals().filter(r => RIVROWS[r.uid]).map(r => `<span data-riv="1"><i class="sw-riv" style="background:${r.color}"></i>${rivShort(r)}</span>`);
  $('legend').innerHTML = it.map(t => `<span>${t}</span>`).join('') + (rv.length ? '<span class="lbr"></span>' + rv.join('') : '');
}
function syncUI() {
  updateLegend();
  ['showDots', 'showFdots', 'showLine', 'showMA', 'showSm', 'showPB'].forEach(k => $(k).classList.toggle('on', ST[k]));
  // 線のメニュー（スマホ。&menu=1 でパソコンでも）
  const ll = $('lineList'); ll.innerHTML = '';
  [[AVG_MENU, 'showLine'], ['移動平均', 'showMA'], ['トレンド', 'showSm'], ['PB', 'showPB']].forEach(([t, k]) => ll.append(opt(t, k)));
  const n = ['showLine', 'showMA', 'showSm', 'showPB'].filter(k => ST[k]).length;
  $('lineBtn').classList.toggle('on', n > 0);
  $('lineBtn').innerHTML = '補助線<span class="caret">▾</span>';   // 数は出さない。▾ はメニューが開くボタンだと分かるように（スマホでもすき間を詰めて出す）
  // 歯車の「枠に収める」。表示していないものは選べない
  const fl = $('fitList'); fl.innerHTML = '';
  if (!SINGLE_ONLY) { fl.append(opt('Single', 'fitS', { disabled: !showDots }));
    fl.append(opt('Worst も', 'fitSW', { sub: true, disabled: !showDots || !fitS })); }
  fl.append(opt(SIM ? 'Best' : AVG_WORD, 'fitA', { disabled: SIM ? false : !showFdots }));
  fl.append(opt('移動平均', 'fitMA', { disabled: !showMA }));
  fl.append(opt('トレンド', 'fitSm', { disabled: !showSm }));
  fl.append(opt('順位の帯', 'fitCmp', { disabled: !RBAND.length }));
}
['showDots', 'showFdots', 'showLine', 'showMA', 'showSm', 'showPB'].forEach(k => { $(k).onclick = () => { ST[k] = !ST[k]; syncUI(); draw(); }; });
$('lineBtn').onclick = ev => { ev.stopPropagation(); syncUI(); $('linePop').classList.toggle('hide'); };
$('linePop').onclick = ev => ev.stopPropagation();
document.addEventListener('click', () => $('linePop').classList.add('hide'));
syncUI();
// 比べる（帯とライバル）の操作
function syncCmp() {
  const BL = $('bandList'); BL.innerHTML = '';
  [['none', '出さない']].concat(BAND_DEFS).forEach(([m, label]) => {
    const bt = document.createElement('button'); bt.className = 'bopt'; bt.type = 'button';
    bt.innerHTML = `<span class="ck">${m === BANDSET.mode ? '✓' : ''}</span>${label}`;
    bt.onmouseenter = () => { BHOVER = m; applyBandOp(); };   // 「出さない」に乗せたときは、どの帯も濃くしない（全部うすいまま）
    bt.onclick = () => { BANDSET.mode = m; BHOVER = null; saveBand(); syncCmp(); ensureBand(); };
    BL.append(bt);
  });
  BL.onmouseleave = () => { BHOVER = null; applyBandOp(); };
  const L = $('rivList'); L.innerHTML = '';
  RIVALS.forEach(rv => {
    const r = document.createElement('div'); r.className = 'riv' + (rv.hidden ? ' off' : '');
    // チェック＝表示／非表示（一覧には残る）。×＝一覧から外す
    // 名前の欄：最初はその人の表示名。書き換えると自分だけの呼び名になる（↺ で表示名に戻す）。下に小さくユーザID
    const st = rv.hidden || RIVROWS[rv.uid] ? '' : rv.err || '読み込み中…';
    const k = RIVALS.indexOf(rv);
    r.dataset.uid = rv.uid || rv.name;
    r.innerHTML = `<span class="grip" title="つまんで並び替え" aria-label="並び替え">⠿</span>`
      + `<input type="checkbox" class="vck" ${rv.hidden ? '' : 'checked'} style="accent-color:${rv.color}" aria-label="表示する"><i class="sw" style="background:${rv.color}"></i>`
      + `<div class="nmbox"><input type="text" class="nm" maxlength="30" aria-label="グラフに出す名前"><div class="uid">ID: ${rv.name}${st ? '　' + st : ''}</div></div>`
      + `<button class="rs" aria-label="表示名に戻す" title="表示名（${rv.dname || rv.name}）に戻す"${rv.alias ? '' : ' hidden'}>↺</button>`
      + `<button class="rm" aria-label="一覧から外す" title="一覧から外す">×</button>`;
    const nm = r.querySelector('.nm'); nm.value = rivLabel(rv);
    const commit = () => { const v = nm.value.trim(); rv.alias = v && v !== (rv.dname || rv.name) ? v : null; saveRivals(); syncCmp(); syncUI(); draw(); };
    nm.onchange = commit;
    nm.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) nm.blur(); };
    r.querySelector('.rs').onclick = () => { rv.alias = null; saveRivals(); syncCmp(); syncUI(); draw(); };
    r.querySelector('.vck').onchange = ev => { rv.hidden = !ev.target.checked; saveRivals(); syncCmp(); syncUI(); draw();
      if (!rv.hidden && !RIVROWS[rv.uid]) startRival(rv); };
    r.querySelector('.rm').onclick = () => { RIVALS = RIVALS.filter(p => p !== rv); delete RIVROWS[rv.uid]; assignRivalColors(); saveRivals(); syncCmp(); syncUI(); draw(); };
    // 並び替え：左の ⠿ をつまんで上下に動かし、離したところに入る（マウスでも指でも）。動かしている間も、行の色は入る枠の色に変わる
    const grip = r.querySelector('.grip');
    grip.onpointerdown = ev => {
      ev.preventDefault(); try { grip.setPointerCapture(ev.pointerId); } catch (e) {}
      const y0 = ev.clientY, top0 = r.offsetTop; r.classList.add('drag');
      const recolor = () => [...L.children].forEach((o, i) => { const c = RIV_COLORS[i]; o.querySelector('.sw').style.background = c; o.querySelector('.vck').style.accentColor = c; });
      const onMove = e => {
        let target = null;
        for (const o of L.children) { if (o === r) continue; const b = o.getBoundingClientRect(); if (e.clientY < b.top + b.height / 2) { target = o; break; } }
        if (target) { if (r.nextSibling !== target) { L.insertBefore(r, target); recolor(); } } else if (L.lastElementChild !== r) { L.appendChild(r); recolor(); }
        r.style.transform = `translateY(${e.clientY - y0 - (r.offsetTop - top0)}px)`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        r.style.transform = ''; r.classList.remove('drag');
        const order = [...L.children].map(o => o.dataset.uid);
        RIVALS.sort((a, b) => order.indexOf(a.uid || a.name) - order.indexOf(b.uid || b.name));
        assignRivalColors(); saveRivals(); syncCmp(); syncUI(); draw();
      };
      // 指やマウスが行の外へ出ても追いかけられるように、動きと離したことはページ全体で受ける
      window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    };
    L.append(r);
  });
  const full = RIVALS.length >= 5;   // 5人（非表示も含む）で埋まったら、入力と追加のボタンをグレーアウト
  $('rivAdd').disabled = $('rivName').disabled = full; $('rivName').parentElement.classList.toggle('full', full);
  const n = (BANDSET.mode !== 'none' ? 1 : 0) + shownRivals().length;
  $('cmpBtn').classList.toggle('on', n > 0);
  $('cmpBtn').innerHTML = '比べる<span class="caret">▾</span>';
}
let RANKS_P = null;   // 読み込み中に設定を変えても、二重に読まない
async function ensureBand() {
  if (BANDSET.mode !== 'none' || CMP_OPEN) { if (!RANKS_P) RANKS_P = loadRanks().finally(() => { RANKS_P = null; }); await RANKS_P; }
  computeBand(); syncUI(); draw();
}
async function startRival(rv) {
  try { await loadRival(rv); rv.err = ''; }
  catch (e) { rv.err = e.message; }
  syncCmp(); syncUI(); draw();
}
function setCmpOpen(open) {
  if (CMP_OPEN === open) return;
  CMP_OPEN = open; BHOVER = null;
  $('cmpPop').classList.toggle('hide', !open);
  if (open) { syncCmp(); if (!RANKS_P) RANKS_P = loadRanks().finally(() => { RANKS_P = null; }); RANKS_P.then(() => { computeBand(); if (CMP_OPEN) draw(); }); }
  draw();
}
$('cmpBtn').onclick = ev => { ev.stopPropagation(); $('linePop').classList.add('hide'); setCmpOpen(!CMP_OPEN); };
$('cmpPop').onclick = ev => ev.stopPropagation();
document.addEventListener('click', () => setCmpOpen(false));
async function addRival() {
  const name = $('rivName').value.trim(); $('rivErr').textContent = '';
  if (!name || RIVALS.length >= 5) return;
  // 入力されたユーザIDを uid に直す。前に使っていたユーザIDでも、同じ人に行き着く
  const un = (await db.child('usernames').child(name).once('value')).val();
  if (!un) { $('rivErr').textContent = 'そのユーザIDは見つかりません'; return; }
  if (un.uid === MY_UID) { $('rivErr').textContent = '自分は追加できません'; return; }
  if (RIVALS.some(r => r.uid ? r.uid === un.uid : r.name === name)) {   // uid がまだ分かっていない人（非表示のまま）は名前で比べる
    $('rivErr').textContent = 'もう入っています'; return; }
  if (RIVALS.length >= 5) return;
  const color = RIV_COLORS[RIVALS.length];   // 空いているいちばん後ろの枠
  const rv = { uid: un.uid, name, color }; RIVALS.push(rv); saveRivals(); $('rivName').value = '';
  syncCmp(); startRival(rv);
}
$('rivAdd').onclick = addRival;
$('rivName').onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing) addRival(); };
syncCmp();
// 目隠し Bo5 のシミュレーション：&sim=bf。ほかの種目（例 &event=333oh）の記録を、ある節より前は旧 Bo3、以後は新 Bo5 として作り直す。
//  旧 Bo3：個々の記録の先頭3つ。Result＝その中の最速。参考の Average はない（&bo3avg=mean で3回の平均を出してみる）
//  新 Bo5：個々の記録5つ。Result＝最速。参考の Average＝Ao5（最速と最遅を除いた3つの平均。DNF が2つ以上なら DNF）
//  切り替えの節は &cut=2025-06 のように。省略すると記録の新しいほう 3分の1 が Bo5
function simBf(rows) {
  if (!rows.length) return rows;
  const cut = qs.get('cut') ? new Date(qs.get('cut') + '-01') : rows[Math.floor(rows.length * 2 / 3)].date;
  const mean3 = qs.get('bo3avg') === 'mean';
  return rows.map(d => {
    const r = Object.assign({}, d);
    const bo5 = d.date >= cut;
    r.details = d.details.slice(0, bo5 ? 5 : 3);
    const ok = r.details.filter(v => v != null);
    r.result = ok.length ? d3.min(ok) : null;
    r.fmt = bo5 ? 'Bo5' : 'Bo3';
    // 補助線（Result の線・移動平均・トレンド）は Result（＝Single のベスト）に対して引く。旧 Bo3 と新 Bo5 で途切れない
    r.final = r.result;
    // 参考の Average は点だけ（線は引かない）
    if (bo5) {
      const dnf = r.details.length - ok.length;
      r.ref = r.details.length < 5 ? undefined : dnf >= 2 ? null : d3.mean(r.details.map(v => v == null ? Infinity : v).sort((p, q) => p - q).slice(1, 4));
    } else r.ref = mean3 && ok.length === 3 ? d3.mean(ok) : undefined;   // 旧 Bo3 には Average がない
    return r;
  });
}
// ===== 画像で保存 =====
// いま見ている範囲・表示の切り替え・比べるもの（帯・ライバル）をそのまま、X 用の 1200×675 の画像にする。
// 操作の段、全期間の帯とレンズ、歯車の設定は入れない。サーバーは使わない（ブラウザの中だけで作る）
let GEOM = null;
// 確認用ページ：住所に &imgpreview=1 を付けると、カードの下にできあがりの画像を原寸で出し、表示を変えるたびに作り直す
const IMG_PREVIEW = qs.get('imgpreview') === '1';
let IMG_BUSY = false, PREV_T = null;
function schedulePreview() {
  clearTimeout(PREV_T);
  PREV_T = setTimeout(async () => {
    if (!ROWS.length) return;
    const blob = await makeImage(), box = $('imgPrev');
    const old = box.querySelector('img'); if (old) URL.revokeObjectURL(old.src);
    box.innerHTML = `<img src="${URL.createObjectURL(blob)}" width="${IMG_W}" height="${IMG_H}" alt="保存される画像">`;
  }, 400);
}
const IMG_W = 1200, IMG_H = qs.get('ratio') === '16:9' ? 675 : 750, IMG_RW = 960;   // 16:10（2026-12-01）。&ratio=16:9 で前の形   // IMG_RW：画像用にグラフを描き直す幅（画面の幅に左右されないように）
const IMG_SCALE = +(qs.get('imgscale') || 2);    // 2倍で書き出す（2400×1350。高精細な画面でもにじまない）。&imgscale=1 で 1200×675
const SVGNS = 'http://www.w3.org/2000/svg';
const FONT = getComputedStyle(document.body).fontFamily;
// 画面の SVG は CSS（変数やクラス）で色が付いているので、画像にする前に計算済みの値を書き込む
function inlineSvg(src) {
  const cl = src.cloneNode(true), A = [src, ...src.querySelectorAll('*')], B = [cl, ...cl.querySelectorAll('*')];
  const props = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-size', 'font-weight', 'display', 'visibility', 'paint-order'];
  A.forEach((o, i) => {
    const cs = getComputedStyle(o), n = B[i];
    props.forEach(k => { const v = cs.getPropertyValue(k); if (v) n.setAttribute(k, v); });
    if (o.tagName === 'stop') n.setAttribute('stop-color', cs.getPropertyValue('stop-color'));
    if (o.tagName === 'text') n.setAttribute('font-family', FONT);
    n.removeAttribute('style'); n.removeAttribute('class');
  });
  return cl;
}
const fmtMonth = d3.timeFormat('%Y年%-m月');
// 見出しの下の期間：その範囲に実際にある最初と最後の節の月。同じ月なら「2024年7月（1節）」
function periodLabel(a, b) { const v = ROWS.filter(d => d.date >= a && d.date <= b); if (!v.length) return `${fmtMonth(a)}〜${fmtMonth(b)}（0節）`;
  const f = fmtMonth(v[0].date), l = fmtMonth(v[v.length - 1].date); return (f === l ? f : `${f}〜${l}`) + `（${v.length}節）`; }
async function logoDataUrl(color) {   // 白いロゴの色を塗り替えて使う
  // 2026-12-01：一段太いウェイトのロゴ（黒 #231815 を塗り替える）。&logov=1 で前のロゴ
  const src = qs.get('logov') === '1' ? ['/assets/images/logo-tribox-contest_496x128-white.svg', /#fff\b/gi] : ['/assets/images/logo-tribox-contest-bold.svg', /#231815/gi];
  try { const t = (await fetch(src[0]).then(r => r.text())).replace(src[1], color || '#fff');
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t); } catch (e) { return null; } }
// 板の質感：ごく薄いノイズ。ライトはオレンジからピンクへ移る色の粒、ダークは基本なし（&grain=1 で白い粒）。
// 強さは &grainop=0.12 のように（粒1つの不透明度の上限。小さいほど薄く）
const grainOn = () => qs.get('grain') != null ? qs.get('grain') !== '0' : true;   // 2026-12-02：ダークにもオレンジの粒（&grain=0 で消せる）
function drawGrain(c2, cv, mul = 1) {   // mul：濃さの倍率（地と板で変える）
  // 粗挽き：少し大きめの粒を、まばらに散らす（2026-12-01）。
  // &grains= 粒の大きさ（書き出しの画素。既定 2＝画面で約1px）、&graind= 粒の多さ（1マスあたりの確率）、&grainop= 粒の不透明度の上限
  if (!grainOn()) return;
  const W = cv.width, H = cv.height, A = +(qs.get('grainop') || .22) * mul, GS = +(qs.get('grains') || 2), GD = +(qs.get('graind') || .0125);   // 2026-12-01：粒は半分の大きさ（ドットと紛れないように）。数は前と同じ
  const C0 = [255, 150, 40], C1 = [255, 105, 70];   // ライトもダークも同じオレンジ系（2026-12-02。前のダークは白い粒）   // オレンジ系だけ（左上の明るいオレンジ → 右下の赤みのオレンジ）。ターコイズや灰色のドットと混ざらないように
  const n = Math.round(W * H / (GS * GS) * GD);
  c2.save(); c2.setTransform(1, 0, 0, 1, 0, 0);
  for (let k = 0; k < n; k++) {
    const x = Math.random() * W, y = Math.random() * H, t = Math.min(1, Math.max(0, (x / W) * .65 + (y / H) * .35));
    const r = GS / 2 * (.5 + Math.random() * .9), a = A * (.25 + .75 * Math.random() ** 2);   // 大きさも濃さも少しずつばらつかせる
    c2.fillStyle = `rgba(${C0.map((c, m) => Math.round(c + (C1[m] - c) * t)).join(',')},${a.toFixed(3)})`;
    c2.beginPath(); c2.arc(x, y, r, 0, Math.PI * 2); c2.fill();
  }
  c2.restore();
}
// 種目アイコン（cubing-icons の文字）。並びは WCA の順。いまの種目だけ濃く
const ICON_ORDER = ['333', '222', '444', '555', '666', '777', '333bf', '333fm', '333oh', 'clock', 'fto', 'minx', 'pyram', 'skewb', 'sq1', '444bf', '555bf', '333mbf'];
function iconGlyph(k) {
  const el = document.createElement('span'); el.className = 'cubing-icon event-' + k; el.style.position = 'absolute'; document.body.append(el);
  const c = getComputedStyle(el, '::before').content; el.remove();
  return c && c !== 'none' ? c.replace(/^["']|["']$/g, '') : '';
}
async function makeImage() {
  const el = $('chart'), prevW = el.style.width, keep = [CMP_OPEN, BHOVER];
  IMG_BUSY = true; CMP_OPEN = false; BHOVER = null;   // 画像にはメニューを開いているときの帯の見せ方を入れない
  el.style.width = IMG_RW + 'px'; draw();   // 決まった幅で描き直して写し取り、すぐ元に戻す（同じ瞬間なので画面には出ない）
  const chart = inlineSvg(el.querySelector('svg')), geom = GEOM, range = CUR.slice();
  [CMP_OPEN, BHOVER] = keep; el.style.width = prevW; draw(); IMG_BUSY = false;
  const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
  const B1 = css('--color-brand-1') || '#0096af', B2 = css('--color-brand-2') || '#009678', TS = css('--color-text-strong') || '#555', TM = css('--color-text-muted') || '#999', TX = css('--color-text') || '#808080';
  // 暗い地に、少し明るい板（画面のカードと同じ）。板の中に見出し・グラフ・凡例・ロゴと種目アイコン
  // &neu=1：ニューモーフィズムの試し。地と板を近い色にして、左上に明るい影・右下に暗い影。影のぶん板のまわりを広く
  const NEU = qs.get('neu') !== '0';   // 2026-12-01 ニューモーフィズムに決定（&neu=0 で前の細いふちの板）
  // フッター（ロゴと種目アイコン）は控えめに：背景との差を小さく（2026-12-01。ロゴといまの種目は一段だけ下げた（ライト #555・ダーク #b7bcc1）。前はライト #333 / #cfd2d6、ダーク #e4e7ea / #3a3f47）
  const FOOT_INK = DARK ? (qs.get('ink') ? '#' + qs.get('ink') : '#b7bcc1') : (qs.get('ink') ? '#' + qs.get('ink') : '#555'), FOOT_OFF = DARK ? '#262a30' : '#e8e5e1';
  const M = NEU ? 34 : 20, RAD = NEU ? 24 : 18, PAD = 60, HEAD = M + 108, FOOTY = IMG_H - M - 44;   // M：板のまわりの余白、FOOTY：ロゴとアイコンの行の中心
  let PAGE = DARK ? (css('--page') || '#0e1013') : (qs.get('page') ? '#' + qs.get('page') : '#f3f1ee'), EDGE = DARK ? '#262a30' : '#e6e2dc';
  // ライト：板は真っ白、地はごく薄い暖かい灰色（地が白より少し暗くないと、左上の明るい影が見えない）
  if (NEU) { PAGE = DARK ? '#15181c' : (qs.get('page') ? '#' + qs.get('page') : '#f6f4f1'); EDGE = 'none'; }   // 2026-12-01 #f2f0ec → #f6f4f1
  // 2つの影は、それぞれ濃さ・ずれ・ぼかしを別々に調整できる（住所の &hiop= &hioff= &hiblur= / &loop= &looff= &loblur=）
  const NQ = (k, d) => qs.get(k) != null ? +qs.get(k) : d;
  const NEU_CARD = DARK ? '#181b20' : '#fff';
  // ダークは控えめに：明るい影 .03・ぼかし16、暗い影 .1・ぼかし16
  const NEU_HI = `rgba(255,255,255,${NQ('hiop', DARK ? .03 : 1)})`, NEU_LO = DARK ? `rgba(0,0,0,${NQ('loop', .1)})` : `rgba(150,135,118,${NQ('loop', .28)})`;
  const HI_OFF = NQ('hioff', 9), HI_BLUR = NQ('hiblur', DARK ? 16 : 22), LO_OFF = NQ('looff', 9), LO_BLUR = NQ('loblur', DARK ? 16 : 22);   // ライトの地とふちは少し暖色に（2026-12-01。前は #f1f2f4 / #e3e5e8）
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('xmlns', SVGNS); svg.setAttribute('width', IMG_W); svg.setAttribute('height', IMG_H); svg.setAttribute('viewBox', `0 0 ${IMG_W} ${IMG_H}`);
  const S = d3.select(svg), defs = S.append('defs');
  const gv = defs.append('linearGradient').attr('id', 'imgV').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 1);
  gv.append('stop').attr('offset', 0).attr('stop-color', B1); gv.append('stop').attr('offset', 1).attr('stop-color', B2);
  const gh = defs.append('linearGradient').attr('id', 'imgH').attr('x1', 0).attr('y1', 0).attr('x2', 1).attr('y2', 0);
  gh.append('stop').attr('offset', 0).attr('stop-color', B1); gh.append('stop').attr('offset', 1).attr('stop-color', B2);
  const CARD = css('--card') || '#fff', DOT = css('--ink-dot') || '#808080', TREND = css('--trend') || '#555';
  // 地と板の塗りは、あとでキャンバスに先に描く（板にノイズを乗せるため）。SVG には板のふちだけ
  S.append('rect').attr('x', M + .5).attr('y', M + .5).attr('width', IMG_W - M * 2 - 1).attr('height', IMG_H - M * 2 - 1).attr('rx', RAD)
    .attr('fill', 'none').attr('stroke', EDGE).attr('stroke-width', NEU ? 0 : 1);
  // 見出し：ユーザーと種目（画面と同じグラデーション）
  S.append('text').attr('x', PAD).attr('y', M + 56).attr('font-family', FONT).attr('font-size', 30).attr('fill', qs.get('title') === 'grad' ? 'url(#imgV)' : FOOT_INK)   // 見出しもロゴと同じ単色（2026-12-01。&title=grad で前のグラデーション）
    .text(`${$('who').textContent} ${$('evname').textContent}`);
  // 期間は控えめに、見出しの下に左寄せで小さく（その期間に出た節の数を添える）。行間は広めに
  const nMeets = ROWS.filter(d => d.date >= range[0] && d.date <= range[1]).length;
  S.append('text').attr('x', PAD + 1).attr('y', M + 90).attr('font-family', FONT).attr('font-size', 13).attr('fill', TM)
    .text(periodLabel(range[0], range[1]));
  // グラフ（PB の名札が右にはみ出すぶん、少し広めに切り取る）
  const vbW = geom.W + 28, cw = IMG_W - PAD * 2 + 10, ch = cw * geom.bottom / vbW;
  const VL = 10, vk = cw / vbW;   // 左も少し広めに切り取る（「3:00.00」のような長い目盛りの1文字目が切れないように）。グラフの位置と大きさは変わらない
  chart.setAttribute('x', PAD - 14 - VL * vk); chart.setAttribute('y', HEAD); chart.setAttribute('width', cw + VL * vk); chart.setAttribute('height', ch);
  chart.setAttribute('viewBox', `${-VL} 0 ${vbW + VL} ${geom.bottom}`); chart.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.appendChild(chart);
  // 凡例（画面の凡例をそのまま写す。見本の形は SVG で描き直す）。
  // 主役はグラフなので小さく控えめに。点（Average・Single・DNF）と線や帯のあいだに細い区切りを入れて1行に並べ、
  // グラフの下端と下の帯のちょうど真ん中に置く（入りきらないときだけ折り返し、そのときも上下の真ん中）
  const LFS = +(qs.get('lfs') || 11), SWW = 14, GAP = 16, SEP = 14;
  const ctx = document.createElement('canvas').getContext('2d'); ctx.font = `${LFS}px ${FONT}`;
  const items = [...$('legend').children].filter(sp => !sp.dataset.riv && !sp.classList.contains('lbr')).map(sp => { const i = sp.querySelector('i'), cls = i ? i.className : '', label = sp.textContent.trim().replace(/（[^）]*）/g, '');   // 画像では（ ）の説明を外す
    return { i, cls, label, pt: !i || /sw-avg|sw-dot/.test(cls), w: (i ? SWW + 5 : 0) + ctx.measureText(label).width }; });
  // ライバル：凡例の2行目にまとめる
  const rivItems = shownRivals().filter(rv => RIVROWS[rv.uid]).map(rv => ({ i: { style: { background: rv.color } }, cls: 'sw-riv', label: rivShort(rv), pt: false,
    w: SWW + 5 + ctx.measureText(rivShort(rv)).width, riv: true }));
  const rows = [[]]; let rx = 0; const LMAX = IMG_W - PAD * 2;
  items.forEach((it, k) => {
    const sep = k && items[k - 1].pt && !it.pt;   // 点の仲間から線の仲間に変わるところ
    const add = (rx ? (sep ? SEP * 2 + 1 : GAP) : 0) + it.w;
    if (rx && rx + add > LMAX) { rows.push([]); rx = 0; }
    it.sep = sep && rx > 0; it.x = rx + (rx ? (it.sep ? SEP * 2 + 1 : GAP) : 0); rx = it.x + it.w;
    rows[rows.length - 1].push(it);
  });
  if (rivItems.length) { rows.push([]); rx = 0;
    rivItems.forEach(it => { const add = (rx ? GAP : 0) + it.w; if (rx && rx + add > LMAX) { rows.push([]); rx = 0; }
      it.x = rx + (rx ? GAP : 0); rx = it.x + it.w; rows[rows.length - 1].push(it); }); }
  const LH = LFS + 12, top = HEAD + ch, bot = FOOTY - 26;
  const ly0 = (top + bot) / 2 - (rows.length - 1) * LH / 2 + LFS * .35;   // 文字の中心が真ん中に来るように
  const LG = S.append('g');
  rows.forEach((row, r) => { const rw = row.length ? row[row.length - 1].x + row[row.length - 1].w : 0, off = PAD + (LMAX - rw) / 2;   // 行ごとに中央そろえ
    row.forEach(it => {
    const lx = off + it.x, ly = ly0 + r * LH, cls = it.cls, i = it.i;
    if (it.sep) LG.append('line').attr('x1', lx - SEP - .5).attr('x2', lx - SEP - .5).attr('y1', ly - LFS * .9).attr('y2', ly + LFS * .2).attr('stroke', BC.pEdge);
    const g = LG.append('g').attr('transform', `translate(${lx},${ly})`), cy = -LFS * .35, W2 = SWW;
    if (cls.includes('sw-ma')) g.append('rect').attr('y', cy - 1).attr('width', W2).attr('height', 2).attr('rx', 1).attr('fill', 'url(#imgH)');
    else if (cls.includes('sw-sm')) g.append('rect').attr('y', cy - 1).attr('width', W2).attr('height', 2).attr('rx', 1).attr('fill', TREND);
    else if (cls.includes('sw-riv')) g.append('rect').attr('y', cy - 1).attr('width', W2).attr('height', 2).attr('rx', 1).attr('fill', i.style.background || i.style.backgroundColor);
    else if (cls.includes('sw-band')) g.append('rect').attr('y', cy - 4).attr('width', W2).attr('height', 8).attr('rx', 2).attr('fill', BC.closed).attr('stroke', BC.pEdge);
    else if (cls.includes('sw-dash')) g.append('line').attr('x2', W2).attr('y1', cy).attr('y2', cy).attr('stroke', B1).attr('stroke-dasharray', '3 3').attr('opacity', .6);
    else if (cls.includes('sw-dot')) g.append('circle').attr('cx', 3).attr('cy', cy).attr('r', 2.5).attr('fill', DOT).attr('opacity', .4);
    else if (cls.includes('sw-avg')) {
      if (cls.includes('ln')) g.append('line').attr('x2', W2).attr('y1', cy).attr('y2', cy).attr('stroke', B1).attr('opacity', .45);
      if (cls.includes('dt')) cls.includes('ring') ? g.append('circle').attr('cx', W2 / 2).attr('cy', cy).attr('r', 2.25).attr('fill', CARD).attr('stroke', B1).attr('stroke-width', 1.25)
        : g.append('circle').attr('cx', W2 / 2).attr('cy', cy).attr('r', 2.5).attr('fill', B1).attr('opacity', .6);
    }
    g.append('text').attr('x', i ? SWW + 5 : 0).attr('font-family', FONT).attr('font-size', LFS).attr('fill', TM).text(it.label);
  }); });
  // いちばん下の行：左にロゴ、右に種目アイコン
  // ロゴのファイル（496×128）は上下に透明な枠があり、絵の部分は高さ 66 ぶんだけ。絵の高さ LOGO_ART で大きさを決める
  // （ロゴの幅が画像の幅の 19% くらい）
  const LOGO_ART = +(qs.get('logo') || 30), LOGO_H = LOGO_ART * 128 / 66, logo = await logoDataUrl(FOOT_INK);
  if (logo) S.append('image').attr('href', logo).attr('x', PAD - LOGO_H * 1 / 128).attr('y', FOOTY - LOGO_H / 2).attr('height', LOGO_H).attr('width', LOGO_H * 496 / 128);
  // 種目アイコン：tribox の種目アイコン（SVG、72×72。2026-12-03 tribox-cube-equal のセット。images/event-icons）。色は currentColor を塗り替える
  const ICON = +(qs.get('icon') || 31.5), IGAP = +(qs.get('igap') || 4.5),   /* 2026-12-03：アイコンは 72×72（64 の枠のまわりに 4px の余白）のセットに。キューブの見た目の大きさと間隔が前と同じになるように 28×72/64、8−3.5 */ cur = EID.slice(1);   // 2400 幅で 56px・間隔 16px（1200 幅の単位ではその半分）
  const keys = ICON_ORDER.filter(k => EVENTS['e' + k]).concat(Object.keys(EVENTS).map(k => k.slice(1)).filter(k => !ICON_ORDER.includes(k)));
  let ix = IMG_W - PAD - keys.length * ICON - (keys.length - 1) * IGAP;
  for (const k of keys) {
    const t = await fetch(`/assets/images/event-icons/${k}.svg`).then(r => r.ok ? r.text() : null).catch(() => null);
    if (t) S.append('image').attr('href', 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t.replace(/currentColor|#808080/gi, k === cur ? FOOT_INK : FOOT_OFF)))
      .attr('x', ix).attr('y', FOOTY - ICON / 2).attr('width', ICON).attr('height', ICON);
    ix += ICON + IGAP;
  }
  // SVG → PNG
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' }));
  const img = new Image(); await new Promise((ok, ng) => { img.onload = ok; img.onerror = ng; img.src = url; });
  const cv = document.createElement('canvas'); cv.width = IMG_W * IMG_SCALE; cv.height = IMG_H * IMG_SCALE;
  const c2 = cv.getContext('2d'); c2.scale(IMG_SCALE, IMG_SCALE);
  c2.fillStyle = PAGE; c2.fillRect(0, 0, IMG_W, IMG_H);
  drawGrain(c2, cv, +(qs.get('grainpg') || (DARK ? .3 : .5)) / .22);   // 地にもノイズ（2026-12-01）。ライトの地は粒の不透明度の上限 .5（2026-12-02。&grainpg= で試せる）
  if (NEU) {   // 板を地から盛り上げる2つの影（影の距離とぼかしは拡大率の影響を受けないので、自分で掛ける）
    [[NEU_HI, -HI_OFF, HI_BLUR], [NEU_LO, LO_OFF, LO_BLUR]].forEach(([col, o, bl]) => { o *= IMG_SCALE; c2.save(); c2.shadowColor = col; c2.shadowBlur = bl * IMG_SCALE; c2.shadowOffsetX = o; c2.shadowOffsetY = o;
      c2.fillStyle = NEU_CARD; c2.beginPath(); c2.roundRect(M, M, IMG_W - M * 2, IMG_H - M * 2, RAD); c2.fill(); c2.restore(); });
  }
  c2.save(); c2.beginPath(); c2.roundRect(M + .5, M + .5, IMG_W - M * 2 - 1, IMG_H - M * 2 - 1, RAD); c2.clip();
  c2.fillStyle = NEU ? NEU_CARD : CARD; c2.fillRect(0, 0, IMG_W, IMG_H);
  drawGrain(c2, cv, +(qs.get('graincd') || (DARK ? .08 : .15)) / .22);   // 板にうっすらノイズ（質感）。ライトの板は粒の不透明度の上限 .15（2026-12-02。&graincd= で試せる）
  c2.restore();
  c2.drawImage(img, 0, 0); URL.revokeObjectURL(url);
  // ノイズは PNG だと 4MB を超えて X の上限（5MB）に近づくので、ノイズありは JPEG（品質 .95 で約1MB）。ノイズなしは PNG。&fmt=png|jpg で指定もできる
  const JPG = qs.get('fmt') === 'jpg';   // 粒をまばらにしたので PNG でも約0.6MB（2026-12-01）。いつも PNG。&fmt=jpg で JPEG
  return new Promise(ok => cv.toBlob(ok, JPG ? 'image/jpeg' : 'image/png', JPG ? +(qs.get('q') || .95) : undefined));
}
$('saveImg').onclick = async () => {
  const bt = $('saveImg'); bt.disabled = true;
  try {
    const blob = await makeImage();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `tribox-contest_${USER}_${EID.slice(1)}_${d3.timeFormat('%Y%m%d')(new Date())}.${blob.type === 'image/jpeg' ? 'jpg' : 'png'}`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { console.error(e); $('status').textContent = '画像を作れませんでした: ' + e.message; }
  bt.disabled = false;
};
if (IMG_PREVIEW) $('imgPrevWrap').hidden = false;
// 色見本のダミー：自分の移動平均を上下にずらし、ゆるく波打たせた5本。線が重ならず、5色を並べて見比べられる
function makeDummies() {
  const names = ['オレンジ', '藍', 'ピンク', 'イエロー', 'パープル'], offs = [-1.1, -0.45, 0.25, 0.9, 1.6];
  RIVALS = names.map((n, k) => ({ uid: 'dummy' + k, name: 'dummy' + (k + 1), dname: n + 'さん', color: RIV_COLORS[k], hidden: false }));
  RIVALS.forEach((rv, k) => { RIVROWS[rv.uid] = ROWS.filter(d => d.ma != null).map((d, i) => ({ date: d.date, ma: d.ma + offs[k] + .35 * Math.sin(i / 7 + k * 1.3) })); });
  syncCmp(); syncUI(); draw();
}
// 縦軸の固定の操作
function syncYfix() {
  $('yfixOn').checked = !!YFIX; $('yfixBox').classList.toggle('off', !YFIX);
  const d = YFIX || (CUR_Y ? { lo: +CUR_Y[0].toFixed(2), hi: +CUR_Y[1].toFixed(2), step: '' } : null);
  if (d) { $('yfixLo').value = fmtEdge(d.lo); $('yfixHi').value = fmtEdge(d.hi);
    // 間隔の選択肢は、いまの範囲に合うもの（線が2〜20本）だけ。選んであるものは残す
    const span = d.hi - d.lo, cand = (IS_FMC ? [1, 2, 5, 10] : [0.5, 1, 2, 5, 10, 15, 20, 30, 60]).filter(n => (span / n >= 2 && span / n <= 20) || n === d.step);
    $('yfixStep').innerHTML = '<option value="">自動</option>' + cand.map(n => `<option value="${n}">${stepLabel(n)}</option>`).join('');
    $('yfixStep').value = d.step || ''; }
  $('fitList').classList.toggle('off', !!YFIX);
}
function readYfix() {
  const lo = parseEdge($('yfixLo').value), hi = parseEdge($('yfixHi').value), st = $('yfixStep').value;
  if (!(hi > lo)) return;   // 上が下より大きいときだけ（読めない入力もここで止まる）
  YFIX = { lo, hi, step: st ? +st : 0 }; saveYfix(); draw(); syncYfix();
}
$('yfixOn').onchange = () => { if ($('yfixOn').checked) readYfix(); else { YFIX = null; saveYfix(); draw(); } syncYfix(); };
['yfixLo', 'yfixHi', 'yfixStep'].forEach(id => $(id).onchange = () => { if (YFIX) readYfix(); });
$('gearBtn').addEventListener('click', syncYfix);
// 最後に押した期間ボタンを開いたときに選ぶ（押せないものなら全期間に）
{ const v = loadRange(); if (v != null) { rangeMonths = v; document.querySelectorAll('#ranges .btn').forEach(bt => bt.classList.toggle('on', +bt.dataset.m === v)); } }
load().then(r => { ALL = r || []; LOADED = !!r; if (SIM) ALL = simBf(ALL); buildStartOptions(); applyStart(); draw(); document.querySelector('.card').style.minHeight = '';
  (window.requestIdleCallback || (f => setTimeout(f, 600)))(() => prefetchOthers());
  if (!SIM) prepCubes(ALL).then(() => { applyStart(); draw(); }, e => console.error(e));   // ROWS は ALL の写しなので作り直す
  if (DUMMY) makeDummies(); else { shownRivals().forEach(startRival); RIVALS.filter(r => r.hidden).forEach(rv => refreshNames(rv).then(syncCmp, () => {})); } if (BANDSET.mode !== 'none') ensureBand(); }).catch(e => { $('status').textContent = 'エラー: ' + e.message; console.error(e); });
