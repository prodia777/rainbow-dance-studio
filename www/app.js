(function () {
  'use strict';
  var A = window.RSChoreo, Board = window.RSBoard, $ = function (id) { return document.getElementById(id); };
  var FPS = 50;
  // PCのブラウザ（Chrome / Edge）で開いた時：スマホのアプリではない
  var IS_PC = !Board.native();
  var UA = navigator.userAgent || '';
  var IS_IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  var IS_MAC_SAFARI = !IS_IOS && /Macintosh/.test(UA) && /Safari/.test(UA) && !/Chrome|Chromium|Edg\//.test(UA);
  var NO_BOARD_MSG = !IS_PC ? 'この画面では基板につなげません'
    : IS_IOS ? 'iPhone・iPadのブラウザでは基板につなげません。PC（Windows・Mac）の Chrome または Edge で開いてください'
    : IS_MAC_SAFARI ? 'MacのSafariでは基板につなげません。Google Chrome（または Microsoft Edge）を入れて、このページを開いてください'
    : 'このブラウザでは基板につなげません。Chrome または Edge で開いてください';
  if (IS_PC) {
    document.documentElement.classList.add('pc');
    var nl = document.getElementById('note-local'); if (nl) nl.textContent = '曲はこのPCの中だけで解析します。外部へは送信しません。';
    var ob = document.querySelector('[data-out="phone"]'); if (ob) ob.textContent = 'PCのスピーカー';
    Array.prototype.forEach.call(document.querySelectorAll('p, div, span'), function (el) {
      if (el.children.length === 0 && el.textContent.indexOf('指を離した時') >= 0) el.textContent = el.textContent.replace('指を離した時', 'マウスを離した時');
    });
    // 振付の画面を左右2列に分ける（画面が狭い時は今まで通り1列に並ぶ）
    (function () {
      var sec = document.getElementById('scr-result'); if (!sec) return;
      var kids = Array.prototype.slice.call(sec.children), top = kids.shift();
      var cols = document.createElement('div'), L = document.createElement('div'), R = document.createElement('div');
      cols.className = 'pc-cols'; L.className = R.className = 'pc-col';
      // 右の列：data-pc="r" の付いたもの（タイムライン・数字・記録・書き出し）。スマホの並び順とは別に決める
      kids.forEach(function (el) { (el.getAttribute && el.getAttribute('data-pc') === 'r' ? R : L).appendChild(el); });
      cols.appendChild(L); cols.appendChild(R); sec.appendChild(cols);
    })();
  }
  // 「iPhoneでは『ファイル』アプリ…」の説明は、iPhone・iPadの時だけ出す
  (function () { var n = document.getElementById('note-ios'); if (n && !IS_IOS) n.hidden = true; })();
  // ================= 「?」マーク：初めて使う人向けの説明 =================
  (function () {
    var dev = IS_PC ? 'PC' : 'スマホ';
    var H = {
      board: ['基板とのつなぎ方', IS_PC
        ? ['「USBでつなぐ」：基板とPCをUSBケーブルでつなぎ、表示された一覧から基板（COMポート）を選びます。いちばん安定します。',
           '「Bluetoothでつなぐ」：一覧から「RainbowStick」を選びます。',
           '2回目からは、前回と同じつなぎ方で自動的につながります。',
           'Arduino IDE のシリアルモニタなど、ほかの画面が基板を使っていると、つなげません。']
        : ['「基板につなぐ」を押して、一覧から「RainbowStick」を選びます。', '2回目からは自動でつながります。', 'スマホのBluetoothをオンにしておいてください。']],
      mp3: ['使える曲', [dev + 'に保存したMP3などの音楽ファイルを選びます。' + (IS_PC ? 'ファイルを画面に引っぱって入れても選べます。' : ''),
        'Apple Music や Spotify などでダウンロードした曲は暗号化されているため使えません。',
        '曲は' + dev + 'の中だけで解析し、外部へは送りません。']],
      metroBtn: ['メトロノーム', ['Rainbow Stickの球体の上下でリズムを刻むメトロノームです。', '球体が一番下まで落ちきった瞬間が「拍」です。', 'PLAYを押すと、まず1小節ぶん（最大4拍）低い音でカウントしてから始まります。']],
      sync: ['音と動きのずれを確かめる', ['1秒ごとのクリック音に合わせて、振付と同じ動き（拍の直前に電気を切る）を60秒間します。',
        '基板につないで再生し、クリック音と実物の動きが合うように「モーターを音より先に動かす」の値を合わせます。', '一度合わせれば、値は覚えています。']],
      mode: ['1拍に1回上下／2拍に1回上下', ['テンポが遅い時は、1拍ごとに球体を上げて落とします。',
        'テンポが速いと、1拍の間では球体が十分に上がらないため、自動で「2拍に1回」の上下に切り替えます。',
        'どのテンポで切り替わるかは、「上下の大きさ」と「画面のスティックを実物に合わせる」の値で変わります。']],
      beats: ['拍子', ['1小節の拍の数です（4拍子なら「1・2・3・4」）。', '1拍目だけ球体を少し高く上げ、クリック音も高い音にして、小節の頭が分かるようにします。', '「なし」はすべての拍が同じです。']],
      power: ['上下の大きさ', ['球体をどのくらい高く上げるかです。小・中・大の順に、モーターの力を強くします。',
        '大きいほどよく見えますが、モーターの負担も増えます。ふだんは「中」がおすすめです。']],
      trace: ['高さの線と拍のずれ', ['緑の線は球体の高さ（上が高い）、縦線は拍（黄色は1拍目）です。線の谷が縦線に重なっていれば、落ちきる瞬間が拍に合っています。',
        '左の丸いランプは、拍の瞬間に光ります。', '「拍のずれ」は画面のスティックで計った値です（＋は遅れ、−は早い）。']],
      fit: ['画面のスティックを実物に合わせる', ['実物のRainbow Stickを動画で撮り、画面のスティックと上がる速さ・落ちる速さが同じになるように2つの値を合わせます。',
        '値を変えると、落ちきる瞬間が拍に来るように、電気を切る時刻をアプリが自動で計算し直します。',
        '音と動き全体のずれ（いつも少し早い・遅い）は、「モーターを音より先に動かす」で合わせます。']],
      out: ['音を出す先', [dev + 'のスピーカー：' + dev + '本体のスピーカー（またはケーブルでつないだスピーカー）から音を出します。',
        'Bluetoothスピーカー：音が少し遅れて出るので、その分モーターを早めに動かします。', 'ずれの値は、音を出す先ごとに別々に覚えます。']],
      lead: ['モーターを音より先に動かす', ['実物のモーターは、電気を入れてから回り始めるまで少し時間がかかります。その分だけ先に動かして、音と動きを合わせます。',
        '動きが音より早いと感じたら左へ、遅いと感じたら右へ動かします。', '「音と動きのずれを確かめる」で合わせると簡単です。']],
      test: ['基板を試す', ['音を出さずに、モーターを右回り・左回りに2秒だけ回します。', '基板とモーターが正しくつながっているかの確認に使います。']],
      tl: ['振付のタイムライン', ['曲の始めから終わりまでの振付です。上の段は電気の強さ、下の段は回る向き（オレンジ＝右、青＝左）です。',
        '線や印は、曲調の変わり目（逆回転）・8の字・ゆっくり逆回転の場面を表します。', 'タイムラインを押すと、その位置から再生します。']],
      syncTbl: ['数字の見方', ['基板と音の時刻を合わせた結果です。「モーターの先行」が「モーターを音より先に動かす」の値に近ければ、正しく動いています。',
        'うまく動かない時の確認用なので、ふだんは見なくて大丈夫です。']],
      log: ['基板の記録', ['基板とのやりとり（つないだ・振付を送った・ずれを変えた など）の記録です。', '「前回の起動の原因」に「電圧不足」などが出たら、USB電源を見直してください。']],
      exp: ['データを書き出す', ['振付のデータ（基板へ送るデータと表）を、ひとつのファイルにまとめて保存します。' + (IS_PC ? 'PCの「ダウンロード」フォルダに保存されます。' : ''),
        '記録や、ほかの機器で使うためのものです。ふだんの再生には必要ありません。']]
    };
    function qBtn(key) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'mt-help'; b.textContent = '?';
      b.setAttribute('aria-label', H[key][0] + 'の説明'); b.setAttribute('aria-expanded', 'false'); b.dataset.help = key; return b;
    }
    function box(key) {
      var d = document.createElement('div'); d.className = 'mt-helpbox'; d.hidden = true;
      var t = document.createElement('b'); t.textContent = H[key][0]; d.appendChild(t);
      var ul = document.createElement('ul'); H[key][1].forEach(function (x) { var li = document.createElement('li'); li.textContent = x; ul.appendChild(li); }); d.appendChild(ul);
      return d;
    }
    // into：「?」を置く場所、after：説明を出す場所（この後ろ）
    function add(key, into, after, before) {
      if (!into || !after) return;
      var b = qBtn(key), d = box(key);
      if (before) into.insertBefore(b, before); else into.appendChild(b);
      after.parentNode.insertBefore(d, after.nextSibling);
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); var open = d.hidden; d.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
    }
    function wrapRow(el) { var r = document.createElement('div'); r.style.cssText = 'display:flex;align-items:center;gap:8px'; el.parentNode.insertBefore(r, el); r.appendChild(el); el.style.flex = '1'; return r; }
    function byText(sel, txt) { return Array.prototype.find.call(document.querySelectorAll(sel), function (e) { return e.textContent.trim().indexOf(txt) === 0; }); }
    var bb = $('boardbar'); add('board', bb, bb);
    var note = document.querySelector('#scr-home .note'); if (note) add('mp3', note, note);
    var mb = $('btn-metro'); var r1 = wrapRow(mb); add('metroBtn', r1, r1);
    var sb = $('btn-sync-test'); var r2 = wrapRow(sb); add('sync', r2, r2);
    var mm = $('mt-mode'); if (mm) { var mw = document.createElement('div'); mw.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:4px'; mm.parentNode.insertBefore(mw, mm); mw.appendChild(mm); add('mode', mw, $('mt-slider')); }
    [['beats', 'mt-beats'], ['power', 'mt-power']].forEach(function (x) { var row = $(x[1]).parentNode; add(x[0], row.firstElementChild, row); });
    var er = $('mt-err'); var r3 = wrapRow(er); er.style.flex = ''; add('trace', r3, r3);
    var sm = document.querySelector('.mt-adv summary'); if (sm) add('fit', sm, sm);
    var outL = byText('#scr-result span', '音を出す先'); if (outL) { var or = wrapRow(outL); outL.style.flex = ''; add('out', or, or); }
    var ld = document.querySelector('label[for="lead"]'); if (ld) add('lead', ld.parentNode, ld.parentNode, ld.nextSibling);
    var ts = byText('#scr-result span.muted', '基板を試す'); if (ts) { var tr = wrapRow(ts); ts.style.flex = ''; add('test', tr, tr); }
    var tl = byText('#scr-result span', '振付のタイムライン'); if (tl) { var tlw = document.createElement('span'); tlw.style.cssText = 'display:inline-flex;align-items:center;gap:6px'; tl.parentNode.insertBefore(tlw, tl); tlw.appendChild(tl); add('tl', tlw, tl.closest('div')); }
    var sy = $('sync'); if (sy) { var sr = document.createElement('div'); sr.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:-12px'; sy.parentNode.insertBefore(sr, sy); add('syncTbl', sr, sr); }
    var lg = byText('#scr-result span', '基板の記録'); if (lg) { var lr = wrapRow(lg); lg.style.flex = ''; add('log', lr, lr); }
    var ex = $('btn-export'); var r4 = wrapRow(ex); add('exp', r4, r4);
  })();


  function store(key, val) { try { if (val === undefined) { var s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return null; } }
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600); }
  function fmt(t) { t = Math.max(0, t); var m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
  function bpmText(t) { return t > 0 && isFinite(t) ? Math.round(t) + ' BPM' : 'テンポ不明'; }
  function fmtShort(t) { var m = Math.floor(t / 60), s = Math.floor(t - m * 60); return m + ':' + (s < 10 ? '0' : '') + s; }
  var NS = 'http://www.w3.org/2000/svg';
  function mk(tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }

  // ================= デジタルメーター（DA-2） =================
  var EDGES = (function () { var e = [], i; for (i = -60; i < -30; i += 3) e.push(i); e.push(-30); for (i = -28; i < -12; i += 2) e.push(i); e.push(-12); for (i = -11; i < -6; i += 1) e.push(i); e.push(-6); for (i = -5.5; i < 0; i += 0.5) e.push(i); e.push(0); return e; })();
  var NSEG = EDGES.length - 1;
  function frac(db) { if (db <= EDGES[0]) return 0; if (db >= EDGES[NSEG]) return 1; for (var k = 0; k < NSEG; k++) if (db <= EDGES[k + 1]) return (k + (db - EDGES[k]) / (EDGES[k + 1] - EDGES[k])) / NSEG; return 1; }
  var ON = { g: 'linear-gradient(180deg,#a5ffcd,#22d97a)', a: 'linear-gradient(180deg,#ffdb8d,#f79a10)', r: 'linear-gradient(180deg,#ffa396,#e21f16)' };
  var GLOW = { g: '0 0 9px rgba(48,235,140,.85),inset 0 0 3px rgba(255,255,255,.7)', a: '0 0 9px rgba(255,170,40,.85),inset 0 0 3px rgba(255,255,255,.65)', r: '0 0 10px rgba(255,60,45,.95),inset 0 0 3px rgba(255,255,255,.65)' };
  var OFF = { g: 'linear-gradient(180deg,#102a1c,#091710)', a: 'linear-gradient(180deg,#2b1d09,#191106)', r: 'linear-gradient(180deg,#2b110d,#180908)' };
  var OFFS = 'inset 0 1px 1px rgba(0,0,0,.85),inset 0 -1px 0 rgba(255,255,255,.03)';
  var HW = 2.15, TIP = 2;
  function pl(arr) { return arr.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }
  function Hs(c, x0, x1) { return pl([[x0, c], [x0 + TIP, c - HW], [x1 - TIP, c - HW], [x1, c], [x1 - TIP, c + HW], [x0 + TIP, c + HW]]); }
  function Vs(cx, y0, y1) { return pl([[cx, y0], [cx + HW, y0 + TIP], [cx + HW, y1 - TIP], [cx, y1], [cx - HW, y1 - TIP], [cx - HW, y0 + TIP]]); }
  var SP = { a: Hs(2.2, 3, 21), b: Vs(21.8, 3.5, 19.3), c: Vs(21.8, 22.7, 38.5), d: Hs(39.8, 3, 21), e: Vs(2.2, 22.7, 38.5), f: Vs(2.2, 3.5, 19.3), g: Hs(21, 3, 21) };
  var MINUS = Hs(21, 1, 13), DIG = { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' }, ORDER = 'abcdefg'.split('');

  function createDigital(host) {
    host.innerHTML = '';
    var root = document.createElement('div'); root.className = 'da';
    root.innerHTML = '<div class="plate-h" style="padding:0 3px"><div><div class="brand">RAINBOW <b>STICK</b></div><div class="sub">DIGITAL STEREO PEAK METER</div></div><div class="da-meta"><span class="u">dBFS</span><span><i></i>LOCK</span></div></div>';
    host.appendChild(root);
    var ch = {};
    ['L', 'R'].forEach(function (c) {
      var row = document.createElement('div'); row.className = 'da-ch';
      row.innerHTML = '<div class="ch">' + c + '</div><div class="da-scale"></div><div class="da-barw"><div class="da-segs"></div><div class="da-pk"></div></div><div class="da-num"><svg viewBox="0 0 103 44" role="img" aria-label="' + (c === 'L' ? '左' : '右') + 'チャンネルのレベル"></svg><div class="da-ov"><i></i>OVER</div></div>';
      root.appendChild(row);
      var sc = row.querySelector('.da-scale');
      [-60, -30, -12, -6, 0].forEach(function (v) { var s = document.createElement('span'); var p = frac(v) * 100; s.textContent = v; if (v >= -6) s.className = 'hot'; s.style.left = p + '%'; s.style.transform = p > 90 ? 'translateX(-100%)' : (p < 5 ? 'none' : 'translateX(-50%)'); sc.appendChild(s); });
      var segs = row.querySelector('.da-segs'), kids = [];
      for (var k = 0; k < NSEG; k++) { var d = document.createElement('i'); var mid = (EDGES[k] + EDGES[k + 1]) / 2; d.dataset.t = mid <= -15 ? 'g' : (mid <= -6 ? 'a' : 'r'); d.style.background = OFF[d.dataset.t]; d.style.boxShadow = OFFS; segs.appendChild(d); kids.push(d); }
      var svg = row.querySelector('svg'), g = mk('g', { transform: 'translate(0,1)' }, svg), polys = [];
      polys.push(mk('polygon', { points: MINUS }, g));
      [16, 43, 77].forEach(function (x) { var gg = mk('g', { transform: 'translate(' + x + ',0)' }, g); ORDER.forEach(function (sg) { polys.push(mk('polygon', { points: SP[sg] }, gg)); }); });
      var dot = mk('rect', { x: 69.6, y: 35.2, width: 5, height: 5, rx: 1.1 }, g);
      ch[c] = { kids: kids, pk: row.querySelector('.da-pk'), ov: row.querySelector('.da-ov'), polys: polys, dot: dot, cur: -60, peak: -60, pu: 0, cu: 0, lit: -1, key: '' };
    });
    function num(st, v, clip) {
      if (v > 0) v = 0; if (v < -99.9) v = -99.9;
      var a = Math.abs(v), ip = Math.floor(a + 1e-9), th = Math.round((a - ip) * 10); if (th > 9) { th = 0; ip++; }
      var ds = [String(Math.floor(ip / 10)), String(ip % 10), String(th)], key = ds.join('') + (clip ? 'c' : '');
      if (key === st.key) return; st.key = key;
      var lit = clip ? '#ff6f60' : '#ffb347', off = clip ? '#3a1713' : '#241a12';
      st.polys[0].setAttribute('fill', v < -0.04 ? lit : off);
      for (var i = 0; i < 3; i++) for (var s = 0; s < 7; s++) st.polys[1 + i * 7 + s].setAttribute('fill', DIG[ds[i]].indexOf(ORDER[s]) >= 0 ? lit : off);
      st.dot.setAttribute('fill', lit);
    }
    return {
      set: function (dbL, dbR, dt, now) {
        [['L', dbL], ['R', dbR]].forEach(function (p) {
          var st = ch[p[0]], target = Math.max(-60, Math.min(0, p[1]));
          st.cur += (target - st.cur) * (target > st.cur ? 1 - Math.exp(-dt / 0.010) : 1 - Math.exp(-dt / 0.34));
          var lit = Math.round(frac(st.cur) * NSEG);
          if (lit !== st.lit) { for (var k = 0; k < NSEG; k++) { var on = k < lit, t = st.kids[k].dataset.t; if ((st.lit < 0) || (k >= Math.min(lit, st.lit) && k < Math.max(lit, st.lit))) { st.kids[k].style.background = on ? ON[t] : OFF[t]; st.kids[k].style.boxShadow = on ? GLOW[t] : OFFS; } } st.lit = lit; }
          if (st.cur > st.peak) { st.peak = st.cur; st.pu = now + 900; } else if (now > st.pu) st.peak = Math.max(-60, st.peak - dt * 7.5);
          st.pk.style.left = (frac(st.peak) * 100).toFixed(2) + '%'; st.pk.style.opacity = st.peak > -59.5 ? 1 : 0;
          if (st.cur >= -0.15) st.cu = now + 1500;
          var clip = now < st.cu; st.ov.className = 'da-ov' + (clip ? ' on' : '');
          num(st, st.cur, clip);
        });
      }
    };
  }

  // ================= アナログメーター（VU-2） =================
  var SCALE = [[-20, 0], [-10, .23], [-7, .34], [-5, .43], [-3, .53], [-2, .60], [-1, .67], [0, .80], [1, .865], [2, .935], [3, 1]];
  var A0 = -52, SW = 104, PX = 170, PY = 318;
  function polar(r, a) { var rad = a * Math.PI / 180; return [PX + r * Math.sin(rad), PY - r * Math.cos(rad)]; }
  function vuToT(v) { if (v <= -20) return 0; if (v >= 3) return 1; for (var i = 0; i < SCALE.length - 1; i++) { var a = SCALE[i], b = SCALE[i + 1]; if (v >= a[0] && v <= b[0]) return a[1] + (v - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); } return 0; }
  var uid = 0;
  function createAnalog(host) {
    host.innerHTML = '';
    var plate = document.createElement('div'); plate.className = 'plate';
    plate.innerHTML = '<div class="plate-h"><div><div class="brand">RAINBOW <b>STICK</b></div><div class="sub">STEREO LEVEL METER</div></div><div class="pwr"><i></i>POWER</div></div><div class="vu-grid"></div>';
    host.appendChild(plate);
    var grid = plate.querySelector('.vu-grid'), meters = {};
    ['L', 'R'].forEach(function (c) {
      var id = 'vu' + (uid++), wrap = document.createElement('div');
      wrap.innerHTML = '<svg viewBox="0 0 340 340" class="vu-svg" role="img" aria-label="' + (c === 'L' ? '左' : '右') + 'チャンネルのVUメーター"><defs>'
        + '<linearGradient id="bz' + id + '" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0%" stop-color="#9aa0aa"/><stop offset="16%" stop-color="#3a3d44"/><stop offset="48%" stop-color="#71767f"/><stop offset="78%" stop-color="#232529"/><stop offset="100%" stop-color="#555a63"/></linearGradient>'
        + '<radialGradient id="dl' + id + '" cx="50%" cy="16%" r="96%"><stop offset="0%" stop-color="#fdf5dd"/><stop offset="40%" stop-color="#f3ddb2"/><stop offset="76%" stop-color="#e3c68f"/><stop offset="100%" stop-color="#bd9a6a"/></radialGradient>'
        + '<radialGradient id="gl' + id + '" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffe0a3" stop-opacity=".9"/><stop offset="100%" stop-color="#ffe0a3" stop-opacity="0"/></radialGradient>'
        + '<linearGradient id="gs' + id + '" x1="0" y1="0" x2=".5" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".42"/><stop offset="26%" stop-color="#fff" stop-opacity=".07"/><stop offset="55%" stop-color="#fff" stop-opacity="0"/></linearGradient>'
        + '<radialGradient id="cp' + id + '" cx="34%" cy="28%" r="75%"><stop offset="0%" stop-color="#f6e7c2"/><stop offset="50%" stop-color="#a1814a"/><stop offset="100%" stop-color="#33260f"/></radialGradient>'
        + '<clipPath id="cl' + id + '"><rect x="7" y="25" width="326" height="304" rx="13"/></clipPath></defs>'
        + '<rect x="1" y="19" width="338" height="316" rx="19" fill="url(#bz' + id + ')"/><rect x="7" y="25" width="326" height="304" rx="13" fill="url(#dl' + id + ')"/>'
        + '<g clip-path="url(#cl' + id + ')"><ellipse class="glow" cx="170" cy="66" rx="152" ry="96" fill="url(#gl' + id + ')" opacity=".5"/><g class="sc"></g>'
        + '<text x="170" y="98" text-anchor="middle" font-size="30" letter-spacing="5" font-weight="600" fill="#5a3d24" opacity=".8">VU</text>'
        + '<rect x="7" y="25" width="326" height="304" fill="url(#gs' + id + ')"/><path d="M18 25 L96 25 L38 329 L7 329 Z" fill="#fff" opacity=".06"/></g>'
        + '<rect x="7" y="25" width="326" height="304" rx="13" fill="none" stroke="rgba(58,38,18,.38)" stroke-width="1"/>'
        + '<g class="needle" transform="rotate(-52 170 318)"><path d="M168.6 326 L169.5 150 L170 146 L170.5 150 L171.4 326 Z" fill="#3f1f10"/><circle cx="170" cy="318" r="11" fill="url(#cp' + id + ')"/><circle cx="170" cy="318" r="11" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1"/><circle cx="170" cy="318" r="3" fill="#2a1c0b" opacity=".55"/></g></svg>'
        + '<div class="vu-foot"><span class="ch">' + c + '</span><span class="vled"></span><span class="pk">PEAK</span></div>';
      grid.appendChild(wrap);
      var g = wrap.querySelector('.sc');
      var p0 = polar(166, A0 + .8 * SW), p1 = polar(166, A0 + SW);
      mk('path', { d: 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A166 166 0 0 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2), fill: 'none', stroke: '#b02a1e', 'stroke-width': 17, opacity: .8 }, g);
      for (var i = 0; i < SCALE.length - 1; i++) for (var k = 1; k < 5; k++) { var t = SCALE[i][1] + (SCALE[i + 1][1] - SCALE[i][1]) * k / 5, a = A0 + t * SW, P = polar(157, a), Q = polar(171, a); mk('line', { x1: P[0].toFixed(2), y1: P[1].toFixed(2), x2: Q[0].toFixed(2), y2: Q[1].toFixed(2), stroke: '#4a3521', 'stroke-width': 1.2, opacity: .6 }, g); }
      var show = { '-20': 1, '-10': 1, '-7': 1, '-5': 1, '-3': 1, '0': 1, '3': 1 };
      SCALE.forEach(function (s) { var a = A0 + s[1] * SW, C = polar(149, a), D = polar(172, a), L = polar(132, a), red = s[0] >= 0, col = red ? '#a8231b' : '#3f2c19'; mk('line', { x1: C[0].toFixed(2), y1: C[1].toFixed(2), x2: D[0].toFixed(2), y2: D[1].toFixed(2), stroke: col, 'stroke-width': red ? 3 : 2.4, 'stroke-linecap': 'round' }, g); if (show[String(s[0])]) { var tx = mk('text', { x: L[0].toFixed(2), y: (L[1] + 7).toFixed(2), 'text-anchor': 'middle', 'font-size': 19, 'font-weight': 700, fill: col }, g); tx.textContent = (s[0] > 0 ? '+' : '') + s[0]; } });
      meters[c] = { needle: wrap.querySelector('.needle'), glow: wrap.querySelector('.glow'), led: wrap.querySelector('.vled'), val: -20, pu: 0 };
    });
    return {
      set: function (vL, vR, dt, now) {
        [['L', vL], ['R', vR]].forEach(function (p) {
          var m = meters[p[0]], target = Math.max(-20, Math.min(3, p[1]));
          m.val += (target - m.val) * (1 - Math.exp(-dt / 0.30));
          m.needle.setAttribute('transform', 'rotate(' + (A0 + vuToT(m.val) * SW).toFixed(2) + ' 170 318)');
          m.glow.setAttribute('opacity', (0.34 + 0.22 * Math.max(0, Math.min(1, (m.val + 20) / 23))).toFixed(3));
          if (m.val > 0.85) m.pu = now + 320;
          m.led.className = 'vled' + (now < m.pu ? ' on' : '');
        });
      }
    };
  }

  // 待機中の自然な揺れ（元のメーターファイルと同じ考え方）
  var simK = { aL: 0, aR: 0, dL: 0, dR: 0 }, t0 = performance.now();
  function simAnalog(ch, t, dt) { var ph = ch === 'L' ? 0 : 1.73, k = 'a' + ch; if (Math.random() < dt * 0.6) simK[k] = 5 + Math.random() * 5.5; simK[k] *= Math.exp(-dt / 0.3); return -9 + 5.4 * Math.sin(t * .83 + ph) + 3.1 * Math.sin(t * 1.71 + ph * 1.7) + 1.7 * Math.sin(t * 3.13 + ph * .6) + simK[k]; }
  function simDigital(ch, t, dt) { var ph = ch === 'L' ? 0 : 2.1, k = 'd' + ch; if (Math.random() < dt * 0.8) simK[k] = 6 + Math.random() * 14; simK[k] *= Math.exp(-dt / 0.35); return -24 + 7.5 * Math.sin(t * .63 + ph) + 3.4 * Math.sin(t * 1.37 + ph * 1.6) + 2.2 * Math.sin(t * .23 + ph * .8) + 1.4 * Math.sin(t * 2.9 + ph * 2.2) + simK[k]; }

  // ================= 画面 =================
  var screens = ['home', 'analyze', 'result'], cur = 'home';
  function show(name) { cur = name; screens.forEach(function (s) { $('scr-' + s).hidden = s !== name; }); $('boardbar').hidden = name === 'analyze'; window.scrollTo(0, 0); if (name === 'result') { sizeTimeline(); drawTimelineBase(); } }

  var mHome = createDigital($('meter-home')), mAnalog = createAnalog($('meter-analog')), mDig2 = createDigital($('meter-digital')), mPlay = createDigital($('meter-play'));
  var meterMode = store('rs.meter') || 'analog';
  function setMeterMode(m) { meterMode = m; store('rs.meter', m); $('meter-analog').hidden = m !== 'analog'; $('meter-digital').hidden = m !== 'digital'; document.querySelectorAll('[data-meter]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.meter === m ? 'true' : 'false'); }); }
  document.querySelectorAll('[data-meter]').forEach(function (b) { b.addEventListener('click', function () { setMeterMode(b.dataset.meter); }); });
  setMeterMode(meterMode);

  // ================= 曲の読み込みと解析 =================
  var ctx = null, song = null, res = null, cancelled = false;
  function getCtx() { if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; ctx = new C(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }

  var STEP_RANGE = { load: [0, 10], level: [10, 70], beat: [70, 82], motion: [82, 100] }, ORDER_ST = ['load', 'level', 'beat', 'motion'];
  function setStep(k, p, note) {
    var idx = ORDER_ST.indexOf(k);
    document.querySelectorAll('.step').forEach(function (el, i) {
      var s = i < idx ? 'done' : (i === idx ? (p >= 1 ? 'done' : 'now') : 'wait');
      el.dataset.s = s; el.querySelector('.dot').textContent = s === 'done' ? '✓' : String(i + 1);
    });
    if (note !== undefined) document.querySelector('.step[data-k="' + k + '"] [data-note]').textContent = note;
    var r = STEP_RANGE[k], pct = Math.round(r[0] + (r[1] - r[0]) * Math.min(1, p));
    $('an-bar').style.width = pct + '%'; $('an-pct').textContent = pct + '%';
    $('an-msg').textContent = { load: '曲を読み込んでいます', level: '音の強さと響きを測っています', beat: '拍とテンポを探しています', motion: '振付を作っています' }[k];
  }
  function resetSteps() { document.querySelectorAll('.step').forEach(function (el, i) { el.dataset.s = 'wait'; el.querySelector('.dot').textContent = String(i + 1); el.querySelector('[data-note]').textContent = ''; }); $('an-bar').style.width = '0%'; $('an-pct').textContent = '0%'; $('an-err').hidden = true; }

  function channelDb(buf) {
    var n = Math.ceil(buf.duration * FPS), out = [], win = Math.round(buf.sampleRate / FPS);
    for (var c = 0; c < Math.min(2, buf.numberOfChannels); c++) {
      var d = buf.getChannelData(c), arr = new Float32Array(n);
      for (var i = 0; i < n; i++) { var s = 0, cnt = 0, a = i * win; for (var j = a; j < a + win && j < d.length; j += 2) { s += d[j] * d[j]; cnt++; } arr[i] = cnt ? 20 * Math.log10(Math.sqrt(s / cnt) * 1.414 + 1e-7) : -90; }
      out.push(arr);
    }
    if (out.length === 1) out.push(out[0]);
    return out;
  }

  async function runAnalysis(name, getBuffer, sampleFile) {
    stopPlay(true);
    cancelled = false; resetSteps(); $('an-name').textContent = name; show('analyze');
    setStep('load', 0);
    var buf;
    try { buf = await getBuffer(); }
    catch (e) { $('an-err').textContent = 'この曲を読み込めませんでした。MP3ファイルか確認して、もう一度選んでください。'; $('an-err').hidden = false; return; }
    if (cancelled) return;
    setStep('load', 1, fmtShort(buf.duration));
    var t = performance.now(), a, r;
    try {
      // 曲全体を 22050Hz・モノラルにする（PC版の解析と同じ条件）
      var oc = new OfflineAudioContext(1, Math.max(1, Math.round(buf.duration * A.SR)), A.SR), os = oc.createBufferSource();
      os.buffer = buf; os.connect(oc.destination); os.start();
      var mono = (await oc.startRendering()).getChannelData(0);
      if (cancelled) return;
      // 曲の間に無音がある「メドレー」は、曲ごとに振付を作ってつなぐ（choreo.js の choreographAll）
      var all = await A.choreographAll(mono, function (k, p) { setStep(k, p); });
      a = all.a;
      if (cancelled) return;
      setStep('level', 1, Math.round(a.dur * FPS).toLocaleString() + 'コマ');
      setStep('motion', 0);
      await new Promise(function (r0) { setTimeout(r0, 30); });
      r = decorate(all.r);
    } catch (e) { $('an-err').textContent = 'この曲を解析できませんでした（' + ((e && e.message) || 'エラー') + '）。別の曲を選んでください。'; $('an-err').hidden = false; return; }
    if (cancelled) return;
    setStep('beat', 1, bpmText(r.tempo));
    setStep('motion', 1, '8の字' + r.eights.length + '回');
    song = { name: name, buf: buf, ch: channelDb(buf), secs: (performance.now() - t) / 1000 };
    res = r; playOff = 0; paused = false;
    res.key = name + '|' + r.cmd.length + '|' + r.sum;
    var rec = (store('rs.recent.v1') || []).filter(function (x) { return x.name !== name; });
    rec.unshift({ name: name, dur: buf.duration, tempo: Math.round(r.tempo), flips: r.revCount, sample: sampleFile || null });
    store('rs.recent.v1', rec.slice(0, 5)); renderRecent();
    await new Promise(function (r2) { setTimeout(r2, 500); });
    if (cancelled) return;
    renderResult(); show('result'); gRender();
    if (r.silent) toast('この曲には音が入っていないようです。振付はありません');
    else if (r.cmd.length > Board.MAX_FRAMES) bdLog('この曲は10分より長いため、基板が動かせるのは最初の10分までです（基板が覚えられる長さの上限）', true);
    if (Board.state === 'on') ensureLoaded().catch(function (e) { bdLog(e.message, true); });
  }

  $('file-mp3').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var ac = getCtx();
    runAnalysis(f.name, function () { return f.arrayBuffer().then(function (ab) { return new Promise(function (ok, ng) { ac.decodeAudioData(ab, ok, ng); }); }); });
    e.target.value = '';
  });
  // サンプル曲（このアプリと一緒に置いてある4曲）
  var SAMPLES_ALL = [
    { file: 'samples/jupiter.mp3', name: 'ホルスト「惑星」より 木星', dur: '8:27' },
    { file: 'samples/aria.mp3', name: 'G線上のアリア', dur: '4:30' },
    { file: 'samples/italy.mp3', name: 'メンデルスゾーン 交響曲第4番「イタリア」第1楽章', dur: '7:32' },
    { file: 'samples/spring.mp3', name: '春', dur: '3:04' }
  ];
  // 同梱するサンプルを絞る（Android版はホルストのみ：window.RS_SAMPLES=['jupiter']）
  var SAMPLES = window.RS_SAMPLES ? SAMPLES_ALL.filter(function (x) { return window.RS_SAMPLES.some(function (k) { return x.file.indexOf(k) >= 0; }); }) : SAMPLES_ALL;
  function analyzeSample(sm) {
    var ac = getCtx();
    runAnalysis(sm.name, function () {
      return fetch(sm.file).then(function (r) { if (!r.ok) throw new Error('not found'); return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (ok, ng) { ac.decodeAudioData(ab, ok, ng); }); });
    }, sm.file);
  }
  (function () {
    var w = $('samples');
    SAMPLES.forEach(function (sm) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'recent-item';
      b.style.cssText = 'cursor:pointer;width:100%;text-align:left;font:inherit;color:inherit;min-height:56px';
      b.innerHTML = '<span style="width:36px;height:36px;border-radius:18px;background:linear-gradient(180deg,#FFFFFF 0%,#E3E6EA 100%);color:#121316;box-shadow:inset 0 1px 0 #fff,0 3px 0 #6E737C,0 4px 8px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;flex:none" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span><span style="min-width:0;flex:1;display:flex;flex-direction:column"><span class="nm"></span><span class="mt"></span></span>';
      b.querySelector('.nm').textContent = sm.name; b.querySelector('.mt').textContent = sm.dur;
      b.addEventListener('click', function () { analyzeSample(sm); });
      w.appendChild(b);
    });
  })();
  // ずれの確認：1秒ごとのクリック音に合わせて、振付と同じ動き（拍の直前に電気を切り、拍で入れ直す）をする
  function openSyncTest() {
    stopPlay(true);
    var ac = getCtx(), DUR = 60, sr = ac.sampleRate, buf = ac.createBuffer(1, DUR * sr, sr), d = buf.getChannelData(0), b, i;
    for (b = 1; b < DUR; b++) {
      var i0 = b * sr, n = Math.round(0.04 * sr), hi = b % 4 === 1, f = hi ? 1760 : 1320, g = hi ? 0.9 : 0.6;
      for (i = 0; i < n; i++) d[i0 + i] = g * Math.sin(2 * Math.PI * f * i / sr) * (1 - i / n);
    }
    var N = DUR * FPS, cmd = new Int8Array(N), base = Math.trunc(A.CAP * 0.22), kick = Math.trunc(A.CAP * 0.26), start = Math.trunc(A.CAP * 0.28);
    cmd.fill(base);
    for (i = 0; i < 20; i++) cmd[i] = start;
    for (b = 1; b < DUR; b++) {
      var at = b * FPS;
      for (i = at - 8; i < at; i++) cmd[i] = 0;
      for (i = at; i < at + 5; i++) cmd[i] = kick;
    }
    cmd[N - 1] = 0;
    res = decorate({ cmd: cmd, ncut: DUR - 1, eights: [], flips: [], scenes: [{ a: 0, b: DUR, kind: '電気を切る', weak: false, big: false }], tempo: 60, slow: false, plan: { ph: [] }, info: '音と動きのずれの確認' });
    res.key = 'sync-test|' + res.sum;
    song = { name: 'ずれの確認（1秒ごとのクリック音）', buf: buf, ch: channelDb(buf), secs: 0 };
    playOff = 0; paused = false;
    renderResult(); show('result'); gRender();
    if (Board.state === 'on') ensureLoaded().catch(function (e) { bdLog(e.message, true); });
  }
  $('btn-sync-test').addEventListener('click', openSyncTest);
  // ================= メトロノーム（球体の上下でリズムを刻む） =================
  // 拍＝球体の下端が一番下まで「落ちきった瞬間」。拍で電気を入れて上げ、次の拍の少し前に電気を切って、拍でちょうど落ちきるようにする。
  // 電気を切る時刻は、画面のスティックと同じ計算（上がる速さ・落ちる速さ）で、落ちきる瞬間が拍に来るように自動で求める。
  var MT_KEY = 'rs.metro', MT = { bpm: 80, beats: 4, power: 22, click: 1, rise: 0.15, fall: 0.2 };
  try { var mtSaved = JSON.parse(localStorage.getItem(MT_KEY) || 'null'); if (mtSaved) for (var mk in MT) if (typeof mtSaved[mk] === 'number') MT[mk] = mtSaved[mk]; } catch (e) { }
  function mtSave() { try { localStorage.setItem(MT_KEY, JSON.stringify(MT)); } catch (e) { } }
  var MT_K = 150, MT_C = 2 * Math.sqrt(150) * 0.85;   // メトロノームでは球体の形が回転の速さに素早く付いていく（実物は電気を切るとすぐ落ちる）
  var MT_KICK = 26, MT_KICK_S = 0.1, MT_ACC = 4, MT_LAND = 0.2, MT_DUR = 300, MT_PRE = 1.2;
  // 画面のスティックの計算（drawStick と同じ式）で、1回の上下をまねる。cut＝次の拍の何秒前に電気を切るか
  function mtSimulate(pw, P, cut, rise, fall) {
    var dt = 0.004, v = 0, shape = 0, sv = 0, land = null, peak = 0, cycles = 6, T = P * cycles;
    var tv = function (pc) { return Math.pow(Math.min(1, pc / 35), 0.6); };
    for (var t = 0; t < T + P; t += dt) {
      var c = Math.floor(t / P), u = t - c * P, on = c < cycles && u < P - cut;
      var target = on ? tv(u < MT_KICK_S ? Math.max(pw, MT_KICK) : pw) : 0;
      var tau = target === 0 || target < v ? fall : rise;
      v += (target - v) * (1 - Math.exp(-dt / tau));
      sv += ((v - shape) * MT_K - sv * MT_C) * dt; shape = Math.max(0, Math.min(1.12, shape + sv * dt));
      if (c === cycles - 1) {
        var sp = Math.pow(Math.max(0, Math.min(1.08, (shape - 0.2) / 0.8)), 1.3); if (sp > peak) peak = sp;
        if (land === null && u >= P - cut && shape <= MT_LAND) land = u;
      }
      if (c === cycles && land === null && shape <= MT_LAND) land = P + u;
    }
    return { err: land === null ? 9 : land - P, peak: peak };
  }
  // 落ちきる瞬間が拍に来る「電気を切る時刻」を探す
  function mtSolve(pw, P) {
    var lo = 0.04, hi = Math.max(0.05, P - 0.06), a = mtSimulate(pw, P, lo, MT.rise, MT.fall), b = mtSimulate(pw, P, hi, MT.rise, MT.fall);
    if (a.err <= 0) return { cut: lo, ok: true, peak: a.peak, err: a.err };
    if (b.err > 0.005) return { cut: hi, ok: false, peak: b.peak, err: b.err };
    for (var k = 0; k < 22; k++) { var m = (lo + hi) / 2, r = mtSimulate(pw, P, m, MT.rise, MT.fall); if (r.err > 0) lo = m; else hi = m; }
    var f = mtSimulate(pw, P, hi, MT.rise, MT.fall);
    return { cut: hi, ok: true, peak: f.peak, err: f.err };
  }
  function mtPlan() {
    var T = 60 / MT.bpm, plan = null;
    // 1拍に1回上下できるか（落ちきって、ある程度の高さまで上がるか）。無理なら2拍に1回
    for (var per = 1; per <= 2; per++) {
      var P = T * per, s0 = mtSolve(MT.power, P), s1 = MT.beats > 1 ? mtSolve(MT.power + MT_ACC, P) : s0;
      plan = { per: per, P: P, T: T, norm: s0, acc: s1 };
      if (s0.ok && s1.ok && s0.peak >= 0.25) break;
    }
    return plan;
  }
  function openMetro() {
    stopPlay(true);
    var pl = mtPlan(), T = pl.T, P = pl.P, sr = 16000, ac = getCtx();
    // 始まる前のカウント：1小節ぶん（最大4拍）のクリック音を鳴らしてから、1拍目に球体が落ちきる
    var cnt = Math.min(MT.beats > 1 ? MT.beats : 4, 4);
    MT_PRE = Math.max(1.2, cnt * T + 0.3);
    var nBeats = Math.floor((MT_DUR - MT_PRE) / T), DUR = MT_PRE + nBeats * T + 0.3;
    var buf = ac.createBuffer(1, Math.ceil(DUR * sr), sr), d = buf.getChannelData(0), i, n;
    var beats = [];
    for (n = 0; n <= nBeats; n++) {
      var tb = MT_PRE + n * T, acc = MT.beats > 1 && n % MT.beats === 0; beats.push({ t: tb, acc: acc });
      if (!MT.click) continue;
      var i0 = Math.round(tb * sr), L = Math.round(0.035 * sr), f = acc ? 1760 : 1320, g = acc ? 0.9 : 0.55;
      for (i = 0; i < L && i0 + i < d.length; i++) d[i0 + i] = g * Math.sin(2 * Math.PI * f * i / sr) * (1 - i / L);
    }
    if (MT.click) for (var c = 1; c <= cnt; c++) {   // カウントの音（拍の音より低く、短い木の音のような音）
      var ci0 = Math.round((MT_PRE - c * T) * sr), CL = Math.round(0.03 * sr);
      if (ci0 < 0) continue;
      for (i = 0; i < CL && ci0 + i < d.length; i++) d[ci0 + i] = 0.5 * Math.sin(2 * Math.PI * 880 * i / sr) * (1 - i / CL);
    }
    var N = Math.ceil(DUR * FPS), cmd = new Int8Array(N), strokes = 0;
    function fill(a, b, pc) { var v = Math.trunc(A.CAP * pc / 100); for (var k = Math.max(0, Math.round(a * FPS)); k < Math.min(N, Math.round(b * FPS)); k++) cmd[k] = v; }
    // 上下は拍子の頭（1拍目）に落ちきるようにそろえる。最初の1回は曲の始めから
    for (n = -pl.per; n + pl.per <= nBeats; n += pl.per) {
      var land = MT_PRE + (n + pl.per) * T, start = Math.max(0, land - P), accN = MT.beats > 1 && (n + pl.per) % MT.beats === 0;
      var sol = accN ? pl.acc : pl.norm, pw = MT.power + (accN ? MT_ACC : 0), off = land - sol.cut + 0.02;   // 0.02：20msごとの区切りで早めに落ちる分の補正
      if (off <= start + 0.05) continue;
      fill(start, off, pw); fill(start, Math.min(off, start + MT_KICK_S), Math.max(pw, MT_KICK));
      strokes++;
    }
    cmd[N - 1] = 0;
    var mode = (pl.per === 1 ? '1拍に1回上下' : '2拍に1回上下（速いテンポ）') + (pl.norm.ok ? '' : '・落ちきれない時があります');
    res = decorate({ cmd: cmd, ncut: strokes, eights: [], flips: [], scenes: [{ a: 0, b: DUR, kind: '電気を切る', weak: false, big: false }], tempo: MT.bpm, slow: false, plan: { ph: [] }, info: 'メトロノーム：' + mode, metro: { beats: beats, T: T, plan: pl, mode: mode } });
    res.key = 'metro|' + MT.bpm + '|' + MT.beats + '|' + MT.power + '|' + MT.rise + '|' + MT.fall + '|' + res.sum;
    song = { name: 'メトロノーム ' + MT.bpm + '拍/分' + (MT.beats > 1 ? '・' + MT.beats + '拍子' : ''), buf: buf, ch: channelDb(buf), secs: 0 };
    playOff = 0; paused = false; mtErr = [];
    renderResult(); show('result'); sizeTimeline(); drawTimelineBase(); mtShow(); gRender();
    if (Board.state === 'on') ensureLoaded().catch(function (e) { bdLog(e.message, true); });
  }
  function mtShow() {
    $('mt-bpm').textContent = MT.bpm; $('mt-slider').value = MT.bpm;
    $('mt-mode').textContent = res && res.metro ? res.metro.mode : '';
    [['mt-beats', MT.beats], ['mt-power', MT.power], ['mt-click', MT.click]].forEach(function (x) {
      Array.prototype.forEach.call($(x[0]).querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(+b.dataset.v === x[1])); });
    });
    $('mt-fall').value = MT.fall; $('mt-rise').value = MT.rise;
    $('mt-fall-v').textContent = Math.round(MT.fall * 1000) + ' ms'; $('mt-rise-v').textContent = Math.round(MT.rise * 1000) + ' ms';
  }
  // 設定を変えたら作り直す（再生中なら、作り直して続ける）
  var mtTimer = null;
  function mtChange(now) {
    mtSave(); mtShow();
    clearTimeout(mtTimer);
    mtTimer = setTimeout(function () { var was = play.on; openMetro(); if (was) startPlay(); }, now ? 0 : 350);
  }
  $('btn-metro').addEventListener('click', openMetro);
  // メトロノームの「スタート／ストップ」（テンポの近く）。ストップすると次は最初の拍から
  $('mt-start').addEventListener('click', function () { if (play.on) stopPlay(true); else startPlay(); });
  $('mt-minus').addEventListener('click', function () { MT.bpm = Math.max(40, MT.bpm - 1); mtChange(); });
  $('mt-plus').addEventListener('click', function () { MT.bpm = Math.min(200, MT.bpm + 1); mtChange(); });
  $('mt-slider').addEventListener('input', function (e) { MT.bpm = +e.target.value; mtSave(); mtShow(); });
  $('mt-slider').addEventListener('change', function () { mtChange(true); });
  $('mt-help').addEventListener('click', function () {
    var box = $('mt-helpbox'), open = box.hidden; box.hidden = !open; this.setAttribute('aria-expanded', String(open));
  });
  var taps = [];
  $('mt-tap').addEventListener('click', function () {
    var t = performance.now(); if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
    taps.push(t); if (taps.length > 6) taps.shift();
    if (taps.length >= 3) { var iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); MT.bpm = Math.max(40, Math.min(200, Math.round(60000 / iv))); mtChange(); }
  });
  [['mt-beats', 'beats'], ['mt-power', 'power'], ['mt-click', 'click']].forEach(function (x) {
    $(x[0]).addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; MT[x[1]] = +b.dataset.v; mtChange(true); });
  });
  ['fall', 'rise'].forEach(function (k) {
    $('mt-' + k).addEventListener('input', function (e) { MT[k] = +e.target.value; mtSave(); mtShow(); });
    $('mt-' + k).addEventListener('change', function () { mtChange(true); });
  });
  // 再生中の「高さ」の線と拍のランプ、落ちきる瞬間と拍のずれ
  var mtHist = [], mtErr = [], mtWasUp = false;
  function mtFrame(pos) {
    if (!res || !res.metro) return;
    var M = res.metro, c = $('mt-trace'), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(c.clientWidth * dpr)) { c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(90 * dpr); }
    var g = c.getContext('2d'), W = c.width, H = c.height, span = 4;
    if (!play.on) mtHist = []; else { mtHist.push([pos, lastSp]); while (mtHist.length && mtHist[0][0] < pos - span) mtHist.shift(); }
    // 落ちきった瞬間を見つけて、いちばん近い拍とのずれを記録
    if (play.on) {
      if (lastSp > 0.15) mtWasUp = true;
      else if (mtWasUp && lastSp <= 0.001) {
        mtWasUp = false; var k = Math.round((pos - MT_PRE) / M.T), e = (pos - (MT_PRE + k * M.T)) * 1000;
        if (Math.abs(e) < M.T * 500) { mtErr.push(e); if (mtErr.length > 16) mtErr.shift(); var av = mtErr.reduce(function (a, b) { return a + b; }, 0) / mtErr.length; $('mt-err').textContent = '落ちきる瞬間と拍のずれ（画面）：' + (av >= 0 ? '+' : '−') + Math.abs(av).toFixed(0) + ' ms（遅れが＋）'; }
      }
    }
    g.clearRect(0, 0, W, H);
    var x0 = pos - span + 0.5, X = function (t) { return (t - x0) / span * W; };
    for (var bi = Math.max(0, Math.floor((x0 - MT_PRE) / M.T)); bi < M.beats.length; bi++) {
      var b = M.beats[bi]; if (b.t > x0 + span) break;
      g.fillStyle = b.acc ? 'rgba(251,191,36,.7)' : 'rgba(255,255,255,.25)'; g.fillRect(Math.round(X(b.t)), 0, b.acc ? 2 : 1, H);
    }
    g.strokeStyle = '#34D399'; g.lineWidth = 2 * dpr; g.beginPath();
    mtHist.forEach(function (h, j) { var x = X(h[0]), y = H - 6 * dpr - h[1] * (H - 12 * dpr); if (j) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(Math.round(X(pos)), 0, 1, H);
    var lamp = $('mt-lamp'), ib = Math.round((pos - MT_PRE) / M.T), bt = MT_PRE + ib * M.T, hit = play.on && ib >= 0 && pos - bt >= 0 && pos - bt < 0.1;
    lamp.className = 'mt-lamp' + (hit ? (M.beats[ib] && M.beats[ib].acc ? ' acc' : ' on') : '');
  }


  $('btn-cancel').addEventListener('click', function () { cancelled = true; show(song ? 'result' : 'home'); });

  function makeSample(ac) {
    var sr = 22050, bpm = 120, beat = 60 / bpm, bars = 32, n = Math.floor(sr * beat * 4 * bars) + sr, y = new Float32Array(n);
    function env(L, a, d) { var e = new Float32Array(L); for (var i = 0; i < L; i++) { var t = i / sr; e[i] = Math.min(t / a, 1) * Math.exp(-t / d); } return e; }
    function add(t, s, g) { var i0 = Math.floor(t * sr); for (var i = 0; i < s.length && i0 + i < n; i++) y[i0 + i] += g * s[i]; }
    var L = Math.floor(.3 * sr), kick = new Float32Array(L), ek = env(L, .002, .12), ph = 0;
    for (var i = 0; i < L; i++) { ph += 2 * Math.PI * (120 - 75 * i / L) / sr; kick[i] = Math.sin(ph) * ek[i]; }
    var Ls = Math.floor(.2 * sr), sn = new Float32Array(Ls), es = env(Ls, .001, .06);
    for (i = 0; i < Ls; i++) sn[i] = (Math.random() * 2 - 1) * 1.7 * es[i];
    function tone(f, len) { var N = Math.floor(len * sr), e = env(N, .01, len / 2), o = new Float32Array(N); for (var i = 0; i < N; i++) { var t = i / sr; o[i] = (Math.sin(2 * Math.PI * f * t) + .3 * Math.sin(4 * Math.PI * f * t)) * e[i]; } return o; }
    var chords = [220, 174.6, 196, 164.8], sec = [];
    [[.15, 8], [.4, 4], [.6, 4], [1, 6], [.25, 2], [.5, 2], [1, 4], [.3, 2]].forEach(function (p) { for (var k = 0; k < p[1]; k++) sec.push(p[0]); });
    for (var b = 0; b < bars; b++) {
      var g = sec[b], t0 = b * 4 * beat;
      add(t0, tone(chords[b % 4], 4 * beat), .25 * Math.max(g, .3));
      if (g >= .4) for (var k = 0; k < 4; k++) add(t0 + k * beat, kick, .9 * g);
      if (g >= .6) { add(t0 + beat, sn, .4 * g); add(t0 + 3 * beat, sn, .4 * g); for (k = 0; k < 8; k++) add(t0 + k * beat / 2, tone(chords[b % 4] / 2, beat / 2), .3 * g); }
    }
    var mx = 0; for (i = 0; i < n; i++) mx = Math.max(mx, Math.abs(y[i])); for (i = 0; i < n; i++) y[i] /= mx * 1.1;
    var buf = ac.createBuffer(1, n, sr); buf.getChannelData(0).set(y); return buf;
  }

  function renderRecent() {
    var rec = store('rs.recent.v1') || [], w = $('recent'); w.innerHTML = '';
    $('recent-wrap').hidden = !rec.length;
    rec.forEach(function (r) {
      var d = document.createElement('button'); d.type = 'button'; d.className = 'recent-item';
      d.style.cssText = 'cursor:pointer;width:100%;text-align:left;font:inherit;color:inherit;min-height:56px';
      d.innerHTML = '<span style="display:flex;align-items:flex-end;gap:3px;flex:none" aria-hidden="true"><i style="width:4px;height:10px;border-radius:2px;background:var(--low);display:block"></i><i style="width:4px;height:18px;border-radius:2px;background:var(--mid);display:block"></i><i style="width:4px;height:24px;border-radius:2px;background:var(--high);display:block"></i></span><span style="min-width:0;flex:1;display:flex;flex-direction:column"><span class="nm"></span><span class="mt"></span></span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex:none;opacity:.6" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
      d.querySelector('.nm').textContent = r.name;
      // 以前は「切替 undefined回」と出ていた（回数を保存していなかった）。古い記録は回数を出さない
      d.querySelector('.mt').textContent = fmtShort(r.dur) + ' · ' + bpmText(r.tempo) + (typeof r.flips === 'number' ? ' · 逆回転 ' + r.flips + '回' : '');
      d.addEventListener('click', function () {
        var sm = r.sample && SAMPLES.filter(function (x) { return x.file === r.sample; })[0];
        if (sm) { analyzeSample(sm); return; }
        // 端末内の曲はブラウザの決まりで自動では開けないため、同じ曲を選び直してもらう
        toast('「' + r.name + '」をもう一度選んでください');
        $('file-mp3').click();
      });
      w.appendChild(d);
    });
  }
  renderRecent();

  // ================= 音を出す先と、ずれの調整 =================
  // 標準：スマホのスピーカーで150ms（実機で確かめた値）。Bluetoothスピーカーは音が遅れるので、別の値を覚える
  var S = Object.assign({ out: 'phone', leadPhone: 150, leadBt: 350 }, store('rs.sync.v1') || {});
  function leadNow() { return S.out === 'bt' ? S.leadBt : S.leadPhone; }
  function syncOut() {
    document.querySelectorAll('[data-out]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.out === S.out ? 'true' : 'false'); });
    var v = leadNow(); $('lead').value = v; $('lead-v').textContent = v + ' ms';
  }
  document.querySelectorAll('[data-out]').forEach(function (b) {
    b.addEventListener('click', function () { S.out = b.dataset.out; store('rs.sync.v1', S); syncOut(); applyLead(); });
  });
  $('lead').addEventListener('input', function (e) {
    var v = +e.target.value; if (S.out === 'bt') S.leadBt = v; else S.leadPhone = v;
    $('lead-v').textContent = v + ' ms'; store('rs.sync.v1', S);
  });
  $('lead').addEventListener('change', applyLead);
  syncOut();

  // ================= 結果 =================
  // 振付に画面用の情報を足す
  function decorate(c) {
    // 合計は基板が持つ分（最初の10分まで）で数える。基板の返事（OK・SAVED・SLOTS）と比べるため
    var sum = 0, u = new Uint8Array(c.cmd.buffer, c.cmd.byteOffset, Math.min(c.cmd.length, Board.MAX_FRAMES));
    for (var i = 0; i < u.length; i++) sum += u[i];
    c.sum = sum;
    c.revCount = c.plan.ph.filter(function (p) { return p.weak; }).length + c.flips.length;
    return c;
  }
  function renderResult() {
    $('rs-meta').textContent = song.name + ' · ' + fmtShort(song.buf.duration) + ' · ' + bpmText(res.tempo);
    $('tl-info').textContent = res.info ? res.info : res.slow ? 'とてもゆっくりな曲' : '電気を切る動きが中心';
    var st = $('stats'); st.innerHTML = '';
    [[res.eights.length + '回', '8の字'], [res.revCount + '回', '逆回転'], [res.ncut + '回', '電気を切る'], [song.secs.toFixed(1) + '秒', '解析時間']].forEach(function (x) {
      var d = document.createElement('div'); d.className = 'stat'; d.innerHTML = '<b>' + x[0] + '</b><span>' + x[1] + '</span>'; st.appendChild(d);
    });
    $('clock').textContent = fmt(playOff); $('clock-total').textContent = fmtShort(song.buf.duration); updateChips(playOff);
    $('metro-card').hidden = !res.metro;
    $('rs-title').textContent = res.metro ? 'メトロノーム' : '振付ができました';
  }

  // タイムライン
  var tlBase = null, tlGutter = 0;
  function sizeTimeline() { var c = $('tl'), w = c.clientWidth || 380, dpr = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(w * dpr); c.height = Math.round(120 * dpr); }
  function drawTimelineBase() {
    if (!res) return;
    var c = $('tl'), W = c.width, H = c.height, s = H / 120;
    tlBase = document.createElement('canvas'); tlBase.width = W; tlBase.height = H;
    var g = tlBase.getContext('2d'), n = res.cmd.length;
    g.fillStyle = '#16171b'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#A3A7AE'; g.font = (10 * s) + 'px ' + getComputedStyle(document.body).fontFamily;
    var G = Math.round(30 * s); tlGutter = G;
    g.fillText('出力', 0, 44 * s); g.fillText('向き', 0, 94 * s);
    var top = 14 * s, sh = 50 * s, dy = 82 * s, dh = 16 * s, PW = W - G, CAPV = A.CAP * 0.35;
    for (var x = G; x < W; x++) {
      var i0 = Math.floor((x - G) / PW * n), i1 = Math.max(i0 + 1, Math.floor((x + 1 - G) / PW * n)), mx = 0, dir = 0;
      for (var q = i0; q < i1 && q < n; q++) { var av = Math.abs(res.cmd[q]); if (av > mx) mx = av; if (!dir && res.cmd[q]) dir = res.cmd[q]; }
      var h = Math.max(2 * s, sh * mx / CAPV);
      g.fillStyle = mx / A.CAP > 0.3 ? '#F87171' : (mx / A.CAP > 0.2 ? '#FBBF24' : '#34D399'); g.fillRect(x, top + sh - h, 1, h);
      g.fillStyle = dir > 0 ? '#FF9F43' : (dir < 0 ? '#3B82F6' : '#3A3E45'); g.fillRect(x, dy, 1, dh);
    }
    function mark(t, c) { g.fillStyle = c; g.fillRect(G + Math.round(t * FPS / n * PW), top - 2 * s, Math.max(1, s), dy + dh - top + 2 * s); }
    res.flips.forEach(function (t) { mark(t, 'rgba(242,240,234,.85)'); });
    res.eights.forEach(function (t) { mark(t, '#FFB020'); });
    g.fillStyle = '#A78BFA';
    res.scenes.forEach(function (sg) { if (!sg.weak) return; var x0 = G + Math.round(sg.a * FPS / n * PW), x1 = G + Math.round(sg.b * FPS / n * PW); g.fillRect(x0, top - 9 * s, Math.max(2, x1 - x0), 4 * s); });
    g.fillStyle = '#A3A7AE'; g.font = (10 * s) + 'px JetBrains Mono, monospace';
    var dur = n / FPS, step = dur > 400 ? 120 : (dur > 150 ? 60 : 30);
    for (var t = 0; t <= dur; t += step) { var xt = G + t / dur * PW; g.fillText(fmtShort(t), Math.min(xt, W - 30 * s), 114 * s); }
  }
  function drawTimeline(pos) {
    var c = $('tl'); if (!tlBase || !res) return;
    var g = c.getContext('2d'); g.drawImage(tlBase, 0, 0);
    var x = tlGutter + Math.round(pos * FPS / res.cmd.length * (c.width - tlGutter));
    g.fillStyle = '#FFFFFF'; g.fillRect(x - 1, 0, 2, c.height * 0.85);
  }
  $('tl').addEventListener('click', function (e) {
    if (!res) return;
    var r = e.currentTarget.getBoundingClientRect(), gx = tlGutter / e.currentTarget.width * r.width, t = Math.max(0, Math.min(1, (e.clientX - r.left - gx) / (r.width - gx))) * res.cmd.length / FPS;
    var wasPlaying = play.on; stopPlay(false); playOff = t; $('clock').textContent = fmt(t); updateChips(t);
    if (wasPlaying) startPlay();
  });
  window.addEventListener('resize', function () { if (cur === 'result') { sizeTimeline(); drawTimelineBase(); } });

  // ================= 基板の状態と記録 =================
  var bdFailed = false, logLines = [];
  function bdLog(msg, err) {
    var at = play && play.on ? fmtShort(Math.max(0, audioPos())) + ' ' : '';
    logLines.unshift({ t: at + msg, err: !!err }); logLines = logLines.slice(0, 40);
    var w = $('bd-log'); w.innerHTML = '';
    logLines.forEach(function (l) { var d = document.createElement('div'); d.textContent = l.t; if (l.err) d.className = 'bd-err'; w.appendChild(d); });
  }
  function bdState(st, msg) {
    $('boardbar').dataset.st = st;
    if (msg) $('bd-txt').textContent = msg;
    else $('bd-txt').textContent = st === 'on' ? '基板につながっています' : (st === 'busy' ? 'つないでいます…' : '基板につながっていません');
    var b = $('bd-btn'), u = $('bd-usb');
    b.disabled = u.disabled = st === 'busy';
    if (IS_PC) {
      // PCのブラウザ：USBとBluetoothの2つのボタン
      u.hidden = st === 'on' || !Board.canUsb();
      b.hidden = st !== 'on' && !Board.canBle();
      b.textContent = st === 'on' ? '接続を切る' : 'Bluetoothでつなぐ';
    } else b.textContent = st === 'on' ? '接続を切る' : '基板につなぐ';
    $('t-right').disabled = $('t-left').disabled = st !== 'on';
    if (typeof gRender === 'function') gRender();
  }
  Board.onState = function (st, msg) {
    bdState(st, msg);
    if (st === 'off' && msg && !/切りました|やめました/.test(msg)) bdFailed = true;
    if (st === 'on') { bdFailed = false; (res ? ensureLoaded() : Promise.resolve()).catch(function (e) { bdLog(e.message, true); }).then(gRefresh); }
  };
  Board.onLog = function (m) { bdLog(m); };
  Board.onLine = function (x) {
    if (x === 'END') bdLog('基板：振付の終わり');
    else if (x === 'NG') bdLog('基板：データを受け取れませんでした', true);
  };
  Board.onLost = function () {
    if (play.on) { bdLog('再生中に' + Board.linkName() + 'が切れました。音楽も止めます', true); stopPlay(false); }
    // 基板が再起動した時など、自動でつなぎ直す（USBは基板が戻るまで2秒ごとに最大30秒）
    var mode = Board.mode, tries = mode === 'usb' && IS_PC ? 15 : 1;
    (function again(k) {
      setTimeout(function () {
        if (Board.state !== 'off') return;
        Board.connect(false, mode, true).then(function (ok) {
          if (ok) bdLog('自動でつなぎ直しました');
          else if (k + 1 < tries) again(k + 1);
          else bdLog('自動でつなぎ直せませんでした。「' + (mode === 'usb' ? 'USBでつなぐ' : '基板につなぐ') + '」を押してください', true);
        });
      }, k ? 2000 : 1500);
    })(0);
  };
  // USBの基板が抜き差し・再起動でPCに戻ってきた時も、切れていれば自動でつなぎ直す
  if (IS_PC && window.RSWebSerial) {
    RSWebSerial.addListener('usbconnect', function () {
      setTimeout(function () { if (Board.state === 'off' && Board.lastMode() === 'usb') Board.connect(false, 'usb', true); }, 800);
    });
  }
  $('bd-btn').addEventListener('click', function () {
    if (Board.state === 'on') { stopPlay(false); Board.disconnect(); return; }
    if (!Board.available()) { $('bd-txt').textContent = NO_BOARD_MSG; return; }
    if (IS_PC) { Board.connect(bdFailed || !localStorageHasBoard() || Board.mode !== 'ble', 'ble'); return; }
    Board.connect(bdFailed || !localStorageHasBoard());
  });
  $('bd-usb').addEventListener('click', function () {
    if (Board.state === 'on' || !Board.canUsb()) return;
    Board.connect(bdFailed || Board.lastMode() !== 'usb', 'usb');
  });
  function localStorageHasBoard() { try { return !!localStorage.getItem('rs.board.id'); } catch (e) { return false; } }
  bdState('off');
  if (!Board.available()) $('bd-txt').textContent = NO_BOARD_MSG;
  else if (!IS_PC) { if (localStorageHasBoard()) Board.connect(false); }
  else {
    // PCのブラウザ：前回USBでつないでいたら、そのUSBへ自動でつなぐ（Bluetoothは、ブラウザが覚えている時だけ）
    var lm = Board.lastMode();
    if (lm === 'usb' || (lm === 'ble' && localStorageHasBoard())) {
      Board.connect(false, lm, true).then(function (ok) { if (!ok) { bdFailed = false; bdState('off'); } });
    }
  }

  function ensureLoaded() {
    if (!res) return Promise.resolve();
    var name = song.name;
    return Board.load(res.cmd, res.key, function (p) { bdState('on', '振付を送っています ' + Math.round(p * 100) + '%'); })
      .then(function (sent) { if (sent) bdState('on', '振付を送りました：' + name); });
  }
  function testRun(sign) {
    if (Board.state !== 'on') return;
    stopPlay(true);
    var v = Math.round(A.CAP * 0.28) * sign, d = new Int8Array(100).fill(v); d[99] = 0;
    bdLog((sign > 0 ? '右' : '左') + 'に2秒回します');
    Board.testRun(d).catch(function (e) { bdLog(e.message, true); });
  }
  $('t-right').addEventListener('click', function () { testRun(1); });
  $('t-left').addEventListener('click', function () { testRun(-1); });

  // ================= 複数台（グループ）：基板プログラム v2.0 以降 =================
  // グループの情報はこの端末に保存する：番号・鍵・登録した基板・曲ごとの保存場所（0〜15）
  var GKEY = 'rs.group.v1';
  function gLoad() { try { return JSON.parse(localStorage.getItem(GKEY)) || null; } catch (e) { return null; } }
  function gSave(g) { try { localStorage.setItem(GKEY, JSON.stringify(g)); } catch (e) { } }
  function rndHex(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
  function gEnsure() {
    var g = gLoad();
    if (!g) { g = { id: rndHex(4), key: rndHex(16), next: 1, boards: {}, songs: {} }; gSave(g); }
    return g;
  }
  function gIn(g) { return !!(g && Board.multi() && Board.group && Board.group === g.id); }
  // 曲の保存場所を決める（同じ曲はいつも同じ場所。16曲を超えたら一番長く使っていない場所を使い回す）
  function gSlotFor(g, key, name) {
    var s = g.songs[key];
    if (s) { s.used = Date.now(); return s.slot; }
    var used = {}; Object.keys(g.songs).forEach(function (k) { used[g.songs[k].slot] = k; });
    var slot = -1;
    for (var i = 0; i < 16; i++) if (used[i] === undefined) { slot = i; break; }
    if (slot < 0) {
      var old = Object.keys(g.songs).sort(function (a, b) { return g.songs[a].used - g.songs[b].used; })[0];
      slot = g.songs[old].slot; delete g.songs[old];
    }
    g.songs[key] = { slot: slot, name: name, used: Date.now() };
    return slot;
  }
  function gSongSlot(g) { return g && res && g.songs[res.key] ? g.songs[res.key].slot : -1; }
  function gHas(b, slot) { return !!(b && b.slots && res && b.slots[slot] === res.sum); }
  function gRender() {
    var g = gLoad(), list = $('grp-list'), ids = g ? Object.keys(g.boards) : [];
    var slot = gSongSlot(g), inG = gIn(g);
    $('grp-sum').textContent = ids.length ? ids.length + '台を登録' : '';
    var msg;
    if (Board.state !== 'on') msg = '基板につなぐと、グループに登録したり、曲を保存したりできます。複数台で動かす時は、全部の基板に同じ曲を保存してから、1台（親機）につないで再生します。';
    else if (!Board.multi()) msg = 'この基板のプログラム（' + (Board.version || '不明') + '）は複数台に対応していません。基板プログラム v2.0 を書き込むと使えます。';
    else if (Board.group && (!g || Board.group !== g.id)) msg = 'この基板は別のグループに登録されています。「この基板を登録」を押すと、この端末のグループに入れ直します。';
    else if (!inG) msg = 'この基板（ID ' + Board.devId + '）はまだ登録されていません。';
    else msg = 'つないでいる基板：' + Board.boardNo + '号機（ID ' + Board.devId + '）' + (slot >= 0 && gHas(g.boards[Board.devId], slot) ? '・今の曲は保存済み' : '');
    $('grp-msg').textContent = msg;
    list.innerHTML = '';
    if (!ids.length) { var e = document.createElement('span'); e.className = 'muted'; e.textContent = 'まだ登録した基板はありません'; list.appendChild(e); }
    ids.sort(function (a, b) { return g.boards[a].no - g.boards[b].no; }).forEach(function (id) {
      var b = g.boards[id], d = document.createElement('div');
      var here = Board.state === 'on' && Board.devId === id;
      d.textContent = b.no + '号機　ID ' + id + '　' + (b.ver || '') + '　' + (!res ? '' : slot < 0 ? '今の曲：未保存' : gHas(b, slot) ? '今の曲：保存済み' : '今の曲：未保存') + (here ? '　← つないでいる基板' : '');
      if (res && !gHas(b, slot)) d.className = 'bd-err';
      list.appendChild(d);
    });
    $('grp-join').disabled = !(Board.multi() && !inG);
    $('grp-save').disabled = !(inG && res);
    $('grp-leave').disabled = !inG;
    $('grp-bcast').disabled = !inG;
    $('grp-bcast').checked = !!(g && g.bcast) && inG;
  }
  // つないだ基板の保存状況を読み直す
  async function gRefresh() {
    var g = gLoad();
    if (!gIn(g)) { gRender(); return; }
    try {
      var sl = await Board.listSlots(), b = g.boards[Board.devId] || { no: Board.boardNo };
      b.no = Board.boardNo; b.ver = Board.version; b.slots = {};
      Object.keys(sl).forEach(function (k) { b.slots[k] = sl[k].sum; });
      g.boards[Board.devId] = b; gSave(g);
    } catch (e) { bdLog(e.message, true); }
    gRender();
  }
  $('grp-join').addEventListener('click', async function () {
    var g = gEnsure(), id = Board.devId, b = g.boards[id];
    var no = b ? b.no : g.next++;
    try {
      await Board.setGroup(g.id, g.key, no);
      g.boards[id] = { no: no, ver: Board.version, slots: {} }; gSave(g);
      bdLog('この基板を ' + no + '号機としてグループに登録しました（ID ' + id + '）');
      await gRefresh();
    } catch (e) { bdLog(e.message, true); gRender(); }
  });
  $('grp-save').addEventListener('click', async function () {
    var g = gLoad(); if (!gIn(g) || !res) return;
    var slot = gSlotFor(g, res.key, song ? song.name : ''); gSave(g);
    $('grp-save').disabled = true;
    try {
      await ensureLoaded();
      // 基板の保存場所（約190KB）は、16曲ぶんより小さい（長い曲なら6〜7曲ほど）。
      // 入りきらない時は、この基板に保存してある曲のうち一番長く使っていない曲を消してから、もう一度保存する
      var line = null, p, b0 = g.boards[Board.devId] || {};
      for (var tries = 0; tries < 6 && !line; tries++) {
        try { line = await Board.saveSlot(slot); }
        catch (e1) {
          if (!/受け付け/.test(e1.message)) throw e1;
          var have = b0.slots || {}, old = Object.keys(g.songs).filter(function (k) { var sl = g.songs[k].slot; return k !== res.key && sl !== slot && have[sl] !== undefined; })
            .sort(function (x, y) { return g.songs[x].used - g.songs[y].used; })[0];
          if (old === undefined) throw new Error('基板の保存場所がいっぱいで、この曲を保存できませんでした');
          await Board.deleteSlot(g.songs[old].slot); delete have[g.songs[old].slot]; gSave(g);
          bdLog('保存場所が足りないため、' + Board.boardNo + '号機から「' + (g.songs[old].name || '前の曲') + '」を消しました');
        }
      }
      if (!line) throw new Error('基板の保存場所がいっぱいで、この曲を保存できませんでした');
      p = line.split(' ');
      if (+p[3] !== res.sum) throw new Error('保存した振付の確認が合いません（' + line + '）');
      var b = g.boards[Board.devId]; b.slots = b.slots || {}; b.slots[slot] = res.sum; gSave(g);
      bdLog('今の曲を ' + Board.boardNo + '号機に保存しました（場所 ' + slot + '）');
    } catch (e) { bdLog(e.message, true); }
    gRender();
  });
  $('grp-leave').addEventListener('click', async function () {
    var g = gLoad(); if (!gIn(g)) return;
    try {
      var id = Board.devId; await Board.leaveGroup();
      delete g.boards[id]; gSave(g);
      bdLog('この基板をグループから外しました（ID ' + id + '）');
    } catch (e) { bdLog(e.message, true); }
    gRender();
  });
  $('grp-bcast').addEventListener('change', function () { var g = gEnsure(); g.bcast = this.checked; gSave(g); gRender(); });
  // 再生の時に一斉の合図を使うか。使う時は、保存場所を返す（使わない時は -1）
  function gBroadcastSlot() {
    var g = gLoad();
    if (!g || !g.bcast || !gIn(g)) return -1;
    var slot = gSongSlot(g);
    if (slot < 0) { bdLog('今の曲はまだどの基板にも保存されていないので、この基板だけで動かします', true); return -1; }
    var miss = Object.keys(g.boards).filter(function (id) { return !gHas(g.boards[id], slot); }).map(function (id) { return g.boards[id].no + '号機'; });
    if (miss.length) bdLog('今の曲が保存されていない基板は動きません：' + miss.join('・'), true);
    return slot;
  }

  // ================= 再生とスタート =================
  var play = { on: false }, playOff = 0, wake = null, paused = false, starting = false;
  // 曲の頭の無音（音楽が始まる0.3秒前まで）。1秒より短い無音や、メトロノームではとばさない。
  function headSilence() {
    var st = res && !res.metro && res.plan ? res.plan.start : 0;
    return st > 1.0 ? Math.floor((st - 0.3) * FPS) / FPS : 0;
  }
  // 音の時計（ctx.currentTime）は飛び飛びに進むので、何度か読んで一番ずれの小さい対応を使う
  function ctxMapping(ac) {
    return new Promise(function (ok) {
      var best = Infinity, n = 0;
      (function f() {
        var d = performance.now() - ac.currentTime * 1000; if (d < best) best = d;
        if (++n >= 25) ok(best); else setTimeout(f, 4);
      })();
    });
  }
  async function startPlay() {
    if (!song || starting) return;
    starting = true;
    try {
      var ac = getCtx(), useBoard = Board.state === 'on';
      try { await ac.resume(); } catch (e) { }
      if (playOff >= song.buf.duration - 0.05) playOff = 0;
      // 曲の頭に無音がある時は、無音をとばして音楽の始まる少し前（0.3秒前）から再生する。
      // 音と振付は同じ位置から始めるので、ずれは出ない。動かない時間がなくなり、故障と間違えられない。
      var skip = headSilence();
      if (playOff <= 0 && skip > 0) { playOff = skip; toast('曲の頭の無音 ' + skip.toFixed(1) + '秒をとばして始めます'); }
      if (useBoard) {
        $('sy-sig').textContent = '準備中';
        await ensureLoaded();
        var ck = await Board.syncClock();
        $('sy-clock').textContent = ck.rtt.toFixed(0) + ' ms';
      }
      var map = await ctxMapping(ac), lead = leadNow(), wait = Math.max(0.4, lead / 1000 + 0.3);
      var src = ac.createBufferSource(); src.buffer = song.buf; src.connect(ac.destination);
      var when = ac.currentTime + wait, off = playOff;
      src.start(when, off);
      var autoLat = (ac.outputLatency || ac.baseLatency || 0) * 1000, heard = when * 1000 + map + autoLat, motor = heard - lead;
      play = { on: true, src: src, when: when, off: off, heard: heard, boardStart: motor, autoLat: autoLat, useBoard: useBoard, bcast: false };
      src.onended = function () {
        if (play.src === src && play.on && audioPos() >= song.buf.duration - 0.3) {
          play.on = false; playOff = 0; paused = false; setPlayIcon(false); $('chip-dir').textContent = '終了';
          if (res && res.metro) startPlay();   // メトロノームは最後まで行ったら最初から続ける
        }
      };
      $('sy-sig').textContent = Math.round(wait * 1000) + ' ms後・' + fmt(off) + 'から';
      $('sy-lat').textContent = Math.round(autoLat) + ' ms';
      setPlayIcon(true);
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }).catch(function () { }); } catch (e) { }
      var bslot = useBoard ? gBroadcastSlot() : -1;
      if (useBoard && bslot >= 0) { play.bcast = true; await Board.broadcastAt(motor, Math.round(off * FPS), bslot); bdLog('一斉スタートの合図を流しています（場所 ' + bslot + '）'); }
      if (useBoard && bslot < 0) { await Board.startAt(motor, Math.round(off * FPS)); bdLog('開始：モーターの先行 ' + lead + ' ms／端末の報告する遅れ ' + Math.round(autoLat) + ' ms／往復 ' + Math.round(Board.rtt) + ' ms'); }
    } catch (e) {
      bdLog((e && e.message) || '基板を動かせませんでした', true);
      toast((e && e.message) || '基板を動かせませんでした');
      stopPlay(false);
    } finally { starting = false; }
  }
  // 再生中にずれを変えたら、基板の開始時刻を直して送る
  function applyLead() {
    if (!play.on) return;
    var lead = leadNow(), mine = play;
    play.boardStart = play.heard - lead;
    if (!play.useBoard || Board.state !== 'on') return;
    // 曲の出だしで開始時刻より前に送らないよう、必要なら少し待つ
    var wait = Math.max(0, play.boardStart + 60 - performance.now());
    setTimeout(function () {
      if (play !== mine || !play.on || Board.state !== 'on') return;
      Board.startAt(play.boardStart, Math.round(play.off * FPS))
        .then(function () { bdLog('ずれの調整 ' + leadNow() + ' ms を基板へ送りました'); })
        .catch(function (e) { bdLog(e.message, true); });
    }, wait);
  }
  function stopPlay(reset) {
    if (play.on) { playOff = Math.max(0, Math.min(song ? song.buf.duration : 0, audioPos())); try { play.src.stop(); } catch (e) { } paused = true; }
    if (reset) { playOff = 0; paused = false; }
    var wasB = play.bcast;
    play.on = false; setPlayIcon(false);
    if (wasB) Board.stopAllBoards(); else Board.stop();
    if (wake) { try { wake.release(); } catch (e) { } wake = null; }
  }
  // いま聞こえている音の位置（端末が報告する「出力中の時刻」から求める）
  function audioPos() {
    if (!play.on) return playOff;
    try { if (ctx.getOutputTimestamp) { var ts = ctx.getOutputTimestamp(); if (ts && ts.performanceTime > 0) return play.off + (ts.contextTime - play.when) + (performance.now() - ts.performanceTime) / 1000; } } catch (e) { }
    return play.off + (ctx.currentTime - play.when) - (ctx.outputLatency || 0);
  }
  function boardPos(now) { return play.off + (now - play.boardStart) / 1000; }
  function setPlayIcon(on) {
    $('lbl-play').textContent = on ? 'PAUSE' : 'PLAY';
    $('btn-play').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('ico-play').toggleAttribute('hidden', on); $('ico-pause').toggleAttribute('hidden', !on); $('btn-play').setAttribute('aria-label', on ? '一時停止' : '再生');
    $('mt-start-lbl').textContent = on ? 'STOP' : 'PLAY'; $('mt-start').setAttribute('aria-pressed', on ? 'true' : 'false'); $('mt-start').setAttribute('aria-label', on ? 'メトロノームを止める' : 'メトロノームをスタート'); $('mt-ico-play').toggleAttribute('hidden', on); $('mt-ico-stop').toggleAttribute('hidden', !on); }
  $('btn-play').addEventListener('click', function () { if (play.on) stopPlay(false); else startPlay(); });
  // PC：MP3を画面に引っぱって入れても選べる
  if (IS_PC) {
    document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
    document.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      e.preventDefault();
      if (cur === 'analyze') return;
      if (!/\.mp3$|^audio\//i.test(f.name + ' ' + f.type) && !/^audio\//.test(f.type)) { toast('MP3ファイルを入れてください'); return; }
      try { var dt = new DataTransfer(); dt.items.add(f); var inp = $('file-mp3'); inp.files = dt.files; stopPlay(false); inp.dispatchEvent(new Event('change')); }
      catch (err) { toast('このファイルは開けませんでした'); }
    });
    var nl2 = $('note-local'); if (nl2) nl2.textContent += '（MP3をこの画面に引っぱって入れても選べます）';
  }
  // PC：スペースキーで再生／一時停止
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' || cur !== 'result' || e.repeat) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'BUTTON' || t === 'SELECT' || t === 'TEXTAREA') return;
    e.preventDefault(); $('btn-play').click();
  });
  $('btn-rewind').addEventListener('click', function () { stopPlay(true); $('clock').textContent = fmt(0); var cd = $('chip-dir'); cd.textContent = '停止'; cd.style.background = '#2A2D33'; cd.style.color = 'var(--soft)'; $('chip-spd').hidden = true; toast('停止して曲の初めに戻りました'); });

  function sceneAt(pos) {
    for (var e = 0; e < res.eights.length; e++) if (pos >= res.eights[e] - 0.05 && pos <= res.eights[e] + 1.6) return '8の字';
    for (var i = 0; i < res.scenes.length; i++) if (pos >= res.scenes[i].a && pos < res.scenes[i].b) return res.scenes[i].weak ? '逆回転' : '電気を切る';
    return '';
  }
  function updateChips(pos, waiting) {
    if (!res) return;
    var i = Math.max(0, Math.min(res.cmd.length - 1, Math.floor(pos * FPS))), v = res.cmd[i];
    var cd = $('chip-dir'), cs = $('chip-spd');
    if (waiting) { cd.textContent = '音を待っています'; cd.style.background = '#2A2D33'; cd.style.color = 'var(--soft)'; cs.hidden = true; return; }
    if (v === 0) { cd.textContent = '電気オフ（惰性）'; cd.style.background = '#2A2D33'; cd.style.color = 'var(--soft)'; }
    else { cd.textContent = (v > 0 ? '右回転 ' : '左回転 ') + Math.round(Math.abs(v) / A.CAP * 100) + '%'; cd.style.background = v > 0 ? '#FF9F43' : '#3B82F6'; cd.style.color = v > 0 ? '#121316' : '#fff'; }
    var sc = sceneAt(pos); cs.hidden = !sc; cs.textContent = sc; cs.style.background = '#26292F'; cs.style.color = sc === '8の字' ? '#B45309' : '#047857';
  }

  // 仮想Rainbow Stick
  // 基板へ送る値を、絵の回転の強さへ直す。実物は弱い出力でも大きく広がるので、18%で約7割、8の字の35%で最大にする
  function stickTarget(v) { if (!v) return 0; var r = Math.min(1, Math.abs(v) / (A.CAP * 0.35)); return (v > 0 ? 1 : -1) * Math.pow(r, 0.6); }
  var lastSp = 0, stickV = 0, stickA = 0, stickShape = 0, shapeVel = 0, twist = 0, twistV = 0, tw8 = 0, tw8V = 0;
  function drawStick(dt, target) {
    var c = $('stick'), g = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2;
    var prevV = stickV;
    // 電気を切る(0)と惰性でゆっくり減速、弱めると中くらい、加速・逆転は速い
    var fT = res && res.metro ? MT.fall : 0.4, rT = res && res.metro ? MT.rise : 0.15;
    var tauV = target === 0 ? fT : ((Math.sign(target) === Math.sign(stickV) && Math.abs(target) < Math.abs(stickV)) ? fT : rT);
    stickV += (target - stickV) * (1 - Math.exp(-dt / tauV));
    var acc = (stickV - prevV) / Math.max(dt, 0.004);
    // フィルムの下端は自由端：回転の変化に遅れてねじれ、揺れ戻る（反転で大きくねじれる）
    // ・回転中の空気抵抗による小さなねじれ（下ほど遅れる）
    var twT = Math.max(-0.8, Math.min(0.8, -0.35 * stickV));
    twistV += ((twT - twist) * 35 - twistV * 8) * dt; twist += twistV * dt;
    // ・反転時の「8の字」：上半分は新しい向きへ、下半分は前の向きのまま遅れて、中央で交差してくびれる
    // メトロノームは一方向のシンプルな動きなので、急に回し始めた時のくびれ（8の字）は出さない
    var t8 = res && res.metro ? 0 : Math.max(-3.1, Math.min(3.1, -0.55 * acc));
    tw8V += ((t8 - tw8) * 16 - tw8V * 3.4) * dt; tw8 += tw8V * dt;
    stickA += stickV * 1.6 * 2 * Math.PI * dt;
    g.clearRect(0, 0, W, H);
    var bg = g.createRadialGradient(cx, H * 0.35, 10, cx, H * 0.4, H * 0.75); bg.addColorStop(0, '#1d1f25'); bg.addColorStop(1, '#0d0e11'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // 上端は固定。下端は軸に沿って自由に動き、速く回るほど横に広がって下端が上がる（形は速さより少し遅れて変わる）
    // 浮き上がりにも慣性（少し行き過ぎて戻る）
    var sK = res && res.metro ? MT_K : 30, sC = res && res.metro ? MT_C : 7;
    shapeVel += ((Math.abs(stickV) - stickShape) * sK - shapeVel * sC) * dt; stickShape = Math.max(0, Math.min(1.12, stickShape + shapeVel * dt));
    // 遠心力は回転の2乗で強くなるので、低速ではあまり膨らまず、高速で一気に上で膨らむ
    var sp = Math.pow(Math.max(0, Math.min(1.08, (stickShape - 0.2) / 0.8)), 1.3);
    lastSp = sp;
    // フィルムの長さは一定：下端が上がった分だけ外へ膨らむ（半楺円の周長で近似）
    var yt = 34, hgt = Math.max(52, 250 - 185 * sp), yb = yt + hgt, half = hgt / 2, LS = 92;
    var Rm = Math.sqrt(Math.max(400, 2 * LS * LS - half * half));
    var pinch = Math.min(0.88, Math.abs(tw8) / 2.6);
    function R(u) { return Rm * Math.pow(Math.sin(Math.PI * u), 0.9) * (1 - pinch * Math.exp(-Math.pow((u - 0.5) / 0.12, 2))); }
    function phase(u) { return twist * Math.pow(u, 1.4) + tw8 * 0.5 * (1 + Math.tanh((u - 0.5) / 0.07)); }
    var speed = Math.abs(stickV);
    g.fillStyle = 'rgba(232,241,242,' + (0.05 + 0.08 * speed) + ')';
    g.beginPath(); for (var k = 0; k <= 40; k++) { var u = k / 40; g.lineTo(cx - R(u), yt + u * (yb - yt)); } for (k = 40; k >= 0; k--) { u = k / 40; g.lineTo(cx + R(u), yt + u * (yb - yt)); } g.closePath(); g.fill();
    var N = 48;   // 実物と同じ48本
    for (var pass = 0; pass < 2; pass++) for (var m = 0; m < N; m++) {
      var phi = stickA + m * 2 * Math.PI / N, z = Math.cos(phi + phase(0.3)), front = z > 0;
      if ((pass === 0) === front) continue;
      g.strokeStyle = 'hsla(' + ((m * 7.5 + 190) % 360) + ',85%,68%,' + (front ? 0.18 + 0.55 * z : 0.07) + ')';
      g.lineWidth = front ? 1.3 : 0.8; g.beginPath();
      for (k = 0; k <= 40; k++) { u = k / 40; g.lineTo(cx + R(u) * Math.sin(phi + phase(u)), yt + u * (yb - yt)); }
      g.stroke();
    }
    g.strokeStyle = 'rgba(230,225,214,.55)'; g.lineWidth = 1.6; g.beginPath(); for (k = 0; k <= 40; k++) { u = k / 40; g.lineTo(cx - R(u), yt + u * (yb - yt)); } g.stroke();
    g.beginPath(); for (k = 0; k <= 40; k++) { u = k / 40; g.lineTo(cx + R(u), yt + u * (yb - yt)); } g.stroke();
    g.strokeStyle = '#C9B48A'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 18); g.lineTo(cx, 312); g.stroke();
    g.fillStyle = '#D9C79E'; g.fillRect(cx - 7, yt - 5, 14, 8); g.fillRect(cx - 8, yb - 3, 16, 9);
    g.fillStyle = '#2A2D33'; g.fillRect(cx - 46, 312, 92, 26); g.fillStyle = '#3A3E45'; g.fillRect(cx - 46, 312, 92, 4);
    if (speed > 0.03) {
      var dir = stickV > 0 ? 1 : -1, col = dir > 0 ? '255,159,67' : '59,130,246';
      g.strokeStyle = 'rgba(' + col + ',' + Math.min(1, 0.3 + speed) + ')'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.ellipse(cx, 290, 70, 12, 0, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      var ax = dir > 0 ? cx - 70 * Math.cos(0.15 * Math.PI) : cx + 70 * Math.cos(0.15 * Math.PI), ay = 290 + 12 * Math.sin(0.15 * Math.PI);
      g.beginPath(); g.moveTo(ax + dir * -2, ay); g.lineTo(ax + dir * 10, ay - 10); g.moveTo(ax + dir * -2, ay); g.lineTo(ax + dir * 12, ay + 4); g.stroke();
    }
  }

  // ================= 書き出し（zip：.bin と .csv） =================
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cent = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.name), crc = A.crc32(f.data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, f.data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cent.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + f.data.length;
    });
    var csize = cent.reduce(function (a, p) { return a + p.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cent).concat([new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }
  $('btn-export').addEventListener('click', async function () {
    if (!res) return;
    var stem = song.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_');
    var lines = ['時間[秒],向き,出力(%),基板へ送る値'];
    for (var i = 0; i < res.cmd.length; i++) { var v = res.cmd[i]; lines.push((i / FPS).toFixed(2) + ',' + (v > 0 ? '右' : (v < 0 ? '左' : '電気オフ(惰性)')) + ',' + (Math.abs(v) / A.CAP * 100).toFixed(1) + ',' + v); }
    var csv = new Uint8Array([0xEF, 0xBB, 0xBF].concat(Array.from(new TextEncoder().encode(lines.join('\r\n')))));
    var blob = zip([{ name: stem + '_motion.bin', data: A.toBin(res.cmd, song.name) }, { name: stem + '_motion.csv', data: csv }]);
    // アプリ：Androidは「Documents/RainbowDanceStudio」、iPhoneは「ファイル」アプリのこのアプリのフォルダに保存
    var cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (cap) {
      try {
        var b64 = await new Promise(function (ok, ng) { var fr = new FileReader(); fr.onload = function () { ok(String(fr.result).split(',')[1]); }; fr.onerror = ng; fr.readAsDataURL(blob); });
        await cap.writeFile({ path: 'RainbowDanceStudio/' + stem + '_motion.zip', data: b64, directory: 'DOCUMENTS', recursive: true });
        toast(window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'ios' ? '「ファイル」アプリ → このiPhone内 → Rainbow Dance Studio → RainbowDanceStudio に保存しました' : 'Documents/RainbowDanceStudio に保存しました');
      } catch (e) { toast('保存できませんでした（' + (e && e.message ? e.message : 'エラー') + '）'); }
      return;
    }
    var dl = null; try { dl = window.claude && await window.claude.use('downloads'); } catch (e) { }
    if (!dl) {
      // PCのブラウザ：いつもの「ダウンロード」フォルダに保存
      try {
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = stem + '_motion.zip'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        toast('「ダウンロード」フォルダに保存しました');
      } catch (e) { toast('この画面では書き出しが使えません'); }
      return;
    }
    try { await dl.save({ filename: stem + '_motion.zip', data: blob }); toast('書き出しました'); }
    catch (e) { if (e && e.code === 'declined') return; toast(e && e.code === 'rate_limited' ? '少し待ってからもう一度押してください' : '書き出せませんでした'); }
  });

  // ================= 毎フレーム =================
  var last = performance.now();
  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.06), t = (now - t0) / 1000; last = now;
    if (cur === 'home') mHome.set(simDigital('L', t, dt), simDigital('R', t, dt), dt, now);
    else if (cur === 'analyze') {
      if (meterMode === 'analog') mAnalog.set(simAnalog('L', t, dt), simAnalog('R', t, dt), dt, now);
      else mDig2.set(simDigital('L', t, dt), simDigital('R', t, dt), dt, now);
    } else if (cur === 'result' && res) {
      var target = 0, pos = playOff;
      if (play.on) {
        var bp = boardPos(now), ap = audioPos();
        pos = Math.max(0, ap);
        if (bp < play.off) { updateChips(play.off, true); $('sy-board').textContent = '待機 ' + Math.round((play.off - bp) * 1000) + ' ms'; }
        else {
          var sp0 = res.metro ? Math.max(0, ap) : bp;
          var i = Math.min(res.cmd.length - 1, Math.floor(sp0 * FPS)); target = stickTarget(res.cmd[i]); updateChips(bp);
          $('sy-board').textContent = fmt(bp);
        }
        $('sy-audio').textContent = ap < play.off ? '— 音が出る前' : fmt(ap);
        if (ap >= play.off && bp >= play.off) { var df0 = (bp - ap) * 1000; play.df = play.df === undefined ? df0 : play.df + (df0 - play.df) * 0.1; var df = play.df; $('sy-diff').textContent = (df >= 0 ? '+' : '−') + Math.abs(df).toFixed(0) + ' ms'; }
        $('clock').textContent = fmt(pos);
        var ci = Math.min(song.ch[0].length - 1, Math.floor(Math.max(0, ap) * FPS));
        mPlay.set(ap >= 0 ? song.ch[0][ci] : -60, ap >= 0 ? song.ch[1][ci] : -60, dt, now);
      } else {
        mPlay.set(-60, -60, dt, now);
      }
      drawStick(dt, target);
      drawTimeline(pos);
      mtFrame(pos);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // Androidの「戻る」ボタン：前の画面へ（最初の画面ではアプリを閉じる）
  try {
    var CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (CapApp) CapApp.addListener('backButton', function () {
      if (cur === 'result') { stopPlay(false); show('home'); }
      else if (cur === 'analyze') { cancelled = true; show(song ? 'result' : 'home'); }
      else CapApp.exitApp();
    });
  } catch (e) { }
  document.addEventListener('visibilitychange', function () { if (document.hidden && play.on) stopPlay(false); });
})();
