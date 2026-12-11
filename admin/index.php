<?php require __DIR__ . '/_head.php';
$data = load_data();
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'delete') {
  csrf_check();
  $type = $_POST['type'] ?? ''; $id = $_POST['id'] ?? '';
  if ($type === 'lecture') {
    foreach ($data['lectures'] as $l) if ($l['id'] === $id) {
      foreach (['pdf','pdf_image'] as $k) if (!empty($l[$k])) { $p = BASE_DIR . '/uploads/' . basename($l[$k]); if (is_file($p)) unlink($p); }
    }
    $data['lectures'] = array_values(array_filter($data['lectures'], fn($x) => $x['id'] !== $id));
  } elseif ($type === 'news') {
    $data['news'] = array_values(array_filter($data['news'], fn($x) => $x['id'] !== $id));
  }
  save_data($data);
  echo '<p class="msg">削除しました。</p>';
}
$lectures = sorted_lectures($data); usort($lectures, fn($a,$b)=>strcmp($b['date'],$a['date']));
$news = $data['news'] ?? []; usort($news, fn($a,$b)=>strcmp($b['date'],$a['date']));
$csrf = csrf_token();
?>
<h1>登録内容の一覧</h1>
<div class="warn">初回ログイン後は、まず「ログイン設定」からパスワードを変更してください。</div>
<h2>講演会</h2>
<p><a class="btn" href="lecture_edit.php">＋ 講演会を追加</a></p>
<table><tr><th>日付</th><th>回</th><th>演題</th><th>操作</th></tr>
<?php foreach ($lectures as $l): ?>
<tr><td><?= e(jp_date($l['date'], false)) ?><br><?= e($l['start']) ?>〜<?= e($l['end']) ?></td>
<td><?= $l['number'] ? '第'.e($l['number']).'回' : '' ?></td>
<td><?php foreach ($l['talks'] as $t): ?><?= e($t['title']) ?><?php if ($t['speaker']): ?>（<?= e($t['speaker']) ?> 先生）<?php endif; ?><br><?php endforeach; ?></td>
<td style="white-space:nowrap"><a href="lecture_edit.php?id=<?= e($l['id']) ?>">編集</a>
<form method="post" style="display:inline" onsubmit="return confirm('この講演会を削除しますか？')"><input type="hidden" name="csrf" value="<?= e($csrf) ?>"><input type="hidden" name="action" value="delete"><input type="hidden" name="type" value="lecture"><input type="hidden" name="id" value="<?= e($l['id']) ?>"><button type="submit" style="color:#b03a2e;background:none;border:none;cursor:pointer;font:inherit">削除</button></form></td></tr>
<?php endforeach; ?>
<?php if (!$lectures): ?><tr><td colspan="4">登録がありません。</td></tr><?php endif; ?>
</table>
<h2>お知らせ</h2>
<p><a class="btn" href="news_edit.php">＋ お知らせを追加</a></p>
<table><tr><th>日付</th><th>掲載期限</th><th>状態</th><th>タイトル</th><th>操作</th></tr>
<?php foreach ($news as $n): $archived = news_is_archived($n); ?>
<tr><td><?= e(jp_date($n['date'], false)) ?></td>
<td><?= !empty($n['expires']) ? e(jp_date($n['expires'], false)) : '期限なし' ?></td>
<td><?= $archived ? 'アーカイブ済み' : '掲載中' ?></td><td><?php if (!empty($n['important'])): ?><span style="color:#b03a2e;font-weight:700">【重要】</span><?php endif; ?><?= e($n['title']) ?></td>
<td style="white-space:nowrap"><a href="news_edit.php?id=<?= e($n['id']) ?>">編集</a>
<form method="post" style="display:inline" onsubmit="return confirm('このお知らせを削除しますか？')"><input type="hidden" name="csrf" value="<?= e($csrf) ?>"><input type="hidden" name="action" value="delete"><input type="hidden" name="type" value="news"><input type="hidden" name="id" value="<?= e($n['id']) ?>"><button type="submit" style="color:#b03a2e;background:none;border:none;cursor:pointer;font:inherit">削除</button></form></td></tr>
<?php endforeach; ?>
<?php if (!$news): ?><tr><td colspan="5">登録がありません。</td></tr><?php endif; ?>
</table>
</main></body></html>
