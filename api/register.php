<?php
require __DIR__ . '/../bootstrap.php';
require_post();
$in    = input();
$email = trim((string)($in['email'] ?? ''));
$nick  = trim((string)($in['nickname'] ?? ''));
$pass  = (string)($in['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255) json_out(['error' => 'Niepoprawny e-mail'], 400);
if (mb_strlen($nick) < 2 || mb_strlen($nick) > 30) json_out(['error' => 'Nick musi mieć 2-30 znaków'], 400);
if (strlen($pass) < 8 || strlen($pass) > 72) json_out(['error' => 'Hasło musi mieć 8-72 znaki'], 400);

$pdo = getPDO();
try {
    $pdo->prepare('INSERT INTO users (email, nickname, password_hash, role) VALUES (?, ?, ?, 1)')
        ->execute([$email, $nick, password_hash($pass, PASSWORD_DEFAULT)]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') json_out(['error' => 'Ten e-mail jest już zajęty'], 409);
    throw $e;
}
login_session(['id' => $pdo->lastInsertId(), 'nickname' => $nick, 'role' => 1]);
json_out(['ok' => true, 'user' => current_user()]);
