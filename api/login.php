<?php
require __DIR__ . '/../bootstrap.php';
require_post();
$in = input();
$s = getPDO()->prepare('SELECT id, nickname, role, password_hash FROM users WHERE email = ?');
$s->execute([trim((string)($in['email'] ?? ''))]);
$u = $s->fetch();
if (!$u || !password_verify((string)($in['password'] ?? ''), $u['password_hash'])) {
    json_out(['error' => 'Zły e-mail lub hasło'], 401);
}
login_session($u);
json_out(['ok' => true, 'user' => current_user()]);
