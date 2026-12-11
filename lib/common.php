<?php
declare(strict_types=1);
define('BASE_DIR', dirname(__DIR__));
define('DATA_FILE', BASE_DIR . '/data/data.json');
define('AUTH_FILE', BASE_DIR . '/data/auth.json');
function e(?string $s): string { return htmlspecialchars($s ?? '', ENT_QUOTES, 'UTF-8'); }
function load_json(string $file, array $default): array {
  if (!is_file($file)) return $default;
  $fp = fopen($file, 'c+'); if (!$fp) return $default;
  flock($fp, LOCK_SH); $size = filesize($file); $txt = $size ? fread($fp, $size) : '';
  flock($fp, LOCK_UN); fclose($fp);
  $d = json_decode((string)$txt, true); return is_array($d) ? $d : $default;
}
function save_json(string $file, array $data): bool {
  $fp = fopen($file, 'c+'); if (!$fp) return false;
  flock($fp, LOCK_EX); ftruncate($fp, 0); rewind($fp);
  fwrite($fp, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
  fflush($fp); flock($fp, LOCK_UN); fclose($fp); return true;
}
function load_data(): array { return load_json(DATA_FILE, ['lectures'=>[], 'news'=>[]]); }
function save_data(array $d): bool { return save_json(DATA_FILE, $d); }
function load_auth(): array { return load_json(AUTH_FILE, ['username'=>'admin','password_hash'=>'']); }
function start_session(): void {
  if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params(['httponly'=>true,'samesite'=>'Lax']);
    session_start();
  }
}
function is_logged_in(): bool { start_session(); return !empty($_SESSION['admin']); }
function require_login(): void {
  if (!is_logged_in()) { header('Location: login.php'); exit; }
}
function csrf_token(): string {
  start_session();
  if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
  return $_SESSION['csrf'];
}
function csrf_check(): void {
  start_session();
  if (!hash_equals($_SESSION['csrf'] ?? '', $_POST['csrf'] ?? '')) {
    http_response_code(403); exit('不正なリクエストです。');
  }
}
function new_id(): string { return bin2hex(random_bytes(8)); }
function jp_date(string $date, bool $withWeekday = true): string {
  $t = strtotime($date); if (!$t) return $date;
  $wd = ['日','月','火','水','木','金','土'][(int)date('w', $t)];
  return date('Y年n月j日', $t) . ($withWeekday ? '（'.$wd.'）' : '');
}
function fiscal_year(string $date): int {
  $y = (int)date('Y', strtotime($date)); $m = (int)date('n', strtotime($date));
  return $m >= 4 ? $y : $y - 1;
}
function wareki_fy(int $fy): string { // 令和: 2019=令和1
  return $fy >= 2019 ? '令和'.($fy-2018).'年度' : $fy.'年度';
}
function sorted_lectures(array $data): array {
  $l = $data['lectures'] ?? []; usort($l, fn($a,$b)=>strcmp($a['date'],$b['date'])); return $l;
}
// お知らせの掲載期限（expires）。未記入は期限なしでずっと「お知らせ」に表示し、
// 期限日の翌日から「過去のお知らせ」（アーカイブ）へ移る。
function news_is_archived(array $n, ?string $today = null): bool {
  $expires = trim((string)($n['expires'] ?? ''));
  if ($expires === '') return false;
  return $expires < ($today ?? date('Y-m-d'));
}
function valid_date(string $s): bool {
  if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m)) return false;
  return checkdate((int)$m[2], (int)$m[3], (int)$m[1]);
}
