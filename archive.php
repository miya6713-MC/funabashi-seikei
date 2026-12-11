<?php
require_once __DIR__ . '/lib/common.php';
$data = load_data();
$lectures = sorted_lectures($data);
usort($lectures, fn($a,$b) => strcmp($b['date'], $a['date']));
$past = array_values(array_filter($lectures, fn($l) => $l['date'] < date('Y-m-d')));
$years = [];
foreach ($past as $l) $years[fiscal_year($l['date'])] = true;
krsort($years);
$news = array_values(array_filter($data['news'] ?? [], fn($n) => news_is_archived($n)));
usort($news, fn($a,$b) => strcmp($b['date'], $a['date']));
$pageTitle = '講演会アーカイブ｜船橋市整形外科医会';
require __DIR__ . '/lib/header.php';
?>
<h2 style="font-size:28px">講演会アーカイブ</h2>
<div class="tabs" role="tablist">
  <button role="tab" id="tab-b-l" aria-selected="true" onclick="showTab('lectures')">過去の講演会</button>
  <button role="tab" id="tab-b-n" aria-selected="false" onclick="showTab('news')">過去のお知らせ</button>
</div>

<div id="panel-lectures">
  <div class="filters">
    <label>年度
      <select id="fy" onchange="filterList()">
        <option value="">すべて</option>
        <?php foreach (array_keys($years) as $fy): ?><option value="<?= $fy ?>"><?= $fy ?>年度（<?= e(wareki_fy($fy)) ?>）</option><?php endforeach; ?>
      </select></label>
    <label class="search">キーワード<input type="search" id="kw" placeholder="演題・講師名・所属など" oninput="filterList()"></label>
    <span id="count"></span>
  </div>
  <div id="archive-root">
  <?php $curFy = null; foreach ($past as $l):
    $fy = fiscal_year($l['date']);
    $search = '';
    foreach ($l['talks'] as $t) $search .= $t['title'].' '.$t['speaker'].' '.$t['speaker_aff'].' ';
    $search .= $l['venue'];
    if ($fy !== $curFy): $curFy = $fy; ?><p class="year-head" data-fy="<?= $fy ?>"><?= $fy ?>年度（<?= e(wareki_fy($fy)) ?>）</p><?php endif; ?>
    <ul class="list"><li class="arch-item" data-fy="<?= $fy ?>" data-search="<?= e(mb_strtolower($search)) ?>">
      <span class="d"><?= e(jp_date($l['date'])) ?> <?= e($l['start']) ?>〜<?= e($l['end']) ?></span>
      <span><?php foreach ($l['talks'] as $t): ?>
        <span class="t"><?= e($t['title']) ?></span><br>
        <?php if ($t['speaker']): ?><span class="s">講師：<?= e($t['speaker_aff']) ?> <?= e($t['speaker']) ?> 先生</span><br><?php endif; ?>
      <?php endforeach; ?>
      <?php if ($l['venue']): ?><span class="s">会場：<?= e($l['venue']) ?></span><?php endif; ?></span>
      <?php if (!empty($l['pdf'])): ?><a class="pdf-link" href="uploads/<?= e(basename($l['pdf'])) ?>" target="_blank" rel="noopener">PDF</a><?php endif; ?>
    </li></ul>
  <?php endforeach; ?>
  <?php if (!$past): ?><p class="empty">過去の講演会はまだありません。</p><?php endif; ?>
  </div>
</div>

<div id="panel-news" hidden>
  <ul class="list news">
    <?php foreach ($news as $n): ?>
    <li><time><?= e(jp_date($n['date'], false)) ?></time>
      <p class="ntitle"><?php if (!empty($n['important'])): ?><span class="tag">重要</span><?php endif; ?><?= e($n['title']) ?></p>
      <?php if ($n['body']): ?><p><?= nl2br(e($n['body'])) ?></p><?php endif; ?></li>
    <?php endforeach; ?>
    <?php if (!$news): ?><li class="empty">過去のお知らせはありません。</li><?php endif; ?>
  </ul>
</div>
<script>
function showTab(name){
  document.getElementById('panel-lectures').hidden = name!=='lectures';
  document.getElementById('panel-news').hidden = name!=='news';
  document.getElementById('tab-b-l').setAttribute('aria-selected', name==='lectures');
  document.getElementById('tab-b-n').setAttribute('aria-selected', name==='news');
}
function filterList(){
  var fy=document.getElementById('fy').value, kw=document.getElementById('kw').value.trim().toLowerCase(), n=0;
  document.querySelectorAll('.arch-item').forEach(function(el){
    var ok=(!fy||el.dataset.fy===fy)&&(!kw||el.dataset.search.indexOf(kw)>=0);
    el.parentElement.style.display=ok?'':'none'; if(ok)n++;
  });
  document.querySelectorAll('.year-head').forEach(function(h){
    var any=false; document.querySelectorAll('.arch-item[data-fy="'+h.dataset.fy+'"]').forEach(function(el){ if(el.parentElement.style.display!=='none') any=true; });
    h.style.display=any?'':'none';
  });
  document.getElementById('count').textContent=n+' 件';
}
filterList();
if(location.hash==='#news') showTab('news');
</script>
<?php require __DIR__ . '/lib/footer.php'; ?>
