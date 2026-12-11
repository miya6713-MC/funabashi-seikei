<?php require __DIR__ . '/_head.php';
$data = load_data();
$id = $_GET['id'] ?? '';
$lec = null;
foreach ($data['lectures'] as $l) if ($l['id'] === $id) $lec = $l;
$isNew = !$lec;
if ($isNew) $lec = ['id'=>new_id(),'number'=>'','date'=>'','start'=>'19:00','end'=>'20:30','venue'=>'船橋市医師会館 3階 講堂','units'=>'','pdf'=>'','pdf_image'=>'','talks'=>[['title'=>'','speaker'=>'','speaker_aff'=>'','chair'=>'','chair_aff'=>'']]];
$lec['pdf_image'] = $lec['pdf_image'] ?? '';
$msg = ''; $err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  csrf_check();
  $talks = [];
  for ($i = 1; $i <= 2; $i++) {
    $title = trim($_POST["title$i"] ?? '');
    if ($title === '' && $i === 2) continue;
    $talks[] = ['title'=>$title,'speaker'=>trim($_POST["speaker$i"] ?? ''),'speaker_aff'=>trim($_POST["speaker_aff$i"] ?? ''),'chair'=>trim($_POST["chair$i"] ?? ''),'chair_aff'=>trim($_POST["chair_aff$i"] ?? '')];
  }
  $lec['number'] = trim($_POST['number'] ?? ''); $lec['date'] = $_POST['date'] ?? '';
  $lec['start'] = $_POST['start'] ?? ''; $lec['end'] = $_POST['end'] ?? '';
  $lec['venue'] = trim($_POST['venue'] ?? ''); $lec['units'] = trim($_POST['units'] ?? ''); $lec['talks'] = $talks;
  if ($lec['date'] === '' || ($talks[0]['title'] ?? '') === '') {
    $err = '日付と演題1の演題名は必須です。';
  } else {
    $oldPdf = (string)($lec['pdf'] ?? ''); $oldImage = (string)($lec['pdf_image'] ?? '');
    $newPdf = null; $newImage = null;
    if (!empty($_POST['remove_pdf'])) {
      foreach ([$oldPdf, $oldImage] as $old) {
        if ($old !== '') { $p = BASE_DIR . '/uploads/' . basename($old); if (is_file($p)) unlink($p); }
      }
      $lec['pdf'] = ''; $lec['pdf_image'] = ''; $oldPdf = ''; $oldImage = '';
    }
    // PDF削除時は、補完生成済みの画像が送られてきても登録しない
    $ignoreImage = !empty($_POST['remove_pdf'])
      && (empty($_FILES['pdf']) || $_FILES['pdf']['error'] === UPLOAD_ERR_NO_FILE);
    // 画像が不正な場合はPDFも保存しないよう、先に画像だけ検証する
    if (!$ignoreImage && !empty($_FILES['pdf_image']) && $_FILES['pdf_image']['error'] !== UPLOAD_ERR_NO_FILE) {
      $f = $_FILES['pdf_image'];
      $mime = $f['error'] === UPLOAD_ERR_OK ? mime_content_type($f['tmp_name']) : '';
      $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
      $info = $f['error'] === UPLOAD_ERR_OK ? @getimagesize($f['tmp_name']) : false;
      if ($f['error'] !== UPLOAD_ERR_OK) $err = 'PDF画像のアップロードに失敗しました。';
      elseif (!in_array($ext, ['jpg','jpeg'], true) || $mime !== 'image/jpeg' || !$info || $info[2] !== IMAGETYPE_JPEG) $err = 'PDF画像はJPEGのみ登録できます。';
      elseif ($f['size'] > 5 * 1024 * 1024) $err = 'PDF画像は5MBまでです。';
    }
    if (!$err && !empty($_FILES['pdf']) && $_FILES['pdf']['error'] !== UPLOAD_ERR_NO_FILE) {
      $f = $_FILES['pdf'];
      $mime = $f['error'] === UPLOAD_ERR_OK ? mime_content_type($f['tmp_name']) : '';
      if ($f['error'] !== UPLOAD_ERR_OK) $err = 'PDFのアップロードに失敗しました。';
      elseif (strtolower(pathinfo($f['name'], PATHINFO_EXTENSION)) !== 'pdf' || $mime !== 'application/pdf') $err = 'PDFファイルのみ登録できます。';
      elseif ($f['size'] > 20 * 1024 * 1024) $err = 'PDFは20MBまでです。';
      else {
        $name = date('Ymd') . '-' . $lec['id'] . '.pdf';
        if (move_uploaded_file($f['tmp_name'], BASE_DIR . '/uploads/' . $name)) { $lec['pdf'] = $name; $newPdf = $name; }
        else $err = 'PDFの保存に失敗しました。';
      }
    }
    // PDFの1ページ目画像（ブラウザ側で生成したJPEG）。PDFと一緒に保存する。
    if (!$err && !$ignoreImage && !empty($_FILES['pdf_image']) && $_FILES['pdf_image']['error'] !== UPLOAD_ERR_NO_FILE) {
      $f = $_FILES['pdf_image'];
      $mime = $f['error'] === UPLOAD_ERR_OK ? mime_content_type($f['tmp_name']) : '';
      $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
      $info = $f['error'] === UPLOAD_ERR_OK ? @getimagesize($f['tmp_name']) : false;
      if ($f['error'] !== UPLOAD_ERR_OK) $err = 'PDF画像のアップロードに失敗しました。';
      elseif (!in_array($ext, ['jpg','jpeg'], true) || $mime !== 'image/jpeg' || !$info || $info[2] !== IMAGETYPE_JPEG) $err = 'PDF画像はJPEGのみ登録できます。';
      elseif ($f['size'] > 5 * 1024 * 1024) $err = 'PDF画像は5MBまでです。';
      elseif (empty($lec['pdf'])) $err = 'PDF画像だけでは登録できません。案内PDFも一緒に登録してください。';
      else {
        $name = date('Ymd') . '-' . $lec['id'] . '.jpg';
        if (move_uploaded_file($f['tmp_name'], BASE_DIR . '/uploads/' . $name)) { $lec['pdf_image'] = $name; $newImage = $name; }
        else $err = 'PDF画像の保存に失敗しました。';
      }
    }
    if (!$err && $newPdf !== null) {
      // PDFを差し替えたのに新しい画像が無い場合は、旧PDFの画像を残さない
      if ($newImage === null) {
        if ($oldImage !== '') { $p = BASE_DIR . '/uploads/' . basename($oldImage); if (is_file($p)) unlink($p); }
        $lec['pdf_image'] = '';
      }
      if ($oldPdf !== '' && $oldPdf !== $newPdf) { $p = BASE_DIR . '/uploads/' . basename($oldPdf); if (is_file($p)) unlink($p); }
      if ($newImage !== null && $oldImage !== '' && $oldImage !== $newImage) { $p = BASE_DIR . '/uploads/' . basename($oldImage); if (is_file($p)) unlink($p); }
    } elseif (!$err && $newImage !== null && $oldImage !== '' && $oldImage !== $newImage) {
      $p = BASE_DIR . '/uploads/' . basename($oldImage); if (is_file($p)) unlink($p);
    }
    if (!$err) {
      $found = false;
      foreach ($data['lectures'] as $k => $l) if ($l['id'] === $lec['id']) { $data['lectures'][$k] = $lec; $found = true; }
      if (!$found) $data['lectures'][] = $lec;
      if (save_data($data)) { header('Location: index.php'); exit; }
      $err = '保存に失敗しました。dataフォルダの書き込み権限を確認してください。';
    }
  }
}
while (count($lec['talks']) < 2) $lec['talks'][] = ['title'=>'','speaker'=>'','speaker_aff'=>'','chair'=>'','chair_aff'=>''];
?>
<h1><?= $isNew ? '講演会を追加' : '講演会を編集' ?></h1>
<?php if ($msg): ?><p class="msg"><?= e($msg) ?></p><?php endif; ?>
<?php if ($err): ?><p class="err"><?= e($err) ?></p><?php endif; ?>
<div class="card">
<h2 style="margin-top:0">案内PDFから自動入力（下書き）</h2>
<p class="note">案内PDFを選ぶと、開催日・時間・会場・単位・演題・講師・座長を推定して下のフォームに入力します。<strong>これは下書きです。内容を確認・修正してから「保存する」を押してください。</strong>文字が読み取れないスキャンPDFの場合は「OCRで読み取る」ボタンを使ってください。OCRは高解像度で読み取り、青い帯の白文字（演題名）と、帯の下の座長・演者の行（座長名・所属を含む）も別途切り出して読み取りますが、数十秒〜数分かかることがあります。読み取れなかった項目は空欄になります。うまくいかない場合は、そのまま手入力で登録できます。</p>
<p><input type="file" id="pdf-file" accept="application/pdf">
<button type="button" class="btn btn-sub" onclick="extractPdf(false)">PDFから自動入力</button>
<button type="button" class="btn btn-sub" onclick="extractPdf(true)">OCRで読み取る（スキャン用・時間がかかります）</button></p>
<p class="note" id="pdf-status"></p>
</div>
<form method="post" enctype="multipart/form-data" id="lecture-form"<?php if (!empty($lec['pdf']) && empty($lec['pdf_image'])): ?> data-existing-pdf="../uploads/<?= e(basename($lec['pdf'])) ?>"<?php endif; ?>>
<input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
<div class="card">
<div class="row">
<div><label for="number">回数（数字のみ。例：118）</label><input type="text" id="number" name="number" value="<?= e($lec['number']) ?>" inputmode="numeric"></div>
<div><label for="date">開催日【必須】</label><input type="date" id="date" name="date" value="<?= e($lec['date']) ?>" required></div>
</div>
<div class="row">
<div><label for="start">開始時刻</label><input type="time" id="start" name="start" value="<?= e($lec['start']) ?>"></div>
<div><label for="end">終了時刻</label><input type="time" id="end" name="end" value="<?= e($lec['end']) ?>"></div>
</div>
<label for="venue">会場</label><input type="text" id="venue" name="venue" value="<?= e($lec['venue']) ?>">
<label for="units">単位</label><input type="text" id="units" name="units" value="<?= e($lec['units']) ?>" placeholder="例：日整会教育研修 1単位（N-1）／日医生涯教育 1単位">
<label for="pdf">案内PDF（差し替える場合のみ選択）</label><input type="file" id="pdf" name="pdf" accept="application/pdf">
<input type="file" id="pdf_image" name="pdf_image" accept="image/jpeg" hidden>
<p class="note">案内PDFを選ぶと、1ページ目を画像にして一緒に登録し、トップページの「次回の学術講演会」の日付の下に表示します（画像をクリックするとPDFが開きます）。PDFだけ登録済みで画像が無い場合は、この画面を開いたときに既存PDFから画像を生成します。「保存する」を押すと登録されます。画像を生成できなかった場合はその旨が表示され、保存時に確認が出ます（PDF自体は登録されます）。</p>
<p class="note" id="pdf-image-status" role="status"></p>
<p id="pdf-image-wrap"<?= empty($lec['pdf_image']) ? ' hidden' : '' ?>><img id="pdf-image-preview" src="<?= !empty($lec['pdf_image']) ? '../uploads/' . e(basename($lec['pdf_image'])) : '' ?>" alt="案内PDFの1ページ目" style="width:300px;max-width:100%;height:auto;display:block;border:1px solid #d9e2de"></p>
<?php if (!empty($lec['pdf'])): ?><p class="note">現在のPDF：<a href="../uploads/<?= e(basename($lec['pdf'])) ?>" target="_blank"><?= e($lec['pdf']) ?></a>
<label style="font-weight:400"><input type="checkbox" name="remove_pdf" value="1"> このPDFと画像を削除する</label></p><?php endif; ?>
</div>
<?php for ($i = 1; $i <= 2; $i++): $t = $lec['talks'][$i-1]; ?>
<fieldset><legend>演題<?= $i ?><?= $i === 2 ? '（2演題の場合のみ入力）' : '' ?></legend>
<label for="title<?= $i ?>">演題名<?= $i === 1 ? '【必須】' : '' ?></label><input type="text" id="title<?= $i ?>" name="title<?= $i ?>" value="<?= e($t['title']) ?>">
<div class="row"><div><label for="speaker<?= $i ?>">講師名</label><input type="text" id="speaker<?= $i ?>" name="speaker<?= $i ?>" value="<?= e($t['speaker']) ?>" placeholder="例：山田 太郎"></div>
<div><label for="speaker_aff<?= $i ?>">講師の所属・肩書</label><input type="text" id="speaker_aff<?= $i ?>" name="speaker_aff<?= $i ?>" value="<?= e($t['speaker_aff']) ?>"></div></div>
<div class="row"><div><label for="chair<?= $i ?>">座長名</label><input type="text" id="chair<?= $i ?>" name="chair<?= $i ?>" value="<?= e($t['chair']) ?>"></div>
<div><label for="chair_aff<?= $i ?>">座長の所属</label><input type="text" id="chair_aff<?= $i ?>" name="chair_aff<?= $i ?>" value="<?= e($t['chair_aff']) ?>"></div></div>
</fieldset>
<?php endfor; ?>
<p><button class="btn" type="submit">保存する</button>　<a href="index.php">一覧へ戻る</a></p>
</form>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"></script>
<script src="../assets/pdf-autofill.js?v=20261211-2"></script>
</main></body></html>
