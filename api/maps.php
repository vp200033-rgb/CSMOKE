<?php
require __DIR__ . '/../bootstrap.php';
json_out(getPDO()->query('SELECT id, name, display_name, radar_image_url, logo_image_url, description FROM maps WHERE active_pool = 1 ORDER BY id')->fetchAll());
