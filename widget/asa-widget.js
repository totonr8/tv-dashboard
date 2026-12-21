// あさの ダッシュボード ウィジェット（iPhone「Scriptable」アプリ用）
// 使い方は README の「iPhone ウィジェット」を見てください。
// 小・中・大のウィジェットに対応。19時をすぎると「あした」の予報になります。

// 天気をみる場所は なかつぎ（GAS）から もらう。とれないときだけ 京都市役所のあたり
const FALLBACK_LOC = { lat: 35.0116, lon: 135.7681 };
const GAS = 'https://script.google.com/macros/s/AKfycbyH3unGuG35ldc7bVOK1W_pOC8Lrjcp5B_TJgVpwiRIwvi0HIEr8ZOBdn3BW-M/exec';
const PAGE = 'https://totonr8.github.io/tv-dashboard/';
const BIKE_HOURS = [8, 17];
const WET_MM = 0.3, WET_POP = 60;
const TEMP_GAP = 3;   // きょうより 3°以上 たかい→あか / ひくい→あお

const C = {
  bg: new Color('#FFF6DC'), text: new Color('#3A2A18'), sub: new Color('#7A6A55'),
  hi: new Color('#C2401E'), lo: new Color('#1F5FA8'), ok: new Color('#2E7D2A'), ng: new Color('#C8561A'),
  okBg: new Color('#CDEFC0'), ngBg: new Color('#FFC27F'),
  warmBg: new Color('#FFB8A3'), coldBg: new Color('#A9CCF5')
};

/* ---------- データ ---------- */
async function getJSON(url, sec) {
  const r = new Request(url);
  r.timeoutInterval = sec;
  return await r.loadJSON();
}
// ウィジェットは 動ける時間が みじかいので、前回の データを とっておいて つかう
const FM = FileManager.local();
function cachePath(name) { return FM.joinPath(FM.cacheDirectory(), 'asa-' + name + '.json'); }
function readCache(name) {
  try { const p = cachePath(name); if (!FM.fileExists(p)) return null; return JSON.parse(FM.readString(p)); } catch (e) { return null; }
}
function writeCache(name, data) { try { FM.writeString(cachePath(name), JSON.stringify({ at: Date.now(), data: data })); } catch (e) {} }
async function getCached(name, url, sec, maxAgeMin, ok) {
  const c = readCache(name);
  if (c && Date.now() - c.at < maxAgeMin * 60000) return c.data;   // まだ あたらしい
  try {
    const d = await getJSON(url, sec);
    if (ok(d)) { writeCache(name, d); return d; }
  } catch (e) {}
  return c ? c.data : null;   // とれなかったら 前回の
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function cat(c) {
  if (c <= 1) return 'sun';
  if (c === 2) return 'suncloud';
  if (c === 3 || c === 45 || c === 48) return 'cloud';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'thunder';
  return 'cloud';
}
const SYMBOL = { heavysnow: 'snowflake', sun: 'sun.max.fill', suncloud: 'cloud.sun.fill', cloud: 'cloud.fill', rain: 'umbrella.fill', heavyrain: 'cloud.heavyrain.fill', snow: 'snowflake', thunder: 'cloud.bolt.rain.fill' };
const SYMBOL_COLOR = { heavysnow: '#2F64B8', sun: '#F59A1B', suncloud: '#F59A1B', cloud: '#8C9BAA', rain: '#4A90E2', heavyrain: '#2F64B8', snow: '#4AA3E0', thunder: '#C98A00' };
const WORD = { heavysnow: 'おおゆき', sun: 'はれ', suncloud: 'はれ時々くもり', cloud: 'くもり', rain: 'あめ', heavyrain: 'おおあめ', snow: 'ゆき', thunder: 'かみなり' };

function build(w, relay, now, nc) {
  const tomorrow = now.getHours() >= 19;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (tomorrow ? 1 : 0));
  const key = ymd(target);
  const H = w.hourly, D = w.daily;
  const hours = [];
  for (let i = 0; i < H.time.length; i++) {
    if (H.time[i].slice(0, 10) !== key) continue;
    hours.push({ h: +H.time[i].slice(11, 13), t: H.temperature_2m[i], pop: H.precipitation_probability[i] || 0, mm: H.precipitation[i] || 0, cat: cat(H.weather_code[i]) });
  }
  const di = Math.max(0, D.time.indexOf(key));
  const wet = (x) => x.cat === 'rain' || x.cat === 'snow' || x.cat === 'thunder' || x.mm >= WET_MM || x.pop >= WET_POP;
  const day = hours.filter((x) => x.h >= 6 && x.h <= 23);
  const wetHours = day.filter(wet);
  const n = {};
  day.forEach((x) => { n[x.cat] = (n[x.cat] || 0) + 1; });
  const maxMm = Math.max(0, ...day.map((x) => x.mm));
  let kind;
  if (n.thunder) kind = 'thunder';
  else if (wetHours.length) kind = (n.snow || 0) > (n.rain || 0) ? 'snow' : (maxMm >= 20 ? 'heavyrain' : 'rain');
  else kind = (n.sun || 0) >= (n.cloud || 0) ? ((n.suncloud || 0) > (n.sun || 0) ? 'suncloud' : 'sun') : 'cloud';

  // 気象庁の よほう（なかつぎ から）が あれば そちらを つかう
  const J = relay && relay.jma && relay.jma.days ? relay.jma.days.find((x) => x.date === key) : null;
  let word = WORD[kind];
  if (J) { if (J.kind && SYMBOL[J.kind]) kind = J.kind; if (J.label) word = J.label; }

  // かさ
  const sum = D.precipitation_sum[di] || 0;
  const pop = J && J.pop != null ? J.pop : (D.precipitation_probability_max[di] || 0);
  let umb;
  if (!wetHours.length && pop < 50) umb = 'かさ いらない';
  else if (!wetHours.length) umb = 'ねんのため おりたたみ';
  else if (wetHours.length >= 6 || sum >= 10) umb = 'おおきい傘';
  else {
    const f = wetHours[0].h, l = wetHours[wetHours.length - 1].h + 1;
    umb = 'おりたたみ（' + f + '〜' + l + 'じ）';
  }
  const bike = BIKE_HOURS.map((hr) => { const x = hours.find((y) => y.h === hr); return { h: hr, ok: x ? !wet(x) : true }; });

  // 電車
  const trains = (relay && relay.trains ? relay.trains : []).map((t) => {
    let since = '';
    const m = String(t.detail || '').match(/^\s*(\d{1,2}):(\d{2})頃/);
    if (m) since = (+m[1]) + ':' + m[2] + '〜';
    return { name: t.name.replace('東海道新幹線', '新幹線').replace('阪急京都線', '阪急'), status: t.status, text: t.text || '', since: since, detail: t.detail || '' };
  });

  // 週間（大サイズ用）
  const week = [];
  for (let i = di + 1; i < D.time.length && week.length < 6; i++) {
    const p = D.time[i].split('-');
    // その日の 8じ・17じ が 雨/雪 なら 自転車 ×
    const bikeOk = BIKE_HOURS.every((hr) => {
      const j = H.time.indexOf(D.time[i] + 'T' + pad(hr) + ':00');
      return j < 0 || !wet({ cat: cat(H.weather_code[j]), mm: H.precipitation[j] || 0, pop: H.precipitation_probability[j] || 0 });
    });
    week.push({ label: (+p[2]) + '(' + '日月火水木金土'[new Date(+p[0], +p[1] - 1, +p[2]).getDay()] + ')', kind: cat(D.weather_code[i]), hi: Math.round(D.temperature_2m_max[i]), lo: Math.round(D.temperature_2m_min[i]), bike: bikeOk });
  }

  // いまから あしたの夜まで（1時間ごと）
  const startKey = ymd(now) + 'T' + pad(now.getHours());
  const endKey = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)) + 'T23';
  const tl = [];
  for (let i = 0; i < H.time.length; i++) {
    const k = H.time[i].slice(0, 13);
    if (k < startKey || k > endKey) continue;
    const x = { h: +H.time[i].slice(11, 13), t: H.temperature_2m[i], pop: H.precipitation_probability[i] || 0, mm: H.precipitation[i] || 0, cat: cat(H.weather_code[i]) };
    const night = x.h >= 18 || x.h < 6;
    let e = { sun: '☀️', suncloud: '⛅️', cloud: '☁️', rain: '☂️', snow: '☃️', thunder: '⚡️' }[x.cat];
    if (x.cat !== 'snow' && x.cat !== 'thunder' && (x.cat === 'rain' || x.mm >= WET_MM)) e = '☂️';
    if (night && x.cat === 'sun') e = '🌙';
    if (night && x.cat === 'suncloud') e = '☁️';
    x.emoji = e;
    tl.push(x);
  }

  return {
    timeline: tl, nc: nowcastInfo(nc, now),
    label: tomorrow ? 'あした' : 'きょう', kind: kind, word: word,
    hi: J && J.hi != null ? J.hi : Math.round(D.temperature_2m_max[di]),
    lo: J && J.lo != null ? J.lo : Math.round(D.temperature_2m_min[di]), pop: pop,
    umb: umb, bike: bike, trains: trains, week: week,
    at: pad(now.getHours()) + ':' + pad(now.getMinutes())
  };
}

/* ---------- 描画 ---------- */
function T(stack, s, size, color, bold) {
  const t = stack.addText(String(s));
  t.font = bold === false ? Font.systemFont(size) : Font.boldRoundedSystemFont(size);
  t.textColor = color || C.text;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}
function icon(stack, kind, size) {
  const img = stack.addImage(SFSymbol.named(SYMBOL[kind]).image);
  img.imageSize = new Size(size, size);
  img.tintColor = new Color(SYMBOL_COLOR[kind]);
  return img;
}
function pill(stack, s, ok, size) {
  const p = stack.addStack();
  p.backgroundColor = ok ? C.okBg : C.ngBg;
  p.cornerRadius = 8;
  p.setPadding(2, 6, 2, 6);
  T(p, s, size, ok ? C.ok : C.ng);
  return p;
}

function timelineImage(tl, W, Hh) {
  const dc = new DrawContext();
  dc.size = new Size(W, Hh);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const n = tl.length, cw = W / n;
  const top = 52, bot = Hh - 30;
  let mn = Infinity, mx = -Infinity;
  tl.forEach((p) => { mn = Math.min(mn, p.t); mx = Math.max(mx, p.t); });
  if (mx - mn < 4) { mx += 2; mn -= 2; }
  const X = (i) => i * cw + cw / 2;
  const Y = (t) => bot - (t - mn) * (bot - top) / (mx - mn);
  // よる と 雨の確率
  tl.forEach((p, i) => {
    if (p.h >= 18 || p.h < 6) { dc.setFillColor(new Color('#2B3A55', 0.07)); dc.fillRect(new Rect(i * cw, 14, cw + 0.5, Hh - 14)); }
    if (p.pop >= 20) { const bh = (Hh - 16 - bot) * p.pop / 100 + 2; dc.setFillColor(new Color('#4A90E2', 0.55)); dc.fillRect(new Rect(i * cw + 1, Hh - 14 - bh, cw - 2, bh)); }
  });
  // 線
  const path = new Path();
  tl.forEach((p, i) => { const pt = new Point(X(i), Y(p.t)); if (i) path.addLine(pt); else path.move(pt); });
  dc.addPath(path); dc.setStrokeColor(new Color('#E0602A')); dc.setLineWidth(2.5); dc.strokePath();
  // ラベル
  dc.setTextAlignedCenter();
  tl.forEach((p, i) => {
    const showT = i % 3 === 0 || p.t === mx || p.t === mn;
    if (i % 3 === 0) {
      dc.setFont(Font.systemFont(13)); dc.drawTextInRect(p.emoji, new Rect(X(i) - 12, 14, 24, 18));
      dc.setFont(Font.boldRoundedSystemFont(9)); dc.setTextColor(new Color('#7A6A55'));
      const lab = p.h + 'じ';
      if (i === 0) { dc.setTextAlignedLeft(); dc.drawTextInRect(lab, new Rect(0, Hh - 13, 48, 12)); dc.setTextAlignedCenter(); }
      else dc.drawTextInRect(lab, new Rect(X(i) - 24, Hh - 13, 48, 12));
    }
    if (p.h === 0 && i) {
      dc.setFillColor(new Color('#D9A85B')); dc.fillRect(new Rect(i * cw - 0.5, 0, 1, Hh - 14));
      dc.setFont(Font.boldRoundedSystemFont(9)); dc.setTextColor(new Color('#B07A2A'));
      dc.setTextAlignedLeft(); dc.drawTextInRect('あした', new Rect(i * cw + 3, 0, 40, 12)); dc.setTextAlignedCenter();
    }
    if (showT && i % 3 === 0) {
      dc.setFont(Font.boldRoundedSystemFont(10));
      dc.setTextColor(new Color(p.t === mx ? '#C2401E' : (p.t === mn ? '#1F5FA8' : '#3A2A18')));
      if (i === 0) { dc.setTextAlignedLeft(); dc.drawTextInRect(Math.round(p.t) + '°', new Rect(0, Y(p.t) - 15, 32, 13)); dc.setTextAlignedCenter(); }
      else dc.drawTextInRect(Math.round(p.t) + '°', new Rect(X(i) - 16, Y(p.t) - 15, 32, 13));
    }
  });
  dc.setFont(Font.boldRoundedSystemFont(9)); dc.setTextColor(new Color('#B23A1C'));
  dc.setTextAlignedLeft(); dc.drawTextInRect('いま', new Rect(2, 0, 40, 12));
  return dc.getImage();
}

/* ---------- あめ もうすぐ（ナウキャスト） ---------- */
function rainWord(mm) { return mm < 1 ? 'ぱらぱら' : mm < 10 ? 'よわい' : mm < 20 ? 'つよめ' : mm < 50 ? 'つよい' : 'はげしい'; }
function hm(t) { return t.getHours() + ':' + pad(t.getMinutes()); }
function nowcastInfo(nc, now) {
  if (!nc || !nc.steps || !nc.steps.length) return null;
  const at = new Date(nc.at);
  if (now - at > 25 * 60000) return null;              // ふるすぎる
  const st = nc.steps.map((x) => ({ t: new Date(at.getTime() + x.min * 60000), mm: x.mm }))
    .filter((x) => x.t >= new Date(now.getTime() - 5 * 60000));
  if (!st.length) return null;
  const max = Math.max(...st.map((x) => x.mm));
  let msg, short, alert = false;
  if (st[0].mm > 0) {
    const stop = st.findIndex((x, i) => i && x.mm === 0 && st.slice(i).every((y) => y.mm === 0));
    msg = 'いま あめ（' + rainWord(max) + '）' + (stop > 0 ? '→ ' + hm(st[stop].t) + 'ごろ やみそう' : '→ 1じかんは つづきそう');
    short = stop > 0 ? 'あめ 〜' + hm(st[stop].t) : 'いま あめ';
    alert = true;
  } else {
    const f = st.find((x) => x.mm > 0);
    if (f) { msg = hm(f.t) + 'ごろ から あめ！（' + rainWord(max) + '）'; short = hm(f.t) + ' から あめ！'; alert = true; }
    else msg = short = '1じかん いない あめ なし';
  }
  return { msg: msg, short: short, alert: alert, max: max, steps: st };
}
function nowcastLine(stack, info, size, isShort) {
  const p = stack.addStack();
  p.backgroundColor = new Color(info.alert ? '#2F7FC8' : '#DDEBF7');
  p.cornerRadius = 8; p.setPadding(3, 8, 3, 8);
  T(p, (info.alert ? '☔️ ' : '🌂 ') + (isShort ? info.short : info.msg), size, info.alert ? new Color('#FFFFFF') : C.sub);
  return p;
}
function nowcastImage(info, W, Hh) {
  const dc = new DrawContext();
  dc.size = new Size(W, Hh); dc.opaque = false; dc.respectScreenScale = true;
  const st = info.steps, n = st.length, cw = W / n, bot = Hh - 13;
  dc.setFillColor(new Color('#DDEBF7')); dc.fillRect(new Rect(0, bot, W, 1));
  st.forEach((x, i) => {
    if (x.mm <= 0) return;
    const h = Math.max(3, Math.min(1, Math.log10(x.mm + 1) / Math.log10(51)) * (bot - 2));
    dc.setFillColor(new Color(x.mm >= 20 ? '#1A3F80' : (x.mm >= 5 ? '#2F7FC8' : '#7DB9F0')));
    dc.fillRect(new Rect(i * cw + 1, bot - h, cw - 2, h));
  });
  dc.setFont(Font.boldRoundedSystemFont(9)); dc.setTextColor(new Color('#7A6A55'));
  [0, Math.floor((n - 1) / 2), n - 1].forEach((i, k) => {
    const lab = k === 0 ? 'いま' : hm(st[i].t);
    if (k === 0) dc.setTextAlignedLeft(); else dc.setTextAlignedCenter();
    const x = k === 0 ? 0 : (k === 2 ? W - 40 : i * cw + cw / 2 - 20);
    dc.drawTextInRect(lab, new Rect(x, Hh - 11, 40, 11));
  });
  return dc.getImage();
}

function render(d, family) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.url = PAGE;
  w.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
  w.setPadding(12, 14, 12, 14);
  const bikeOk = d.bike.every((b) => b.ok);
  const lateTrains = d.trains.filter((t) => t.status === 'late');

  if (family === 'small') {
    const top = w.addStack(); top.centerAlignContent();
    icon(top, d.kind, 34); top.addSpacer(6);
    const tt = top.addStack(); tt.layoutVertically();
    T(tt, d.label + ' ' + d.word, 12, C.sub);
    const hl = tt.addStack(); T(hl, d.hi + '°', 18, C.hi); T(hl, ' / ', 14, C.sub); T(hl, d.lo + '°', 18, C.lo);
    w.addSpacer(6);
    T(w, '☂︎ ' + d.umb, 12);
    if (d.nc && d.nc.alert) { w.addSpacer(4); nowcastLine(w, d.nc, 11, true); }
    w.addSpacer(4);
    pill(w, '🚲 ' + d.bike.map((b) => b.h + 'じ' + (b.ok ? '○' : '×')).join(' '), bikeOk, 12);
    w.addSpacer(4);
    if (!d.trains.length) T(w, '🚃 ー', 12, C.sub);
    else if (!lateTrains.length) T(w, '🚃 ぜんぶ へいじょう', 12, C.ok);
    else T(w, '🚃 ' + lateTrains.map((t) => t.name + (t.since ? ' ' + t.since : '')).join('・'), 12, C.ng);
    return w;
  }

  // 中・大
  const top = w.addStack(); top.centerAlignContent();
  icon(top, d.kind, 40); top.addSpacer(8);
  const tt = top.addStack(); tt.layoutVertically();
  T(tt, d.label + '  ' + d.word, 13, C.sub);
  const hl = tt.addStack(); hl.centerAlignContent();
  T(hl, d.hi + '°', 22, C.hi); T(hl, ' / ', 16, C.sub); T(hl, d.lo + '°', 22, C.lo); T(hl, '   💧' + d.pop + '%', 14);
  top.addSpacer();
  const rt = top.addStack(); rt.layoutVertically();
  pill(rt, '🚲 ' + d.bike.map((b) => b.h + 'じ' + (b.ok ? '○' : '×')).join(' '), bikeOk, 13);
  rt.addSpacer(4);
  T(rt, '☂︎ ' + d.umb, 12);

  w.addSpacer(8);
  const tr = w.addStack(); tr.layoutHorizontally(); tr.spacing = 6;
  if (!d.trains.length) T(tr, '🚃 でんしゃ じょうほう なし', 12, C.sub);
  d.trains.forEach((t) => pill(tr, t.name + (t.status === 'ok' ? ' ✓' : (t.status === 'late' ? ' ⚠︎' + (t.since ? t.since : '') : ' ?')), t.status === 'ok', 12));
  if (lateTrains.length) {
    w.addSpacer(4);
    const det = w.addText(lateTrains[0].detail.replace(/[（(]\s*\d+月\d+日[^）)]*[)）]/, '').trim());
    det.font = Font.systemFont(11); det.textColor = C.ng; det.lineLimit = 2;
  }

  if (d.nc) {
    w.addSpacer(6);
    nowcastLine(w, d.nc, 12);
    if (family === 'medium' && !lateTrains.length && d.nc.max > 0) {
      w.addSpacer(4);
      const ni = w.addImage(nowcastImage(d.nc, 320, 30));
      ni.imageSize = new Size(320, 30);
    }
  }

  if (family === 'large') {
    if (d.timeline.length > 1) {
      w.addSpacer(8);
      const im = w.addImage(timelineImage(d.timeline, 316, 126));
      im.imageSize = new Size(316, 126);
    }
    w.addSpacer(8);
    const wk = w.addStack(); wk.layoutHorizontally();
    d.week.forEach((x, i) => {
      if (i) wk.addSpacer();
      const c = wk.addStack(); c.layoutVertically(); c.centerAlignContent();
      const diff = x.hi - d.hi;
      const mark = diff >= TEMP_GAP ? '▲' : (diff <= -TEMP_GAP ? '▼' : '');
      if (mark) { c.backgroundColor = mark === '▲' ? C.warmBg : C.coldBg; c.cornerRadius = 10; }
      c.setPadding(3, 3, 4, 3);
      T(c, x.label + mark, 11, mark ? C.text : C.sub); c.addSpacer(2); icon(c, x.kind, 22); c.addSpacer(2);
      const h2 = c.addStack(); T(h2, x.hi + '°', 12, C.hi); T(h2, '/', 11, C.sub); T(h2, x.lo + '°', 12, C.lo);
      c.addSpacer(3);
      pill(c, '🚲' + (x.bike ? '○' : '×'), x.bike, 11);
    });
  }
  w.addSpacer();
  const ft = T(w, d.at + ' こうしん', 9, C.sub, false);
  ft.rightAlignText();
  return w;
}

/* ---------- 実行 ---------- */
async function main() {
  const now = new Date();
  const wUrl = (loc) => 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
    '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' +
    '&timezone=Asia%2FTokyo&forecast_days=8';
  const relayP = getCached('relay', GAS, 8, 4, (d) => d && d.trains);
  const ncP = getCached('nowcast', GAS + '?nowcast=1', 10, 4, (d) => d && d.steps);
  // 場所：まえに もらった ものが あれば すぐ つかう（なければ なかつぎを まつ）
  const old = readCache('relay');
  let loc = old && old.data && old.data.loc;
  let relay;
  if (!loc) { relay = await relayP; loc = (relay && relay.loc) || FALLBACK_LOC; }
  const wName = 'weather-' + loc.lat + ',' + loc.lon;
  const [weather, relay2, nc] = await Promise.all([
    getCached(wName, wUrl(loc), 10, 10, (d) => d && d.hourly && d.daily), relayP, ncP
  ]);
  relay = relay2;
  let widget;
  if (!weather) {
    widget = new ListWidget(); widget.backgroundColor = C.bg;
    T(widget, 'てんきが とれなかった…', 13, C.sub);
    widget.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
  } else {
    widget = render(build(weather, relay, now, nc), config.widgetFamily || 'medium');
  }
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
  Script.complete();
}
await main();
