<?php require __DIR__ . '/_head.php';
$data = load_data(); $id = $_GET['id'] ?? ''; $n = null;
foreach ($data['news'] as $x) if ($x['id'] === $id) $n = $x;
$isNew = !$n;
if ($isNew) $n = ['id'=>new_id(),'date'=>date('Y-m-d'),'expires'=>'','title'=>'','body'=>'','important'=>false];
$n['expires'] = $n['expires'] ?? '';
$err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  csrf_check();
  $n['date'] = $_POST['date'] ?? ''; $n['expires'] = trim($_POST['expires'] ?? '');
  $n['title'] = trim($_POST['title'] ?? '');
  $n['body'] = trim($_POST['body'] ?? ''); $n['important'] = !empty($_POST['important']);
  if ($n['date'] === '' || $n['title'] === '') $err = '日付とタイトルは必須です。';
  elseif (!valid_date($n['date'])) $err = '日付の形式が正しくありません。';
  elseif ($n['expires'] !== '' && !valid_date($n['expires'])) $err = '掲載期限の形式が正しくありません。';
  elseif ($n['expires'] !== '' && $n['expires'] < $n['date']) $err = '掲載期限は日付以降の日付を入れてください。';
  else {
    $found = false;
    foreach ($data['news'] as $k => $x) if ($x['id'] === $n['id']) { $data['news'][$k] = $n; $found = true; }
    if (!$found) $data['news'][] = $n;
    if (save_data($data)) { header('Location: index.php'); exit; }
    $err = '保存に失敗しました。dataフォルダの書き込み権限を確認してください。';
  }
}
?>
<h1><?= $isNew ? 'お知らせを追加' : 'お知らせを編集' ?></h1>
<?php if ($err): ?><p class="err"><?= e($err) ?></p><?php endif; ?>
<form method="post"><input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
<div class="card">
<div class="row">
<div><label for="date">日付【必須】</label><input type="date" id="date" name="date" value="<?= e($n['date']) ?>" required></div>
<div><label for="expires">掲載期限（任意）</label><input type="date" id="expires" name="expires" value="<?= e($n['expires']) ?>"></div>
</div>
<p class="note">掲載期限を入れると、その日の翌日からトップの「お知らせ」から外れて「過去のお知らせ」（アーカイブ）に移ります。未記入の場合は期限なしで、ずっと「お知らせ」に表示されます。</p>
<label for="title">タイトル【必須】</label><input type="text" id="title" name="title" value="<?= e($n['title']) ?>">
<label for="body">本文</label><textarea id="body" name="body"><?= e($n['body']) ?></textarea>
<label style="font-weight:400"><input type="checkbox" name="important" value="1" <?= !empty($n['important']) ? 'checked' : '' ?>> 重要なお知らせとして表示する</label>
</div>
<p><button class="btn" type="submit">保存する</button>　<a href="index.php">一覧へ戻る</a></p>
</form>
</main></body></html>
