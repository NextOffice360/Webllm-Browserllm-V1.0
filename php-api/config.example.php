<?php
// Copy this file to config.php and fill in your MariaDB credentials from cPanel / hosting panel.
// Keep config.php out of public Git repositories.

return [
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'your_erp_database',
    'db_user' => 'your_db_username',
    'db_pass' => 'your_db_password',
    'charset' => 'utf8mb4',
    // Set to your site origin (e.g. 'https://yourdomain.com') in production, or '*' for open testing
    'cors_origin' => '*',
];
