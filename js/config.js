/* ここだけ書きかえれば設定を変えられます */
window.CONFIG = {
  // 天気をとる場所は なかつぎ（GAS）の「スクリプト プロパティ」に入れています（ここには書かない）。
  // なかつぎから とれないときだけ、この場所（京都市役所のあたり）を つかいます。
  fallbackLoc: { lat: 35.0116, lon: 135.7681 },

  // Google Apps Script のURL（電車・ニュース・注意報）。README の手順で作ったURLを貼る。
  // 空のままだと、電車とニュースは「せってい まだ」と表示されます。
  gasUrl: 'https://script.google.com/macros/s/AKfycbyH3unGuG35ldc7bVOK1W_pOC8Lrjcp5B_TJgVpwiRIwvi0HIEr8ZOBdn3BW-M/exec',

  // おたんじょうび（月-日）。公開リポジトリに書かないよう、ふだんは空にして
  // テレビで開くURLの最後に ?bd=1-15 のようにつけます。
  birthday: '',

  // 週間天気で「きょうより N°以上 あたたかい／さむい」日に色をつける N
  tempGap: 3,

  // 自転車の送り・お迎えの時間（この時間帯に雨・雪なら ×）
  bikeHours: [8, 17],

  // 雨とみなす目安
  wetPrecipMm: 0.3, // 1時間の降水量（mm）がこれ以上
  wetPop: 60,       // または降水確率（%）がこれ以上

  // 更新の間隔（分）
  weatherEveryMin: 30,
  relayEveryMin: 5
};
