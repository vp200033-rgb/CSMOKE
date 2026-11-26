<?php
require __DIR__ . '/../bootstrap.php';
require_post();
$user = require_login();
$pdo  = getPDO();
const PLACEHOLDER = 'assets/images/black_placeholder.png';

function save_image(string $field): string {
    if (empty($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) return PLACEHOLDER;
    $f = $_FILES[$field];
    if ($f['error'] !== UPLOAD_ERR_OK) json_out(['error' => "Błąd przesyłania pliku: $field"], 400);
    if ($f['size'] > 3 * 1024 * 1024) json_out(['error' => "Plik $field jest za duży (max 3 MB)"], 400);
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    $ext  = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? null;
    if (!$ext || @getimagesize($f['tmp_name']) === false) json_out(['error' => "Plik $field musi być JPG, PNG lub WEBP"], 400);
    $dir = __DIR__ . '/../uploads';
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $name = bin2hex(random_bytes(16)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) json_out(['error' => 'Nie udało się zapisać pliku'], 500);
    return 'uploads/' . $name;
}

// --- walidacja ---
$mapId = filter_var($_POST['map_id'] ?? null, FILTER_VALIDATE_INT);
$m = $pdo->prepare('SELECT 1 FROM maps WHERE id = ? AND active_pool = 1');
$m->execute([$mapId ?: 0]);
if (!$m->fetchColumn()) json_out(['error' => 'Nieprawidłowa mapa'], 400);

$title = trim((string)($_POST['title'] ?? ''));
$desc  = trim((string)($_POST['description'] ?? ''));
$side  = $_POST['side'] ?? '';
$site  = $_POST['site'] ?? '';
$throw = filter_var($_POST['throw_type'] ?? null, FILTER_VALIDATE_INT);
$video = trim((string)($_POST['video_url'] ?? ''));

if (mb_strlen($title) < 3 || mb_strlen($title) > 255) json_out(['error' => 'Tytuł musi mieć 3-255 znaków'], 400);
if (mb_strlen($desc) > 2000) json_out(['error' => 'Opis może mieć max 2000 znaków'], 400);
if (!in_array($side, ['T', 'CT'], true)) json_out(['error' => 'Zła strona'], 400);
if (!in_array($site, ['MID', 'A', 'B'], true)) json_out(['error' => 'Zły site'], 400);
if (!in_array($throw, [0, 1, 2], true)) json_out(['error' => 'Zły typ rzutu'], 400);
if ($video !== '' && (!preg_match('#^https?://#i', $video) || !filter_var($video, FILTER_VALIDATE_URL) || strlen($video) > 500)) {
    json_out(['error' => 'Niepoprawny link do wideo (http/https)'], 400);
}
$c = [];
foreach (['start_x', 'start_y', 'end_x', 'end_y'] as $k) {
    $v = filter_var($_POST[$k] ?? null, FILTER_VALIDATE_FLOAT);
    if ($v === false || $v < 0 || $v > 100) json_out(['error' => "Zła wartość: $k"], 400);
    $c[$k] = (float)$v;
}

// limit oczekujących zgłoszeń (nie dotyczy admina)
if ($user['role'] !== 2) {
    $n = $pdo->prepare('SELECT COUNT(*) FROM lineups WHERE user_id = ? AND status = 0');
    $n->execute([$user['id']]);
    if ((int)$n->fetchColumn() >= 10) json_out(['error' => 'Masz już 10 zgłoszeń oczekujących na zatwierdzenie'], 429);
}

// --- zapis ---
$imgs = [save_image('crosshair'), save_image('standing'), save_image('landing')];
$status = $user['role'] === 2 ? 1 : 0; // admin publikuje od razu, reszta czeka na moderację
try {
    $pdo->prepare('INSERT INTO lineups (map_id, user_id, title, start_x, start_y, end_x, end_y, video_url, crosshair_image_url, standing_image_url, landing_image_url, throw_type, description, status, side, site)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$mapId, $user['id'], $title, $c['start_x'], $c['start_y'], $c['end_x'], $c['end_y'], $video, $imgs[0], $imgs[1], $imgs[2], $throw, $desc, $status, $side, $site]);
} catch (Throwable $e) {
    foreach ($imgs as $p) if ($p !== PLACEHOLDER) @unlink(__DIR__ . '/../' . $p);
    throw $e;
}
json_out(['ok' => true, 'status' => $status]);
