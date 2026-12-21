/**
 * あさのダッシュボード用 中つぎ（Google Apps Script）
 * 電車の運行情報・ニュース見出し・気象庁の予報と注意報・雨雲（ナウキャスト）をまとめて JSON で返します。
 * デプロイ：「ウェブアプリ」／実行ユーザー「自分」／アクセス「全員」
 *
 * 天気をみる場所は、このファイルには書かずに「スクリプト プロパティ」に入れます。
 *   ⚙ プロジェクトの設定 → スクリプト プロパティ → 追加
 *     LAT（緯度） / LON（経度） / PLACE_NAME（なまえ。なくてもよい）
 *   入れていないときは 京都市役所 のあたりになります。
 */

// 電車（Yahoo!路線情報のページ）
var LINES = [
  { name: '阪急京都線', url: 'https://transit.yahoo.co.jp/diainfo/306/0' },
  { name: 'JR京都線', url: 'https://transit.yahoo.co.jp/diainfo/267/0' },
  { name: '東海道新幹線', url: 'https://transit.yahoo.co.jp/diainfo/7/0' }
];

// ニュース（Yahoo!ニュース トピックスのRSS）
var FEEDS = [
  { tag: 'くらし', url: 'https://news.yahoo.co.jp/rss/topics/domestic.xml' },
  { tag: 'けいざい', url: 'https://news.yahoo.co.jp/rss/topics/business.xml' },
  { tag: 'スポーツ', url: 'https://news.yahoo.co.jp/rss/topics/sports.xml' },
  { tag: 'エンタメ', url: 'https://news.yahoo.co.jp/rss/topics/entertainment.xml' }
];

// 関西ローカル（Yahoo!ニュースの各社RSS）。京都新聞から1本＋関西のテレビ局から新しい順に2本
var KANSAI_KYOTO = { tag: 'きょうと', url: 'https://news.yahoo.co.jp/rss/media/kyt/all.xml' };
var KANSAI_TV = [
  'https://news.yahoo.co.jp/rss/media/kantelev/all.xml', // 関西テレビ
  'https://news.yahoo.co.jp/rss/media/ytv/all.xml',      // 読売テレビ
  'https://news.yahoo.co.jp/rss/media/mbsnews/all.xml'   // MBS
];

// 気象庁 警報・注意報（京都府 / 京都市）
var JMA_URL = 'https://www.jma.go.jp/bosai/warning/data/warning/260000.json';
var JMA_AREA = '2610000'; // 京都市

// 気象庁 天気予報（京都府 南部 ／ 気温は 京都）
var JMA_FC_URL = 'https://www.jma.go.jp/bosai/forecast/data/forecast/260000.json';
var JMA_FC_AREA = '260010';   // 京都府 南部
var JMA_FC_TEMP = '61286';    // 京都

// 天気をみる場所（スクリプト プロパティから）
function place() {
  var p = PropertiesService.getScriptProperties();
  var lat = parseFloat(p.getProperty('LAT')), lon = parseFloat(p.getProperty('LON'));
  if (isNaN(lat) || isNaN(lon)) return { name: '京都市', lat: 35.0116, lon: 135.7681 };
  return { name: p.getProperty('PLACE_NAME') || '', lat: lat, lon: lon };
}

function doGet(e) {
  var cache = CacheService.getScriptCache();
  if (e && e.parameter && e.parameter.nowcast) {   // あめ もうすぐ（ウィジェット用）
    var nc = cache.get('nowcast');
    if (!nc) { nc = JSON.stringify(safe(getNowcast, { steps: [] })); cache.put('nowcast', nc, 180); }
    return ContentService.createTextOutput(nc).setMimeType(ContentService.MimeType.JSON);
  }
  var hit = cache.get('all');
  var body = hit || JSON.stringify({
    trains: safe(getTrains, []),
    news: safe(getNews, []),
    kansai: safe(getKansai, []),
    warnings: safe(getWarnings, []),
    jma: safe(getJmaForecast, null),
    loc: place(),
    at: new Date().toISOString()
  });
  if (!hit) cache.put('all', body, 240); // 4分
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function safe(fn, fallback) {
  try { return fn(); } catch (e) { console.error(e); return fallback; }
}

function fetchText(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (r.getResponseCode() !== 200) throw new Error(url + ' -> ' + r.getResponseCode());
  return r.getContentText('UTF-8');
}

function stripTags(s) {
  return s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

/* ---------- 電車 ---------- */
function getTrains() {
  return LINES.map(function (l) {
    try {
      var html = fetchText(l.url);
      var m = html.match(/<div id="mdServiceStatus">([\s\S]*?)<\/div>/);
      if (!m) return { name: l.name, status: 'unknown', text: '' };
      var block = m[1];
      var dt = (block.match(/<dt>([\s\S]*?)<\/dt>/) || [])[1] || '';
      var dd = (block.match(/<dd[^>]*>([\s\S]*?)<\/dd>/) || [])[1] || '';
      var title = stripTags(dt);   // 例: 平常運転 / 列車遅延 / 運転見合わせ
      var detail = stripTags(dd);
      var ok = /平常運転/.test(title);
      var kid = { '列車遅延': 'ちえん（おくれ）', '運転見合わせ': 'とまっている！', '運転状況': 'みだれ あり', '運転計画': 'うんてん けいかく あり' };
      return { name: l.name, status: ok ? 'ok' : 'late', text: ok ? '' : (kid[title] || title), detail: detail };
    } catch (e) {
      return { name: l.name, status: 'unknown', text: '' };
    }
  });
}

/* ---------- ニュース ---------- */
function getNews() {
  var out = [];
  FEEDS.forEach(function (f) {
    try {
      var doc = XmlService.parse(fetchText(f.url));
      var items = doc.getRootElement().getChild('channel').getChildren('item');
      if (items.length) out.push({ tag: f.tag, title: items[0].getChildText('title') });
    } catch (e) { /* その分野はとばす */ }
  });
  return out;
}

/* ---------- 関西ローカル ---------- */
function feedItems(url) {
  var doc = XmlService.parse(fetchText(url));
  return doc.getRootElement().getChild('channel').getChildren('item').map(function (it) {
    return {
      title: it.getChildText('title').replace(/\s*[（(][^（()）]*[)）]\s*$/, ''), // 末尾の（媒体名）をとる
      time: new Date(it.getChildText('pubDate')).getTime() || 0
    };
  });
}
function getKansai() {
  var out = [];
  try {
    var k = feedItems(KANSAI_KYOTO.url)[0];
    if (k) out.push({ tag: 'きょうと', title: k.title });
  } catch (e) { /* とばす */ }
  var tv = [];
  KANSAI_TV.forEach(function (u) { try { tv = tv.concat(feedItems(u).slice(0, 5)); } catch (e) { /* とばす */ } });
  tv.sort(function (a, b) { return b.time - a.time; });
  for (var i = 0; i < tv.length && out.length < 3; i++) {
    var dup = out.some(function (o) { return o.title === tv[i].title; });
    if (!dup) out.push({ tag: 'かんさい', title: tv[i].title });
  }
  return out;
}

/* ---------- 注意報・警報（発表中のコード一覧） ---------- */
function getWarnings() {
  var j = JSON.parse(fetchText(JMA_URL));
  var codes = [];
  (j.areaTypes || []).forEach(function (t) {
    (t.areas || []).forEach(function (a) {
      if (a.code !== JMA_AREA) return;
      (a.warnings || []).forEach(function (w) {
        if (w.code && w.status !== '解除' && w.status !== '発表警報・注意報はなし' && codes.indexOf(w.code) < 0) codes.push(w.code);
      });
    });
  });
  return codes;
}

/* ---------- 気象庁の 天気予報（きょう・あした） ---------- */
function getJmaForecast() {
  var j = JSON.parse(fetchText(JMA_FC_URL))[0];
  var ts = j.timeSeries;
  var area = function (t, code) { return t.areas.filter(function (a) { return a.area.code === code; })[0]; };
  var dkey = function (iso) { return iso.slice(0, 10); };
  var wx = area(ts[0], JMA_FC_AREA), pp = area(ts[1], JMA_FC_AREA), tp = area(ts[2], JMA_FC_TEMP);
  var days = [];
  ts[0].timeDefines.forEach(function (t, i) {
    if (i > 1) return;
    var key = dkey(t);
    var pops = [];
    ts[1].timeDefines.forEach(function (u, k) {
      if (dkey(u) === key && pp.pops[k] !== '') pops.push({ h: +u.slice(11, 13), pop: +pp.pops[k] });
    });
    var hi = null, lo = null;
    ts[2].timeDefines.forEach(function (u, k) {
      if (dkey(u) !== key) return;
      if (u.slice(11, 13) === '09') hi = +tp.temps[k]; else lo = +tp.temps[k];
    });
    if (lo !== null && hi !== null && lo === hi) lo = null;   // 朝の さいていが もう すぎた ときは 同じ数字が はいっている
    var text = String(wx.weathers[i] || '');
    var maxPop = pops.length ? Math.max.apply(null, pops.map(function (x) { return x.pop; })) : null;
    var dayPops = pops.filter(function (x) { return x.h >= 6 && x.h < 18; });   // アイコンは ひるまの 雨で きめる
    var dayPop = dayPops.length ? Math.max.apply(null, dayPops.map(function (x) { return x.pop; })) : maxPop;
    days.push({
      date: key, code: wx.weatherCodes[i], text: text.replace(/\u3000/g, ' '),
      label: kidWeather(text), kind: jmaKind(+wx.weatherCodes[i], text, dayPop),
      hi: hi, lo: lo, pop: maxPop, pops: pops
    });
  });
  return { at: j.reportDatetime, office: j.publishingOffice, days: days };
}

function jmaKind(c, text, maxPop) {
  if (text.indexOf('雷') >= 0) return 'thunder';
  var g = Math.floor(c / 100);
  if (g === 4) return [405, 406, 407, 425].indexOf(c) >= 0 ? 'heavysnow' : 'snow';
  if (g === 3) return [306, 308, 328].indexOf(c) >= 0 ? 'heavyrain' : 'rain';
  // はれ・くもり でも ひるまに 雨（雪）が ふりそうなら 傘の アイコン
  if (maxPop !== null && maxPop >= 50) {
    if (text.indexOf('雪') >= 0 && text.indexOf('雨') < 0) return 'snow';
    if (text.indexOf('雨') >= 0) return 'rain';
  }
  if ([101, 110, 111, 132, 201, 210, 211, 223].indexOf(c) >= 0) return 'suncloud';
  return g === 1 ? 'sun' : 'cloud';
}

// 「晴れ　後　くもり　夜遅く　雨」→「はれ のち くもり よるおそく あめ」
function kidWeather(text) {
  var tk = String(text).split(/[\u3000 ]+/).filter(function (x) { return x; });
  // 「所により …」は 雨・雪・雷 が ないなら はぶく（つぎの「後」「時々」まで）
  var out = [], i = 0;
  while (i < tk.length) {
    if (tk[i] === '所により') {
      var j = i + 1; while (j < tk.length && tk[j] !== '後' && tk[j] !== '時々') j++;
      var part = tk.slice(i, j).join('');
      if (/雨|雪|雷/.test(part)) out = out.concat(tk.slice(i, j));
      i = j; continue;
    }
    out.push(tk[i]); i++;
  }
  var R = [['晴れ', 'はれ'], ['晴', 'はれ'], ['曇り', 'くもり'], ['大雨', 'おおあめ'], ['大雪', 'おおゆき'], ['雷', 'かみなり'],
    ['雨', 'あめ'], ['雪', 'ゆき'], ['霧', 'きり'], ['後', 'のち'], ['時々', 'ときどき'], ['一時', 'いちじ'], ['所により', 'ところにより'],
    ['夜遅く', 'よるおそく'], ['夜のはじめ頃', 'よるのはじめ'], ['昼前', 'ひるまえ'], ['昼過ぎ', 'ひるすぎ'], ['昼頃', 'おひるごろ'],
    ['夕方', 'ゆうがた'], ['明け方', 'あけがた'], ['朝晩', 'あさばん'], ['朝', 'あさ'], ['夜', 'よる'], ['日中', 'にっちゅう'],
    ['山沿い', 'やまぞい'], ['暴風', 'ぼうふう'], ['激しく', 'はげしく'], ['強く', 'つよく'], ['降る', 'ふる'], ['伴う', 'ともなう'], ['止む', 'やむ']];
  return out.map(function (w) { R.forEach(function (r) { w = w.split(r[0]).join(r[1]); }); return w; }).join(' ');
}

/* エディタで「実行」してログを見る用 */
function test() {
  console.log(JSON.stringify({ trains: getTrains(), news: getNews(), kansai: getKansai(), warnings: getWarnings(), jma: getJmaForecast(), loc: place(), nowcast: getNowcast() }, null, 2));
}

/* ===== あめ ナウキャスト（気象庁の 高解像度降水ナウキャスト を 1点だけ よむ） ===== */
var NOW_Z = 10;
var JMA_NOWC = 'https://www.jma.go.jp/bosai/jmatile/data/nowc/';

// mm/h のめやす（気象庁の色）
var NOW_COLORS = [
  [242, 242, 255, 0.5], [160, 210, 255, 3], [33, 140, 255, 7], [0, 65, 255, 15],
  [250, 245, 0, 25], [255, 153, 0, 40], [255, 40, 0, 65], [180, 0, 104, 90]
];

function getNowcast() {
  var pl = place();
  var n = Math.pow(2, NOW_Z), rad = pl.lat * Math.PI / 180;
  var fx = (pl.lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n;
  var tx = Math.floor(fx), ty = Math.floor(fy), px = Math.floor((fx - tx) * 256), py = Math.floor((fy - ty) * 256);

  var obs = JSON.parse(fetchText(JMA_NOWC + 'targetTimes_N1.json'))[0];
  var fc = JSON.parse(fetchText(JMA_NOWC + 'targetTimes_N2.json'));
  var list = [{ base: obs.basetime, valid: obs.validtime }];
  fc.filter(function (t) { return t.basetime === obs.basetime; })
    .forEach(function (t) { list.push({ base: t.basetime, valid: t.validtime }); });
  list.sort(function (a, b) { return a.valid < b.valid ? -1 : 1; });

  var reqs = list.map(function (t) {
    return { url: JMA_NOWC + t.base + '/none/' + t.valid + '/surf/hrpns/' + NOW_Z + '/' + tx + '/' + ty + '.png', muteHttpExceptions: true };
  });
  var res = UrlFetchApp.fetchAll(reqs);
  var base = jmaTime(obs.validtime);
  var steps = list.map(function (t, i) {
    var mm = 0;
    if (res[i].getResponseCode() === 200) mm = rainAt(res[i].getContent(), px, py);
    return { min: Math.round((jmaTime(t.valid) - base) / 60000), mm: mm };
  });
  return { at: new Date(base).toISOString(), steps: steps };
}

function jmaTime(s) { // "20261221231000"（UTC）
  return Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12));
}

// 3x3 の なかで いちばん つよい あめ
function rainAt(bytes, px, py) {
  var img = decodePng(bytes), best = 0;
  for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
    var x = Math.min(img.w - 1, Math.max(0, px + dx)), y = Math.min(img.h - 1, Math.max(0, py + dy));
    var c = img.pixel(x, y);
    if (c[3] < 128) continue;
    var bi = 0, bd = Infinity;
    NOW_COLORS.forEach(function (k, i) {
      var d = (k[0] - c[0]) * (k[0] - c[0]) + (k[1] - c[1]) * (k[1] - c[1]) + (k[2] - c[2]) * (k[2] - c[2]);
      if (d < bd) { bd = d; bi = i; }
    });
    if (NOW_COLORS[bi][3] > best) best = NOW_COLORS[bi][3];
  }
  return best;
}

/* ---- PNG（RGBA / RGB / パレット 1〜8bit） ---- */
function decodePng(raw) {
  var b = []; for (var i = 0; i < raw.length; i++) b.push(raw[i] & 255);
  var u32 = function (p) { return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; };
  var p = 8, w = 0, h = 0, ct = 0, bd = 8, idat = [], pal = null, trns = null;
  while (p < b.length) {
    var len = u32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]), d = p + 8;
    if (type === 'IHDR') { w = u32(d); h = u32(d + 4); bd = b[d + 8]; ct = b[d + 9]; }
    else if (type === 'PLTE') pal = b.slice(d, d + len);
    else if (type === 'tRNS') trns = b.slice(d, d + len);
    else if (type === 'IDAT') for (var j = 0; j < len; j++) idat.push(b[d + j]);
    else if (type === 'IEND') break;
    p = d + len + 4;
  }
  if (bd === 16) throw new Error('16bit');
  var ch = ct === 6 ? 4 : (ct === 2 ? 3 : (ct === 4 ? 2 : 1));
  var bpp = Math.max(1, ch * bd / 8), stride = Math.ceil(w * ch * bd / 8);
  var data = inflate(idat.slice(2)), out = new Array(h * stride), q = 0;
  for (var y = 0; y < h; y++) {
    var f = data[q++], row = y * stride, prev = row - stride;
    for (var x = 0; x < stride; x++) {
      var v = data[q++], a = x >= bpp ? out[row + x - bpp] : 0, up = y ? out[prev + x] : 0, ul = (y && x >= bpp) ? out[prev + x - bpp] : 0;
      if (f === 1) v += a;
      else if (f === 2) v += up;
      else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { var pp = a + up - ul, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - ul); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? up : ul); }
      out[row + x] = v & 255;
    }
  }
  function sample(x, y, k) { // k ばんめの チャンネル
    if (bd === 8) return out[y * stride + x * ch + k];
    var bitPos = (x * ch + k) * bd, byte = out[y * stride + (bitPos >> 3)];
    return (byte >> (8 - bd - (bitPos & 7))) & ((1 << bd) - 1);
  }
  return {
    w: w, h: h,
    pixel: function (x, y) {
      if (ct === 3) { var k = sample(x, y, 0); return [pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2], trns && k < trns.length ? trns[k] : 255]; }
      var sc = bd === 8 ? 1 : 255 / ((1 << bd) - 1);
      if (ct === 6) return [sample(x, y, 0), sample(x, y, 1), sample(x, y, 2), sample(x, y, 3)];
      if (ct === 2) return [sample(x, y, 0), sample(x, y, 1), sample(x, y, 2), 255];
      if (ct === 4) return [sample(x, y, 0), sample(x, y, 0), sample(x, y, 0), sample(x, y, 1)];
      var g = Math.round(sample(x, y, 0) * sc); return [g, g, g, 255];
    }
  };
}

/* ---- inflate（RFC1951） ---- */
function inflate(src) {
  var pos = 0, bit = 0, out = [];
  function bits(n) { var v = 0; for (var i = 0; i < n; i++) { v |= ((src[pos] >> bit) & 1) << i; if (++bit === 8) { bit = 0; pos++; } } return v; }
  function table(lens) {
    var max = 0, i; for (i = 0; i < lens.length; i++) if (lens[i] > max) max = lens[i];
    var count = [], next = [], codes = {}; for (i = 0; i <= max; i++) count[i] = 0;
    for (i = 0; i < lens.length; i++) if (lens[i]) count[lens[i]]++;
    var code = 0; for (i = 1; i <= max; i++) { code = (code + (count[i - 1] || 0)) << 1; next[i] = code; }
    for (i = 0; i < lens.length; i++) if (lens[i]) codes[lens[i] + ':' + (next[lens[i]]++)] = i;
    return { codes: codes, max: max };
  }
  function sym(t) { var code = 0; for (var l = 1; l <= t.max; l++) { code = (code << 1) | bits(1); var s = t.codes[l + ':' + code]; if (s !== undefined) return s; } throw new Error('bad code'); }
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var fixedL = null, fixedD = null, last = 0;
  while (!last) {
    last = bits(1);
    var type = bits(2), lt, dt, i;
    if (type === 0) {
      if (bit) { bit = 0; pos++; }
      var n = src[pos] | (src[pos + 1] << 8); pos += 4;
      for (i = 0; i < n; i++) out.push(src[pos++]);
      continue;
    }
    if (type === 1) {
      if (!fixedL) {
        var l = []; for (i = 0; i < 288; i++) l.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
        var d = []; for (i = 0; i < 30; i++) d.push(5);
        fixedL = table(l); fixedD = table(d);
      }
      lt = fixedL; dt = fixedD;
    } else if (type === 2) {
      var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4;
      var ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], cl = [];
      for (i = 0; i < 19; i++) cl[i] = 0;
      for (i = 0; i < hc; i++) cl[ORD[i]] = bits(3);
      var ct2 = table(cl), lens = [];
      while (lens.length < hl + hd) {
        var s = sym(ct2);
        if (s < 16) lens.push(s);
        else if (s === 16) { var r = 3 + bits(2), pv = lens[lens.length - 1]; while (r--) lens.push(pv); }
        else if (s === 17) { var r2 = 3 + bits(3); while (r2--) lens.push(0); }
        else { var r3 = 11 + bits(7); while (r3--) lens.push(0); }
      }
      lt = table(lens.slice(0, hl)); dt = table(lens.slice(hl));
    } else throw new Error('bad block');
    for (;;) {
      var c = sym(lt);
      if (c < 256) out.push(c);
      else if (c === 256) break;
      else {
        c -= 257;
        var len = LB[c] + bits(LE[c]), dc = sym(dt), dist = DB[dc] + bits(DE[dc]), st = out.length - dist;
        for (i = 0; i < len; i++) out.push(out[st + i]);
      }
    }
  }
  return out;
}
