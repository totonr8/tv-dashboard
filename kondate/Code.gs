/**
 * 作り置き＆献立アプリ（Google Apps Script）
 *
 * スプレッドシートの「拡張機能 → Apps Script」に貼って使います。
 * 手順は kondate/README.md を見てください。
 *
 * ・データ … このスプレッドシートの各シート
 * ・写真   … Googleドライブの「献立アプリの写真」フォルダ
 * ・APIキー/トークン … スクリプトプロパティ（シートには書かない）
 */

var TZ = 'Asia/Tokyo';

// ===== シートの形 =====
var T = {
  stock: { sheet: 'ストック', cols: [
    ['id', 'ID'], ['group', 'まとめID'], ['no', '冷凍番号'], ['name', '料理名'], ['storage', '保存'],
    ['made', '作った日'], ['status', '状態'], ['done', '食べた日'], ['photo', '写真ファイルID'], ['thumb', '小さい写真']
  ] },
  plan: { sheet: '献立', cols: [
    ['date', '日付'], ['status', '状態'], ['dishes', '料理(JSON)'], ['genre', 'ジャンル'],
    ['useBy', 'この日までに'], ['note', 'ひとこと'], ['view', '料理（見る用）']
  ] },
  off: { sheet: '家で食べない日', cols: [['date', '日付'], ['kind', '種類'], ['memo', 'メモ']] },
  coop: { sheet: '生協', cols: [['id', 'ID'], ['delivery', '届く日'], ['name', '品名'], ['qty', '数量'], ['status', '状態']] },
  dish: { sheet: '料理', cols: [['name', '料理名'], ['count', '作った回数'], ['last', '最後に作った日'], ['lastCount', '前回の個数'], ['lastStorage', '前回の保存']] },
  ng: { sheet: 'ちがう', cols: [['date', '日付'], ['pair', '組み合わせ']] },
  config: { sheet: '設定', cols: [['key', '項目'], ['value', '値'], ['help', '説明']] }
};

var CONFIG_DEFAULTS = [
  ['冷蔵_注意', '3', '冷蔵の作り置きが何日目で黄色にするか'],
  ['冷蔵_危険', '4', '冷蔵の作り置きが何日目で赤にするか（この日より前に食べる献立にします）'],
  ['冷凍_注意', '21', '冷凍が何日目で黄色にするか'],
  ['冷凍_危険', '30', '冷凍が何日目で赤にするか'],
  ['朝の通知', '7', 'LINEに「今日の晩ごはん」を送る時刻（0〜23時）'],
  ['献立を組む曜日', '土', '1週間分の献立を自動で組む曜日（日月火水木金土）'],
  ['献立を組む時刻', '10', '上の曜日の何時に組むか（0〜23時）'],
  ['何日分', '7', '一度に何日分の献立を組むか'],
  ['好み', '', '献立を組むときに伝えたいこと（例：和食多め、辛いものは少なめ、平日は手軽に）'],
  ['AIモデル', 'claude-haiku-5-5', '献立を組むAIの種類。claude-haiku-5-5（安い）／claude-opus-5-5（かしこいが高い）'],
  ['AIの深さ', 'medium', 'AIがどれだけ考えるか（low / medium / high）。時間切れになるときは low に']
];

var KINDS = ['魚', '肉', '煮物', '炒め物', '卵・豆腐', 'その他'];
var GENRES = ['和', '洋', '中', '和洋'];

// ===== 入口 =====

function doGet() {
  try {
    var url = ScriptApp.getService().getUrl();
    if (url && /\/exec$/.test(url)) PropertiesService.getScriptProperties().setProperty('APP_URL', url);
  } catch (e) {}
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('作り置き＆献立')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cut');
}

/** LINE の Webhook（グループへの参加・ボタン・ことば）を受けとる */
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    (body.events || []).forEach(function (ev) {
      try { handleLineEvent_(ev); } catch (err) { console.error(err); }
    });
  } catch (err) {
    console.error(err);
  }
  return ContentService.createTextOutput('OK');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('献立アプリ')
    .addItem('① はじめの準備', 'setup')
    .addItem('② ClaudeのAPIキーを入れる', 'menuSetClaudeKey')
    .addItem('③ LINEのトークンを入れる', 'menuSetLineToken')
    .addSeparator()
    .addItem('LINEに試しに送る', 'menuTestLine')
    .addItem('献立を今すぐ組む', 'menuPlanNow')
    .addItem('通知の時間を設定しなおす', 'installTriggers')
    .addItem('LINEのつなぎ先をリセット', 'menuResetLine')
    .addToUi();
}

// ===== 準備 =====

function setup() {
  Object.keys(T).forEach(function (k) { sh_(k); });
  var have = {};
  readAll_('config').forEach(function (r) { have[r.key] = true; });
  CONFIG_DEFAULTS.forEach(function (d) {
    if (!have[d[0]]) append_('config', { key: d[0], value: d[1], help: d[2] });
  });
  photoFolder_();
  installTriggers();
  var first = SpreadsheetApp.getActive().getSheetByName('シート1');
  if (first && first.getLastRow() === 0 && SpreadsheetApp.getActive().getSheets().length > 1) {
    SpreadsheetApp.getActive().deleteSheet(first);
  }
  try { SpreadsheetApp.getActive().toast('準備できました。次は「ClaudeのAPIキーを入れる」です。', '献立アプリ', 8); } catch (e) {}
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'morningJob' || f === 'weeklyJob') ScriptApp.deleteTrigger(t);
  });
  var c = cfg_();
  ScriptApp.newTrigger('morningJob').timeBased().everyDays(1).atHour(c.morningHour).inTimezone(TZ).create();
  ScriptApp.newTrigger('weeklyJob').timeBased().onWeekDay(weekDayEnum_(c.planWeekDay)).atHour(c.planHour).inTimezone(TZ).create();
}

function weekDayEnum_(ch) {
  var map = { '日': 'SUNDAY', '月': 'MONDAY', '火': 'TUESDAY', '水': 'WEDNESDAY', '木': 'THURSDAY', '金': 'FRIDAY', '土': 'SATURDAY' };
  return ScriptApp.WeekDay[map[ch] || 'SATURDAY'];
}

function menuSetClaudeKey() { askSecret_('CLAUDE_API_KEY', 'ClaudeのAPIキー（sk-ant- で始まる文字）を貼りつけてください'); }
function menuSetLineToken() { askSecret_('LINE_TOKEN', 'LINEのチャネルアクセストークン（長期）を貼りつけてください'); }

function askSecret_(name, msg) {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('献立アプリ', msg, ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var v = r.getResponseText().trim();
  if (!v) return;
  PropertiesService.getScriptProperties().setProperty(name, v);
  ui.alert('保存しました。');
}

function menuTestLine() {
  var ui = SpreadsheetApp.getUi();
  if (!prop_('LINE_TO')) {
    ui.alert('まだLINEのグループとつながっていません。\n夫婦のLINEグループに公式アカウントを招待すると、自動でつながります。');
    return;
  }
  var ok = linePush_([{ type: 'text', text: 'テストです。献立アプリとつながっています👍' }]);
  ui.alert(ok ? '送りました。LINEを見てください。' : '送れませんでした。トークンを確認してください（実行ログに理由が出ます）。');
}

function menuPlanNow() {
  var r = withLock_(function () { return planDays_(addDays_(today_(), 1), cfg_().planDays); });
  SpreadsheetApp.getUi().alert(r.days + '日分の献立を組みました。');
}

function menuResetLine() {
  PropertiesService.getScriptProperties().deleteProperty('LINE_TO');
  SpreadsheetApp.getUi().alert('リセットしました。もう一度グループに招待しなおしてください。');
}

// ===== 自動で動くもの =====

/** 毎朝：きのうまでの献立を「食べた」にして、今日の晩ごはんをLINEで送る */
function morningJob() {
  withLock_(function () {
    closePastDays_();
    var t = today_();
    var off = offMap_();
    var pm = planMap_();
    var todayPlan = pm[t];
    var ahead = Object.keys(pm).filter(function (d) { return d >= t && pm[d].status === '予定' && pm[d].dishes.length; });
    try {
      if (!ahead.length) {
        planDays_(t, cfg_().planDays); // 先の献立がひとつもない → まとめて組む
      } else if (off[t] !== 'なし' && (!todayPlan || (todayPlan.status === '' && !todayPlan.dishes.length))) {
        planDays_(t, 1); // 今日だけ空いている → 今日だけ組む
      }
    } catch (e) { console.error(e); }
  });
  var msg = morningMessages_();
  if (msg) linePush_(msg);
}

/** 毎週：次の1週間分を組んでLINEで知らせる */
function weeklyJob() {
  var r = withLock_(function () {
    closePastDays_();
    return planDays_(addDays_(today_(), 1), cfg_().planDays);
  });
  var lines = ['📅 献立を組みました（' + r.days + '日分）'];
  upcomingPlans_(addDays_(today_(), 1), 14).forEach(function (p) { lines.push(planLine_(p)); });
  lines.push('');
  lines.push('ちがう日だけ、ページで「ちがうのにして」を押してね。');
  if (r.suggestion) { lines.push(''); lines.push('🥡 作り置きの提案：' + r.suggestion); }
  var msgs = [{ type: 'text', text: lines.join('\n') }];
  var btn = openButton_('献立を見る');
  if (btn) msgs.push(btn);
  linePush_(msgs);
}

// ===== スマホのページから呼ぶもの =====

function api_getState() {
  withLock_(closePastDays_);
  var t = today_();
  var c = cfg_();
  var stockAll = readAll_('stock');
  var active = stockAll.filter(function (s) { return s.status === 'あり'; });
  var byId = {};
  stockAll.forEach(function (s) { byId[s.id] = s; });

  var plans = readAll_('plan').filter(function (p) { return p.date >= addDays_(t, -1); }).map(planOut_);
  var reservedOn = {};
  plans.forEach(function (p) {
    if (p.status !== '予定') return;
    p.dishes.forEach(function (d) {
      if (d.stockId) {
        reservedOn[d.stockId] = p.date;
        var s = byId[d.stockId];
        d.gone = !s || s.status !== 'あり';
        if (s) { d.no = s.no; d.storage = s.storage; }
      }
    });
  });
  plans.sort(function (a, b) { return a.date < b.date ? -1 : 1; });

  return {
    today: t,
    cfg: { planDays: c.planDays },
    stock: active.map(function (s) {
      var o = stockOut_(s, c, t);
      o.planned = reservedOn[s.id] || '';
      return o;
    }),
    plan: plans,
    off: readAll_('off').filter(function (o) { return o.date >= addDays_(t, -1); })
      .map(function (o) { return { date: o.date, kind: o.kind }; }),
    coop: readAll_('coop').filter(function (x) { return x.delivery >= addDays_(t, -21); })
      .map(function (x) { return { id: x.id, delivery: x.delivery, name: x.name, qty: x.qty, status: x.status }; }),
    dishes: readAll_('dish').sort(function (a, b) {
      return (Number(b.count) - Number(a.count)) || (a.last < b.last ? 1 : -1);
    }).map(function (d) { return { name: d.name, lastCount: Number(d.lastCount) || 1, lastStorage: d.lastStorage || '冷蔵' }; }),
    suggestion: prop_('SUGGESTION') || '',
    hasKey: !!prop_('CLAUDE_API_KEY'),
    lineOk: !!prop_('LINE_TO')
  };
}

/** 作り置きを登録する。冷凍なら番号を返す */
function api_addStock(d) {
  var name = String(d.name || '').trim();
  if (!name) throw new Error('料理名を入れてください');
  var count = Math.max(1, Math.min(30, Number(d.count) || 1));
  var storage = d.storage === '冷凍' ? '冷凍' : '冷蔵';
  var made = /^\d{4}-\d{2}-\d{2}$/.test(d.made || '') ? d.made : today_();
  var photoId = '';
  if (d.photo) {
    var blob = Utilities.newBlob(Utilities.base64Decode(d.photo), 'image/jpeg', made + '_' + name + '.jpg');
    photoId = photoFolder_().createFile(blob).getId();
  }
  return withLock_(function () {
    var nos = storage === '冷凍' ? freeNumbers_(count) : [];
    var group = Utilities.getUuid().slice(0, 8);
    for (var i = 0; i < count; i++) {
      append_('stock', {
        id: Utilities.getUuid().slice(0, 8), group: group, no: nos.length ? String(nos[i]) : '',
        name: name, storage: storage, made: made, status: 'あり', done: '', photo: photoId, thumb: d.thumb || ''
      });
    }
    rememberDish_(name, made, count, storage);
    return { numbers: nos, name: name, storage: storage, count: count };
  });
}

/** 作り置きを1つ「食べた」「捨てた」にする */
function api_consumeStock(id, how) {
  return withLock_(function () {
    var s = findBy_('stock', 'id', id);
    if (!s) throw new Error('見つかりませんでした');
    consume_(s, how === '捨てた' ? '捨てた' : '食べた', today_());
    return true;
  });
}

/** 料理名を直す（同じときに作った分ぜんぶ） */
function api_renameStock(id, name) {
  name = String(name || '').trim();
  if (!name) throw new Error('料理名を入れてください');
  return withLock_(function () {
    var s = findBy_('stock', 'id', id);
    if (!s) throw new Error('見つかりませんでした');
    readAll_('stock').forEach(function (r) {
      if (r.group === s.group) { r.name = name; update_('stock', r); }
    });
    rememberDish_(name, s.made, 0, s.storage);
    return true;
  });
}

function api_getPhoto(fileId) {
  if (!fileId) return '';
  var blob = DriveApp.getFileById(fileId).getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

/** 献立を組みなおす（あしたから） */
function api_planWeek() {
  return withLock_(function () {
    closePastDays_();
    return planDays_(addDays_(today_(), 1), cfg_().planDays);
  });
}

/** その日だけ「ちがうのにして」 */
function api_redoDay(date) {
  return withLock_(function () { return redoDay_(date); });
}

/** 外食：mode='shift' あとの日をずらす ／ 'drop' この日の分はなし */
function api_skipDay(date, mode) {
  return withLock_(function () {
    if (mode === 'drop') {
      upsertPlan_(date, { status: '外食', dishes: [], genre: '', useBy: '', note: '' });
      return { message: md_(date) + 'は外食にしました（この日の分はなしにしました）' };
    }
    return shiftFrom_(date, '外食');
  });
}

/** 外食をとりけす（ずらした分はそのまま。空いた日はAIで組む） */
function api_unskipDay(date) {
  return withLock_(function () {
    upsertPlan_(date, { status: '', dishes: [], genre: '', useBy: '', note: '' });
    try { return redoDay_(date, true); } catch (e) { return { message: '外食をとりけしました。献立は「ちがうのにして」で入れてください' }; }
  });
}

/** 家で食べない日：kind = 'なし' | '1人' | ''（とりけし） */
function api_setOffDay(date, kind) {
  return withLock_(function () {
    var row = findBy_('off', 'date', date);
    if (!kind) {
      if (row) deleteRow_('off', row);
      var p = planMap_()[date];
      if (p && p.status === 'なし') upsertPlan_(date, { status: '', dishes: [], genre: '', useBy: '', note: '' });
      return { message: md_(date) + 'の印をはずしました' };
    }
    if (row) { row.kind = kind; update_('off', row); } else append_('off', { date: date, kind: kind, memo: '' });
    if (kind === 'なし') {
      var pl = planMap_()[date];
      if (pl && pl.status === '予定' && pl.dishes.length) return shiftFrom_(date, 'なし');
      upsertPlan_(date, { status: 'なし', dishes: [], genre: '', useBy: '', note: '' });
    }
    return { message: md_(date) + 'を「' + (kind === 'なし' ? '家で食べない' : '1人') + '」にしました' };
  });
}

/** 生協の注文書・明細の写真を読む（保存はしない） */
function api_readCoop(images) {
  if (!images || !images.length) throw new Error('写真がありません');
  var content = images.slice(0, 6).map(function (b64) {
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } };
  });
  content.push({ type: 'text', text: '生協（京都生協）の注文書・注文控え・お届け明細の写真です。注文した食べ物を全部ぬき出してください。' +
    '洗剤・日用品・カタログ代などの食べ物でないものは入れないでください。' +
    '品名は商品名がわかる程度に短くして（産地・ブランド名は省いてよい、重さは残す）、数量は数字だけにしてください。' +
    '読めないところは推測せずに飛ばしてください。' });
  var schema = {
    type: 'object', additionalProperties: false, required: ['items'],
    properties: { items: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['name', 'qty'],
      properties: { name: { type: 'string' }, qty: { type: 'string' } }
    } } }
  };
  var r = claude_({ system: 'あなたは写真から買い物リストを正確に書き起こす係です。', content: content, schema: schema, effort: 'low' });
  return (r.items || []).filter(function (x) { return x.name; });
}

function api_saveCoop(delivery, items) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(delivery || '')) throw new Error('届く日を入れてください');
  return withLock_(function () {
    (items || []).forEach(function (x) {
      var name = String(x.name || '').trim();
      if (!name) return;
      append_('coop', { id: Utilities.getUuid().slice(0, 8), delivery: delivery, name: name, qty: String(x.qty || '1'), status: '未使用' });
    });
    return true;
  });
}

function api_setCoopStatus(id, status) {
  return withLock_(function () {
    var r = findBy_('coop', 'id', id);
    if (!r) return false;
    if (status === '削除') { deleteRow_('coop', r); return true; }
    r.status = status === '使った' ? '使った' : '未使用';
    update_('coop', r);
    return true;
  });
}

function api_history() {
  var t = today_();
  var stock = readAll_('stock').filter(function (s) { return s.status !== 'あり' && s.done >= addDays_(t, -60); })
    .sort(function (a, b) { return a.done < b.done ? 1 : -1; })
    .slice(0, 80)
    .map(function (s) {
      return { name: s.name, storage: s.storage, no: s.no, made: s.made, done: s.done, status: s.status,
        days: diffDays_(s.made, s.done) + 1, photo: s.photo };
    });
  var plans = readAll_('plan').filter(function (p) { return p.date < t && p.date >= addDays_(t, -60); })
    .map(planOut_)
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  return { stock: stock, plan: plans };
}

// ===== 献立のしくみ =====

/** きのうまでの「予定」を「食べた」にして、使った作り置き・生協の品を減らす */
function closePastDays_() {
  var t = today_();
  var plans = readAll_('plan');
  var stock = null, coop = null;
  plans.forEach(function (p) {
    if (p.date >= t || p.status !== '予定') return;
    stock = stock || indexBy_(readAll_('stock'), 'id');
    coop = coop || indexBy_(readAll_('coop'), 'id');
    p.status = '食べた';
    update_('plan', p);
    parseDishes_(p.dishes).forEach(function (d) {
      var s = d.stockId && stock[d.stockId];
      if (s && s.status === 'あり') consume_(s, '食べた', p.date);
      (d.coopIds || []).forEach(function (cid) {
        var c = coop[cid];
        if (c && c.status === '未使用') { c.status = '使った'; update_('coop', c); }
      });
    });
  });
}

/** start から n 日分を組む（外食・家で食べない日はとばす） */
function planDays_(start, n) {
  var off = offMap_();
  var pm = planMap_();
  var targets = [];
  for (var i = 0; i < n; i++) {
    var d = addDays_(start, i);
    if (off[d] === 'なし') continue;
    var p = pm[d];
    if (p && (p.status === '外食' || p.status === 'なし' || p.status === '食べた')) continue;
    targets.push(d);
  }
  if (!targets.length) return { days: 0, suggestion: '' };
  var res = askPlan_(targets, '');
  saveSuggestion_(res.suggestion);
  return { days: res.days.length, suggestion: res.suggestion };
}

/** 1日だけ組みなおす */
function redoDay_(date, quiet) {
  var cur = planMap_()[date];
  var extra = '';
  if (cur && cur.dishes.length && !quiet) {
    var pair = cur.dishes.map(function (d) { return d.name; }).join('＋');
    append_('ng', { date: today_(), pair: pair });
    extra = '「' + pair + '」は「ちがう」と言われました。これとはちがう組み合わせにしてください（同じ料理も使わない）。';
  }
  var res = askPlan_([date], extra);
  var p = res.days[0];
  return {
    message: p ? md_(date) + 'は「' + p.dishes.map(function (d) { return d.name; }).join('＋') + '」にしました' : '組みなおせませんでした'
  };
}

/** AIに献立を頼んで、チェックしてから保存する */
function askPlan_(targets, extraNote) {
  var t = today_();
  var c = cfg_();
  var off = offMap_();
  var plans = readAll_('plan');
  var targetSet = {};
  targets.forEach(function (d) { targetSet[d] = true; });

  // ほかの日に使う予定のもの（今回は使わない）
  var reservedStock = {}, reservedCoop = {};
  var others = [];
  plans.forEach(function (p) {
    if (p.status !== '予定' || p.date < t || targetSet[p.date]) return;
    var ds = parseDishes_(p.dishes);
    ds.forEach(function (d) {
      if (d.stockId) reservedStock[d.stockId] = true;
      (d.coopIds || []).forEach(function (id) { reservedCoop[id] = true; });
    });
    others.push(p.date + '（' + wd_(p.date) + '）' + p.genre + '：' + ds.map(function (d) { return d.name; }).join('＋'));
  });

  var stock = readAll_('stock').filter(function (s) { return s.status === 'あり' && !reservedStock[s.id]; });
  var coop = readAll_('coop').filter(function (x) {
    return x.status === '未使用' && !reservedCoop[x.id] && x.delivery >= addDays_(t, -14);
  });
  var history = plans.filter(function (p) { return p.status === '食べた' && p.date >= addDays_(t, -14); })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
    .map(function (p) { return p.date + '：' + parseDishes_(p.dishes).map(function (d) { return d.name; }).join('＋'); });
  var ngs = readAll_('ng').slice(-40).map(function (r) { return r.pair; });

  var lines = [];
  lines.push('今日は ' + t + '（' + wd_(t) + '）です。');
  lines.push('');
  lines.push('## 献立を組む日');
  targets.forEach(function (d) { lines.push('- ' + d + '（' + wd_(d) + '）' + (off[d] === '1人' ? ' ※この日は1人分' : '')); });
  lines.push('');
  lines.push('## 作り置き（stock）※1つ＝1回分。期限＝この日までに食べたい日');
  if (!stock.length) lines.push('（なし）');
  stock.forEach(function (s) {
    lines.push('- id=' + s.id + '｜' + s.name + '｜' + s.storage + (s.no ? s.no + '番' : '') + '｜作った日 ' + s.made + '｜期限 ' + deadlineOf_(s, c));
  });
  lines.push('');
  lines.push('## 生協で届いた・届く品（coop）');
  if (!coop.length) lines.push('（なし）');
  coop.forEach(function (x) { lines.push('- id=' + x.id + '｜' + x.name + '｜数量 ' + x.qty + '｜届く日 ' + x.delivery); });
  lines.push('');
  lines.push('## ほかの日にもう決まっている献立（同じ料理・同じジャンルが続かないように）');
  lines.push(others.length ? others.join('\n') : '（なし）');
  lines.push('');
  lines.push('## 最近食べたもの');
  lines.push(history.length ? history.join('\n') : '（記録なし）');
  lines.push('');
  lines.push('## 「ちがう」と言われた組み合わせ（出さない）');
  lines.push(ngs.length ? ngs.join('\n') : '（なし）');
  if (c.prefs) { lines.push(''); lines.push('## 家の好み'); lines.push(c.prefs); }
  if (extraNote) { lines.push(''); lines.push('## 今回のおねがい'); lines.push(extraNote); }

  var res = claude_({ system: PLAN_SYSTEM, content: [{ type: 'text', text: lines.join('\n') }], schema: PLAN_SCHEMA, effort: c.effort });

  // ---- AIの答えをチェック ----
  var stockOk = indexBy_(stock, 'id');
  var coopOk = indexBy_(coop, 'id');
  var used = {};
  var saved = [];
  (res.days || []).forEach(function (day) {
    if (!targetSet[day.date] || used['date:' + day.date]) return;
    used['date:' + day.date] = true;
    var dishes = (day.dishes || []).slice(0, 2).map(function (d) {
      var o = { name: String(d.name || '').trim(), kind: KINDS.indexOf(d.kind) >= 0 ? d.kind : 'その他', source: d.source, stockId: '', coopIds: [] };
      if (d.source === 'stock' && stockOk[d.stockId] && !used[d.stockId]) {
        used[d.stockId] = true;
        o.stockId = d.stockId;
        o.name = stockOk[d.stockId].name;
      } else if (d.source === 'stock') {
        o.source = 'new';
      }
      o.coopIds = (d.coopIds || []).filter(function (id) { return coopOk[id]; });
      if (o.source === 'coop' && !o.coopIds.length) o.source = 'new';
      return o;
    }).filter(function (d) { return d.name; });
    if (!dishes.length) return;
    var p = { status: '予定', dishes: dishes, genre: GENRES.indexOf(day.genre) >= 0 ? day.genre : '', useBy: /^\d{4}-\d{2}-\d{2}$/.test(day.useBy || '') ? day.useBy : '', note: String(day.note || '').slice(0, 40) };
    upsertPlan_(day.date, p);
    p.date = day.date;
    saved.push(p);
  });
  return { days: saved, suggestion: String(res.suggestion || '') };
}

/**
 * date の献立を外して、あとの日を1日ずつうしろへずらす。
 * 日持ちが間に合わないものが出たら、期限の早い順に入れかえる。
 */
function shiftFrom_(date, newStatus) {
  var c = cfg_();
  var pm = planMap_();
  var off = offMap_();
  var rows = readAll_('plan').map(planOut_)
    .filter(function (p) { return p.date >= date && p.status === '予定' && p.dishes.length; })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var label = newStatus === '外食' ? '外食' : '家で食べない日';
  if (!rows.length || rows[0].date !== date) {
    upsertPlan_(date, { status: newStatus, dishes: [], genre: '', useBy: '', note: '' });
    return { message: md_(date) + 'を' + label + 'にしました' };
  }
  var pairs = rows.map(function (p) { return { dishes: p.dishes, genre: p.genre, useBy: p.useBy, note: p.note, from: p.date }; });
  var slots = rows.slice(1).map(function (p) { return p.date; });
  // 一番うしろの次の、空いている日
  var last = rows[rows.length - 1].date;
  var nx = last;
  for (var k = 0; k < 60; k++) {
    nx = addDays_(nx, 1);
    var q = pm[nx];
    if (off[nx] === 'なし') continue;
    if (q && (q.status === '外食' || q.status === 'なし' || q.status === '食べた')) continue;
    break;
  }
  slots.push(nx);

  var stock = indexBy_(readAll_('stock'), 'id');
  pairs.forEach(function (p) { p.deadline = pairDeadline_(p, stock, c); });
  var order = pairs.map(function (_, i) { return i; });
  var late = pairs.some(function (p, i) { return p.deadline && slots[i] > p.deadline; });
  if (late) {
    order.sort(function (a, b) {
      var da = pairs[a].deadline || '9999-12-31', db = pairs[b].deadline || '9999-12-31';
      return da < db ? -1 : da > db ? 1 : a - b;
    });
  }

  upsertPlan_(date, { status: newStatus, dishes: [], genre: '', useBy: '', note: '' });
  var lines = [md_(date) + 'を' + label + 'にして、あとの献立を1日ずつずらしました。'];
  if (late) lines.push('（日持ちが心配なものを先にしました）');
  slots.forEach(function (d, i) {
    var p = pairs[order[i]];
    upsertPlan_(d, { status: '予定', dishes: p.dishes, genre: p.genre, useBy: p.useBy, note: p.note });
    if (i < 4) lines.push(md_(d) + ' ' + p.dishes.map(function (x) { return x.name; }).join('＋'));
  });
  return { message: lines.join('\n') };
}

function pairDeadline_(p, stock, c) {
  var dl = p.useBy || '';
  p.dishes.forEach(function (d) {
    var s = d.stockId && stock[d.stockId];
    if (s && s.status === 'あり') {
      var x = deadlineOf_(s, c);
      if (!dl || x < dl) dl = x;
    }
  });
  return dl;
}

/** 赤くなる日の前日＝この日までに食べたい日 */
function deadlineOf_(s, c) {
  var danger = s.storage === '冷凍' ? c.freezeDanger : c.fridgeDanger;
  return addDays_(s.made, Math.max(0, danger - 2));
}

var PLAN_SYSTEM = [
  'あなたは夫婦2人の家の晩ごはんの献立係です。家にある作り置きと、生協で届く食材を使って献立を組みます。',
  '',
  '# 決まり',
  '1. 1日の晩ごはんは、しっかりしたおかずを2品（主菜と副菜ではなく、主菜くらいのおかずを2品。例：鯖の塩焼き＋筑前煮）。ご飯・汁物・サラダは書かない。',
  '2. 2品は種類（魚・肉・煮物・炒め物・卵・豆腐・その他）がちがうものにする。',
  '3. 2品は作り方が重ならないようにする（焼き物どうし、煮物どうし、揚げ物どうしにしない）。',
  '4. 2品はジャンルが合うようにする。基本は和＋和、洋＋洋、中＋中。合うなら和と洋をまぜてもよい（鮭のムニエル＋ひじきの煮物、ハンバーグ＋きんぴら など）。麻婆豆腐＋肉じゃが のような合わない組み合わせは出さない。',
  '5. 期間全体で和・洋・中がかたよらないようにし、魚の日と肉の日もかたよらないようにする。同じ料理をくり返さない。最近食べたものもなるべく避ける。',
  '6. 作り置き（stock）は期限が近いものから先に使う。期限より後の日には入れない。1つのstockIdは1回だけ使う（1つ＝1回分）。',
  '7. できれば1日のうち1品は作り置き、もう1品は生協の食材などでその日に作るものにする。作り置きが足りなければ2品ともその日に作るものでよい。作り置きの期限が近くて多いときは2品とも作り置きでもよい。',
  '8. 生協の品（coop）を活かす。生の魚・肉・葉物は届く日から2〜3日以内に使う。届く日より前の日には使わない。使った品のidはcoopIdsに入れる。',
  '9. 「ちがう」と言われた組み合わせは出さない。その中の料理も出しにくくする。',
  '10. 「1人分」の日は、手軽に作れるものや作り置き中心にする。',
  '',
  '# 書き方',
  '- days は、頼まれた日付すべてについて日付順に1つずつ。dishes は必ず2つ。',
  '- source：作り置きを使う→"stock"（stockIdにidを入れる）／生協の品を使ってその日に作る→"coop"／それ以外でその日に作る→"new"。stock以外はstockIdを""にする。',
  '- name：家庭でよく作る料理名を短く（例：「鯖の塩焼き」）。作り置きを使うときは登録された料理名のまま。',
  '- kind：その料理の種類。genre：その日の2品のジャンル（和／洋／中／和洋）。',
  '- useBy：この日の2品を遅くともいつまでに食べるべきか（作り置きの期限や生鮮食材の日持ちから）。YYYY-MM-DD。とくになければ""。',
  '- note：この日の理由をひとことで（20文字以内。例：「筑前煮が4日目」「鯖が届いた日」）。',
  '- suggestion：作り置きの残りが3つ以下のときだけ、生協の品で次に作るとよい作り置きを1〜3品、短く（例：「鶏むね肉できんぴらと鶏ハム」）。そうでなければ""。'
].join('\n');

var PLAN_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['days', 'suggestion'],
  properties: {
    days: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['date', 'genre', 'dishes', 'useBy', 'note'],
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        genre: { type: 'string', enum: GENRES },
        dishes: { type: 'array', items: {
          type: 'object', additionalProperties: false, required: ['name', 'kind', 'source', 'stockId', 'coopIds'],
          properties: {
            name: { type: 'string' },
            kind: { type: 'string', enum: KINDS },
            source: { type: 'string', enum: ['stock', 'coop', 'new'] },
            stockId: { type: 'string' },
            coopIds: { type: 'array', items: { type: 'string' } }
          }
        } },
        useBy: { type: 'string' },
        note: { type: 'string' }
      }
    } },
    suggestion: { type: 'string' }
  }
};

// ===== Claude =====

function claude_(o) {
  var key = prop_('CLAUDE_API_KEY');
  if (!key) throw new Error('ClaudeのAPIキーがまだ入っていません（スプレッドシートのメニュー「献立アプリ」→「ClaudeのAPIキーを入れる」）');
  var c = cfg_();
  var body = {
    model: c.model,
    max_tokens: 16000,
    system: o.system,
    messages: [{ role: 'user', content: o.content }],
    output_config: { effort: o.effort || 'medium', format: { type: 'json_schema', schema: o.schema } }
  };
  var headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21' };
  if (!/haiku/.test(c.model)) {
    // Haiku 以外は、断られたときに予備のモデルで答えなおす機能をつける
    body.fallbacks = 'default';
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  }
  var res = claudeFetch_(body, headers);
  if (res.code === 400 && body.fallbacks && /fallback/i.test(res.text)) {
    // 予備のモデルに切りかえる機能が使えないとき
    delete body.fallbacks;
    delete headers['anthropic-beta'];
    res = claudeFetch_(body, headers);
  }
  if (res.code !== 200) {
    console.error(res.code, res.text);
    var why = res.code === 401 ? 'APIキーがちがうようです' :
      res.code === 429 ? '混みあっています。少し待ってからもう一度' :
      /credit|balance/i.test(res.text) ? 'クレジット（前払い残高）が足りないようです' : 'エラー ' + res.code;
    throw new Error('AIにつながりませんでした：' + why);
  }
  var json = JSON.parse(res.text);
  if (json.stop_reason === 'refusal') throw new Error('AIが答えられませんでした。もう一度ためしてください');
  if (json.stop_reason === 'max_tokens') throw new Error('AIの答えが長すぎて途中で切れました。もう一度ためしてください');
  var text = (json.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  try { return JSON.parse(text); } catch (e) {
    console.error(text);
    throw new Error('AIの答えを読めませんでした。もう一度ためしてください');
  }
}

function claudeFetch_(body, headers) {
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', headers: headers,
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  return { code: r.getResponseCode(), text: r.getContentText() };
}

// ===== LINE =====

function handleLineEvent_(ev) {
  var src = ev.source || {};
  var who = src.groupId || src.roomId || src.userId || '';
  var to = prop_('LINE_TO');

  if (ev.type === 'join' || ev.type === 'follow') {
    if (!to || to === who) {
      PropertiesService.getScriptProperties().setProperty('LINE_TO', who);
      lineReply_(ev.replyToken, [{ type: 'text', text: '献立アプリとつながりました🍚\n毎朝ここに「今日の晩ごはん」をお知らせします。\n「献立」「ストック」「外食」と送っても使えます。' }]);
    } else if (ev.type === 'join') {
      lineReply_(ev.replyToken, [{ type: 'text', text: 'ほかのグループとつながっています。つなぎ先を変えるときは、スプレッドシートのメニューでリセットしてください。' }]);
    }
    return;
  }
  if (!to || who !== to) return; // つないだグループ以外は相手にしない

  if (ev.type === 'postback') {
    var data = String((ev.postback && ev.postback.data) || '');
    var m = data.match(/^(skip|drop):(\d{4}-\d{2}-\d{2})$/);
    if (m) {
      var r = withLock_(function () {
        if (m[1] === 'drop') {
          upsertPlan_(m[2], { status: '外食', dishes: [], genre: '', useBy: '', note: '' });
          return { message: md_(m[2]) + 'は外食にしました' };
        }
        return shiftFrom_(m[2], '外食');
      });
      lineReply_(ev.replyToken, [{ type: 'text', text: r.message }]);
    }
    return;
  }
  if (ev.type === 'message' && ev.message && ev.message.type === 'text') {
    var text = ev.message.text.trim();
    if (/^(今日は)?外食/.test(text)) {
      var t = today_();
      var rr = withLock_(function () { return shiftFrom_(t, '外食'); });
      lineReply_(ev.replyToken, [{ type: 'text', text: rr.message }]);
    } else if (/^献立/.test(text)) {
      var lines = ['📅 これからの献立'];
      upcomingPlans_(today_(), 8).forEach(function (p) { lines.push(planLine_(p)); });
      if (lines.length === 1) lines.push('まだありません');
      lineReply_(ev.replyToken, [{ type: 'text', text: lines.join('\n') }]);
    } else if (/^(ストック|在庫|作り置き)/.test(text)) {
      lineReply_(ev.replyToken, [{ type: 'text', text: stockText_() }]);
    } else if (/^(ヘルプ|使い方|\?|？)$/.test(text)) {
      lineReply_(ev.replyToken, [{ type: 'text', text: '「献立」→これからの献立\n「ストック」→作り置きの残り\n「外食」→今日を外食にして、あとをずらす' }]);
    }
  }
}

function morningMessages_() {
  var t = today_();
  var c = cfg_();
  var off = offMap_();
  var p = planMap_()[t];
  var stockAll = readAll_('stock');
  var stock = indexBy_(stockAll, 'id');
  var lines = [];
  var hasPlan = p && p.status === '予定' && p.dishes.length;
  if (off[t] === 'なし' || (p && (p.status === '外食' || p.status === 'なし'))) {
    lines.push('🍽 今日（' + md_(t) + '）は家ごはんなし');
  } else if (hasPlan) {
    lines.push('🍚 今日の晩ごはん（' + md_(t) + '）' + (off[t] === '1人' ? '　※1人分' : ''));
    p.dishes.forEach(function (d) { lines.push('・' + dishLabel_(d, stock, c, t)); });
    p.dishes.forEach(function (d) {
      var s = d.stockId && stock[d.stockId];
      if (s && s.status === 'あり' && s.storage === '冷凍') lines.push('❄ 冷凍' + s.no + '番「' + s.name + '」を冷蔵庫へうつしてね');
    });
  } else {
    lines.push('🍚 今日（' + md_(t) + '）の献立はまだありません');
  }
  var warn = stockAll.filter(function (s) { return s.status === 'あり' && stockLevel_(s, c, t) === 'danger'; });
  if (warn.length) {
    lines.push('');
    lines.push('⚠ 早めに食べたい');
    warn.slice(0, 6).forEach(function (s) {
      lines.push('・' + (s.storage === '冷凍' ? '冷凍' + s.no + '番 ' : '') + s.name + '（' + (diffDays_(s.made, t) + 1) + '日目）');
    });
  }
  if (!hasPlan && !warn.length && lines[0].indexOf('家ごはんなし') >= 0) return null; // 送らなくていい日
  var msgs = [{ type: 'text', text: lines.join('\n') }];
  if (hasPlan) {
    var actions = [
      { type: 'postback', label: '今日は外食（あとをずらす）', data: 'skip:' + t, displayText: '今日は外食' }
    ];
    var url = prop_('APP_URL');
    if (url) actions.push({ type: 'uri', label: '献立・ストックを見る', uri: url });
    msgs.push({ type: 'template', altText: '予定が変わったら押してね', template: { type: 'buttons', text: '予定が変わったら押してね', actions: actions } });
  }
  return msgs;
}

function openButton_(label) {
  var url = prop_('APP_URL');
  if (!url) return null;
  return { type: 'template', altText: label, template: { type: 'buttons', text: 'ページで見る・変える', actions: [{ type: 'uri', label: label, uri: url }] } };
}

function stockText_() {
  var t = today_();
  var c = cfg_();
  var active = readAll_('stock').filter(function (s) { return s.status === 'あり'; });
  if (!active.length) return '作り置きはありません';
  var frozen = active.filter(function (s) { return s.storage === '冷凍'; }).sort(function (a, b) { return Number(a.no) - Number(b.no); });
  var fridge = active.filter(function (s) { return s.storage !== '冷凍'; });
  var lines = [];
  if (fridge.length) {
    lines.push('🥡 冷蔵');
    var g = {};
    fridge.forEach(function (s) { (g[s.group] = g[s.group] || []).push(s); });
    Object.keys(g).forEach(function (k) {
      var s = g[k][0];
      lines.push('・' + s.name + (g[k].length > 1 ? ' ×' + g[k].length : '') + '（' + (diffDays_(s.made, t) + 1) + '日目）' + mark_(s, c, t));
    });
  }
  if (frozen.length) {
    lines.push('❄ 冷凍');
    frozen.forEach(function (s) { lines.push('・' + s.no + '番 ' + s.name + '（' + (diffDays_(s.made, t) + 1) + '日目）' + mark_(s, c, t)); });
  }
  return lines.join('\n');
}

function mark_(s, c, t) {
  var l = stockLevel_(s, c, t);
  return l === 'danger' ? ' 🔴' : l === 'warn' ? ' 🟡' : '';
}

function dishLabel_(d, stock, c, t) {
  var s = d.stockId && stock[d.stockId];
  if (!s) return d.name;
  var where = s.storage === '冷凍' ? '冷凍' + s.no + '番' : '作り置き';
  return d.name + '（' + where + '・' + (diffDays_(s.made, t) + 1) + '日目）';
}

function upcomingPlans_(from, n) {
  return readAll_('plan').map(planOut_)
    .filter(function (p) { return p.date >= from && p.date < addDays_(from, n); })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
}

function planLine_(p) {
  if (p.status === '外食') return md_(p.date) + ' 外食';
  if (p.status === 'なし') return md_(p.date) + ' 家で食べない';
  if (!p.dishes.length) return md_(p.date) + ' （まだ）';
  return md_(p.date) + ' ' + p.dishes.map(function (d) { return d.name; }).join('＋');
}

function linePush_(messages) {
  var token = prop_('LINE_TOKEN');
  var to = prop_('LINE_TO');
  if (!token || !to || !messages) return false;
  var r = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ to: to, messages: messages }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) { console.error('LINE push', r.getResponseCode(), r.getContentText()); return false; }
  return true;
}

function lineReply_(replyToken, messages) {
  var token = prop_('LINE_TOKEN');
  if (!token || !replyToken) return false;
  var r = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ replyToken: replyToken, messages: messages }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) { console.error('LINE reply', r.getResponseCode(), r.getContentText()); return false; }
  return true;
}

// ===== 作り置きの小道具 =====

function consume_(s, how, date) {
  s.status = how;
  s.done = date;
  s.thumb = ''; // シートを軽くするため（写真はドライブに残る）
  update_('stock', s);
}

function freeNumbers_(count) {
  var used = {};
  readAll_('stock').forEach(function (s) {
    if (s.status === 'あり' && s.storage === '冷凍' && s.no) used[Number(s.no)] = true;
  });
  var out = [];
  for (var n = 1; out.length < count; n++) if (!used[n]) out.push(n);
  return out;
}

function rememberDish_(name, made, count, storage) {
  var d = findBy_('dish', 'name', name);
  if (d) {
    if (count) { d.count = String((Number(d.count) || 0) + 1); d.lastCount = String(count); }
    if (made > (d.last || '')) d.last = made;
    d.lastStorage = storage;
    update_('dish', d);
  } else {
    append_('dish', { name: name, count: count ? '1' : '0', last: made, lastCount: String(count || 1), lastStorage: storage });
  }
}

function stockLevel_(s, c, t) {
  var age = diffDays_(s.made, t) + 1;
  var warn = s.storage === '冷凍' ? c.freezeWarn : c.fridgeWarn;
  var danger = s.storage === '冷凍' ? c.freezeDanger : c.fridgeDanger;
  return age >= danger ? 'danger' : age >= warn ? 'warn' : 'ok';
}

function stockOut_(s, c, t) {
  return {
    id: s.id, group: s.group, no: s.no, name: s.name, storage: s.storage, made: s.made,
    photo: s.photo, thumb: s.thumb, age: diffDays_(s.made, t) + 1, level: stockLevel_(s, c, t)
  };
}

function photoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('献立アプリの写真');
  props.setProperty('PHOTO_FOLDER', f.getId());
  return f;
}

function saveSuggestion_(s) {
  var props = PropertiesService.getScriptProperties();
  if (s) props.setProperty('SUGGESTION', s); else props.deleteProperty('SUGGESTION');
}

// ===== 献立の行 =====

function parseDishes_(v) {
  if (Array.isArray(v)) return v;
  try { var a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}

function planOut_(p) {
  return { date: p.date, status: p.status, dishes: parseDishes_(p.dishes), genre: p.genre, useBy: p.useBy, note: p.note };
}

function planMap_() {
  var m = {};
  readAll_('plan').forEach(function (p) { m[p.date] = planOut_(p); });
  return m;
}

function upsertPlan_(date, p) {
  var row = findBy_('plan', 'date', date) || { date: date };
  row.status = p.status;
  row.dishes = JSON.stringify(p.dishes || []);
  row.genre = p.genre || '';
  row.useBy = p.useBy || '';
  row.note = p.note || '';
  row.view = (p.dishes || []).map(function (d) { return d.name; }).join('＋');
  if (row._row) update_('plan', row); else append_('plan', row);
}

function offMap_() {
  var m = {};
  readAll_('off').forEach(function (o) { m[o.date] = o.kind; });
  return m;
}

// ===== 設定 =====

function cfg_() {
  var m = {};
  readAll_('config').forEach(function (r) { m[r.key] = r.value; });
  function num(k, d) { var v = Number(m[k]); return isFinite(v) && m[k] !== '' && m[k] != null ? v : d; }
  var effort = String(m['AIの深さ'] || 'medium').trim();
  return {
    fridgeWarn: num('冷蔵_注意', 3), fridgeDanger: num('冷蔵_危険', 4),
    freezeWarn: num('冷凍_注意', 21), freezeDanger: num('冷凍_危険', 30),
    morningHour: Math.max(0, Math.min(23, num('朝の通知', 7))),
    planWeekDay: String(m['献立を組む曜日'] || '土').trim().charAt(0),
    planHour: Math.max(0, Math.min(23, num('献立を組む時刻', 10))),
    planDays: Math.max(1, Math.min(14, num('何日分', 7))),
    prefs: String(m['好み'] || '').trim(),
    model: String(m['AIモデル'] || 'claude-haiku-5-5').trim(),
    effort: ['low', 'medium', 'high'].indexOf(effort) >= 0 ? effort : 'medium'
  };
}

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

// ===== シートの読み書き =====

function sh_(t) {
  var def = T[t];
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(def.sheet);
  if (!sh) {
    sh = ss.insertSheet(def.sheet);
    sh.getRange(1, 1, 1, def.cols.length).setValues([def.cols.map(function (c) { return c[1]; })]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readAll_(t) {
  var def = T[t];
  var sh = sh_(t);
  var n = sh.getLastRow();
  if (n < 2) return [];
  var vals = sh.getRange(2, 1, n - 1, def.cols.length).getValues();
  var out = [];
  vals.forEach(function (r, i) {
    if (r.every(function (v) { return v === '' || v === null; })) return;
    var o = { _row: i + 2 };
    def.cols.forEach(function (c, j) {
      var v = r[j];
      if (v instanceof Date) v = Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
      o[c[0]] = v === null || v === undefined ? '' : String(v);
    });
    out.push(o);
  });
  return out;
}

function rowValues_(t, o) {
  return T[t].cols.map(function (c) { var v = o[c[0]]; return v === undefined || v === null ? '' : String(v); });
}

function append_(t, o) {
  var sh = sh_(t);
  var row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, T[t].cols.length).setNumberFormat('@').setValues([rowValues_(t, o)]);
  o._row = row;
  return o;
}

function update_(t, o) {
  sh_(t).getRange(o._row, 1, 1, T[t].cols.length).setNumberFormat('@').setValues([rowValues_(t, o)]);
}

function deleteRow_(t, o) {
  sh_(t).deleteRow(o._row);
}

function findBy_(t, key, val) {
  var all = readAll_(t);
  for (var i = 0; i < all.length; i++) if (all[i][key] === String(val)) return all[i];
  return null;
}

function indexBy_(arr, key) {
  var m = {};
  arr.forEach(function (o) { m[o[key]] = o; });
  return m;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ===== 日付（'yyyy-MM-dd' の文字で扱う） =====

function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function ymd_(s) { var p = String(s).split('-'); return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }

function addDays_(s, n) { return new Date(ymd_(s) + n * 86400000).toISOString().slice(0, 10); }

function diffDays_(a, b) { return Math.round((ymd_(b) - ymd_(a)) / 86400000); }

function wd_(s) { return '日月火水木金土'.charAt(new Date(ymd_(s)).getUTCDay()); }

function md_(s) { var p = String(s).split('-'); return Number(p[1]) + '/' + Number(p[2]) + '(' + wd_(s) + ')'; }
