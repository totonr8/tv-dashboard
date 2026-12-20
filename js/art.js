/* 絵のパーツ（天気アイコン・季節の背景・行事のかざり）。すべてSVG文字列を返す。 */
(function () {
  'use strict';

  /* ---------- 天気アイコン ---------- */
  var ICON_LABEL = {
    sun: 'はれ', suncloud: 'はれ ときどき くもり', cloud: 'くもり', rain: 'あめ', heavyrain: 'おおあめ',
    thunder: 'かみなり', snow: 'ゆき', heavysnow: 'おおゆき', hot: 'あつい日', veryhot: 'もうしょ日',
    cold: 'さむい日', wind: 'つよい かぜ', moon: 'よる はれ'
  };

  function weatherIcon(k, size) {
    var o = [];
    var isSun = k === 'sun' || k === 'hot' || k === 'veryhot';
    var hasCloud = ['suncloud', 'cloud', 'thunder', 'wind'].indexOf(k) >= 0;
    var dark = k === 'heavyrain' || k === 'thunder';
    if (isSun) {
      var ray = k === 'veryhot' ? '#D7261E' : (k === 'hot' ? '#F2552C' : '#F59A1B');
      var sunc = k === 'veryhot' ? '#F2552C' : (k === 'hot' ? '#FF9F1A' : '#FFC21A');
      o.push('<g stroke="' + ray + '" stroke-width="7" stroke-linecap="round"><line x1="60" y1="6" x2="60" y2="16"/><line x1="60" y1="104" x2="60" y2="114"/><line x1="6" y1="60" x2="16" y2="60"/><line x1="104" y1="60" x2="114" y2="60"/><line x1="22" y1="22" x2="29" y2="29"/><line x1="98" y1="22" x2="91" y2="29"/><line x1="22" y1="98" x2="29" y2="91"/><line x1="98" y1="98" x2="91" y2="91"/></g>');
      o.push('<circle cx="60" cy="60" r="36" fill="' + sunc + '"/>');
      o.push('<circle cx="49" cy="56" r="4.5" fill="#3A2A18"/><circle cx="71" cy="56" r="4.5" fill="#3A2A18"/><circle cx="42" cy="67" r="5.5" fill="#FF8F8A"/><circle cx="78" cy="67" r="5.5" fill="#FF8F8A"/>');
      if (k === 'veryhot') o.push('<path d="M48 72 Q54 66 60 72 Q66 78 72 72" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
      else o.push('<path d="M50 68 Q60 77 70 68" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
      if (k !== 'sun') o.push('<path d="M88 34 q-7 11 0 16 q7 -5 0 -16z" fill="#4AA8F0"/>');
    }
    if (k === 'suncloud') {
      o.push('<g stroke="#F59A1B" stroke-width="6" stroke-linecap="round"><line x1="40" y1="4" x2="40" y2="12"/><line x1="12" y1="18" x2="18" y2="24"/><line x1="68" y1="18" x2="62" y2="24"/><line x1="4" y1="44" x2="12" y2="44"/></g><circle cx="40" cy="44" r="24" fill="#FFC21A"/>');
    }
    if (hasCloud) {
      var lifted = k !== 'suncloud' && k !== 'cloud';
      var dy = lifted ? -14 : (k === 'suncloud' ? 10 : 0);
      var dx = k === 'suncloud' ? 8 : 0;
      var P = function (x, y) { return (x + dx) + ' ' + (y + dy); };
      var path = 'M' + P(30, 88) + ' Q' + P(10, 88) + ' ' + P(12, 70) + ' Q' + P(14, 54) + ' ' + P(32, 56) + ' Q' + P(38, 34) + ' ' + P(62, 36) + ' Q' + P(84, 34) + ' ' + P(90, 54) + ' Q' + P(110, 52) + ' ' + P(110, 72) + ' Q' + P(110, 88) + ' ' + P(92, 88) + ' Z';
      o.push('<path d="' + path + '" fill="' + (dark ? '#8C9BAA' : '#FFFFFF') + '" stroke="' + (dark ? '#5E6E7E' : '#6FA9CC') + '" stroke-width="5"/>');
      var ey = 68 + dy;
      o.push('<circle cx="' + (50 + dx) + '" cy="' + ey + '" r="4.5" fill="#3A2A18"/><circle cx="' + (72 + dx) + '" cy="' + ey + '" r="4.5" fill="#3A2A18"/>');
      if (dark) {
        o.push('<path d="M' + (44 + dx) + ' ' + (ey - 12) + ' L' + (54 + dx) + ' ' + (ey - 8) + ' M' + (78 + dx) + ' ' + (ey - 12) + ' L' + (68 + dx) + ' ' + (ey - 8) + '" fill="none" stroke="#3A2A18" stroke-width="3.5" stroke-linecap="round"/>');
        o.push('<path d="M' + (52 + dx) + ' ' + (ey + 13) + ' Q' + (61 + dx) + ' ' + (ey + 7) + ' ' + (70 + dx) + ' ' + (ey + 13) + '" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
      } else {
        o.push('<path d="M' + (52 + dx) + ' ' + (ey + 9) + ' Q' + (61 + dx) + ' ' + (ey + 16) + ' ' + (70 + dx) + ' ' + (ey + 9) + '" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
      }
    }
    if (k === 'rain' || k === 'heavyrain') {
      // かおのある 傘（雲・おひさまと おなじ タッチ）。雨＝あお、大雨＝こいあお
      var hv = k === 'heavyrain';
      var fill = hv ? '#2F64B8' : '#5AA9F0', line = hv ? '#1A3F80' : '#2F7FC8';
      var drops = hv ? [[22, 86], [98, 84], [16, 104], [86, 104], [104, 102]] : [[26, 88], [96, 88], [88, 106]];
      drops.forEach(function (d) { o.push('<path d="M' + d[0] + ' ' + d[1] + ' q-6 10 0 15 q6 -5 0 -15z" fill="#2F8BE0"/>'); });
      o.push('<path d="M60 66 V100 Q60 108 52 108 Q45 108 45 101" fill="none" stroke="#8B5A2B" stroke-width="5" stroke-linecap="round"/>');
      o.push('<path d="M60 18 V9" stroke="' + line + '" stroke-width="5" stroke-linecap="round"/>');
      o.push('<path d="M12 66 Q14 18 60 18 Q106 18 108 66 Z" fill="' + fill + '" stroke="' + line + '" stroke-width="5" stroke-linejoin="round"/>');
      o.push('<circle cx="50" cy="46" r="4.5" fill="#3A2A18"/><circle cx="70" cy="46" r="4.5" fill="#3A2A18"/>');
      if (hv) o.push('<path d="M44 34 L54 38 M76 34 L66 38" fill="none" stroke="#3A2A18" stroke-width="3.5" stroke-linecap="round"/><path d="M52 59 Q60 53 68 59" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
      else o.push('<path d="M52 55 Q60 62 68 55" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
    }
    if (k === 'snow' || k === 'heavysnow') {
      o.push('<circle cx="60" cy="86" r="28" fill="#FFFFFF" stroke="#8FB8D6" stroke-width="4"/><circle cx="60" cy="44" r="22" fill="#FFFFFF" stroke="#8FB8D6" stroke-width="4"/><path d="M40 26 L44 10 H76 L80 26 Z" fill="#2F8BE0"/><circle cx="52" cy="42" r="3.5" fill="#3A2A18"/><circle cx="68" cy="42" r="3.5" fill="#3A2A18"/><path d="M60 47 L74 50 L60 53 Z" fill="#F59A1B"/><circle cx="46" cy="52" r="4.5" fill="#FF8F8A"/><circle cx="74" cy="52" r="4.5" fill="#FF8F8A"/><rect x="40" y="62" width="40" height="9" rx="4" fill="#E8443A"/><rect x="66" y="66" width="9" height="18" rx="3" fill="#E8443A"/><circle cx="60" cy="82" r="3" fill="#3A2A18"/><circle cx="60" cy="94" r="3" fill="#3A2A18"/>');
      var fl = k === 'heavysnow' ? [[14, 20], [104, 44], [12, 62], [108, 88], [20, 104], [86, 12]] : [[16, 28], [104, 50], [18, 92]];
      fl.forEach(function (f) {
        o.push('<g stroke="#4AA3E0" stroke-width="3" stroke-linecap="round"><line x1="' + f[0] + '" y1="' + (f[1] - 8) + '" x2="' + f[0] + '" y2="' + (f[1] + 8) + '"/><line x1="' + (f[0] - 7) + '" y1="' + (f[1] - 4) + '" x2="' + (f[0] + 7) + '" y2="' + (f[1] + 4) + '"/><line x1="' + (f[0] - 7) + '" y1="' + (f[1] + 4) + '" x2="' + (f[0] + 7) + '" y2="' + (f[1] - 4) + '"/></g>');
      });
    }
    if (k === 'thunder') o.push('<path d="M64 82 L50 102 H60 L54 118 L76 94 H66 L72 82 Z" fill="#FFC21A" stroke="#C98A00" stroke-width="3" stroke-linejoin="round"/>');
    if (k === 'wind') o.push('<g fill="none" stroke="#5A8FB0" stroke-width="5" stroke-linecap="round"><path d="M20 96 H76 Q88 96 88 86 Q88 78 80 78"/><path d="M32 108 H96 Q106 108 106 116"/></g>');
    if (k === 'moon') {
      o.push('<path d="M70 14 A46 46 0 1 0 106 76 A36 36 0 1 1 70 14 Z" fill="#FFD84A" stroke="#E0A800" stroke-width="4" stroke-linejoin="round"/>');
      o.push('<circle cx="44" cy="62" r="4.5" fill="#3A2A18"/><circle cx="62" cy="72" r="4.5" fill="#3A2A18"/><path d="M40 78 Q46 88 56 88" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/>');
      o.push('<g fill="#FFD84A"><circle cx="96" cy="26" r="4"/><circle cx="108" cy="46" r="3"/></g>');
    }
    if (k === 'cold') {
      o.push('<g stroke="#4AA3E0" stroke-width="7" stroke-linecap="round"><line x1="60" y1="6" x2="60" y2="114"/><line x1="13" y1="33" x2="107" y2="87"/><line x1="13" y1="87" x2="107" y2="33"/></g><circle cx="60" cy="60" r="28" fill="#E6F4FF" stroke="#4AA3E0" stroke-width="5"/><circle cx="51" cy="56" r="4" fill="#3A2A18"/><circle cx="69" cy="56" r="4" fill="#3A2A18"/><path d="M48 70 L53 66 L58 70 L63 66 L68 70 L72 66" fill="none" stroke="#3A2A18" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>');
    }
    if (k === 'veryhot') o.push('<g fill="none" stroke="#E0602A" stroke-width="4" stroke-linecap="round"><path d="M30 112 q6 -6 12 0 t12 0"/><path d="M66 112 q6 -6 12 0 t12 0"/></g>');
    if (k === 'heavyrain' || k === 'heavysnow' || k === 'veryhot') {
      o.push('<circle cx="102" cy="18" r="16" fill="#D7261E" stroke="#FFFFFF" stroke-width="3"/><rect x="99" y="7" width="6" height="14" rx="3" fill="#FFFFFF"/><circle cx="102" cy="27" r="3.5" fill="#FFFFFF"/>');
    }
    return '<svg role="img" aria-label="' + (ICON_LABEL[k] || k) + '" width="' + size + '" height="' + size + '" viewBox="0 0 120 120" style="display:block;overflow:visible">' + o.join('') + '</svg>';
  }

  /* ---------- 散らばるもよう（季節・行事共通） ---------- */
  var ITEM = {
    pine: function () { return '<rect x="-6" y="-16" width="12" height="16" rx="2" fill="#7A4A1E"/><path d="M0 -60 L30 -14 H-30 Z" fill="#2E7D4F"/><path d="M0 -84 L24 -44 H-24 Z" fill="#3A9460"/><path d="M0 -84 L11 -65 Q0 -60 -11 -65 Z M-18 -44 Q-8 -50 0 -44 Q10 -50 24 -44 L28 -38 Q10 -34 -28 -38 Z" fill="#FFFFFF"/>'; },
    tulip: function (c) { return '<path d="M0 0 V-42" stroke="#3E8A2E" stroke-width="6" stroke-linecap="round"/><ellipse cx="-12" cy="-14" rx="12" ry="6" fill="#4FA83D" transform="rotate(-30 -12 -14)"/><ellipse cx="12" cy="-20" rx="12" ry="6" fill="#4FA83D" transform="rotate(30 12 -20)"/><path d="M-17 -54 Q-18 -80 -9 -72 L0 -82 L9 -72 Q18 -80 17 -54 Q16 -40 0 -40 Q-16 -40 -17 -54 Z" fill="' + c + '"/>'; },
    ajisai: function (c) { return '<ellipse cx="-18" cy="-8" rx="20" ry="10" fill="#3E8A2E"/><ellipse cx="18" cy="-8" rx="20" ry="10" fill="#3E8A2E"/><circle cx="0" cy="-36" r="28" fill="' + c + '"/><g fill="#FFFFFF" opacity="0.55"><circle cx="-11" cy="-44" r="6"/><circle cx="8" cy="-48" r="6"/><circle cx="12" cy="-30" r="6"/><circle cx="-8" cy="-24" r="6"/></g>'; },
    star: function (c) { return '<path d="M0 -30 L9 -10 L30 -8 L14 7 L19 29 L0 18 L-19 29 L-14 7 L-30 -8 L-9 -10 Z" fill="' + (c || '#F57F4A') + '"/>'; },
    shell: function () { return '<path d="M0 -26 L-26 12 Q0 24 26 12 Z" fill="#FFB89A"/><path d="M0 -26 L-12 18 M0 -26 L0 20 M0 -26 L12 18" stroke="#E07850" stroke-width="3"/><rect x="-8" y="14" width="16" height="8" rx="3" fill="#E07850"/>'; },
    acorn: function () { return '<ellipse cx="0" cy="6" rx="16" ry="20" fill="#C08A3A"/><ellipse cx="-5" cy="2" rx="4" ry="8" fill="#E0B070"/><path d="M-19 -6 Q0 -26 19 -6 Q0 0 -19 -6 Z" fill="#7A4A1E"/><path d="M0 -16 V-26" stroke="#5A3A1A" stroke-width="5" stroke-linecap="round"/>'; },
    mushroom: function () { return '<rect x="-9" y="-28" width="18" height="28" rx="6" fill="#FFF1DA"/><path d="M-30 -26 Q-28 -60 0 -60 Q28 -60 30 -26 Z" fill="#E8443A"/><circle cx="-12" cy="-42" r="5" fill="#FFFFFF"/><circle cx="8" cy="-48" r="5" fill="#FFFFFF"/><circle cx="16" cy="-34" r="4" fill="#FFFFFF"/>'; },
    leaf: function (c) { return '<path d="M0 -34 L9 -12 L31 -17 L17 2 L29 22 L5 15 L0 34 L-5 15 L-29 22 L-17 2 L-31 -17 L-9 -12 Z" fill="' + c + '"/><path d="M0 0 V44" stroke="' + c + '" stroke-width="4" stroke-linecap="round"/>'; },
    present: function (c) { return '<rect x="-24" y="-40" width="48" height="40" rx="4" fill="' + c + '"/><rect x="-5" y="-40" width="10" height="40" fill="#FFC21A"/><rect x="-24" y="-26" width="48" height="8" fill="#FFC21A"/><path d="M0 -40 Q-18 -56 -12 -58 Q-2 -56 0 -40 Q2 -56 12 -58 Q18 -56 0 -40" fill="none" stroke="#FFC21A" stroke-width="5"/>'; },
    xtree: function () { return '<rect x="-5" y="-12" width="10" height="12" fill="#7A4A1E"/><path d="M0 -70 L28 -12 H-28 Z" fill="#2E8B3E"/><circle cx="-8" cy="-30" r="5" fill="#E8443A"/><circle cx="10" cy="-22" r="5" fill="#FFC21A"/><circle cx="4" cy="-46" r="5" fill="#2F8BE0"/><path d="M0 -82 L4 -72 L14 -72 L6 -66 L9 -56 L0 -62 L-9 -56 L-6 -66 L-14 -72 L-4 -72 Z" fill="#FFC21A"/>'; },
    mochi: function () { return '<rect x="-26" y="-12" width="52" height="12" rx="3" fill="#E8443A"/><ellipse cx="0" cy="-22" rx="26" ry="12" fill="#FFFFFF" stroke="#D9D2C5" stroke-width="2"/><ellipse cx="0" cy="-38" rx="19" ry="10" fill="#FFFFFF" stroke="#D9D2C5" stroke-width="2"/><circle cx="0" cy="-52" r="9" fill="#F59A1B"/><path d="M0 -61 l4 -6" stroke="#3E8A2E" stroke-width="3"/>'; },
    koma: function () { return '<path d="M-28 -24 L28 -24 L0 0 Z" fill="#E8443A"/><path d="M-28 -24 Q0 -40 28 -24 Z" fill="#FFC21A"/><path d="M-18 -18 H18" stroke="#2F8BE0" stroke-width="5"/><path d="M0 -34 V-46" stroke="#7A4A1E" stroke-width="5" stroke-linecap="round"/>'; },
    beans: function () { return '<g fill="#F3DFA2" stroke="#C9A15A" stroke-width="2"><ellipse cx="-12" cy="0" rx="11" ry="9"/><ellipse cx="10" cy="-4" rx="11" ry="9"/><ellipse cx="0" cy="12" rx="11" ry="9"/></g>'; },
    oni: function (c) { return '<path d="M-16 -44 L-12 -62 L-4 -46 Z M16 -44 L12 -62 L4 -46 Z" fill="#FFC21A"/><circle cx="0" cy="-26" r="22" fill="' + c + '"/><circle cx="-8" cy="-28" r="3.5" fill="#3A2A18"/><circle cx="8" cy="-28" r="3.5" fill="#3A2A18"/><path d="M-8 -16 Q0 -10 8 -16" fill="none" stroke="#3A2A18" stroke-width="3" stroke-linecap="round"/>'; },
    peach: function () { return '<path d="M0 0 V-34" stroke="#7A4A1E" stroke-width="5" stroke-linecap="round"/><g fill="#FF9EBB"><circle cx="0" cy="-58" r="10"/><circle cx="13" cy="-48" r="10"/><circle cx="8" cy="-33" r="10"/><circle cx="-8" cy="-33" r="10"/><circle cx="-13" cy="-48" r="10"/></g><circle cx="0" cy="-45" r="7" fill="#FFD84A"/>'; },
    hishi: function () { return '<path d="M0 -40 L30 -28 L0 -16 L-30 -28 Z" fill="#FF9EBB"/><path d="M-30 -28 V-20 L0 -8 L30 -20 V-28 L0 -16 Z" fill="#FFFFFF" stroke="#D9D2C5" stroke-width="1"/><path d="M-30 -20 V-12 L0 0 L30 -12 V-20 L0 -8 Z" fill="#6CC24A"/>'; },
    koi: function () { return '<path d="M-20 0 V-80" stroke="#7A4A1E" stroke-width="5" stroke-linecap="round"/><path d="M-18 -76 H26 L18 -68 L26 -60 H-18 Z" fill="#2F6FD6"/><path d="M-18 -54 H22 L14 -46 L22 -38 H-18 Z" fill="#E8443A"/><circle cx="-10" cy="-68" r="3" fill="#FFFFFF"/><circle cx="-10" cy="-46" r="3" fill="#FFFFFF"/>'; },
    kabuto: function () { return '<path d="M-30 0 L0 -34 L30 0 Z M-30 0 L-38 -18 L-18 -14 Z M30 0 L38 -18 L18 -14 Z" fill="#F4F0E6" stroke="#9C9282" stroke-width="3" stroke-linejoin="round"/>'; },
    tanzaku: function () { return '<path d="M0 0 Q-4 -40 10 -76" fill="none" stroke="#3E9A3A" stroke-width="5" stroke-linecap="round"/><rect x="4" y="-62" width="10" height="24" rx="2" fill="#E8443A"/><rect x="-16" y="-44" width="10" height="24" rx="2" fill="#2F8BE0"/><rect x="10" y="-32" width="10" height="24" rx="2" fill="#FFC21A"/>'; },
    pumpkin: function () { return '<path d="M0 -38 Q2 -48 10 -50" fill="none" stroke="#3E8A2E" stroke-width="5" stroke-linecap="round"/><ellipse cx="-12" cy="-18" rx="16" ry="20" fill="#F57F1A"/><ellipse cx="12" cy="-18" rx="16" ry="20" fill="#F57F1A"/><ellipse cx="0" cy="-18" rx="13" ry="21" fill="#FF9A2E"/><path d="M-12 -24 L-6 -30 L-2 -22 Z M12 -24 L6 -30 L2 -22 Z M-12 -10 Q0 0 12 -10 Z" fill="#3A2A18"/>'; },
    candy: function (c) { return '<circle cx="0" cy="0" r="13" fill="' + c + '"/><path d="M-13 0 L-28 -10 V10 Z M13 0 L28 -10 V10 Z" fill="' + c + '"/><path d="M-6 -8 Q0 0 -6 8 M4 -10 Q10 0 4 10" fill="none" stroke="#FFFFFF" stroke-width="3"/>'; },
    balloon: function (c) { return '<path d="M0 0 Q-6 -24 0 -46" fill="none" stroke="#6B5A45" stroke-width="2"/><ellipse cx="0" cy="-68" rx="18" ry="22" fill="' + c + '"/><path d="M-4 -46 L4 -46 L0 -52 Z" fill="' + c + '"/><ellipse cx="-6" cy="-76" rx="4" ry="7" fill="#FFFFFF" opacity="0.5"/>'; }
  };
  var COLORS = {
    tulip: ['#E8443A', '#FFC21A', '#FF8FB1'], ajisai: ['#6F9CF0', '#A97FEB', '#F08FC0'], leaf: ['#D7261E', '#F59A1B', '#E8443A'],
    present: ['#E8443A', '#2F8BE0', '#A97FEB'], oni: ['#E8443A', '#2F8BE0'], star: ['#F57F4A'], candy: ['#A97FEB', '#F57F1A', '#4FA83D'],
    balloon: ['#E8443A', '#2F8BE0', '#FFC21A', '#FF8FB1']
  };
  var TILTED = { star: true, shell: true, acorn: true, leaf: true, beans: true, candy: true, koma: true };

  function hashStr(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  function scatterSvg(kinds, seedKey, starColors) {
    var seed = hashStr(seedKey);
    var rnd = function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    var pts = [];
    for (var tries = 0; pts.length < 34 && tries < 3000; tries++) {
      var x = 30 + rnd() * 1860, y = 240 + rnd() * 820;
      var ok = true;
      for (var j = 0; j < pts.length; j++) { var dx = pts[j].x - x, dy = pts[j].y - y; if (dx * dx + dy * dy < 125 * 125) { ok = false; break; } }
      if (ok) pts.push({ x: x, y: y });
    }
    pts.sort(function (a, b) { return a.y - b.y; });
    return pts.map(function (p) {
      var kind = kinds[Math.floor(rnd() * kinds.length)];
      var cols = (kind === 'star' && starColors) ? starColors : (COLORS[kind] || ['#FFFFFF']);
      var r = TILTED[kind] ? Math.round(rnd() * 80 - 40) : Math.round(rnd() * 10 - 5);
      var sc = (0.75 + rnd() * 0.5).toFixed(2);
      var c = cols[Math.floor(rnd() * cols.length)];
      return '<g transform="translate(' + Math.round(p.x) + ' ' + Math.round(p.y) + ') rotate(' + r + ') scale(' + sc + ')">' + ITEM[kind](c) + '</g>';
    }).join('');
  }

  /* ---------- 季節の背景 ---------- */
  var SEASONS = {
    winter: { sky: '#BFE6F7', land1: '#F4F8FB', land2: '#E2ECF3', deco: 'snowman', animal: 'penguin', kinds: ['pine'], umb: '#E8443A' },
    spring: { sky: '#A9E0F5', land1: '#A8DC86', land2: '#8ACB66', deco: 'sakura', animal: 'chick', kinds: ['tulip'], umb: '#FF8FB1' },
    tsuyu: { sky: '#9ED8EE', land1: '#6CC24A', land2: '#55AE3A', deco: 'ajisai', animal: 'frog', kinds: ['ajisai'], umb: '#FFC21A' },
    summer: { sky: '#5EC8F2', land1: '#2FA8E0', land2: '#F6D58E', deco: 'island', animal: 'whale', kinds: ['star', 'shell'], umb: '#E8443A' },
    autumn: { sky: '#A8D8EE', land1: '#E9A15A', land2: '#D9833F', deco: 'momiji', animal: 'squirrel', kinds: ['acorn', 'leaf', 'mushroom'], umb: '#3E9A3A' }
  };
  var DECO = {
    snowman: '<circle cx="40" cy="104" r="24" fill="#FFFFFF" stroke="#B8C8D6" stroke-width="3"/><circle cx="40" cy="68" r="17" fill="#FFFFFF" stroke="#B8C8D6" stroke-width="3"/><circle cx="34" cy="65" r="2.5" fill="#3A2A18"/><circle cx="46" cy="65" r="2.5" fill="#3A2A18"/><path d="M40 70 L52 72 L40 74 Z" fill="#F59A1B"/><rect x="28" y="44" width="24" height="10" rx="3" fill="#E8443A"/>',
    sakura: '<rect x="34" y="70" width="12" height="58" rx="4" fill="#8B5A2B"/><circle cx="18" cy="56" r="26" fill="#FFB3C7"/><circle cx="60" cy="52" r="28" fill="#FF9EBB"/><circle cx="40" cy="28" r="26" fill="#FFC4D4"/>',
    ajisai: '<ellipse cx="20" cy="118" rx="22" ry="10" fill="#3E8A2E"/><ellipse cx="66" cy="118" rx="22" ry="10" fill="#3E8A2E"/><circle cx="28" cy="94" r="22" fill="#7FA8F0"/><circle cx="62" cy="90" r="24" fill="#B48CF0"/><circle cx="46" cy="72" r="18" fill="#9C9CF2"/>',
    island: '<ellipse cx="60" cy="122" rx="56" ry="14" fill="#F6D58E"/><path d="M58 120 Q54 80 66 48" fill="none" stroke="#8B5A2B" stroke-width="8" stroke-linecap="round"/><path d="M66 48 Q40 36 22 56 M66 48 Q92 34 108 54 M66 48 Q56 22 36 22 M66 48 Q82 20 100 26" fill="none" stroke="#3E9A3A" stroke-width="10" stroke-linecap="round"/>',
    momiji: '<rect x="34" y="70" width="12" height="58" rx="4" fill="#7A4A1E"/><circle cx="18" cy="56" r="26" fill="#E8443A"/><circle cx="60" cy="52" r="28" fill="#F59A1B"/><circle cx="40" cy="28" r="26" fill="#D7261E"/>'
  };
  var ANIMAL = {
    penguin: '<ellipse cx="48" cy="106" rx="11" ry="5" fill="#F59A1B"/><ellipse cx="72" cy="106" rx="11" ry="5" fill="#F59A1B"/><ellipse cx="60" cy="62" rx="36" ry="45" fill="#2B3A55"/><ellipse cx="60" cy="72" rx="24" ry="32" fill="#FFFFFF"/><circle cx="50" cy="46" r="7" fill="#FFFFFF"/><circle cx="70" cy="46" r="7" fill="#FFFFFF"/><circle cx="51" cy="47" r="3.5" fill="#1A1A1A"/><circle cx="69" cy="47" r="3.5" fill="#1A1A1A"/><path d="M53 56 L67 56 L60 65 Z" fill="#F59A1B"/><rect x="28" y="76" width="64" height="11" rx="5" fill="#E8443A"/><rect x="74" y="80" width="12" height="22" rx="4" fill="#E8443A"/>',
    chick: '<path d="M48 104 V112 M72 104 V112" stroke="#F59A1B" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="70" r="38" fill="#FFD84A"/><ellipse cx="94" cy="74" rx="11" ry="18" fill="#F5C21A"/><circle cx="48" cy="60" r="5" fill="#3A2A18"/><circle cx="72" cy="60" r="5" fill="#3A2A18"/><path d="M55 68 L67 68 L61 77 Z" fill="#F59A1B"/><circle cx="40" cy="74" r="6" fill="#FF8F8A"/><circle cx="80" cy="74" r="6" fill="#FF8F8A"/><ellipse cx="62" cy="32" rx="10" ry="6" fill="#FF9EBB" transform="rotate(-20 62 32)"/>',
    frog: '<ellipse cx="60" cy="82" rx="46" ry="30" fill="#5DBB3A"/><circle cx="38" cy="50" r="17" fill="#5DBB3A"/><circle cx="82" cy="50" r="17" fill="#5DBB3A"/><circle cx="38" cy="48" r="10" fill="#FFFFFF"/><circle cx="82" cy="48" r="10" fill="#FFFFFF"/><circle cx="39" cy="49" r="5" fill="#1A1A1A"/><circle cx="81" cy="49" r="5" fill="#1A1A1A"/><path d="M36 82 Q60 100 84 82" fill="none" stroke="#1E5A12" stroke-width="5" stroke-linecap="round"/><circle cx="28" cy="84" r="7" fill="#FF8F8A"/><circle cx="92" cy="84" r="7" fill="#FF8F8A"/>',
    whale: '<path d="M50 30 Q46 10 36 4 M50 30 Q52 8 62 0 M50 30 Q58 14 72 12" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/><path d="M10 72 Q14 36 60 36 Q104 36 112 62 L132 46 Q136 66 124 80 Q110 90 90 88 H34 Q10 88 10 72 Z" fill="#3D7FD9"/><path d="M20 76 Q40 88 90 84" fill="none" stroke="#A9CCF5" stroke-width="6" stroke-linecap="round"/><circle cx="38" cy="60" r="5" fill="#1A1A1A"/><circle cx="30" cy="70" r="6" fill="#FF8F8A"/>',
    squirrel: '<path d="M78 104 Q124 96 116 54 Q110 18 80 26 Q100 44 92 68 Q86 88 70 96 Z" fill="#C97A3A"/><ellipse cx="52" cy="82" rx="26" ry="28" fill="#D98C4A"/><ellipse cx="52" cy="88" rx="15" ry="18" fill="#F6D9B5"/><path d="M34 34 L38 18 L48 30 Z M58 30 L68 18 L70 34 Z" fill="#D98C4A"/><circle cx="52" cy="48" r="22" fill="#D98C4A"/><circle cx="44" cy="46" r="4" fill="#3A2A18"/><circle cx="60" cy="46" r="4" fill="#3A2A18"/><ellipse cx="52" cy="54" rx="3" ry="2.5" fill="#3A2A18"/><circle cx="38" cy="56" r="5" fill="#FF8F8A"/><circle cx="66" cy="56" r="5" fill="#FF8F8A"/><ellipse cx="52" cy="76" rx="8" ry="10" fill="#8B5A2B"/><path d="M43 70 Q52 62 61 70 Z" fill="#5A3A1A"/>'
  };
  var HAND = { penguin: '#2B3A55', chick: '#F5C21A', frog: '#5DBB3A', squirrel: '#D98C4A' };

  function backdrop(seasonId, weather, eventOn) {
    var s = SEASONS[seasonId] || SEASONS.winter;
    var sky = weather === 'sun' ? s.sky : (weather === 'cloud' ? '#B4C3D0' : (weather === 'rain' ? '#8597AA' : '#C3D1DE'));
    var cloudFill = weather === 'rain' ? '#6F8091' : (weather === 'snow' ? '#E6EDF3' : '#FFFFFF');
    var o = ['<rect x="0" y="0" width="1920" height="1080" fill="' + sky + '"/>'];
    if (weather === 'sun') {
      o.push('<g stroke="#F59A1B" stroke-width="10" stroke-linecap="round"><line x1="1010" y1="78" x2="1010" y2="100"/><line x1="940" y1="50" x2="922" y2="64"/><line x1="1080" y1="50" x2="1098" y2="64"/><line x1="955" y1="14" x2="930" y2="10"/><line x1="1065" y1="14" x2="1090" y2="10"/></g><circle cx="1010" cy="-6" r="62" fill="#FFC21A"/>');
    }
    var clouds = weather === 'sun' ? [[260, 40, 0.9], [1500, 30, 0.8]] : [[120, 10, 1.1], [520, 30, 0.9], [1180, 0, 1.2], [1560, 24, 1.0], [820, -10, 0.8]];
    clouds.forEach(function (c) {
      o.push('<path transform="translate(' + c[0] + ' ' + c[1] + ') scale(' + c[2] + ')" d="M40 75 Q10 75 14 52 Q18 32 44 36 Q52 8 90 12 Q122 0 140 30 Q176 22 182 50 Q206 52 202 72 Q200 78 190 78 Z" fill="' + cloudFill + '"/>');
    });
    o.push('<path d="M0 150 Q240 120 480 148 T960 145 T1440 150 T1920 138 V1080 H0 Z" fill="' + s.land1 + '"/>');
    o.push('<path d="M0 215 Q320 190 640 212 T1280 210 T1920 205 V1080 H0 Z" fill="' + s.land2 + '"/>');
    if (!eventOn) {
      o.push(scatterSvg(s.kinds, seasonId));
      o.push('<g transform="translate(904 40)">' + DECO[s.deco] + '</g>');
    }
    var at = s.animal === 'whale' ? 'translate(760 96)' : 'translate(780 52)';
    o.push('<g transform="' + at + '">' + ANIMAL[s.animal]);
    if ((weather === 'rain' || weather === 'snow') && s.animal !== 'whale') {
      o.push('<path d="M118 -4 V74 Q118 84 108 84" fill="none" stroke="#3A2A18" stroke-width="5" stroke-linecap="round"/><path d="M52 2 Q118 -50 184 2 Q172 -6 162 2 Q151 -6 140 2 Q129 -6 118 2 Q107 -6 96 2 Q85 -6 74 2 Q63 -6 52 2 Z" fill="' + s.umb + '" stroke="#3A2A18" stroke-width="3" stroke-linejoin="round"/><circle cx="118" cy="-8" r="4" fill="#3A2A18"/><ellipse cx="110" cy="60" rx="11" ry="9" fill="' + (HAND[s.animal] || '#FFFFFF') + '" stroke="' + (s.animal === 'penguin' ? '#2B3A55' : '#3A2A18') + '" stroke-width="2"/>');
    }
    o.push('</g>');
    if (weather === 'rain') {
      o.push('<rect x="0" y="0" width="1920" height="1080" fill="#1E2A38" opacity="0.12"/><g stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.55">');
      for (var i = 0; i < 150; i++) { var x = (i * 137) % 1920, y = (i * 271) % 1080; o.push('<line x1="' + x + '" y1="' + y + '" x2="' + (x - 10) + '" y2="' + (y + 34) + '"/>'); }
      o.push('</g>');
    }
    if (weather === 'snow') {
      o.push('<g fill="#FFFFFF" opacity="0.9">');
      for (var k = 0; k < 110; k++) o.push('<circle cx="' + ((k * 137) % 1920) + '" cy="' + ((k * 271) % 1080) + '" r="' + (4 + (k % 4)) + '"/>');
      o.push('</g>');
    }
    return o.join('');
  }

  /* ---------- 行事のかざり ---------- */
  var EVENT_DECO = {
    christmas: '<path d="M50 8 L90 62 H72 L100 104 H0 L28 62 H10 Z" fill="#2E8B3E"/><rect x="42" y="104" width="16" height="20" rx="3" fill="#8B5A2B"/><path d="M50 -6 L55 6 L68 6 L58 13 L62 26 L50 18 L38 26 L42 13 L32 6 L45 6 Z" fill="#FFC21A"/><circle cx="38" cy="56" r="6" fill="#E8443A"/><circle cx="62" cy="76" r="6" fill="#2F8BE0"/><circle cx="34" cy="90" r="6" fill="#FFC21A"/><circle cx="70" cy="96" r="6" fill="#E8443A"/><rect x="74" y="104" width="34" height="26" rx="3" fill="#E8443A"/><rect x="88" y="104" width="6" height="26" fill="#FFC21A"/>',
    newyear: '<g fill="#4FA83D" stroke="#2E7D2A" stroke-width="3"><path d="M20 128 V50 L36 34 V128 Z"/><path d="M42 128 V30 L58 14 V128 Z"/><path d="M64 128 V44 L80 28 V128 Z"/></g><circle cx="16" cy="96" r="12" fill="#2E7D4F"/><circle cx="86" cy="96" r="12" fill="#2E7D4F"/><rect x="8" y="100" width="88" height="30" rx="6" fill="#E9C77A" stroke="#B9862C" stroke-width="3"/><path d="M8 110 H96 M8 120 H96" stroke="#B9862C" stroke-width="2"/>',
    setsubun: '<path d="M26 30 L20 4 L40 22 Z M74 30 L80 4 L60 22 Z" fill="#FFC21A" stroke="#C98A00" stroke-width="3"/><circle cx="50" cy="58" r="38" fill="#E8443A"/><path d="M18 40 Q30 18 50 22 Q70 18 82 40 Q70 30 50 32 Q30 30 18 40 Z" fill="#3A2A18"/><circle cx="38" cy="54" r="5" fill="#3A2A18"/><circle cx="62" cy="54" r="5" fill="#3A2A18"/><path d="M36 74 Q50 84 64 74" fill="none" stroke="#3A2A18" stroke-width="4" stroke-linecap="round"/><path d="M14 104 H86 L80 130 H20 Z" fill="#C98A4A" stroke="#8B5A2B" stroke-width="3"/><circle cx="34" cy="104" r="6" fill="#F3DFA2"/><circle cx="50" cy="100" r="6" fill="#F3DFA2"/><circle cx="66" cy="104" r="6" fill="#F3DFA2"/>',
    hinamatsuri: '<rect x="0" y="112" width="110" height="18" rx="3" fill="#E8443A"/><path d="M8 112 L20 60 H44 L56 112 Z" fill="#2B3A55"/><circle cx="32" cy="48" r="16" fill="#FFF1DA"/><path d="M18 40 Q32 26 46 40 Z" fill="#1A1A1A"/><rect x="29" y="22" width="6" height="12" fill="#1A1A1A"/><path d="M54 112 L66 60 H90 L102 112 Z" fill="#E85D8A"/><circle cx="78" cy="48" r="16" fill="#FFF1DA"/><path d="M62 46 Q62 28 78 28 Q94 28 94 46 Q90 36 78 36 Q66 36 62 46 Z" fill="#1A1A1A"/><path d="M70 26 L78 18 L86 26" fill="none" stroke="#FFC21A" stroke-width="3"/><circle cx="27" cy="50" r="2" fill="#3A2A18"/><circle cx="37" cy="50" r="2" fill="#3A2A18"/><circle cx="73" cy="50" r="2" fill="#3A2A18"/><circle cx="83" cy="50" r="2" fill="#3A2A18"/>',
    kodomo: '<path d="M14 130 V-10" stroke="#8B5A2B" stroke-width="6" stroke-linecap="round"/><circle cx="14" cy="-12" r="7" fill="#FFC21A"/><path d="M17 6 H96 L84 20 L96 34 H17 Z" fill="#2F6FD6"/><circle cx="30" cy="20" r="6" fill="#FFFFFF"/><circle cx="30" cy="20" r="3" fill="#1A1A1A"/><path d="M17 46 H90 L78 60 L90 74 H17 Z" fill="#E8443A"/><circle cx="30" cy="60" r="6" fill="#FFFFFF"/><circle cx="30" cy="60" r="3" fill="#1A1A1A"/>',
    tanabata: '<path d="M30 130 Q36 60 70 0" fill="none" stroke="#3E9A3A" stroke-width="7" stroke-linecap="round"/><path d="M40 70 Q70 60 96 72 M50 40 Q76 30 100 40 M36 98 Q60 92 84 104" fill="none" stroke="#4FA83D" stroke-width="5" stroke-linecap="round"/><rect x="60" y="44" width="10" height="26" rx="2" fill="#E8443A"/><rect x="84" y="44" width="10" height="26" rx="2" fill="#FFC21A"/><rect x="72" y="76" width="10" height="26" rx="2" fill="#2F8BE0"/><rect x="50" y="102" width="10" height="26" rx="2" fill="#A97FEB"/><path d="M80 10 L83 18 L92 18 L85 23 L88 31 L80 26 L72 31 L75 23 L68 18 L77 18 Z" fill="#FFC21A"/>',
    halloween: '<path d="M50 46 Q52 30 62 26" fill="none" stroke="#3E8A2E" stroke-width="6" stroke-linecap="round"/><ellipse cx="30" cy="88" rx="28" ry="38" fill="#F57F1A"/><ellipse cx="70" cy="88" rx="28" ry="38" fill="#F57F1A"/><ellipse cx="50" cy="88" rx="24" ry="40" fill="#FF9A2E"/><path d="M30 74 L40 64 L48 76 Z M70 74 L60 64 L52 76 Z" fill="#3A2A18"/><path d="M28 98 Q50 120 72 98 L64 104 L58 98 L50 106 L42 98 L36 104 Z" fill="#3A2A18"/>',
    birthday: '<path d="M84 60 Q86 80 80 96" fill="none" stroke="#6B5A45" stroke-width="2"/><ellipse cx="84" cy="40" rx="16" ry="20" fill="#E8443A"/><path d="M100 56 Q98 80 92 96" fill="none" stroke="#6B5A45" stroke-width="2"/><ellipse cx="104" cy="30" rx="14" ry="18" fill="#2F8BE0"/><rect x="6" y="80" width="74" height="48" rx="8" fill="#FFF1DA" stroke="#E8A0B8" stroke-width="4"/><path d="M6 96 Q16 106 26 96 T46 96 T66 96 T80 96" fill="none" stroke="#FF8FB1" stroke-width="6"/><rect x="24" y="58" width="6" height="22" rx="2" fill="#7FA8F0"/><rect x="40" y="58" width="6" height="22" rx="2" fill="#FFC21A"/><rect x="56" y="58" width="6" height="22" rx="2" fill="#FF8FB1"/><path d="M27 50 q-4 5 0 8 q4 -3 0 -8z M43 50 q-4 5 0 8 q4 -3 0 -8z M59 50 q-4 5 0 8 q4 -3 0 -8z" fill="#F59A1B"/>'
  };
  var EVENT_KINDS = { christmas: ['present', 'xtree'], newyear: ['mochi', 'koma'], setsubun: ['beans', 'oni', 'beans'], hinamatsuri: ['peach', 'hishi'], kodomo: ['koi', 'kabuto'], tanabata: ['star', 'tanzaku'], halloween: ['pumpkin', 'candy'], birthday: ['balloon', 'present'] };
  var HATS = {
    christmas: '<path d="M-26 0 Q-10 -46 22 -38 L14 -2 Z" fill="#E8443A"/><rect x="-30" y="-6" width="50" height="12" rx="6" fill="#FFFFFF"/><circle cx="24" cy="-38" r="8" fill="#FFFFFF"/>',
    setsubun: '<path d="M-22 0 L-16 -26 L-6 -2 Z M22 0 L16 -26 L6 -2 Z" fill="#FFC21A" stroke="#C98A00" stroke-width="3" stroke-linejoin="round"/>',
    kodomo: '<path d="M-30 2 L0 -32 L30 2 Z M-30 2 L-36 -14 L-18 -12 Z M30 2 L36 -14 L18 -12 Z" fill="#F4F0E6" stroke="#9C9282" stroke-width="3" stroke-linejoin="round"/>',
    halloween: '<ellipse cx="0" cy="0" rx="36" ry="7" fill="#5B3A8C"/><path d="M-18 -2 L6 -50 L18 -2 Z" fill="#5B3A8C"/><rect x="-17" y="-10" width="34" height="7" fill="#F59A1B"/>',
    birthday: '<path d="M-18 0 L0 -44 L18 0 Z" fill="#FFC21A"/><path d="M-12 -14 L12 -14 M-6 -28 L6 -28" stroke="#E8443A" stroke-width="5"/><circle cx="0" cy="-46" r="6" fill="#FF8FB1"/>'
  };
  var HEADS = { penguin: [840, 72], chick: [840, 86], frog: [840, 88], whale: [820, 134], squirrel: [832, 80] };

  function eventLayer(ev, seasonId) {
    if (!ev || ev === 'none' || !EVENT_DECO[ev]) return '';
    var s = SEASONS[seasonId] || SEASONS.winter;
    var o = [scatterSvg(EVENT_KINDS[ev], 'ev-' + ev, ev === 'tanabata' ? ['#FFC21A', '#FFFFFF', '#FF9EBB'] : null)];
    o.push('<g transform="translate(904 40)">' + EVENT_DECO[ev] + '</g>');
    if (HATS[ev]) { var hd = HEADS[s.animal]; o.push('<g transform="translate(' + hd[0] + ' ' + hd[1] + ')">' + HATS[ev] + '</g>'); }
    return o.join('');
  }

  /* ---------- 服装アイコン ---------- */
  function clothesIcon(level) {
    // 0:はんそで 1:ながそで 2:うすいうわぎ 3:セーター 4:コート 5:コート＋てぶくろ
    var shirt = '<path d="M10 10 L20 4 H30 Q34 10 38 4 H48 L58 10 L52 22 H46 V42 H12 V22 H6 Z" fill="FILL"/>';
    var longs = '<path d="M14 6 L22 2 H30 Q34 8 38 2 H46 L54 6 L62 40 H54 L48 20 V42 H20 V20 L14 40 H6 Z" fill="FILL"/>';
    var coat = '<path d="M10 10 L18 4 H30 L34 10 L38 4 H50 L58 10 L54 22 H50 V42 H18 V22 H14 Z" fill="#C2401E"/><path d="M34 10 V42" stroke="#FFFFFF" stroke-width="2"/>';
    var mitten = '<path d="M66 14 Q66 6 72 6 Q78 6 78 14 V18 Q82 16 84 20 L78 30 V40 H66 Z" fill="#2F8BE0"/>';
    var body = [shirt.replace('FILL', '#F5C21A'), longs.replace('FILL', '#6FA9CC'), longs.replace('FILL', '#4FA83D'), longs.replace('FILL', '#A97FEB'), coat, coat + mitten][level];
    return '<svg aria-hidden="true" width="88" height="44" viewBox="0 0 88 44">' + body + '</svg>';
  }

  function eventIcon(ev, size) {
    if (!EVENT_DECO[ev]) return '';
    return '<svg aria-hidden="true" width="' + size + '" height="' + Math.round(size * 1.2) + '" viewBox="-10 -14 130 156">' + EVENT_DECO[ev] + '</svg>';
  }

  window.Art = { eventIcon: eventIcon, weatherIcon: weatherIcon, backdrop: backdrop, eventLayer: eventLayer, clothesIcon: clothesIcon, SEASONS: SEASONS };
})();
