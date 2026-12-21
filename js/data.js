/* データの取得と、画面に出す形への変換 */
(function () {
  'use strict';
  var C = window.CONFIG;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /* Open-Meteo の天気コード → 種類 */
  function codeCat(c) {
    if (c === 0 || c === 1) return 'sun';
    if (c === 2) return 'suncloud';
    if (c === 3 || c === 45 || c === 48) return 'cloud';
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
    if (c >= 95) return 'thunder';
    return 'cloud';
  }
  var WORD = { sun: 'はれ', suncloud: 'はれ', cloud: 'くもり', rain: 'あめ', snow: 'ゆき', thunder: 'かみなり' };

  function isWetHour(h) {
    return h.cat === 'rain' || h.cat === 'snow' || h.cat === 'thunder' || h.mm >= C.wetPrecipMm || h.pop >= C.wetPop;
  }
  // 雨っぽい時間の「雨／雪」どちらか
  function wetWord(h) {
    if (h.cat === 'snow' || (h.cat !== 'rain' && h.cat !== 'thunder' && h.t <= 1)) return 'ゆき';
    if (h.cat === 'thunder') return 'かみなり';
    return 'あめ';
  }

  /* hourly を日付ごとに分ける */
  function splitDays(raw) {
    var H = raw.hourly, days = {};
    for (var i = 0; i < H.time.length; i++) {
      var key = H.time[i].slice(0, 10), hr = parseInt(H.time[i].slice(11, 13), 10);
      if (!days[key]) days[key] = [];
      days[key].push({
        h: hr, t: H.temperature_2m[i], pop: H.precipitation_probability[i] || 0, mm: H.precipitation[i] || 0,
        cat: codeCat(H.weather_code[i]), wind: H.wind_speed_10m[i] || 0
      });
    }
    return days;
  }

  /* 一日の代表アイコン */
  function dayKind(hours, hi, lo, warn) {
    var day = hours.filter(function (x) { return x.h >= 6 && x.h <= 23; });
    var n = { sun: 0, suncloud: 0, cloud: 0, rain: 0, snow: 0, thunder: 0 }, maxMm = 0, maxWind = 0, wet = 0;
    day.forEach(function (x) {
      n[x.cat]++; if (x.mm > maxMm) maxMm = x.mm; if (x.wind > maxWind) maxWind = x.wind;
      if (x.cat === 'rain' || x.cat === 'snow' || x.cat === 'thunder' || x.mm >= C.wetPrecipMm) wet++;
    });
    warn = warn || {};
    if (n.thunder > 0) return 'thunder';
    if (wet > 0 || warn.heavyrain || warn.heavysnow) {
      var snowy = n.snow > n.rain || warn.heavysnow;
      if (snowy) return (warn.heavysnow || maxMm >= 3) ? 'heavysnow' : 'snow';
      return (warn.heavyrain || maxMm >= 20) ? 'heavyrain' : 'rain';
    }
    if (warn.wind || maxWind >= 10) return 'wind';
    if (hi >= 35) return 'veryhot';
    if (hi >= 30) return 'hot';
    if (lo < 0) return 'cold';
    if (n.sun >= n.suncloud && n.sun >= n.cloud) return 'sun';
    if (n.suncloud >= n.cloud) return 'suncloud';
    return 'cloud';
  }

  function clothes(hi) {
    if (hi >= 25) return { level: 0, label: 'はんそで' };
    if (hi >= 20) return { level: 1, label: 'ながそで' };
    if (hi >= 15) return { level: 2, label: 'うすい うわぎ' };
    if (hi >= 10) return { level: 3, label: 'セーター' };
    if (hi >= 5) return { level: 4, label: 'コート' };
    return { level: 5, label: 'コート＋てぶくろ' };
  }

  function runs(list, keyFn) {
    var out = [];
    list.forEach(function (x) {
      var k = keyFn(x), last = out[out.length - 1];
      if (last && last.key === k) { last.to = x.h + 1; last.items.push(x); }
      else out.push({ key: k, from: x.h, to: x.h + 1, items: [x] });
    });
    return out;
  }
  function span(r) { return r.from + '〜' + r.to + 'じ'; }

  /* いまの時間から あしたの夜（23じ）まで、1時間ごと */
  function timeline(raw, now) {
    var H = raw.hourly, out = [];
    var tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    var startKey = ymd(now) + 'T' + pad(now.getHours()), endKey = ymd(tmr) + 'T23';
    for (var i = 0; i < H.time.length; i++) {
      var k = H.time[i].slice(0, 13);
      if (k < startKey || k > endKey) continue;
      var x = { h: parseInt(H.time[i].slice(11, 13), 10), t: H.temperature_2m[i], pop: H.precipitation_probability[i] || 0, mm: H.precipitation[i] || 0, cat: codeCat(H.weather_code[i]), tomorrow: k.slice(0, 10) !== ymd(now) };
      var night = x.h >= 18 || x.h < 6;
      var kind = x.cat;
      if (kind === 'thunder') kind = 'thunder';
      else if (kind === 'snow' || ((kind === 'rain' || x.mm >= C.wetPrecipMm) && x.t <= 1)) kind = x.mm >= 3 ? 'heavysnow' : 'snow';
      else if (kind === 'rain' || x.mm >= C.wetPrecipMm) kind = x.mm >= 20 ? 'heavyrain' : 'rain';
      else if (night && kind === 'sun') kind = 'moon';
      else if (night && kind === 'suncloud') kind = 'cloud';
      x.kind = kind;
      out.push(x);
    }
    return out;
  }

  /* Open-Meteo（＋黄砂・注意報）から画面用データを作る */
  function buildWeather(raw, dust, warn, now, jma) {
    var days = splitDays(raw);
    var D = raw.daily;
    var todayKey = ymd(now);
    var ti = D.time.indexOf(todayKey);
    if (ti < 0) ti = 0;
    var tHours = days[D.time[ti]] || [];
    var hi = Math.round(D.temperature_2m_max[ti]), lo = Math.round(D.temperature_2m_min[ti]);
    // 気象庁の きょうの予報（なかつぎ から）
    var J = null;
    if (jma && jma.days) jma.days.forEach(function (x) { if (x.date === todayKey) J = x; });
    if (J && J.hi != null) hi = J.hi;
    if (J && J.lo != null) lo = J.lo;
    var kind = dayKind(tHours, hi, lo, warn);
    if (J && J.kind) {
      kind = J.kind;
      if (kind === 'rain' && warn && warn.heavyrain) kind = 'heavyrain';
      if (kind === 'snow' && warn && warn.heavysnow) kind = 'heavysnow';
      if (kind === 'sun' || kind === 'suncloud' || kind === 'cloud') {
        var mw = 0; tHours.forEach(function (x) { if (x.h >= 6 && x.wind > mw) mw = x.wind; });
        if ((warn && warn.wind) || mw >= 10) kind = 'wind';
        else if (hi >= 35) kind = 'veryhot';
        else if (hi >= 30) kind = 'hot';
        else if (lo < 0) kind = 'cold';
      }
    }

    var day = tHours.filter(function (x) { return x.h >= 6 && x.h <= 23; });
    // 天気の説明文
    var simple = function (x) { return isWetHour(x) ? 'wet' : (x.cat === 'cloud' ? 'cloud' : 'sun'); };
    var cnt = { wet: 0, cloud: 0, sun: 0 };
    day.forEach(function (x) { cnt[simple(x)]++; });
    var wetHours = day.filter(isWetHour);
    var wword = wetHours.length ? wetWord(wetHours[0]) : 'あめ';
    var dry = cnt.sun >= cnt.cloud ? 'はれ' : 'くもり';
    var label;
    if (kind === 'thunder') label = dry + ' ときどき かみなり';
    else if (cnt.wet === 0) label = cnt.sun && cnt.cloud && Math.min(cnt.sun, cnt.cloud) >= 4 ? 'はれ ときどき くもり' : dry;
    else if (cnt.wet >= day.length * 0.6) label = wword;
    else label = dry + ' ときどき ' + wword;
    if (kind === 'heavyrain') label = 'おおあめ';
    if (kind === 'heavysnow') label = 'おおゆき';
    if (J && J.label) label = J.label;

    // かさ
    var wetRuns = runs(day, function (x) { return isWetHour(x) ? 'w' : 'd'; }).filter(function (r) { return r.key === 'w'; });
    var sumMm = D.precipitation_sum[ti] || 0, maxPop = D.precipitation_probability_max[ti] || 0;
    if (J && J.pop != null) maxPop = J.pop;
    var umb;
    if (!wetHours.length && maxPop < 50) umb = { type: 'none', text: 'かさ いらない', sub: 'ふらない よそう' };
    else if (!wetHours.length) umb = { type: 'fold', text: 'おりたたみ傘', sub: 'ねんのため（' + maxPop + '%）' };
    else if (wetHours.length >= 6 || sumMm >= 10) umb = { type: 'big', text: 'おおきい傘', sub: wetHours.length >= 12 ? 'いちにち ' + wword : span(wetRuns[0]) + ' ' + wword + (wetRuns.length > 1 ? ' ほか' : '') };
    else umb = { type: 'fold', text: 'おりたたみ傘', sub: span(wetRuns[0]) + ' に にわか' + (wword === 'ゆき' ? 'ゆき' : '雨') };

    // 自転車
    function bikeLeg(hours, hr) {
      var x = null;
      hours.forEach(function (y) { if (y.h === hr) x = y; });
      return x ? !isWetHour(x) : true;
    }
    var bike = C.bikeHours.map(function (hr) { return { h: hr, ok: bikeLeg(tHours, hr) }; });

    // 風・黄砂
    var maxWind = 0;
    day.forEach(function (x) { if (x.wind > maxWind) maxWind = x.wind; });
    var wind = (warn && warn.wind) || maxWind >= 10 ? { label: 'つよい！', alert: true } : (maxWind >= 7 ? { label: 'ややつよい', alert: false } : { label: 'おだやか', alert: false });
    var dustMax = null;
    if (dust && dust.hourly && dust.hourly.dust) {
      dust.hourly.time.forEach(function (t, i) {
        if (t.slice(0, 10) === todayKey) { var v = dust.hourly.dust[i]; if (v != null && (dustMax === null || v > dustMax)) dustMax = v; }
      });
    }
    var kosa = dustMax === null ? { label: '－', alert: false } : (dustMax >= 80 ? { label: 'おおい！', alert: true } : (dustMax >= 30 ? { label: 'すこし', alert: true } : { label: 'なし', alert: false }));

    // グラフ用（6〜23じ）
    var chart = {
      temps: day.map(function (x) { return { h: x.h, t: x.t }; }),
      bands: runs(day, function (x) { return isWetHour(x) ? wetWord(x) : WORD[x.cat]; }).map(function (r) {
        return { from: r.from, to: Math.min(r.to, 23), label: r.key, wet: r.key === 'あめ' || r.key === 'ゆき' || r.key === 'かみなり' };
      })
    };

    // 週間（あした から 7日）
    var week = [];
    for (var i = ti + 1; i < D.time.length && week.length < 7; i++) {
      var hs = days[D.time[i]] || [];
      var whi = Math.round(D.temperature_2m_max[i]), wlo = Math.round(D.temperature_2m_min[i]);
      week.push({
        date: D.time[i], hi: whi, lo: wlo, kind: dayKind(hs, whi, wlo, null),
        bikeOk: C.bikeHours.every(function (hr) { return bikeLeg(hs, hr); })
      });
    }

    return {
      today: { src: J ? 'jma' : 'model', kind: kind, label: label, hi: hi, lo: lo, pop: maxPop, umbrella: umb, bike: bike, clothes: clothes(hi), wind: wind, kosa: kosa },
      chart: chart, week: week, timeline: timeline(raw, now)
    };
  }

  /* ---------- 取得 ---------- */
  function getJSON(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function fetchForecast(loc) {
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' +
      '&wind_speed_unit=ms&timezone=Asia%2FTokyo&forecast_days=8';
    return getJSON(u);
  }
  function fetchDust(loc) {
    var u = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&hourly=dust&timezone=Asia%2FTokyo&forecast_days=2';
    return getJSON(u).catch(function () { return null; });
  }
  function fetchRelay() {
    if (!C.gasUrl) return Promise.resolve(null);
    return getJSON(C.gasUrl + (C.gasUrl.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now());
  }

  /* 注意報コード → フラグ（気象庁のコード） */
  function warnFlags(codes) {
    var f = {};
    (codes || []).forEach(function (c) {
      if (c === '03' || c === '10') f.heavyrain = true;     // 大雨警報・注意報
      if (c === '04' || c === '18') f.heavyrain = true;     // 洪水
      if (c === '06' || c === '12') f.heavysnow = true;     // 大雪警報・注意報
      if (c === '05' || c === '15') f.wind = true;          // 暴風警報・強風注意報
      if (c === '14') f.thunder = true;                     // 雷注意報
    });
    return f;
  }

  window.Data = {
    codeCat: codeCat, buildWeather: buildWeather, warnFlags: warnFlags, ymd: ymd,
    fetchForecast: fetchForecast, fetchDust: fetchDust, fetchRelay: fetchRelay
  };
})();
