<?php
function getPDO(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $localConfig = __DIR__ . '/config.local.php';
        $c = require is_file($localConfig) ? $localConfig : __DIR__ . '/config.php';
        $pdo = new PDO("mysql:host={$c['host']};dbname={$c['dbname']};charset={$c['charset']}", $c['user'], $c['pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    }
    return $pdo;
}
