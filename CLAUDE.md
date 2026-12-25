* npm run check が通り次第、自動でコミットをすること
* コードに影響が出ない変更（ドキュメントなど）は、確認なしでコミット・push してよい
* コードに影響する変更を push する際は、ユーザーに確認をとること
* 大きな修正が入った場合はユーザーに確認をとること
* かならず脆弱性対策をすること
* 課金プランについては、じっくり考え、必要に応じた対応をとること
* そのほか、開発環境のみで動作するものがあれば確認をとること
* 作業を始める前に、docs/prototypes.md（試作・開発環境のみのもの）を必ず確認すること。試作を追加・変更・削除したら、このファイルも更新すること
* 作業を始める前に、docs/operations.md（デプロイ先・環境変数・落とし穴・未完了の作業）を必ず確認すること。新しく分かったことや状況の変化があれば更新すること

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
