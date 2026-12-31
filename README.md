# 家計・資産管理（moneysimulater）

個人の家計・資産と、夫婦の共有資産を一元管理するスマートフォン向け Web アプリ（PWA）。設計は [docs/DESIGN.md](docs/DESIGN.md)。

## Firebase の準備（初回のみ）

1. [Firebase コンソール](https://console.firebase.google.com/)でプロジェクトを作成し、**Blaze プラン**にする（Cloud Functions・Scheduler・Storage に必要）。使いすぎ防止に予算アラートの設定を推奨。
2. **Authentication** で Google ログインを有効にする。
3. **Firestore Database** を本番モード・`asia-northeast1`（東京）で作成する。
4. **Storage** を有効にする（既定のバケットをバックアップの保存先に使う）。
5. プロジェクトの設定で **ウェブアプリ** を追加し、表示された値を `.env.local` に記入する。

```sh
npm install && npm --prefix functions install
cp .env.example .env.local   # 値を記入
npx firebase login
npx firebase use --add       # 作成したプロジェクトを選ぶ
npm run deploy
```

6. **利用者を登録する**：Firestore Database の「データ」で、コレクション `allowedUsers` を作り、**ドキュメント ID に自分の Gmail アドレス（小文字）** を入れて保存する（フィールドは空でよい）。登録するまで、自分を含め誰も利用できない。このリポジトリは公開されているため、メールアドレスはコードに書かないこと。

`VITE_FIREBASE_AUTH_DOMAIN` は、公開する URL のドメイン（例：`<プロジェクトID>.web.app`）にする。iPhone でポップアップが使えないときのログイン（リダイレクト方式）に必要。その場合は Google Cloud コンソールの OAuth クライアントで、承認済みのリダイレクト URI に `https://<プロジェクトID>.web.app/__/auth/handler` を追加する。

公開後、iPhone の Safari で開き、共有 →「ホーム画面に追加」。

## 開発

```sh
npm run emulators       # Firebase エミュレーター（Java 25 以上が必要）
npm run emulators:allow # 別のターミナルで。擬似ユーザーの利用を許可
npm run dev:emulator    # 別のターミナルで。ログインは擬似ユーザー
```

| コマンド | 内容 |
|---|---|
| `npm test` | 計算ロジックの単体テスト |
| `npm run test:emulator` | Security Rules とバックアップ・復元 |
| `npm run test:e2e` | 画面操作による全機能の確認。`e2e/screenshots/` に全画面を保存（初回は `npx playwright install chromium`） |
| `npm run typecheck` | 型検査 |

## バックアップと復元

- 毎日 03:00 に自動保存。30 日分を保持する。
- アプリの「その他」→「データのバックアップ」で成功・失敗を確認、「データの復元」で戻せる。復元の直前に、その時点の状態を自動で退避する。
- アプリが使えない場合は、Storage の `backups/<uid>/<id>.json` に全データが JSON で残っている。
- プロジェクト全体の障害にも備えるなら、Firestore 標準のバックアップを併用する：
  `gcloud firestore backups schedules create --database='(default)' --recurrence=weekly --day-of-week=SUN --retention=8w`
