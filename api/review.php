<?php
require __DIR__ . '/../bootstrap.php';
require_post();
require_admin();
$in = input();
$id = filter_var($in['id'] ?? null, FILTER_VALIDATE_INT);
$a  = $in['action'] ?? '';
if (!$id || !in_array($a, ['approve', 'reject'], true)) json_out(['error' => 'Złe dane'], 400);
getPDO()->prepare('UPDATE lineups SET status = ? WHERE id = ?')->execute([$a === 'approve' ? 1 : 2, $id]);
json_out(['ok' => true]);
