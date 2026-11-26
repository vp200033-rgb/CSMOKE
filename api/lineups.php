<?php
// GET ?map_id=3  -> zatwierdzone lineupy mapy (publiczne)
// GET ?mine=1    -> własne zgłoszenia (zalogowany)
// GET ?pending=1 -> oczekujące na zatwierdzenie (admin)
require __DIR__ . '/../bootstrap.php';
$pdo = getPDO();

if (($_GET['mine'] ?? '') === '1') {
    $u = require_login();
    $s = $pdo->prepare('SELECT l.*, m.display_name AS map_name FROM lineups l JOIN maps m ON m.id = l.map_id WHERE l.user_id = ? ORDER BY l.id DESC');
    $s->execute([$u['id']]);
} elseif (($_GET['pending'] ?? '') === '1') {
    require_admin();
    $s = $pdo->query('SELECT l.*, m.display_name AS map_name, u.nickname AS author FROM lineups l JOIN maps m ON m.id = l.map_id LEFT JOIN users u ON u.id = l.user_id WHERE l.status = 0 ORDER BY l.id');
} else {
    $id = filter_input(INPUT_GET, 'map_id', FILTER_VALIDATE_INT);
    if ($id) {
        $s = $pdo->prepare('SELECT l.*, u.nickname AS author FROM lineups l LEFT JOIN users u ON u.id = l.user_id WHERE l.map_id = ? AND l.status = 1 ORDER BY l.id DESC');
        $s->execute([$id]);
    } else {
        $s = $pdo->query('SELECT l.*, u.nickname AS author FROM lineups l LEFT JOIN users u ON u.id = l.user_id WHERE l.status = 1 ORDER BY l.id DESC');
    }
}
json_out($s->fetchAll());
