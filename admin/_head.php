<?php require_once dirname(__DIR__) . '/lib/common.php'; require_login(); ob_start(); // 保存後のリダイレクト（header）を効かせるため ?>
<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>管理画面｜船橋市整形外科医会</title><link rel="stylesheet" href="admin.css"></head><body>
<header class="a-head"><div class="a-wrap a-head-in"><span>船橋市整形外科医会　管理画面</span>
<nav><a href="index.php">一覧</a><a href="lecture_edit.php">講演会を追加</a><a href="news_edit.php">お知らせを追加</a><a href="settings.php">ログイン設定</a><a href="../index.php" target="_blank">公開ページを見る</a><a href="logout.php">ログアウト</a></nav></div></header>
<main class="a-wrap">
