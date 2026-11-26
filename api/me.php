<?php
require __DIR__ . '/../bootstrap.php';
json_out(['user' => current_user(), 'csrf' => csrf_token()]);
