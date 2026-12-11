<?php
require_once dirname(__DIR__) . '/lib/common.php';
start_session(); $_SESSION = []; session_destroy();
header('Location: login.php'); exit;
