<?php
require_once __DIR__ . '/lib/common.php';
$data = load_data();
$lectures = sorted_lectures($data);
$today = date('Y-m-d');
$upcoming = array_values(array_filter($lectures, fn($l) => $l['date'] >= $today));
$past = array_values(array_filter($lectures, fn($l) => $l['date'] < $today));
usort($past, fn($a,$b) => strcmp($b['date'], $a['date']));
$next = $upcoming[0] ?? null;
$future = array_slice($upcoming, 1);
$recent = array_slice($past, 0, 3);
$news = array_values(array_filter($data['news'] ?? [], fn($n) => !news_is_archived($n, $today)));
usort($news, fn($a,$b) => strcmp($b['date'], $a['date']));
$newsTop = array_slice($news, 0, 3);
$pageTitle = '船橋市整形外科医会';
require __DIR__ . '/lib/header.php';
?>
<section id="next">
  <h2>次回の学術講演会</h2>
  <?php if ($next): ?>
  <article class="next">
    <?php if (!empty($next['number'])): ?><p class="next-no">第<?= e($next['number']) ?>回 船橋市整形外科医会 学術講演会</p><?php endif; ?>
    <p class="next-date"><?= e(jp_date($next['date'])) ?> <small><?= e($next['start']) ?>〜<?= e($next['end']) ?></small></p>
    <?php if (!empty($next['pdf']) && !empty($next['pdf_image'])): ?>
    <p class="next-pdf-image"><a href="uploads/<?= e(basename($next['pdf'])) ?>" target="_blank" rel="noopener"><img src="uploads/<?= e(basename($next['pdf_image'])) ?>" alt="案内PDFの1ページ目（クリックすると案内PDFが開きます）"></a><span class="next-pdf-caption">画像をクリックすると案内PDFが開きます</span></p>
    <?php endif; ?>
    <?php foreach ($next['talks'] as $i => $t): ?>
    <div class="talk">
      <?php if (count($next['talks']) > 1): ?><p class="talk-label">演題<?= $i + 1 ?></p><?php endif; ?>
      <h3 class="talk-title"><?= e($t['title']) ?></h3>
      <dl class="info">
        <?php if ($t['speaker']): ?><dt>講師</dt><dd><span class="aff"><?= e($t['speaker_aff']) ?></span><span class="speaker-name"><?= e($t['speaker']) ?> 先生</span></dd><?php endif; ?>
        <?php if ($t['chair']): ?><dt>座長</dt><dd><?php if ($t['chair_aff']): ?><?= e($t['chair_aff']) ?> <?php endif; ?><?= e($t['chair']) ?> 先生</dd><?php endif; ?>
      </dl>
    </div>
    <?php endforeach; ?>
    <dl class="info">
      <?php if ($next['venue']): ?><dt>会場</dt><dd><?= e($next['venue']) ?></dd><?php endif; ?>
      <?php if ($next['units']): ?><dt>単位</dt><dd><?= e($next['units']) ?></dd><?php endif; ?>
    </dl>
    <?php if (!empty($next['pdf'])): ?><a class="btn" href="uploads/<?= e(basename($next['pdf'])) ?>" target="_blank" rel="noopener">案内PDFを見る</a><?php endif; ?>
  </article>
  <?php else: ?><p class="empty">現在、予定されている講演会はありません。</p><?php endif; ?>
</section>

<?php if ($future): ?>
<section id="schedule">
  <h2>今後の予定</h2>
  <ul class="list">
    <?php foreach ($future as $l): $t = $l['talks'][0] ?? []; ?>
    <li><span class="d"><?= e(jp_date($l['date'])) ?> <?= e($l['start']) ?>〜<?= e($l['end']) ?></span>
    <span class="t"><?= e($t['title'] ?? '') ?></span>
    <?php if (!empty($t['speaker'])): ?><span class="s"><?= e($t['speaker']) ?> 先生</span><?php endif; ?>
    <?php if (!empty($l['pdf'])): ?><a class="pdf-link" href="uploads/<?= e(basename($l['pdf'])) ?>" target="_blank" rel="noopener">PDF</a><?php endif; ?></li>
    <?php endforeach; ?>
  </ul>
</section>
<?php endif; ?>

<section id="news">
  <h2>お知らせ</h2>
  <ul class="list news">
    <?php foreach ($newsTop as $n): ?>
    <li><time><?= e(jp_date($n['date'], false)) ?></time>
      <p class="ntitle"><?php if (!empty($n['important'])): ?><span class="tag">重要</span><?php endif; ?><?= e($n['title']) ?></p>
      <?php if ($n['body']): ?><p><?= nl2br(e($n['body'])) ?></p><?php endif; ?></li>
    <?php endforeach; ?>
    <?php if (!$newsTop): ?><li class="empty">お知らせはありません。</li><?php endif; ?>
  </ul>
  <p style="text-align:right"><a href="archive.php#news">過去のお知らせ →</a></p>
</section>

<section class="register" id="register">
  <h2>会員名簿登録のお願い</h2>
  <p>本会では、講演会のご案内、演者・座長のご依頼、医師会業務のお願いなどのため、会員名簿の整備を進めております。船橋市医師会の会員でなくてもご登録いただけます。未登録の先生はご協力をお願いいたします。</p>
  <p><a class="btn" href="https://forms.gle/EJ6g7Z66MkypQFB57" target="_blank" rel="noopener">会員名簿登録フォームはこちら</a></p>
</section>

<?php if ($recent): ?>
<section id="recent">
  <h2>最近の講演会</h2>
  <ul class="list">
    <?php foreach ($recent as $l): $t = $l['talks'][0] ?? []; ?>
    <li><span class="d"><?= e(jp_date($l['date'], false)) ?></span><span class="t"><?= e($t['title'] ?? '') ?></span>
    <?php if (!empty($t['speaker'])): ?><span class="s"><?= e($t['speaker']) ?> 先生</span><?php endif; ?></li>
    <?php endforeach; ?>
  </ul>
  <p style="text-align:right"><a href="archive.php">講演会アーカイブを見る →</a></p>
</section>
<?php endif; ?>

<section id="about">
  <h2>本会について</h2>
  <p class="about-lead">船橋市整形外科医会は、船橋市および市川市・習志野市などの近隣地域で整形外科診療に従事する医師（開業医・勤務医を問わず）の会です。会員相互の親睦と扶助、学術・医道の向上を図るとともに、病診連携・診診連携の推進、緊急時の診療支援体制の構築、市民の運動器の健康増進を通じて、地域医療の発展に寄与することを目的としています。</p>
  <ul class="activities">
    <li><b>学術講演会・研修会</b><span>最新の知見を学ぶ講演会を定期的に開催</span></li>
    <li><b>病診連携・診診連携</b><span>基幹病院・診療所間の連携を推進</span></li>
    <li><b>診療支援・相互扶助</b><span>急病・不測の事態による休診時の代診協力など</span></li>
    <li><b>市民公開講座・学校医</b><span>市民の運動器の健康づくりと学校医の推薦・派遣協力</span></li>
    <li><b>調査・アンケート</b><span>地域医療・整形外科診療に関する調査の実施</span></li>
    <li><b>関係団体との連携</b><span>船橋市医師会および関係諸団体との連絡・協調</span></li>
  </ul>
</section>

<section id="contact">
  <h2>お問い合わせ</h2>
  <div class="contact">
    <p><strong>一般社団法人 船橋市医師会 事務局</strong><br>
    〒273-0864 千葉県船橋市北本町1-16-55 船橋市保健福祉センター 2階</p>
    <p class="tel">TEL <a href="tel:0474244771">047-424-4771</a></p>
    <p>本会および講演会に関するお問い合わせは、上記の船橋市医師会事務局までお願いいたします。</p>
  </div>
</section>
<?php require __DIR__ . '/lib/footer.php'; ?>
