# TORIBO Contest

TORIBO Contest is an Online Speed-Solving Competition organized by [Tribox Inc](http://tribox.com).
The application is based on [Play Framework](https://www.playframework.com) and [Firebase](https://www.firebase.com).

URL: https://contest.tribox.com/


## Requirements

* Docker
* Docker Compose
* Node.js v20
* [TNoodle](https://github.com/thewca/tnoodle) v1.3.1
* [Sarumawashi](https://github.com/kotarot/Sarumawashi)
* wca-importer
* [PHPMailer](https://github.com/PHPMailer/PHPMailer) is needed in the `contestmanager` directory.


## Setup

### アプリケーションの設定

Play Framework 版:
```bash
cp conf/prod.conf.sample conf/prod.conf
# and please edit conf/prod.conf
```

Python 版:
```bash
cp .env.example .env
# and edit .env
```

管理用:
```bash
cd contestmanager

# Install required node modules
npm install

cp config.sample.js config.js
# and please edit contestmanager/config.js

cp send-email-config.sample.php send-email-config.php
# and please edit contestmanager/send-email-config.php
```

Firebase Admin SDK サービスアカウントの秘密鍵をダウンロードして `contestmanager/secret/serviceAccountKey.json` に保存する。

### データベースの用意
```bash
TODO
```


## Run

### アプリケーションサーバ起動 (Play Framework 版)

#### 開発

```bash
activator run -Dconfig.resource=dev.conf
```

#### 本番

本番サーバでは、cron で定期的にチェック＆再起動のスクリプトが実行されるため、
まず1つ目のコマンドでコンパイルして，次に2つ目のコマンドでプロセスを落とす。
すると、あとは放置してればそのうち play が再起動する。  
本当はコンパイル済みのjarをデプロイしたいけど、まだできてない。

```bash
activator clean stage
./play-kill.sh
```

### アプリケーションサーバ起動 (Python 版)

```bash
docker compose up -d --build
```

ログを確認する:
```bash
docker compose logs -f

# appのみ、schedulerのみ
docker compose logs -f app
docker compose logs -f scheduler
```

起動したDockerコンテナにログインする:
```bash
docker exec -it tribox-contest-app /bin/bash
```

### 検証環境へのデプロイ

URL: https://contest-stg.tribox.com

Firebase: `tribox-contest-dev`

`python-stg` ブランチにマージすると、GitHub Actions が検証環境へ自動でデプロイする。Actionsの画面から手動実行することも可能。

接続先のサーバー、ユーザー名、リポジトリの場所、SSH 鍵は、GitHub の Environment `staging` の Secrets に登録してある。

### :alarm_clock: 1週間に1回 -- 日曜日午後9時 (JST) 自動実行

#### inProgress 更新

inProgressのコンテストを書き換える。
毎週日曜日の午後9時0分0.001秒に実行すればよいが、実行時刻に合わせるだけなのでいつでも好きなだけ実行して大丈夫。
```bash
node contestmanager/update-inprogress.js --tweet
```
* `--tweet` オプションで、コンテスト開始告知をツイートする。

#### 結果集計

結果の集計をする。
```bash
node contestmanager/collect-results.js --contest=2016121 --check --checkfmc --resetlottery --lottery --triboxteam --tweet
node contestmanager/collect-results.js --lastcontest --check --checkfmc --resetlottery --lottery --triboxteam --tweet
```
* `--contest` オプションは指定したコンテストの結果を集計する。
* 代わりに `--lastcontest` を指定した場合は、inProgress.lastContest のコンテストが対象となる。
* `--check` はFMC以外の競技の結果 (average または best) を再計算して上書きする。
* `--checkfmc` はFMC競技の解答を解析して結果を上書きする。
* `--resetlottery` は当選者をリセットする。
* `--lottery` を指定した場合は、当選ポイント抽選して、該当者をfirebaseに書き込む。さらにポイント加算対象者をMySQLに待ちレコードとして保存する。ここでは実際にポイント加算はされない。
* `--lotteryall=333` を (`--lottery` の代わりに) 指定した場合は、認証アカウントの333の全競技者に対して当選ポイントを記録する。333以外は抽選になる。`--lottery` オプションと同様に、ポイント加算対象者をMySQLに待ちレコードとして保存する。ここでは実際にポイント加算はされない。このオプションは、これまで「初回コンテストで全員当選にするため」、「通算100回目のコンテスト (2018H1 21節) で333ストア連携全員当選にするため」、「2019H2 24節 クリスマス」、「2020H1 14節, 15節」、「2020H2 1節」、「2020年末てこ入れ月間」で使用した。
* ~~`--lottery444` を (`--lottery` の代わりに) 指定した場合は、認証アカウントの444の全競技者に対して当選ポイントを記録する。444以外は抽選。上のオプションと同様に、ポイント加算対象者をMySQLに待ちレコードとして保存する。ここでは実際にポイント加算はされない。このオプションは、これまで「2020H2 7」で使用した。~~ `--lotteryall` オプションに引数を与える仕様にしたため廃止された。
* `--triboxteam` は契約アカウントにポイントを与える。ポイント加算対象者をMySQLに待ちレコードとして保存する。ここでは実際にポイント加算はされない。
* `--tweet` オプションは付けると結果をツイートする。

#### ポイント進呈

ポイント進呈する。
```bash
node contestmanager/append-points.js
```
上の `collect-results.js` スクリプトを実行して該当者を待ちレコードに記録した後に実行する。
本当に対象者が正しいことを目視で確認した後、このスクリプトを実行して実際に抽選ポイントをストアポイントに加算する。

2019年1月から: 自動で実行して事後にチェックすることにした。

### :alarm_clock: 1週間に1回 -- 土曜日午後9時 (JST) 自動実行

#### リマインダ

24時間後にコンテスト終了するというリマインダ。
```bash
node contestmanager/reminder.js
```

### :alarm_clock: 1週間に1回 -- 日曜日午後9時 (JST) 以降に手動実行 (※自動化するまで手動実行する)

Adminアカウントでログインして、最新コンテストの結果を確認する。Adminアカウントでログインしないと「集計中」ステータスとなり、結果が閲覧できない。
結果が問題なければ次のスクリプトを実行し、結果ページを集計中から公開にする。
```bash
node contestmanager/publish-result.js --contest=2023101
node contestmanager/publish-result.js --contest=2023101 --unpublish  # 公開したコンテスト結果を非公開にする場合
```

スクリプトではなく手動でデータを操作する場合は、以下のようにデータを変更する。
```bash
$.contests.<contest_id>.resultsStatus = "public"
```

参考: Adminアカウントにするには以下のデータを設定する。
```bash
$.usersecrets.<UID>.isAdmin = true
$.usersecrets.<UID>.adminToken = "****"
```

### :alarm_clock: 1か月に1回 -- 月はじめに実行 (これはcron化したい)

#### バックアップのアーカイブ

例えば、今が2019年2月の月はじめだとする。1月分のバックアップのアーカイブを作成する。
```bash
mkdir backup.archives/201901
mv backup/tribox-contest-curl.201901* backup.archives/201901/
cd backup.archives
tar czf 201901.tar.gz 201901
rm -rf 201901
```

### :alarm_clock: 半年に1回程度 -- 実行

一応、シーズン開始の少し前に実行する想定だが、いつやっても大丈夫。

まず、`contestmanager/config.js` の `TNOODLE_HOST` に設定したサーバーで TNoodle v1.3.1 を立ち上げる。`create-season.js` と `generate-fmcimages.js` はこのバージョンの API を使う。
```bash
java -jar TNoodle-WCA-1.3.1.jar --nobrowser --noiconbar
```

2027年前半期 (20271) を作成する前に、次の準備を一度だけ行う。先に `src/` をデプロイしておくこと。

`contestmanager/config.js` の `NUM_LOTTERY_EVENT` に `'efto': 6` を追加する。

FTO を追加し、種目の並び順を設定して、3x3x3 目隠しの試技数を 5 に変更する。それより前の節の 3x3x3 目隠しは `src/app.py` の `BF_BO5_FROM` により 3 回のまま扱われる。
```bash
node contestmanager/add-fto.js
node contestmanager/set-eventspriorities.js
node contestmanager/set-bf-bo5.js
```

スクランブルデータ生成して、firebaseデータベースに書き込む。
引数は、シーズン。例えば、20161 (2016年前半期)、20162 (2016年後半期)、20171 (2017年前半期)、......
```bash
node --max-old-space-size=3000 contestmanager/create-season.js 20162
node --max-old-space-size=3000 contestmanager/generate-fmcimages.js -s 20162
```
`generate-fmcimages.js` はアプリを動かしているサーバーで実行する。画像は実行したサーバーの `src/public/333fm/` に保存される。

※ `create-season.js` の中でresultsのスナップショットを取得するので `--max-old-space-size` でヒープサイズを上げておく必要がある（根本を直したい）。

また、`app/views/index.scala.html` と `app/views/user.scala.html` と `app/views/ranking.scala.html` を変更して、シーズンリンク用のボタンを付ける。

編集後、再コンパイル (jarの再生成) が必要。

#### 皆勤賞ポイント進呈

次のコマンドを実行して `kaikin` テーブルの内容をチェックする。
```bash
node --max-old-space-size=3000 contestmanager/tabulate-kaikin.js --season=20162
```

よければ、次のコマンドでポイント加算とメール送信。
```bash
node contestmanager/append-kaikin.js
```

#### 入賞賞金ポイント進呈

次のコマンドを実行して `winners` テーブルの内容をチェックする。
```bash
node --max-old-space-size=3000 contestmanager/tabulate-winners.js --season=20162
```

よければ、次のコマンドでポイント加算とメール送信。
```bash
node contestmanager/append-winners.js
```


### :alarm_clock: 不定期 -- 必要時に実行する

#### ビデオボーナス

ビデオボーナス節に設定したい節は、`$.contests.<contest_id>.videoBonusStatus` のステータス文字列を `checking` に設定する。
ビデオチェックが完了したらこの項目を `done` に設定する。

ビデオボーナスのポイントは、`$.results.<contest_id>.<event_id>.<user_id>.seasonPointVideoBonus` に数値を設定する。

#### 参加済み人数の更新

参加済み人数を表示するために、適当な間隔でポーリングする。カウント結果はfirebaseデータベースに書き込まれる。
```bash
node contestmanager/count-participants.js --inprogress --save
```

#### WCAデータベースインポートとWCA APPの更新
wca-importer を用いる。
```bash
php -f /path/to/wca-importer/import.php
node contestmanager/update-wcaapp.js
```

#### 種目を追加する

##### 種目が追加されたシーズンが開始するまでに

(1) `contestmanager/add-XXX.js` を作成して、種目追加スクリプトを用意する。  
(2) (1) を実行する。  
(3) `contestmanager/create-season.js` のデフォルトの競技を変更（追加）する。  
(4) `app/controllers/ContestController.scala` のパズルのカテゴリを変更（追加）する。  
(5) `contestmanager/create-season.js` を実行する（詳細なやり方は上の方に書いてある）。  
(6) `app/views/about.scala.html` の追加種目部分を編集する。  
(7) `contestmanager/config.js` (sampleも) の当選者数を設定する。  

##### 種目が追加されたシーズンが終了するまでに

(8) `contestmanager/tabulate-winners.js` に入賞ポイントを設定する。  


## Abuse 関係

#### ユーザーを凍結する（BAN）

(1) 対象ユーザー名に対して、次のコマンドを実行 `node contestmanager/ban-user.js --username=kotarot`  
(1)' 凍結を解除する場合は、次のコマンド `node contestmanager/ban-user.js --username=kotarot --unban`  

※スクリプトを使用せずに手動で実施する場合は、以下の手順を実施する。

(i) Firebase の Database で `users.<UID>.isSuspended` を `true` に設定する。  
(ii) Firebase の Authentication で「アカウントを無効にする」を設定する (忘れがちなので注意！)。  

#### ユーザーを削除する（論理削除）

※ユーザーを削除するケースはあまりないので、手動で実施する。

(1) Firebase の Database で `users.<UID>.isDeleted` を `true` に設定する。  
(2) Firebase の Authentication で「アカウントを無効にする」を設定する (忘れがちなので注意！)。  

#### 記録を削除する

(1) 次のコマンドで dryrun して削除対象を確認。例: `node contestmanager/delete-record.js --contest=2018120 --username=kotarot --event=333fm --dryrun`  
(2) (1)の dryrun オプションだけを外して、記録削除＆メール送信＆削除履歴をログに保存。  
(3) 次のコマンドでランキング再集計する。例: `node contestmanager/collect-results.js --contest=2018120 --check --checkfmc`  
(3)' ランキング再集計時に優勝者のツイートを同時にする場合。例: `node contestmanager/collect-results.js --contest=2018120 --check --checkfmc --tweet`  


## Crontab example

```
################################
# TORIBO Contest
################################

# Play application
*/1 * * * * /path/to/contestapp/play-start.sh

# Update inProgress contest and results
0 21 * * 0 /usr/bin/node /path/to/contestapp/contestmanager/update-inprogress.js --tweet > /path/to/contestapp/logs/update-inprogress.`date +\%Y\%m\%d`.stdout.log 2> /path/to/contestapp/logs/update-inprogress.`date +\%Y\%m\%d`.stderr.log && /usr/bin/node /path/to/contestapp/contestmanager/collect-results.js --lastcontest --check --checkfmc --resetlottery --lottery --tweet > /path/to/contestapp/logs/collect-results.`date +\%Y\%m\%d`.stdout.log 2> /path/to/contestapp/logs/collect-results.`date +\%Y\%m\%d`.stderr.log

# Reminder
0 21 * * 6 /usr/bin/node /path/to/contestapp/contestmanager/reminder.js > /path/to/contestapp/logs/reminder.`date +\%Y\%m\%d`.stdout.log 2> /path/to/contestapp/logs/reminder.`date +\%Y\%m\%d`.stderr.log

# Count participants
5,15,25,35,45,55 * * * * /usr/bin/node /path/to/contestapp/contestmanager/count-participants.js --inprogress -save

# Points
2 22 * * 0 /usr/bin/node /path/to/contestapp/contestmanager/append-points.js

# Backup
2 0 * * * curl "https://##firebaseapp##.firebaseio.com//.json?print=pretty&auth=##AUTHTOKEN##" -o /path/to/contestapp/backup/contestapp-curl.`date +\%Y\%m\%d`.json
# Backup (古い)
#2 0 * * * /usr/bin/node /path/to/contestapp/contestmanager/backup.js > /path/to/contestapp/logs/backup.`date +\%Y\%m\%d`.stdout.log 2> /path/to/contestapp/logs/backup.`date +\%Y\%m\%d`.stderr.log

# Force verify
5 0 * * * /usr/bin/node /path/to/contestapp/contestmanager/force-verify.js > /path/to/contestapp/logs/force-verify.`date +\%Y\%m\%d`.stdout.log 2> /path/to/contestapp/logs/force-verify.`date +\%Y\%m\%d`.stderr.log
```
