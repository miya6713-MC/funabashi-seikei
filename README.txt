船橋市整形外科医会 ホームページ（GitHub Pages版）
==================================================

このZIPは、公開ページだけを静的HTMLにした「見てもらう用」の版です。
管理画面はありません。内容を更新する場合は、サーバー版（PHP版）で
直してから、HTML版を作り直す必要があります。


・index.html …… トップページ
・archive.html …… 講演会アーカイブ（年度フィルタ・キーワード検索・
過去のお知らせタブは、ブラウザ側のJavaScriptで動きます）
・assets/style.css …… デザイン
・assets/hero.jpg …… トップの写真


1. GitHubにログインし、右上の「＋」→「New repository」で
リポジトリを1つ作ります（名前は任意。Publicにしてください）。
2. 作成したリポジトリのページで「uploading an existing file」を押し、
このZIPを解凍した中身（index.html、archive.html、assetsフォルダ、
README.txt）をすべてアップロードし、「Commit changes」を押します。
※ assetsフォルダはフォルダごとドラッグしてください。
3. リポジトリの「Settings」→ 左メニューの「Pages」を開きます。
4. 「Build and deployment」の Source で「Deploy from a branch」を選び、
Branch は「main」／「/ (root)」を選んで「Save」を押します。
5. 数分待つと、同じPages画面に公開URLが表示されます。
例：https://（ユーザー名）.github.io/（リポジトリ名）/
そのURLを送れば、誰でもページを見られます。


・「次回の講演会／今後の予定／最近の講演会」の振り分けは、
このHTMLを作った時点（2026年12月9日）のデータで固定されています。
日付が過ぎても自動では切り替わりません。時期が来たら作り直しが
必要です。
・講師・座長名などは元のサンプルデータのままです。実データに
差し替える場合はサーバー版側で直してください。
・この版には管理用リンク、adminフォルダ、データファイルは
含まれていません。
