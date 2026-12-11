<?php require_once __DIR__ . '/common.php'; $pageTitle = $pageTitle ?? '船橋市整形外科医会'; ?>
<!DOCTYPE html>
<html lang="ja"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($pageTitle) ?></title>
<link rel="stylesheet" href="assets/style.css">
</head><body>
<div class="topbar"><div class="wrap topbar-in">
<span>船橋市医師会 ｜ 一般社団法人</span>
<span><a href="https://www.funa-med.com/" target="_blank" rel="noopener">船橋市医師会トップへ</a>　<a class="admin-link" href="admin/login.php">管理用</a></span>
</div></div>
<header class="hero">
  <img class="hero-img" src="assets/hero.jpg" alt="">
  <div class="wrap hero-in">
    <p class="hero-en">Funabashi Orthopaedic Association</p>
    <h1 class="hero-title">船橋市整形外科医会</h1>
  </div>
</header>
<nav class="gnav"><div class="wrap gnav-in">
<a href="index.php">トップ</a><a href="archive.php">講演会アーカイブ</a><a href="index.php#about">本会について</a><a href="index.php#contact">お問い合わせ</a>
</div></nav>
<main class="wrap">
