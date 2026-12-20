/**
 * あさのダッシュボード用 中つぎ（Google Apps Script）
 * 電車の運行情報・ニュース見出し・気象庁の注意報をまとめて JSON で返します。
 * デプロイ：「ウェブアプリ」／実行ユーザー「自分」／アクセス「全員」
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

// 気象庁 警報・注意報（京都府 / 京都市）
var JMA_URL = 'https://www.jma.go.jp/bosai/warning/data/warning/260000.json';
var JMA_AREA = '2610000'; // 京都市

function doGet() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('all');
  var body = hit || JSON.stringify({
    trains: safe(getTrains, []),
    news: safe(getNews, []),
    warnings: safe(getWarnings, []),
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

/* ---------- 注意報・警報（発表中のコード一覧） ---------- */
function getWarnings() {
  var j = JSON.parse(fetchText(JMA_URL));
  var codes = [];
  (j.areaTypes || []).forEach(function (t) {
    (t.areas || []).forEach(function (a) {
      if (a.code !== JMA_AREA && a.code !== '2611100') return;
      (a.warnings || []).forEach(function (w) {
        if (w.code && w.status !== '解除' && w.status !== '発表警報・注意報はなし' && codes.indexOf(w.code) < 0) codes.push(w.code);
      });
    });
  });
  return codes;
}

/* エディタで「実行」してログを見る用 */
function test() {
  console.log(JSON.stringify({ trains: getTrains(), news: getNews(), warnings: getWarnings() }, null, 2));
}
