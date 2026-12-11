<?php require __DIR__ . '/_head.php';
$msg = ''; $err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  csrf_check();
  $auth = load_auth();
  $cur = $_POST['current'] ?? ''; $new = $_POST['new'] ?? ''; $new2 = $_POST['new2'] ?? '';
  if (!password_verify($cur, $auth['password_hash'])) $err = '現在のパスワードが違います。';
  elseif (strlen($new) < 8) $err = '新しいパスワードは8文字以上にしてください。';
  elseif ($new !== $new2) $err = '新しいパスワードが一致しません。';
  else {
    $auth['password_hash'] = password_hash($new, PASSWORD_DEFAULT);
    if (save_json(AUTH_FILE, $auth)) $msg = 'パスワードを変更しました。次回から新しいパスワードでログインしてください。';
    else $err = '保存に失敗しました。dataフォルダの書き込み権限を確認してください。';
  }
}
$auth = load_auth();
?>
<h1>ログイン設定</h1>
<div class="warn">初期パスワード（funabashi2027）のままにせず、必ず変更してください。</div>
<?php if ($msg): ?><p class="msg"><?= e($msg) ?></p><?php endif; ?>
<?php if ($err): ?><p class="err"><?= e($err) ?></p><?php endif; ?>
<form method="post"><input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
<div class="card">
<p class="note">ログインID：<?= e($auth['username']) ?>（IDは変更できません）</p>
<label for="current">現在のパスワード</label><input type="password" id="current" name="current" required autocomplete="current-password">
<label for="new">新しいパスワード（8文字以上）</label><input type="password" id="new" name="new" required autocomplete="new-password">
<label for="new2">新しいパスワード（確認）</label><input type="password" id="new2" name="new2" required autocomplete="new-password">
</div>
<p><button class="btn" type="submit">パスワードを変更する</button></p>
</form>
<h2>データのバックアップ</h2>
<div class="card"><p>講演会・お知らせのデータは <strong>data/data.json</strong>、ログイン情報は <strong>data/auth.json</strong> に保存されています。FTPでこの2ファイルをダウンロードしておくとバックアップになります。復元する場合は同じ場所にアップロードし直してください。</p></div>
</main></body></html>
