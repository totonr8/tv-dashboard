# あさの ダッシュボード（テレビ用）

テレビ（BRAVIA / Android TV）のブラウザで開く、朝の情報まとめ画面です。
1920×1080 で作ってあり、画面の大きさに合わせて自動で拡大・縮小します。

| 表示 | どこから |
|---|---|
| 天気・気温・グラフ・週間・自転車・かさ・服装・風 | Open-Meteo（無料・登録なし） |
| 黄砂 | Open-Meteo 大気質（dust） |
| 電車・ニュース・注意報 | Google Apps Script（下の手順2）経由で Yahoo!路線情報 / Yahoo!ニュースRSS / 気象庁 |

## ためし表示

- `index.html?demo=1` … サンプルデータで表示
- `&date=2027-03-31T07:10` … 日付と時刻をずらして表示（季節・行事の確認用）
- `&season=summer` `&weather=rain` `&event=halloween` … 背景を強制

## 手順1：GitHub Pages で公開する

1. 個人の GitHub で **Public** のリポジトリを作る（例：`tv-dashboard`）
2. このフォルダの中身（`index.html` `style.css` `js/` など）をアップロード
   （リポジトリ画面の「Add file → Upload files」にドラッグ＆ドロップでOK）
3. リポジトリの Settings → Pages → Branch を `main` / `(root)` にして Save
4. 数分で `https://ユーザー名.github.io/tv-dashboard/` で見られるようになる

> Public なので、誕生日はファイルに書かず、URLの最後に `?bd=3-31` をつけて開きます。

## 手順2：電車・ニュース用の中つぎ（Google Apps Script）

1. https://script.google.com で「新しいプロジェクト」
2. `gas/Code.gs` の中身を全部貼りつけて保存
3. 関数 `test` を選んで「実行」→ 権限を許可 → ログに電車とニュースが出ればOK
4. 「デプロイ → 新しいデプロイ → 種類：ウェブアプリ」
   - 実行ユーザー：自分 ／ アクセスできるユーザー：全員
5. 出てきた URL（`https://script.google.com/macros/s/…/exec`）を
   `js/config.js` の `gasUrl` に貼る（または URL に `&gas=…` でつける）

## 手順3：テレビで開く

テレビで開くURL：

```
https://ユーザー名.github.io/tv-dashboard/?bd=3-31
```

- Google Play からブラウザアプリ（例：TV Bro、Fully Kiosk Browser）を入れて、このURLを開く／ホームに置く
- 電源オンで自動表示させる方法は、テレビの設定と相性があるので一緒に試す

## YouTube ボタン

右下の小さい赤いボタン。リモコンの **↓** でえらぶと大きくなり、**決定** で YouTube アプリをひらく。**↑** でもとにもどる。
（ブラウザアプリによってはアプリを開けないことがあり、そのときは YouTube のサイトをひらく）

## iPhone ウィジェット（Scriptable）

1. App Store で **Scriptable**（無料）を入れる
2. Safari で https://raw.githubusercontent.com/totonr8/tv-dashboard/main/widget/asa-widget.js を開き、全部選んでコピー
3. Scriptable を開く → 右上の **＋** → 貼りつけ → 上の名前を「あさ」にして **Done**
4. 一回 ▶ を押して、天気が出るか確認（はじめて動かすときに通信の許可が出たら「許可」）
5. ホーム画面を長押し → 左上の **＋** → **Scriptable** → 好きな大きさ（小・中・大）を追加
6. 追加したウィジェットを長押し → **ウィジェットを編集** → **Script** で「あさ」を選ぶ

- 19時をすぎると「あした」の予報になる
- ウィジェットをタップすると、このダッシュボードがひらく
- 更新のタイミングは iPhone が決める（だいたい 15〜30分ごと）

## 設定（js/config.js）

場所（緯度経度）、気温差の色づけ（`tempGap`）、自転車の時間（`bikeHours`）、雨とみなす目安など。

## 判定ルール（かんたんメモ）

- 自転車：8時台・17時台に 降水量0.3mm以上 か 降水確率60%以上 か 雨/雪/雷の予報 なら ×（くもりはOK）
- かさ：雨の時間なし → いらない ／ 6時間以上 か 1日10mm以上 → おおきい傘 ／ それ以外 → おりたたみ傘
- 服装：最高気温 25°↑はんそで、20°↑ながそで、15°↑うすいうわぎ、10°↑セーター、5°↑コート、それ未満 コート＋てぶくろ
- 風：最大風速10m/s以上 か 強風注意報で「つよい！」
- 黄砂：dust 30µg/m³以上「すこし」、80以上「おおい！」（目安）
- 大雨アイコン：1時間20mm以上 か 大雨注意報、もうしょ日：35°以上
