<?php
// Runs before Apache starts, outside the public document root.
$password = getenv('ADMIN_PASSWORD');
if (strlen($password) < 12 || strlen($password) > 72) {
    throw new RuntimeException('Choose a 12–72 byte local admin password.');
}
$db = new PDO('mysql:host=db;dbname=wayfare;charset=utf8mb4', 'wayfare', getenv('DB_PASSWORD'));
$hash = password_hash($password, PASSWORD_DEFAULT);
$db->prepare("INSERT INTO users(email,password_hash,role) VALUES ('admin@example.test',?,'admin')
    ON DUPLICATE KEY UPDATE password_hash=?,role='admin'")->execute([$hash,$hash]);
