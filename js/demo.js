/* ?demo=1 のときに使う、それっぽいサンプルデータ（Open-Meteo と同じ形） */
(function () {
  'use strict';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // 日ごとの「さいこう/さいてい」と天気の筋書き
  var PLAN = [
    { hi: 10, lo: 2, base: 3, wet: [15, 18, 61], mm: 1.2 },  // きょう：くもり ときどき 雨
    { hi: 9, lo: 1, base: 61, wet: [0, 24, 63], mm: 25 },    // おおあめ
    { hi: 11, lo: 2, base: 0 },
    { hi: 14, lo: 3, base: 2 },
    { hi: 9, lo: 2, base: 3, wet: [16, 20, 61], mm: 0.8 },
    { hi: 10, lo: 1, base: 0 },
    { hi: 6, lo: -1, base: 3, wet: [6, 12, 73], mm: 1.5 },
    { hi: 8, lo: -2, base: 1 }
  ];

  // ためし用：きょうの天気を えらべる（?demowx=sun / cloud / rain / heavyrain / snow / shower）
  var SEASON_T = { winter: [9, 1], spring: [19, 9], tsuyu: [26, 20], summer: [33, 26], autumn: [21, 12] };
  function forecast(now, wx, season, hot) {
    var t = SEASON_T[season] || [10, 2];
    var today = { hi: t[0], lo: t[1], base: 3 };
    if (hot) { today.hi = hot; today.lo = hot - 9; }
    if (wx === 'sun') today.base = 0;
    else if (wx === 'cloud') today.base = 3;
    else if (wx === 'rain') { today.wet = [6, 24, 61]; today.mm = 2; }
    else if (wx === 'heavyrain') { today.wet = [6, 24, 65]; today.mm = 25; }
    else if (wx === 'snow') { today.hi = 2; today.lo = -2; today.wet = [6, 24, 73]; today.mm = 1; }
    else if (wx === 'thunder') { today.wet = [14, 18, 95]; today.mm = 8; today.windy = true; }
    else if (wx === 'wind') { today.base = 1; today.windy = true; }
    else today = PLAN[0];
    if (!wx) today.windy = true;
    var plan = [today].concat(PLAN.slice(1).map(function (p) {
      return { hi: p.hi - 10 + t[0], lo: p.lo - 2 + t[1], base: p.base, wet: p.wet, mm: p.mm };
    }));
    if (!wx && !season) plan = PLAN;
    return build(now, plan);
  }
  function build(now, PLAN) {
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var H = { time: [], temperature_2m: [], precipitation_probability: [], precipitation: [], weather_code: [], wind_speed_10m: [] };
    var D = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], precipitation_sum: [] };
    PLAN.forEach(function (p, di) {
      var d = new Date(start.getTime() + di * 86400000), key = ymd(d), sum = 0, popMax = 0;
      for (var h = 0; h < 24; h++) {
        // 朝6〜7時に最低、13時ごろ最高のなめらかな線
        var x = h < 7 ? 0 : (h <= 13 ? (h - 7) / 6 : Math.max(0, 1 - (h - 13) / 14));
        var t = p.lo + (p.hi - p.lo) * Math.sin(x * Math.PI / 2);
        var w = p.wet && h >= p.wet[0] && h < p.wet[1];
        var code = w ? p.wet[2] : p.base, mm = w ? p.mm : 0, pop = w ? 70 : (p.wet ? 30 : 10);
        H.time.push(key + 'T' + pad(h) + ':00');
        H.temperature_2m.push(Math.round(t * 10) / 10);
        H.precipitation_probability.push(pop);
        H.precipitation.push(mm);
        H.weather_code.push(code);
        H.wind_speed_10m.push(di === 0 && p.windy && h >= 12 && h <= 16 ? 10.5 : 4);
        sum += mm; if (pop > popMax) popMax = pop;
      }
      D.time.push(key); D.weather_code.push(p.base); D.temperature_2m_max.push(p.hi); D.temperature_2m_min.push(p.lo);
      D.precipitation_probability_max.push(popMax); D.precipitation_sum.push(Math.round(sum * 10) / 10);
    });
    return { hourly: H, daily: D };
  }

  var RELAY = {
    trains: [
      { name: '阪急京都線', status: 'ok', text: '' },
      { name: 'JR京都線', status: 'late', text: 'ちえん（おくれ）', detail: '07:12頃、高槻〜茨木駅間での車両点検の影響で、一部列車に遅れが出ています。（12月21日 7時20分掲載）' },
      { name: '東海道新幹線', status: 'ok', text: '' }
    ],
    news: [
      { tag: 'くらし', title: '（サンプル）ここに ニュースの みだしが はいります' },
      { tag: 'けいざい', title: '（サンプル）ここに ニュースの みだしが はいります' },
      { tag: 'スポーツ', title: '（サンプル）ここに ニュースの みだしが はいります' },
      { tag: 'エンタメ', title: '（サンプル）ここに ニュースの みだしが はいります' }
    ],
    kansai: [
      { tag: 'きょうと', title: '（サンプル）京都の ニュースの みだしが ここに はいります' },
      { tag: 'かんさい', title: '（サンプル）関西の ニュースの みだしが ここに はいります。ながい ときは 2ぎょうで おわります' },
      { tag: 'かんさい', title: '（サンプル）関西の ニュース' }
    ],
    warnings: []
  };

  // おてんきシナリオの時は 電車は ふつう（いつものサンプルだけ ちえん）
  function relay(wx) {
    if (!wx) return RELAY;
    var r = JSON.parse(JSON.stringify(RELAY));
    r.trains.forEach(function (t) { t.status = 'ok'; t.text = ''; delete t.detail; });
    return r;
  }
  window.Demo = { forecast: function (n, wx, se, hot) { return forecast(n, wx, se, hot); }, relay: RELAY, relayFor: relay, dust: null };
})();
