# 家計・資産管理（moneysimulater）

個人の家計・資産と、夫婦の共有資産を一元管理するスマートフォン向け Web アプリ（PWA）。設計は [docs/DESIGN.md](docs/DESIGN.md)。

## Firebase の準備（初回のみ）

1. [Firebase コンソール](https://console.firebase.google.com/)でプロジェクトを作成する（無料の Spark プランのままでよい）。
2. **Authentication** で Google ログインを有効にする。
3. **Firestore Database** を本番モード・`asia-northeast1`（東京）で作成する。
4. プロジェクトの設定で **ウェブアプリ** を追加し、表示された値を `.env.local` に記入する。

```sh
npm install
cp .env.example .env.local   # 値を記入
npx firebase login
npx firebase use --add       # 作成したプロジェクトを選ぶ
npm run deploy
```

5. **利用者を登録する**：Firestore Database の「データ」で、コレクション `allowedUsers` を作り、**ドキュメント ID に自分の Gmail アドレス（小文字）** を入れて保存する（フィールドは空でよい）。登録するまで、自分を含め誰も利用できない。このリポジトリは公開されているため、メールアドレスはコードに書かないこと。

`VITE_FIREBASE_AUTH_DOMAIN` は表示された値（`<プロジェクトID>.firebaseapp.com`）のまま使い、アプリも **`https://<プロジェクトID>.firebaseapp.com`** で開く。両者のドメインが揃うため、iPhone でのログインに追加設定が要らない（`.web.app` でも開けるが、ログイン方式によっては失敗する）。

公開後、iPhone の Safari で開き、共有 →「ホーム画面に追加」。

## パソコンなしで公開する（GitHub Actions）

Firebase コンソールの「プロジェクトの設定」→「サービス アカウント」で秘密鍵を生成し、JSON の中身を GitHub の Settings → Secrets and variables → Actions に `FIREBASE_SERVICE_ACCOUNT` という名前で登録する。以後、`main` か作業ブランチへのプッシュで自動的に公開される。鍵はリポジトリにもチャットにも貼らないこと。

## 開発

```sh
npm run emulators       # Firebase エミュレーター（Java 25 以上が必要）
npm run emulators:allow # 別のターミナルで。擬似ユーザーの利用を許可
npm run dev:emulator    # 別のターミナルで。ログインは擬似ユーザー
```

| コマンド | 内容 |
|---|---|
| `npm test` | 計算ロジックの単体テスト |
| `npm run test:emulator` | Security Rules |
| `npm run test:e2e` | 画面操作による全機能の確認。`e2e/screenshots/` に全画面を保存（初回は `npx playwright install chromium`） |
| `npm run typecheck` | 型検査 |
