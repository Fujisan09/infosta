# NPO法人 情報ステーション

このリポジトリはGitHub Pagesに配信する公開用ページです。

- 本番：https://fujisan09.github.io/infosta/
- 歩み・沿革：https://fujisan09.github.io/infosta/history/
- 本の寄贈：https://fujisan09.github.io/infosta/donate/
- 寄付・会員として支える：https://fujisan09.github.io/infosta/support/
- 理事専用ページ：https://fujisan09.github.io/infosta/board/

このリポジトリには公開用のページだけを置いています。更新時は編集元で変更し、公開用ファイルと動作を確認してから反映します。名簿の元データ、議事録、作業メモ、秘密鍵を置きません。

理事専用ページにはログイン画面と画面の部品だけを置き、お知らせや投稿はログインした理事にだけ別サーバーから届きます。

確認用の `/teian/` と `/review/` は本番のページ遷移から分離しています。確認用の理事案内は確認用ホームに戻るだけで、本番の認証サービスへ接続しません。確認用ページと理事専用ページには `noindex` を維持しています。

寄付と会員申込は、従来の公式サイト `www.infosta.org` の案内・申込へ接続します。GitHub Pages内にカード情報を収集するフォームや決済の秘密鍵を置きません。

フォント：Zen Kaku Gothic New・Outfit（SIL Open Font License 1.1。ライセンスは `assets/fonts/`）。理事専用ページの通信：supabase-js（MIT License。`assets/js/vendor/supabase.js`）。

`.github/workflows/supabase-keepalive.yml` は既存の無料プラン維持用の定期実行です。表は読みません。接続情報はGitHub Secretに保持します。
