/* 画面をつくって、時計とデータを定期的に更新する */
(function () {
  'use strict';
  var C = window.CONFIG, Art = window.Art, Data = window.Data;

  /* ---------- URL のオプション（ためし用） ---------- */
  var Q = {};
  location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
    if (!kv) return;
    var p = kv.split('=');
    Q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '1');
  });
  var DEMO = Q.demo === '1';
  if (Q.bd) C.birthday = Q.bd;
  if (Q.gas) C.gasUrl = Q.gas;
  var offset = 0;
  if (Q.date) {
    var m = Q.date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{1,2}):(\d{2}))?$/);
    if (m) offset = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 7, m[5] ? +m[5] : 30).getTime() - Date.now();
  }
  function now() { return new Date(Date.now() + offset); }

  /* ---------- 状態 ---------- */
  var S = { raw: null, dust: null, relay: null, weatherErr: false, relayErr: false, weatherAt: null, loc: null };
  try { S.loc = JSON.parse(localStorage.getItem('loc') || 'null'); } catch (e) { /* なし */ }

  /* ---------- 画面サイズ合わせ ---------- */
  var PORTRAIT = false;
  function fit() {
    var st = document.getElementById('stage');
    // 画面の大きさ（ブラウザによって取り方がちがうので小さいほうを使う）
    var de = document.documentElement;
    var vw = Math.min(window.innerWidth || 99999, de.clientWidth || 99999);
    var vh = Math.min(window.innerHeight || 99999, de.clientHeight || 99999);
    if (window.visualViewport) { vw = Math.min(vw, window.visualViewport.width); vh = Math.min(vh, window.visualViewport.height); }
    var wasPortrait = PORTRAIT;
    PORTRAIT = Q.layout === 'phone' || (Q.layout !== 'tv' && vh > vw);
    de.className = PORTRAIT ? 'portrait' : '';
    var ui = document.getElementById('ui');
    if (PORTRAIT) {
      // スマホ（たて）：640 幅で組んで、画面幅に合わせて ズーム
      st.style.transform = '';
      var z = (vw / 640) * (Q.zoom ? parseFloat(Q.zoom) : 1);
      ui.style.zoom = z;
      // 背景の動物（上のほう）が見えるよう、そのぶん下から始める
      var bgK = Math.max(vw / 1920, vh / 1080);
      ui.style.paddingTop = Math.round((170 * bgK - (1080 * bgK - vh) / 2) / z + 4) + 'px';
      if (wasPortrait !== PORTRAIT && document.getElementById('ui').innerHTML) render();
      return;
    }
    ui.style.zoom = '';
    ui.style.paddingTop = '';
    if (wasPortrait !== PORTRAIT && document.getElementById('ui').innerHTML) render();
    var k = Math.min(vw / 1920, vh / 1080) * (Q.zoom ? parseFloat(Q.zoom) : 1);
    if (Q.debug) {
      var dbg = document.getElementById('dbg');
      if (!dbg) { dbg = document.createElement('div'); dbg.id = 'dbg'; dbg.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;background:#000;color:#0F0;font:20px monospace;padding:6px'; document.body.appendChild(dbg); }
      dbg.textContent = 'iw=' + window.innerWidth + ' ih=' + window.innerHeight + ' cw=' + de.clientWidth + ' ch=' + de.clientHeight +
        ' vv=' + (window.visualViewport ? Math.round(window.visualViewport.width) + 'x' + Math.round(window.visualViewport.height) + '@' + window.visualViewport.scale : '-') +
        ' sw=' + screen.width + 'x' + screen.height + ' dpr=' + window.devicePixelRatio + ' k=' + k.toFixed(3);
    }
    st.style.transform = 'translate(' + Math.round((vw - 1920 * k) / 2) + 'px,' + Math.round((vh - 1080 * k) / 2) + 'px) scale(' + k + ')';
  }

  /* ---------- 季節・行事 ---------- */
  var WD = ['日', '月', '火', '水', '木', '金', '土'];
  function seasonOf(d) {
    var md = (d.getMonth() + 1) * 100 + d.getDate();
    return md >= 1201 || md < 301 ? 'winter' : (md < 601 ? 'spring' : (md < 716 ? 'tsuyu' : (md < 1001 ? 'summer' : 'autumn')));
  }
  function birthday() {
    var b = String(C.birthday || '').match(/^(\d{1,2})[-\/](\d{1,2})$/);
    return b ? { m: +b[1], d: +b[2] } : null;
  }
  function eventOf(d) {
    var mo = d.getMonth() + 1, da = d.getDate(), md = mo * 100 + da, b = birthday();
    if (b && b.m === mo && b.d === da) return 'birthday';
    if (md >= 1201 && md <= 1225) return 'christmas';
    if (md >= 101 && md <= 107) return 'newyear';
    if (md >= 201 && md <= 203) return 'setsubun';
    if (md >= 225 && md <= 303) return 'hinamatsuri';
    if (md >= 425 && md <= 505) return 'kodomo';
    if (md >= 701 && md <= 707) return 'tanabata';
    if (md >= 1025 && md <= 1031) return 'halloween';
    return 'none';
  }
  function greeting(ev, d) {
    var md = (d.getMonth() + 1) * 100 + d.getDate();
    var g = {
      christmas: md === 1224 || md === 1225 ? 'メリークリスマス！' : '', newyear: 'あけまして おめでとう！', setsubun: 'おには そと！',
      hinamatsuri: 'ひなまつり だね！', kodomo: 'こどもの日 だね！', tanabata: 'たなばた だね！', halloween: 'ハッピー ハロウィン！', birthday: 'おたんじょうび おめでとう！'
    }[ev];
    if (g) return g;
    var h = d.getHours();
    return h < 11 ? 'おはよう！' : (h < 17 ? 'こんにちは！' : 'こんばんは！');
  }
  // つぎの たのしみ（45日以内）
  var DAYS_NAME = { christmas: 'クリスマス', newyear: 'おしょうがつ', setsubun: 'せつぶん', hinamatsuri: 'ひなまつり', kodomo: 'こどもの日', tanabata: 'たなばた', halloween: 'ハロウィン', birthday: 'おたんじょうび' };
  function nextEvent(d) {
    var today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var list = [['christmas', 12, 25], ['newyear', 1, 1], ['setsubun', 2, 3], ['hinamatsuri', 3, 3], ['kodomo', 5, 5], ['tanabata', 7, 7], ['halloween', 10, 31]];
    var b = birthday(); if (b) list.push(['birthday', b.m, b.d]);
    var best = null;
    list.forEach(function (e) {
      var t = new Date(today.getFullYear(), e[1] - 1, e[2]);
      if (t < today) t = new Date(today.getFullYear() + 1, e[1] - 1, e[2]);
      var n = Math.round((t - today) / 86400000);
      if (n >= 1 && n <= 45 && (!best || n < best.n)) best = { id: e[0], n: n };
    });
    return best;
  }

  /* ---------- 小さいアイコン ---------- */
  var IC = {
    thermoHi: '<svg aria-hidden="true" width="26" height="30" viewBox="0 0 26 30"><rect x="8" y="2" width="10" height="20" rx="5" fill="#FFFFFF" stroke="#B23A1C" stroke-width="3"/><circle cx="13" cy="23" r="6" fill="#E0602A"/><rect x="11" y="10" width="4" height="12" fill="#E0602A"/></svg>',
    thermoLo: '<svg aria-hidden="true" width="26" height="30" viewBox="0 0 26 30"><rect x="8" y="2" width="10" height="20" rx="5" fill="#FFFFFF" stroke="#1F5FA8" stroke-width="3"/><circle cx="13" cy="23" r="6" fill="#2F8BE0"/><rect x="11" y="17" width="4" height="5" fill="#2F8BE0"/></svg>',
    drop: '<svg aria-hidden="true" width="22" height="28" viewBox="0 0 22 28"><path d="M11 2 Q2 14 2 18 Q2 26 11 26 Q20 26 20 18 Q20 14 11 2Z" fill="#2F8BE0"/></svg>',
    umbFold: '<svg aria-hidden="true" width="60" height="60" viewBox="0 0 64 64"><path d="M6 30 Q32 -4 58 30 Z" fill="#FFD84A" stroke="#FFFFFF" stroke-width="3"/><path d="M19 30 Q20 18 32 13 Q44 18 45 30" fill="none" stroke="#E0A800" stroke-width="2"/><path d="M32 30 V52 Q32 58 26 58 Q21 58 21 53" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/></svg>',
    umbBig: '<svg aria-hidden="true" width="60" height="60" viewBox="0 0 64 64"><path d="M2 32 Q32 -12 62 32 Z" fill="#2F8BE0" stroke="#FFFFFF" stroke-width="3"/><path d="M17 32 Q18 14 32 6 Q46 14 47 32" fill="none" stroke="#1F5FA8" stroke-width="2"/><path d="M32 32 V56 Q32 62 25 62 Q19 62 19 56" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/></svg>',
    umbNone: '<svg aria-hidden="true" width="60" height="60" viewBox="0 0 64 64"><path d="M6 30 Q32 -4 58 30 Z" fill="#FFD84A" stroke="#FFFFFF" stroke-width="3"/><path d="M32 30 V52 Q32 58 26 58 Q21 58 21 53" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="32" r="28" fill="none" stroke="#FFFFFF" stroke-width="5"/><path d="M12 12 L52 52" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/></svg>',
    bike: function (c, w, h) { return '<svg aria-hidden="true" width="' + w + '" height="' + h + '" viewBox="0 0 64 40"><circle cx="14" cy="28" r="10" fill="none" stroke="' + c + '" stroke-width="4.5"/><circle cx="50" cy="28" r="10" fill="none" stroke="' + c + '" stroke-width="4.5"/><path d="M14 28 L28 28 L40 12 L50 28 M28 28 L22 10 M17 10 H27 M40 12 L38 6 H46" fill="none" stroke="' + c + '" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'; },
    wind: '<svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44"><path d="M4 14 H28 Q36 14 36 8 Q36 3 31 3" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M4 24 H38 Q42 24 42 29" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M4 34 H24 Q30 34 30 39" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>',
    kosa: '<svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44"><circle cx="10" cy="12" r="4" fill="#B0843A"/><circle cx="24" cy="8" r="3" fill="#B0843A"/><circle cx="34" cy="16" r="4" fill="#B0843A"/><circle cx="16" cy="26" r="3" fill="#B0843A"/><circle cx="30" cy="30" r="4" fill="#B0843A"/><circle cx="8" cy="36" r="3" fill="#B0843A"/></svg>',
    chart: '<svg aria-hidden="true" width="30" height="30" viewBox="0 0 30 30"><path d="M3 24 L11 14 L17 19 L27 6" fill="none" stroke="#E0602A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cal: '<svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34"><rect x="3" y="6" width="28" height="25" rx="5" fill="#FFFFFF" stroke="#6B3A10" stroke-width="3"/><rect x="3" y="6" width="28" height="8" rx="3" fill="#E0602A"/><circle cx="11" cy="21" r="2.5" fill="#6B3A10"/><circle cx="17" cy="21" r="2.5" fill="#6B3A10"/><circle cx="23" cy="21" r="2.5" fill="#6B3A10"/></svg>',
    train: '<svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34"><rect x="6" y="3" width="22" height="22" rx="6" fill="#2F8BE0"/><rect x="9" y="7" width="16" height="8" rx="2" fill="#FFFFFF"/><circle cx="12" cy="20" r="2" fill="#FFFFFF"/><circle cx="22" cy="20" r="2" fill="#FFFFFF"/><path d="M10 26 L6 32 M24 26 L28 32" stroke="#6B3A10" stroke-width="3" stroke-linecap="round"/></svg>',
    news: '<svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34"><rect x="3" y="5" width="24" height="25" rx="3" fill="#FFFFFF" stroke="#6B3A10" stroke-width="3"/><path d="M27 12 H31 V27 Q31 30 28 30" fill="none" stroke="#6B3A10" stroke-width="3"/><rect x="7" y="10" width="16" height="6" fill="#E0602A"/><path d="M7 20 H23 M7 25 H18" stroke="#6B3A10" stroke-width="2.5"/></svg>',
    ok: '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="10" fill="#3E8A2E"/><path d="M6 11 L10 15 L16 7" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg aria-hidden="true" width="24" height="22" viewBox="0 0 24 22"><path d="M12 2 L23 21 H1 Z" fill="#D9661F"/><rect x="10.5" y="8" width="3" height="7" fill="#FFFFFF"/><rect x="10.5" y="17" width="3" height="2.5" fill="#FFFFFF"/></svg>'
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- 遅延のくわしい内容（いつから・なにが・いつの情報か） ---------- */
  function delayDetail(text) {
    if (!text) return '';
    var t = String(text), posted = '', since = '';
    var pm = t.match(/[（(]\s*\d+月\d+日\s*(\d+)時(\d+)分\s*掲載\s*[)）]/);
    if (pm) { posted = (+pm[1]) + ':' + pm[2] + ' じてん'; t = t.replace(pm[0], ''); }
    var sm = t.match(/^\s*(\d{1,2}:\d{2})頃[、,]?/);
    if (sm) { since = (+sm[1].split(':')[0]) + ':' + sm[1].split(':')[1] + 'ごろ から'; t = t.slice(sm[0].length); }
    t = t.replace(/\s+/g, ' ').trim();
    return '<div class="ldet">' + (since ? '<b>' + since + '</b> ' : '') + esc(t) + (posted ? ' <i>（' + posted + '）</i>' : '') + '</div>';
  }

  /* ---------- 時計 ---------- */
  function clockSvg(h, m) {
    var nums = [[110, 40, 12], [150, 49, 1], [179, 78, 2], [190, 118, 3], [179, 158, 4], [150, 187, 5], [110, 198, 6], [70, 187, 7], [41, 158, 8], [30, 118, 9], [41, 78, 10], [70, 49, 11]];
    return '<svg role="img" aria-label="とけい" width="116" height="116" viewBox="0 0 220 220"><circle cx="110" cy="110" r="102" fill="#FFFFFF" stroke="#B86F2C" stroke-width="12"/>' +
      '<g font-size="24" font-weight="900" fill="#4A3B2A" text-anchor="middle">' + nums.map(function (n) { return '<text x="' + n[0] + '" y="' + n[1] + '">' + n[2] + '</text>'; }).join('') + '</g>' +
      '<line x1="110" y1="110" x2="110" y2="62" stroke="#4A3B2A" stroke-width="12" stroke-linecap="round" transform="rotate(' + ((h % 12) * 30 + m * 0.5) + ' 110 110)"/>' +
      '<line x1="110" y1="110" x2="110" y2="40" stroke="#E0602A" stroke-width="8" stroke-linecap="round" transform="rotate(' + (m * 6) + ' 110 110)"/>' +
      '<circle cx="110" cy="110" r="10" fill="#6B3A10"/></svg>';
  }

  /* ---------- いまから あしたの夜まで（スマホ用・よこスクロール） ---------- */
  function timelineSvg(tl) {
    var cw = 64, H = 256, W = tl.length * cw + 16;
    var mn = Infinity, mx = -Infinity;
    tl.forEach(function (p) { if (p.t < mn) mn = p.t; if (p.t > mx) mx = p.t; });
    if (mx - mn < 4) { mx += 2; mn -= 2; }
    var top = 140, bot = 206;
    var X = function (i) { return 8 + i * cw + cw / 2; };
    var Y = function (t) { return bot - (t - mn) * (bot - top) / (mx - mn); };
    var o = [];
    tl.forEach(function (p, i) {
      if (p.h === 0 || i === 0) {
        var x0 = 8 + i * cw;
        if (i) o.push('<line x1="' + x0 + '" x2="' + x0 + '" y1="4" y2="' + (H - 4) + '" stroke="#D9A85B" stroke-width="3" stroke-dasharray="6 6"/>');
        o.push('<text x="' + (x0 + 4) + '" y="20" font-size="18" font-weight="900" fill="#B23A1C">' + (p.tomorrow ? 'あした' : 'きょう') + '</text>');
      }
      var night = p.h >= 18 || p.h < 6;
      if (night) o.push('<rect x="' + (8 + i * cw) + '" y="28" width="' + cw + '" height="' + (H - 32) + '" fill="#2B3A55" opacity="0.07"/>');
      o.push('<text x="' + X(i) + '" y="46" text-anchor="middle" font-size="20" font-weight="900" fill="#3A2A18">' + p.h + 'じ</text>');
      o.push('<g transform="translate(' + (X(i) - 24) + ' 54)">' + Art.weatherIcon(p.kind, 48).replace('<svg ', '<svg x="0" y="0" ') + '</g>');
      o.push('<text x="' + X(i) + '" y="' + (Y(p.t) - 12).toFixed(1) + '" text-anchor="middle" font-size="20" font-weight="900" fill="' + (p.t === mx ? '#C2401E' : (p.t === mn ? '#1F5FA8' : '#3A2A18')) + '">' + Math.round(p.t) + '°</text>');
      if (p.pop >= 20) o.push('<text x="' + X(i) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="18" font-weight="900" fill="#1F5FA8">' + p.pop + '%</text>');
    });
    o.push('<path d="M' + tl.map(function (p, i) { return X(i) + ' ' + Y(p.t).toFixed(1); }).join(' L') + '" fill="none" stroke="#E0602A" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>');
    tl.forEach(function (p, i) { o.push('<circle cx="' + X(i) + '" cy="' + Y(p.t).toFixed(1) + '" r="5" fill="#E0602A" stroke="#FFFFFF" stroke-width="2"/>'); });
    return '<svg role="img" aria-label="いまから あしたの よるまでの 1じかんごとの きおんと てんき" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block">' + o.join('') + '</svg>';
  }

  /* ---------- きょうの気温グラフ ---------- */
  function chartSvg(ch, d) {
    var W = PORTRAIT ? 572 : 706, H = PORTRAIT ? 200 : 176;
    if (!ch || !ch.temps.length) return '<div class="muted">データ まち…</div>';
    var temps = ch.temps;
    var mn = Infinity, mx = -Infinity;
    temps.forEach(function (p) { if (p.t < mn) mn = p.t; if (p.t > mx) mx = p.t; });
    var lo = Math.floor(mn / 5) * 5, hi = Math.ceil(mx / 5) * 5;
    if (hi - lo < 10) hi = lo + 10;
    var x0 = 48, x1 = W - 16, top = 36, bot = H - 34;
    var X = function (h) { return x0 + (h - 6) * (x1 - x0) / 17; };
    var Y = function (t) { return bot - (t - lo) * (bot - top) / (hi - lo); };
    var o = [];
    ch.bands.forEach(function (b) {
      var bx = X(b.from), bw = X(Math.max(b.to, b.from + 1)) - bx;
      if (bx + bw > x1) bw = x1 - bx;
      if (bw <= 0) return;
      var fill = b.wet ? (b.label === 'ゆき' ? '#E3EEF8' : '#B9D7F6') : (b.label === 'はれ' ? '#FFE9A8' : '#DCE6EE');
      o.push('<rect x="' + bx.toFixed(1) + '" y="' + top + '" width="' + bw.toFixed(1) + '" height="' + (bot - top) + '" fill="' + fill + '"/>');
      var lab = b.label;
      if (b.wet && bw >= 120) lab += ' ' + b.from + '〜' + b.to + 'じ';
      if (bw >= 56 || b.wet) o.push('<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (top - 12) + '" text-anchor="middle" font-size="20" font-weight="900" fill="#3A2A18">' + lab + '</text>');
    });
    for (var g = lo; g <= hi; g += 5) {
      o.push('<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(g).toFixed(1) + '" y2="' + Y(g).toFixed(1) + '" stroke="#FFFFFF" stroke-width="2"/>');
      o.push('<text x="40" y="' + (Y(g) + 6).toFixed(1) + '" text-anchor="end" font-size="17" font-weight="700" fill="#5A4A35">' + g + '°</text>');
    }
    var nh = d.getHours() + d.getMinutes() / 60;
    if (nh >= 6 && nh <= 23) {
      var nx = X(nh).toFixed(1);
      o.push('<line x1="' + nx + '" x2="' + nx + '" y1="' + top + '" y2="' + bot + '" stroke="#3A2A18" stroke-width="3" stroke-dasharray="6 6"/>');
      o.push('<text x="' + (X(nh) + (nh > 21 ? -46 : 6)).toFixed(1) + '" y="' + (bot - 8) + '" font-size="18" font-weight="900" fill="#3A2A18">いま</text>');
    }
    o.push('<path d="M' + temps.map(function (p) { return X(p.h).toFixed(1) + ' ' + Y(p.t).toFixed(1); }).join(' L') + '" fill="none" stroke="#E0602A" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>');
    var hiP = temps[0], loP = temps[0];
    temps.forEach(function (p) { if (p.t > hiP.t) hiP = p; if (p.t < loP.t) loP = p; });
    [[hiP, -16], [loP, 30]].forEach(function (a) {
      var cx = X(a[0].h), cy = Y(a[0].t), ly = cy + a[1];
      if (ly > bot + 2) ly = cy - 16;
      if (ly < top + 18) { ly = cy + 32; }
      o.push('<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="8" fill="#E0602A" stroke="#FFFFFF" stroke-width="3"/>');
      o.push('<text x="' + Math.min(Math.max(cx, x0 + 20), x1 - 20).toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="middle" font-size="24" font-weight="900" fill="#3A2A18" stroke="#FFF6DC" stroke-width="5" paint-order="stroke">' + Math.round(a[0].t) + '°</text>');
    });
    [6, 9, 12, 15, 18, 21].forEach(function (h) {
      o.push('<text x="' + X(h).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="18" font-weight="700" fill="#5A4A35">' + h + 'じ</text>');
    });
    var wetTxt = ch.bands.filter(function (b) { return b.wet; }).map(function (b) { return b.from + 'じから' + b.to + 'じまで ' + b.label; }).join('、');
    var aria = 'きょうの きおん：さいこう ' + Math.round(hiP.t) + '°（' + hiP.h + 'じごろ）、さいてい ' + Math.round(loP.t) + '°（' + loP.h + 'じごろ）。' + (wetTxt || 'あめは ふらない よそう');
    return '<svg role="img" aria-label="' + esc(aria) + '" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block">' + o.join('') + '</svg>';
  }

  /* ---------- 描画 ---------- */
  var lastBgKey = '';
  function render() {
    var d = now();
    var W = null;
    if (S.raw) {
      try { W = Data.buildWeather(S.raw, S.dust, Data.warnFlags(S.relay && S.relay.warnings), d, S.relay && S.relay.jma); }
      catch (e) { W = null; if (window.console) console.error(e); }
    }
    var season = Q.season || seasonOf(d);
    var ev = Q.event || eventOf(d);
    var kind = W ? W.today.kind : 'cloud';
    var bgW = Q.weather || (['rain', 'heavyrain', 'thunder'].indexOf(kind) >= 0 ? 'rain'
      : (['snow', 'heavysnow'].indexOf(kind) >= 0 ? (season === 'winter' ? 'snow' : 'rain')
        : (['cloud', 'wind'].indexOf(kind) >= 0 ? 'cloud' : 'sun')));

    // 背景（かわったときだけ描きなおす）
    var bgKey = season + '/' + bgW + '/' + ev;
    if (bgKey !== lastBgKey) {
      document.getElementById('bg').innerHTML = '<svg width="1920" height="1080" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
        Art.backdrop(season, bgW, ev !== 'none') + Art.eventLayer(ev, season) + '</svg>';
      lastBgKey = bgKey;
    }

    var h = d.getHours(), mi = d.getMinutes();
    var greet = greeting(ev, d);
    var nx = nextEvent(d);
    var o = [];
    // ヘッダー
    if (PORTRAIT) {
      o.push('<div class="header"><div><div class="greet" style="font-size:' + (greet.length > 8 ? 34 : 44) + 'px">' + greet + '</div>' +
        '<div class="date">' + (d.getMonth() + 1) + 'がつ' + d.getDate() + 'にち（' + WD[d.getDay()] + '）</div></div>' +
        '<div class="time">' + h + ':' + (mi < 10 ? '0' : '') + mi + '</div></div>');
      if (nx) o.push('<div class="countdown pc">' + Art.eventIcon(nx.id, 40) + '<span class="t">' + DAYS_NAME[nx.id] + 'まで あと</span><span class="n">' + nx.n + '</span><span class="u">にち</span></div>');
    } else
    o.push('<div class="header"><div><div class="greet" style="font-size:' + (greet.length > 8 ? 44 : 60) + 'px">' + greet + '</div>' +
      '<div class="date">' + (d.getMonth() + 1) + 'がつ' + d.getDate() + 'にち（' + WD[d.getDay()] + '）</div></div><div class="hright">');
    if (nx && !PORTRAIT) o.push('<div class="countdown">' + Art.eventIcon(nx.id, 52) + '<span class="t">' + DAYS_NAME[nx.id] + 'まで あと</span><span class="n">' + nx.n + '</span><span class="u">にち</span></div>');
    if (!PORTRAIT) o.push(clockSvg(h, mi) + '<div class="time">' + h + ':' + (mi < 10 ? '0' : '') + mi + '</div></div></div>');

    o.push('<div class="main"><div class="col">');
    // きょう
    o.push('<section class="card today"><div class="pilltitle">きょうの おてんき</div>');
    if (W) {
      var T = W.today;
      o.push('<div class="trow">' + Art.weatherIcon(T.kind, 186) + '<div class="tinfo"><div class="tlabel">' + esc(T.label) + '</div><div class="temps">' +
        '<div><div class="k hik">' + IC.thermoHi + 'さいこう</div><div class="v hi">' + T.hi + '°</div></div>' +
        '<div><div class="k lo">' + IC.thermoLo + 'さいてい</div><div class="v lo">' + T.lo + '°</div></div>' +
        '<div style="padding-bottom:6px"><div class="k lo">' + IC.drop + 'あめ</div><div class="pv">' + T.pop + '%</div></div></div></div></div>');
      var u = T.umbrella;
      var ub = u.type === 'none' ? ['#3E8A2E', '#25601A', IC.umbNone] : (u.type === 'big' ? ['#2F6FB8', '#1A4A80', IC.umbBig] : ['#B86F2C', '#7A4A1E', IC.umbFold]);
      var bikeOk = T.bike.every(function (b) { return b.ok; });
      o.push('<div class="signs"><div class="sign" style="background:' + ub[0] + ';border-color:' + ub[1] + '">' + ub[2] + '<div><span class="a">' + u.text + '</span><span class="b">' + esc(u.sub) + '</span></div></div>' +
        '<div class="sign" style="background:' + (bikeOk ? '#3E8A2E' : '#C8561A') + ';border-color:' + (bikeOk ? '#25601A' : '#7A3008') + '">' + IC.bike('#FFFFFF', 60, 40) +
        '<div><span class="a">' + (bikeOk ? 'じてんしゃ OK' : 'じてんしゃ むり') + '</span><span class="b">' +
        T.bike.map(function (b) { return b.h + 'じ ' + (b.ok ? '○' : '×'); }).join(' ／ ') + '</span></div></div></div>');
      o.push('<div class="chips"><div class="chip">' + Art.clothesIcon(T.clothes.level) + '<span class="k">ふくそう</span><span class="v">' + T.clothes.label + '</span></div>' +
        '<div class="chip' + (T.wind.alert ? ' alert' : '') + '" style="color:' + (T.wind.alert ? '#5A2600' : '#2E5A1E') + '">' + IC.wind + '<span class="k">風</span><span class="v">' + T.wind.label + '</span></div>' +
        '<div class="chip' + (T.kosa.alert ? ' alert' : '') + '">' + IC.kosa + '<span class="k">黄砂</span><span class="v">' + T.kosa.label + '</span></div></div>');
    } else {
      o.push('<div class="muted">' + (S.weatherErr ? 'てんきが とれなかった… すこし まってね' : 'よみこみちゅう…') + '</div>');
    }
    o.push('</section>');
    // グラフ
    o.push('<section class="card chartcard grow"><div class="title">' + IC.chart + 'きょうの きおんと おてんきの うつりかわり</div>' + chartSvg(W && W.chart, d) + '</section>');
    if (PORTRAIT && W && W.timeline && W.timeline.length) o.push('<section class="card chartcard"><div class="title">' + IC.chart + 'いまから あしたの よるまで（1じかんごと）</div><div class="tlwrap">' + timelineSvg(W.timeline) + '</div></section>');
    o.push('</div><div class="col">');

    // 週間
    var gap = C.tempGap;
    o.push('<section class="card week"><div class="whead"><span class="title">' + IC.cal + 'これからの 1しゅうかん</span><span class="legend"><span style="background:#FFB8A3">▲ ' + gap + '°いじょう あたたかい</span><span style="background:#A9CCF5">▼ ' + gap + '°いじょう さむい</span></span></div><div class="days">');
    if (W) {
      W.week.forEach(function (w) {
        var p = w.date.split('-'), wd = new Date(+p[0], +p[1] - 1, +p[2]).getDay();
        var warm = w.hi - W.today.hi >= gap, cold = W.today.hi - w.hi >= gap;
        o.push('<div class="day' + (warm ? ' warm' : (cold ? ' cold' : '')) + '"><span class="d">' + (+p[2]) + '(' + WD[wd] + ')' + (warm ? '▲' : (cold ? '▼' : '')) + '</span>' +
          Art.weatherIcon(w.kind, 62) + '<div class="hl"><span class="hik">' + w.hi + '°</span><span class="lo">' + w.lo + '°</span></div>' +
          '<div class="bikepill' + (w.bikeOk ? '' : ' ng') + '">' + IC.bike('#3A2A18', 30, 19) + '<span>' + (w.bikeOk ? '○' : '×') + '</span></div></div>');
      });
    }
    o.push('</div></section>');

    // 電車
    var R = S.relay;
    o.push('<section class="card trains"><span class="title">' + IC.train + 'でんしゃ</span><div class="lines">');
    var trains = R && R.trains ? R.trains : [{ name: '阪急京都線' }, { name: 'JR京都線' }, { name: '東海道新幹線' }];
    trains.forEach(function (t) {
      var st = t.status || 'unknown';
      var badge = st === 'ok' ? '<div class="status ok">' + IC.ok + '<span>へいじょう</span></div>'
        : (st === 'late' ? '<div class="status late">' + IC.warn + '<span>' + esc(t.text || 'ちえん') + '</span></div>'
          : '<div class="status unknown"><span>' + (C.gasUrl || DEMO ? 'わからない' : 'せってい まだ') + '</span></div>');
      o.push('<div class="line"><span class="n">' + esc(t.name) + '</span>' + badge + (st === 'late' ? delayDetail(t.detail) : '') + '</div>');
    });
    o.push('</div></section>');

    // ニュース（ぜんこく ／ かんさい）
    function newsCol(title, color, list, empty) {
      var h = '<div class="ncol"><span class="title" style="font-size:26px">' + IC.news + title + '</span>';
      if (list && list.length) {
        list.forEach(function (n) { h += '<div class="nrow"><span class="tag" style="background:' + color + '">' + esc(n.tag) + '</span><span class="tt">' + esc(n.title) + '</span></div>'; });
      } else h += '<div class="muted">' + empty + '</div>';
      return h + '</div>';
    }
    // 電車がおくれているときは でんしゃ欄が大きくなるので、テレビでは ニュースを2本ずつに
    var anyLate = !!(R && R.trains && R.trains.some(function (t) { return t.status === 'late' && t.detail; }));
    var nMax = anyLate && !PORTRAIT ? 2 : 3;
    var nat = R && R.news ? R.news.slice(0, 2) : [];
    if (R && R.news && R.news.length > 2 && nMax > 2) nat.push(R.news[R.news.length > 3 && d.getMinutes() % 2 ? 3 : 2]); // スポーツ／エンタメを1分ごとに交代
    var waitMsg = C.gasUrl || DEMO ? 'よみこみちゅう…' : 'README の せっていを すると でます';
    o.push('<section class="card news grow">' +
      newsCol('ぜんこく', '#3E8A2E', nat, waitMsg) +
      newsCol('かんさい', '#C8561A', R && R.kansai && R.kansai.slice(0, nMax), R && R.news ? '（なかつぎを あたらしく すると でます）' : waitMsg));
    o.push('</section></div></div>');

    // 足もと
    var foot = DEMO ? '※ サンプル表示です' : (S.weatherAt ? 'てんき こうしん ' + S.weatherAt : '');
    if (!DEMO && W && W.today.src === 'jma') foot += '（きょうの よほう：気象庁）';
    if (S.relayErr) foot += '（でんしゃ・ニュース：とれなかった）';
    if (foot) o.push('<div class="foot">' + foot + '</div>');

    document.getElementById('ui').innerHTML = o.join('');
  }

  /* ---------- 読みこみ ---------- */
  function hm(d) { return d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  function loadWeather() {
    if (DEMO) { S.raw = window.Demo.forecast(now(), Q.demowx, Q.demowx ? (Q.season || seasonOf(now())) : null, Q.hot ? +Q.hot : 0); S.dust = window.Demo.dust; render(); return; }
    var loc = S.loc || C.fallbackLoc;
    Promise.all([Data.fetchForecast(loc), Data.fetchDust(loc)]).then(function (r) {
      S.raw = r[0]; S.dust = r[1]; S.weatherErr = false; S.weatherAt = hm(new Date());
      try { localStorage.setItem('wx', JSON.stringify({ raw: S.raw, dust: S.dust, at: S.weatherAt })); } catch (e) { /* なし */ }
      render();
    }).catch(function () {
      S.weatherErr = true;
      if (!S.raw) {
        try { var c = JSON.parse(localStorage.getItem('wx') || 'null'); if (c) { S.raw = c.raw; S.dust = c.dust; S.weatherAt = c.at + '（まえの）'; } } catch (e) { /* なし */ }
      }
      render();
    });
  }
  function loadRelay() {
    if (DEMO) { S.relay = window.Demo.relayFor(Q.demowx); render(); return; }
    Data.fetchRelay().then(function (r) {
      if (r) S.relay = r; S.relayErr = false;
      // 場所は なかつぎ から。かわったら 天気を とりなおす
      if (r && r.loc && (!S.loc || S.loc.lat !== r.loc.lat || S.loc.lon !== r.loc.lon)) {
        S.loc = { lat: r.loc.lat, lon: r.loc.lon };
        try { localStorage.setItem('loc', JSON.stringify(S.loc)); } catch (e) { /* なし */ }
        loadWeather();
      }
      render();
    })
      .catch(function () { S.relayErr = true; render(); });
  }

  /* ---------- YouTube：どこでも「決定」→ 確認 → もう一回「決定」でひらく ---------- */
  var ytTimer = null;
  function ytAsk() {
    var box = document.getElementById('ytask');
    if (box.style.display === 'flex') { location.href = document.getElementById('yt').href; return; }
    box.style.display = 'flex';
    clearTimeout(ytTimer);
    ytTimer = setTimeout(ytClose, 6000);
  }
  function ytClose() { document.getElementById('ytask').style.display = 'none'; clearTimeout(ytTimer); }
  document.addEventListener('click', function (e) { if (PORTRAIT) return; e.preventDefault(); ytAsk(); });
  document.addEventListener('keydown', function (e) {
    var k = e.key || '', c = e.keyCode;
    if (PORTRAIT) return;
    if (k === 'Enter' || c === 13 || c === 23) { e.preventDefault(); ytAsk(); }
    else if (k === 'Escape' || k === 'GoBack' || k === 'BrowserBack' || c === 27 || c === 4) {
      if (document.getElementById('ytask').style.display === 'flex') { e.preventDefault(); ytClose(); }
    }
  });

  /* ---------- スタート ---------- */
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  setTimeout(fit, 1000);
  render();
  loadWeather();
  loadRelay();
  setInterval(render, 30 * 1000);
  // テレビのスタンバイから戻ったら（時計がとんだら）すぐ読みなおす
  var lastTick = Date.now();
  setInterval(function () {
    var t = Date.now();
    if (t - lastTick > 3 * 60 * 1000) { loadWeather(); loadRelay(); render(); }
    lastTick = t;
  }, 20 * 1000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { loadWeather(); loadRelay(); render(); }
  });
  setInterval(loadWeather, C.weatherEveryMin * 60 * 1000);
  setInterval(loadRelay, C.relayEveryMin * 60 * 1000);
  // ひとばんに一回、ページごと読みなおす（あたらしい版にも入れかわる）
  var bootDay = now().getDate();
  setInterval(function () { var n = now(); if (n.getDate() !== bootDay && n.getHours() >= 3) location.reload(); }, 10 * 60 * 1000);
})();
