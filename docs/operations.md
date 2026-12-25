# 開発・運用メモ

作業の前に知っておきたいこと。新しく分かったことや、状況が変わったことがあれば更新する。

## デプロイ先

| 環境         | Convex デプロイ     | 画面                                 | 備考                                             |
| ------------ | ------------------- | ------------------------------------ | ------------------------------------------------ |
| 開発（dev）  | `rapid-falcon-985`  | ローカルの `next dev`（3000 番など） | `.env.local` の `CONVEX_DEPLOYMENT` で接続       |
| 本番（prod） | `next-scorpion-488` | Vercel → https://temora.lifecore.jp  | Vercel のビルドコマンドは `npm run build:deploy` |

- Convex のプロジェクト：チーム `sudo` の `temora`
- GitHub：`s-lifecore/temora`（private）。push と PR ごとに GitHub Actions（`.github/workflows/ci.yml`）で check とビルドを実行
- `main` に push すると Vercel が本番を自動でデプロイし、そのビルドの中で Convex の本番にも関数が反映される

## 環境変数

一覧と置き場所は README の「環境変数」と、手元の `.env.prod`（git 対象外）を参照。要点だけ：

- Vercel に置くのは `CONVEX_DEPLOY_KEY`（権限は `deployment:deploy` のみ）と、応援ボタンを出すなら `NEXT_PUBLIC_SUPPORT_URL`（https のみ）。ほかはすべて Convex 側
- dev と本番の Convex の環境変数は別物。片方に入れても、もう片方には入らない
- `AUTH_GOOGLE_CLIENT_ID` / `AUTH_GOOGLE_CLIENT_SECRET` は `convex/convex.config.ts` で必須と宣言している。**未設定だとデプロイ自体が失敗する**
- `AUTH_ALLOWED_ORIGINS` はポート番号まで含めて比較される。`http://localhost` では `http://localhost:3000` が通らない。未設定だと localhost（3000・3001・3100）だけが許可される
- Google のリダイレクト URI は環境ごとに登録が必要：`https://<デプロイ名>.convex.site/oauth/google/callback`

## 実際に踏んだ落とし穴

- **`Date.now()` を描画中に使わない**：`cacheComponents` が有効なので、事前生成の時点の時刻で固定されてしまい、Next.js が警告を出す。時刻に依存する初期値は、ログイン後にだけ表示される部品の中など、ブラウザで初めて描画される場所で計算する
- **Next.js 16 は学習データと API が違うことがある**：コードを書く前に `node_modules/next/dist/docs/` の該当ページを読む（`AGENTS.md` 参照）
- **Convex Auth は 2.x（コンポーネント方式）**：古い Convex Auth の書き方（`convexAuth()` など）とは違う。`node_modules/@convex-dev/auth/src` のコメントが一番正確
- **AI が記号に名前を付けて返すことがある**：`I1` ではなく `I1 学食の混雑予報` のように返ってくるので、記号部分だけを取り出して照合している（`convex/ai.ts` の `symbol`）
- **画面に仕組みの話を出さない**：モデル名・「サーバーで実行」・利用上限・AI の生のエラー文は表示しない。生のエラーは Convex のログで確認する

- **`globals.css` を変えても dev サーバーに反映されないことがある**：Tailwind の turbopack ローダーが古い CSS を出し続けることがあった。見た目がおかしいときは、dev サーバーを再起動する（`.next` を消してから起動すると確実）。確認だけなら `npm run build && npx next start -p 3200` の本番ビルドで見る
- **未 push のコードのコミットがあるときに、ドキュメントだけ push しない**：push は手元のコミットをまとめて送るので、コードも一緒に上がってしまう。コードに影響する変更の push は確認が必要（CLAUDE.md）なので、その場合はドキュメントの push も確認をとってから行う

## SEO と共有画像

- サイトの URL は `src/lib/site.ts`（既定は https://temora.lifecore.jp、`NEXT_PUBLIC_SITE_URL` で上書き可・任意）。タイトル・説明・Open Graph・X のカードは `src/app/layout.tsx`
- `robots.txt`（`src/app/robots.ts`）：会議（`/r/`）は **robots.txt では止めず、noindex（メタと `X-Robots-Tag`）で検索から外す**。止めると noindex が読まれず、X などの共有カードも出なくなる。AI のクローラーだけ `/r/` を禁止
- `openGraph` をページ側で書くと、親の設定が画像ごと消える。`src/lib/site.ts` の `OPEN_GRAPH` を展開して使う
- 招待リンクの共有カードに、会議の題名や案は出さない
- `sitemap.xml`（`src/app/sitemap.ts`）：トップと応援ページ。公開ページを増やしたら追加する
- 共有画像（OG 画像）：`src/app/og-image.tsx` で生成。文言は `src/app/og-text.ts`。**文言を変えたら `npm run og:font` で、画像用のフォント（使う文字だけを抜き出した Zen Maru Gothic）を作り直す**。フォントにない文字（例: ✕）は描画されないので、記号は図形で描く
- スマホのホーム画面用アイコンは `src/app/apple-icon.tsx`

## 規約・お問い合わせ・削除

- 利用規約 `/terms`、プライバシーポリシー `/privacy`、お問い合わせ `/contact`。運営者名は `src/lib/site.ts` の `OPERATOR`
- **扱う情報・外部サービス・解析ツールを増やしたら、プライバシーポリシーも直す**
- お問い合わせは Convex の `inquiries` テーブルに保存し、管理画面 `/admin` で読む。Discord には届いたことと種別だけを送る（`CONTACT_DISCORD_WEBHOOK_URL`）
- 管理画面のログインは二段階：Google ログイン（`ADMIN_EMAILS` にあるアドレスだけ。カンマ区切り）→ Discord に届く6桁の確認コード（送り先は `ADMIN_CODE_DISCORD_WEBHOOK_URL`。通知用とは別の、管理者だけが見られるチャンネルにする。10分で失効、5回まで、12時間有効）。どちらの環境変数が欠けても入れない。どこからもリンクしていない
- 管理画面の数字は `dailyStats` に日ごとの件数だけを足していく（`convex/stats.ts`）。会議やアカウントとは結び付けないので、会議を削除しても数字は残る。記録を始める前の分は数えられない
- 各項目の「i」で出る説明は `src/app/admin/help.ts` にまとめてある。数え方を変えたら、説明も直す
- AI のトークン数と費用の目安も `dailyStats` に残す（`ai:…`）。応答が途中で切れた・断られた分も課金されるので数える。単価は `src/lib/ai-cost.ts` にあり、**`AI_MODEL` を変えるときや料金改定のときは単価も直す**（登録のないモデルは回数だけ記録する）。正しい請求額は Anthropic Console で見る
- 上限に当たったときは、例外ではなく `{ limited }` を返す。Convex は例外を投げると記録まで巻き戻すため。画面側は `unwrap`（`src/lib/client.ts`）で例外に直す
- 送信の上限：同じ宛先から1時間3件、全体で1時間20件（`convex/contact.ts`）
- 「氏名と住所は求めに応じて遅滞なく答える」と書いているので、種別「個人情報について」には必ず対応する
- 毎日 0:10 ごろ（日本時間）に `convex/crons.ts` が期限を過ぎたものを削除する。会議は決定日（決まらなければ最後の締切）から90日、お問い合わせは対応済みから1年。**消えたデータは戻せない**。期限のない古いデータは、最初の実行の日から数え始める。1日に処理するのは種類ごとに500件まで
- 期限は `rooms.expiresAt` に入る。会議の段階を変える処理を足すときは、期限の更新も忘れない。日数を短くすると規約とプライバシーポリシーの変更も必要
- マイページ（`/me`）で、自分が作った会議をどの端末からでもホストとして開ける。本人のログインかを確かめて、端末ごとに新しい鍵（`hostKeys`、1会議10個まで）を渡す。`npx convex run rooms:createForTest` で作った会議は持ち主がいないので出ない
- 会議はホストが、アカウントは本人が画面から削除できる。**会議に関わるテーブルを増やしたら `convex/model.ts` の `deleteRoom` にも足す**

## セキュリティヘッダー

- CSP などは `src/lib/security-headers.ts`（`next.config.ts` で適用）。**外部のスクリプト・画像・通信先（Stripe・解析など）を足すときは、ここに追加しないとブラウザで止められる**
- 通信先の Convex は、ビルド時の `NEXT_PUBLIC_CONVEX_URL` から決まる

## テストと確認

- `npm run check`：型チェック・lint・フォーマット・テスト（通ったら自動でコミットする）
- `npm run smoke -- 4 split`：dev デプロイで一連の流れを通す。**本物の AI を呼ぶので少し費用がかかる**（Haiku で1回1円前後）
- AI が止まったときの動きを試すには、dev で `AI_DAILY_LIMIT` を一時的に `0` にする。終わったら必ず `npx convex env remove AI_DAILY_LIMIT` で戻す
- テストで dev デプロイに残ったデータは、各テーブルを空の JSONL で置き換えて消す（`npx convex import --table <名前> --replace -y empty.jsonl`）。対象：`votes` `feedback` `marks` `ideas` `members` `rooms`（必要なら `aiUsage`）

## 費用と上限

- 判定は Claude Haiku 5.5（1回約0.15円）。会議1つあたり、やり直しを含めても1円前後
- 上限：アカウントごとに1日3会議、1会議あたり「AI で型にそろえる」30回・判定と改訂10回（`src/lib/plans.ts`）、サイト全体で1日300回の AI 呼び出し（`AI_DAILY_LIMIT`）
- 今の AI 費用はすべて運営（開発者）の負担

## まだ終わっていないこと・確認待ち

- **課金の前に必要なこと**の一覧は [billing-readiness.md](billing-readiness.md)
- **dev の `ANTHROPIC_API_KEY` が無効**（2026-12-25 に 401 を確認）。`npm run smoke` と `aiEval:compare` が動かない。本番のキーも要確認
- 案と軸が多い会議は、判定の出力が上限（16,000トークン）に入りきらず失敗する。キーを直したら実測して対応する
- Anthropic Console で月の利用額の上限を設定する（開発者が行う）
- dev の Google ログインの値が仮のまま。本番と同じ OAuth クライアントを使い、リダイレクト URI に `https://rapid-falcon-985.convex.site/oauth/google/callback` を追加して、dev にも ID とシークレットを入れる
- 料金プランは検討中（[pricing-ideas.md](pricing-ideas.md)）。個人プランと法人・団体プランに分ける案を試作（`/pricing`）に反映済み。課金そのものは未実装
- 試してもらう計画（[trial-plan.md](trial-plan.md)）は未着手
- 課金を始めるときは、決済を実装 → `src/lib/pricing.ts` の `PRICING_DRAFT` を false → `src/lib/legal.ts` の【未定】と規約の第10条を直す → Vercel に `NEXT_PUBLIC_BILLING_ENABLED=1` を入れて再デプロイ、の順。残りがあるとビルドが止まり、いまの本番がそのまま残る
- 応援（寄付）の受け先サービスが未定。決まったら `NEXT_PUBLIC_SUPPORT_URL` を Vercel に設定して再デプロイする
- 税金まわりの「要確認」の項目（[tax-notes.md](tax-notes.md)）

## 関連ドキュメント

- [decisions.md](decisions.md)：決めたことと理由
- [prototypes.md](prototypes.md)：試作・開発環境のみのもの
- [billing-readiness.md](billing-readiness.md)：課金を始める前の点検
- [model-eval.md](model-eval.md)：判定モデルの比較
- [db-choice.md](db-choice.md)：Convex を選んだ理由
