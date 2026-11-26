<?php
return [
    'host'    => getenv('CS2_DB_HOST') ?: 'localhost',
    'dbname'  => getenv('CS2_DB_NAME') ?: 'cs2lineups',
    'user'    => getenv('CS2_DB_USER') ?: 'cs2app',
    'pass'    => getenv('CS2_DB_PASS') ?: '',
    'charset' => 'utf8mb4',
];
