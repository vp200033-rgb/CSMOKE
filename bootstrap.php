<?php
// Wspólny start dla wszystkich endpointów: sesja, JSON, CSRF, uprawnienia.
ini_set('display_errors', '0');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
session_start();
require_once __DIR__ . '/db.php';

function json_out(array $data, int $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
set_exception_handler(function ($e) { error_log((string)$e); json_out(['error' => 'Błąd serwera'], 500); });

function current_user(): ?array {
    if (empty($_SESSION['user_id'])) return null;
    return ['id' => (int)$_SESSION['user_id'], 'nickname' => $_SESSION['nickname'], 'role' => (int)$_SESSION['role']];
}
function require_login(): array {
    $u = current_user();
    if (!$u) json_out(['error' => 'Musisz być zalogowany'], 401);
    return $u;
}
function require_admin(): array {
    $u = require_login();
    if ($u['role'] !== 2) json_out(['error' => 'Brak uprawnień'], 403);
    return $u;
}
function csrf_token(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function require_post(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(['error' => 'Metoda niedozwolona'], 405);
    if (!hash_equals(csrf_token(), $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) json_out(['error' => 'Nieprawidłowy token CSRF'], 403);
}
function input(): array {
    if (str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        $d = json_decode(file_get_contents('php://input'), true);
        return is_array($d) ? $d : [];
    }
    return $_POST;
}
function login_session(array $u): void {
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$u['id'];
    $_SESSION['nickname'] = $u['nickname'];
    $_SESSION['role'] = (int)$u['role'];
}
