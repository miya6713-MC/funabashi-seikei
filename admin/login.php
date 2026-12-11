<?php
require_once dirname(__DIR__) . '/lib/common.php';
start_session();
if (!empty($_SESSION['admin'])) { header('Location: index.php'); exit; }
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  csrf_check();
  $auth = load_auth();
  if (hash_equals($auth['username'], $_POST['username'] ?? '') && password_verify($_POST['password'] ?? '', $auth['password_hash'])) {
    session_regenerate_id(true); $_SESSION['admin'] = true;
    header('Location: index.php'); exit;
  }
  $error = 'IDまたはパスワードが違います。';
}
?>
<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>管理者ログイン｜船橋市整形外科医会</title><link rel="stylesheet" href="admin.css"></head><body>
<div class="login-box"><h1>管理者ログイン</h1>
<?php if ($error): ?><p class="err"><?= e($error) ?></p><?php endif; ?>
<form method="post">
<input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
<label for="u">ID</label><input type="text" id="u" name="username" required autocomplete="username">
<label for="p">パスワード</label><input type="password" id="p" name="password" required autocomplete="current-password">
<p style="margin-top:22px"><button class="btn" type="submit" style="width:100%">ログイン</button></p>
</form>
<p class="note">初期ID：admin ／ 初期パスワード：funabashi2027<br>初回ログイン後は「ログイン設定」から必ずパスワードを変更してください。</p>
<p class="note"><a href="../index.php">← 公開ページへ戻る</a></p>
</div></body></html>
