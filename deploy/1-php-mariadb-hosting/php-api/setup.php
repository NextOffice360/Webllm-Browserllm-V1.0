<?php
declare(strict_types=1);

/**
 * Browser AI Studio — Interactive PHP + MariaDB Setup Wizard
 * Works both as a JSON API (for the React Setup Wizard) and as a standalone HTML installer.
 */

$configPath = __DIR__ . '/config.php';
$lockPath = __DIR__ . '/setup.lock';
$schemaPath = __DIR__ . '/schema.sql';

$isJsonRequest =
    (isset($_GET['format']) && $_GET['format'] === 'json') ||
    (isset($_SERVER['HTTP_ACCEPT']) && str_contains($_SERVER['HTTP_ACCEPT'], 'application/json')) ||
    (isset($_SERVER['CONTENT_TYPE']) && str_contains($_SERVER['CONTENT_TYPE'], 'application/json'));

function sendJson(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    echo json_encode($payload);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    sendJson(['ok' => true], 204);
}

$envStatus = [
    'phpVersion' => PHP_VERSION,
    'phpOk' => version_compare(PHP_VERSION, '7.4.0', '>='),
    'pdoMysqlOk' => extension_loaded('pdo_mysql'),
    'writableOk' => is_writable(__DIR__),
    'configExists' => file_exists($configPath),
    'locked' => file_exists($lockPath),
    'schemaExists' => file_exists($schemaPath),
];

if ($_SERVER['REQUEST_METHOD'] === 'GET' && $isJsonRequest) {
    sendJson(['ok' => true, 'status' => $envStatus]);
}

$existingConfig = [];
if (file_exists($configPath)) {
    $loaded = @include $configPath;
    if (is_array($loaded)) {
        $existingConfig = $loaded;
    }
}

$formValues = [
    'db_host' => (string) ($_POST['db_host'] ?? $existingConfig['db_host'] ?? 'localhost'),
    'db_port' => (string) ($_POST['db_port'] ?? $existingConfig['db_port'] ?? '3306'),
    'db_name' => (string) ($_POST['db_name'] ?? $existingConfig['db_name'] ?? ''),
    'db_user' => (string) ($_POST['db_user'] ?? $existingConfig['db_user'] ?? ''),
    'db_pass' => (string) ($_POST['db_pass'] ?? ''),
    'cors_origin' => (string) ($_POST['cors_origin'] ?? $existingConfig['cors_origin'] ?? '*'),
    'seed_demo' => $_SERVER['REQUEST_METHOD'] === 'POST' ? isset($_POST['seed_demo']) : true,
];

$actionResult = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $data = $isJsonRequest ? (json_decode($raw ?: '{}', true) ?: []) : $_POST;
    $action = (string) ($data['action'] ?? 'install');

    if ($envStatus['locked'] && $action !== 'test') {
        $msg = 'Setup is already locked (php-api/setup.lock exists). Delete setup.lock on the server if you want to reconfigure.';
        if ($isJsonRequest) {
            sendJson(['ok' => false, 'error' => $msg], 403);
        }
        $actionResult = ['ok' => false, 'message' => $msg];
    } elseif ($action === 'skip_db') {
        $actionResult = [
            'ok' => true,
            'message' => 'Configured for Browser-Only Offline Mode (IndexedDB). No MariaDB database is required.',
        ];
        if ($isJsonRequest) {
            sendJson(['ok' => true, 'message' => $actionResult['message']]);
        }
    } else {
        $host = trim((string) ($data['db_host'] ?? 'localhost'));
        $port = (int) ($data['db_port'] ?? 3306);
        $dbName = trim((string) ($data['db_name'] ?? ''));
        $dbUser = trim((string) ($data['db_user'] ?? ''));
        $dbPass = (string) ($data['db_pass'] ?? '');
        $corsOrigin = trim((string) ($data['cors_origin'] ?? '*')) ?: '*';
        $seedDemo = $isJsonRequest
            ? (!isset($data['seed_demo']) || (bool) $data['seed_demo'])
            : isset($_POST['seed_demo']);

        if ($dbName === '' || $dbUser === '') {
            $err = 'Database name and username are required.';
            if ($isJsonRequest) {
                sendJson(['ok' => false, 'error' => $err], 400);
            }
            $actionResult = ['ok' => false, 'message' => $err];
        } else {
            try {
                $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $host, $port, $dbName);
                $pdo = new PDO($dsn, $dbUser, $dbPass, [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                ]);

                if ($action === 'test') {
                    $msg = 'MariaDB connection succeeded!';
                    if ($isJsonRequest) {
                        sendJson(['ok' => true, 'message' => $msg]);
                    }
                    $actionResult = ['ok' => true, 'message' => $msg];
                } else {
                    if (!$envStatus['writableOk']) {
                        throw new RuntimeException('php-api/ directory is not writable by PHP. Set folder permissions to 755 or create config.php manually.');
                    }

                    $configArray = [
                        'db_host' => $host,
                        'db_port' => $port,
                        'db_name' => $dbName,
                        'db_user' => $dbUser,
                        'db_pass' => $dbPass,
                        'charset' => 'utf8mb4',
                        'cors_origin' => $corsOrigin,
                    ];

                    $phpContent = "<?php\nreturn " . var_export($configArray, true) . ";\n";
                    if (file_put_contents($configPath, $phpContent) === false) {
                        throw new RuntimeException('Failed to write php-api/config.php.');
                    }

                    $pdo->exec(
                        "CREATE TABLE IF NOT EXISTS products (
                            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                            sku VARCHAR(64) NOT NULL,
                            name VARCHAR(255) NOT NULL,
                            category VARCHAR(120) NOT NULL DEFAULT 'General',
                            price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
                            stock INT NOT NULL DEFAULT 0,
                            description TEXT NOT NULL,
                            embedding LONGTEXT NULL,
                            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                            PRIMARY KEY (id),
                            UNIQUE KEY uq_products_sku (sku),
                            KEY idx_products_category (category)
                        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
                    );

                    if ($seedDemo && file_exists($schemaPath)) {
                        $sql = file_get_contents($schemaPath);
                        if ($sql !== false) {
                            $statements = array_filter(array_map('trim', explode(";\n", str_replace("\r\n", "\n", $sql))));
                            foreach ($statements as $stmt) {
                                if ($stmt !== '' && !str_starts_with($stmt, '--')) {
                                    $pdo->exec($stmt);
                                }
                            }
                        }
                    }

                    @file_put_contents($lockPath, 'Installed at ' . gmdate('c') . "\n");
                    $msg = 'MariaDB connected, config.php created, products table ready, and setup locked!';
                    if ($isJsonRequest) {
                        sendJson(['ok' => true, 'message' => $msg]);
                    }
                    $actionResult = ['ok' => true, 'message' => $msg];
                }
            } catch (Throwable $e) {
                $err = 'Database setup error: ' . $e->getMessage();
                if ($isJsonRequest) {
                    sendJson(['ok' => false, 'error' => $err], 500);
                }
                $actionResult = ['ok' => false, 'message' => $err];
            }
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Browser AI Studio — PHP + MariaDB Setup Wizard</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; background: #0b1120; color: #eef2fb; margin: 0; padding: 32px 16px; }
    .box { max-width: 640px; margin: 0 auto; background: #121b2e; border: 1px solid #263654; border-radius: 16px; padding: 24px; }
    h1 { margin: 0 0 6px; font-size: 1.35rem; }
    p.sub { margin: 0 0 18px; color: #98a8c7; font-size: 0.9rem; }
    .checks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 18px; }
    .chk { background: #19243b; border: 1px solid #263654; border-radius: 10px; padding: 8px 12px; font-size: 0.82rem; }
    .ok { color: #34d399; font-weight: 600; }
    .bad { color: #f87171; font-weight: 600; }
    label { display: block; margin-bottom: 12px; font-size: 0.84rem; color: #cbd5e1; }
    input { width: 100%; box-sizing: border-box; margin-top: 4px; padding: 9px 11px; border-radius: 8px; border: 1px solid #263654; background: #0b1120; color: #fff; font-size: 0.9rem; }
    .row { display: grid; grid-template-columns: 2fr 1fr; gap: 10px; }
    .actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 16px; }
    button { border: 0; border-radius: 9px; padding: 10px 16px; font-weight: 600; cursor: pointer; font-size: 0.88rem; }
    .btn-primary { background: #4f8cff; color: #fff; }
    .btn-secondary { background: #19243b; color: #eef2fb; border: 1px solid #263654; }
    .alert { padding: 12px; border-radius: 10px; margin-bottom: 16px; font-size: 0.88rem; }
    .alert-ok { background: rgba(52,211,153,0.14); border: 1px solid rgba(52,211,153,0.35); color: #a7f3d0; }
    .alert-err { background: rgba(248,113,113,0.14); border: 1px solid rgba(248,113,113,0.35); color: #fecaca; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Browser AI Studio — Server Setup</h1>
    <p class="sub">Optional MariaDB database installer for shared PHP hosting. Leave blank or go straight to your app if you only want offline browser mode.</p>

    <div class="checks">
      <div class="chk">PHP <?= htmlspecialchars(PHP_VERSION) ?>: <span class="<?= $envStatus['phpOk'] ? 'ok' : 'bad' ?>"><?= $envStatus['phpOk'] ? 'OK' : 'Upgrade needed' ?></span></div>
      <div class="chk">PDO MySQL: <span class="<?= $envStatus['pdoMysqlOk'] ? 'ok' : 'bad' ?>"><?= $envStatus['pdoMysqlOk'] ? 'Enabled' : 'Missing' ?></span></div>
      <div class="chk">Folder Writable: <span class="<?= $envStatus['writableOk'] ? 'ok' : 'bad' ?>"><?= $envStatus['writableOk'] ? 'Yes' : 'No' ?></span></div>
      <div class="chk">Setup Lock: <span class="<?= $envStatus['locked'] ? 'ok' : 'bad' ?>"><?= $envStatus['locked'] ? 'Locked' : 'Unlocked' ?></span></div>
    </div>

    <?php if ($actionResult !== null): ?>
      <div class="alert <?= $actionResult['ok'] ? 'alert-ok' : 'alert-err' ?>">
        <?= htmlspecialchars($actionResult['message']) ?>
      </div>
    <?php endif; ?>

    <form method="post">
      <div class="row">
        <label>MariaDB Host <input name="db_host" value="<?= htmlspecialchars($formValues['db_host']) ?>" required /></label>
        <label>Port <input name="db_port" type="number" value="<?= htmlspecialchars($formValues['db_port']) ?>" required /></label>
      </div>
      <label>Database Name <input name="db_name" value="<?= htmlspecialchars($formValues['db_name']) ?>" placeholder="e.g. myuser_erp" required /></label>
      <label>Database Username <input name="db_user" value="<?= htmlspecialchars($formValues['db_user']) ?>" placeholder="e.g. myuser_ai" required /></label>
      <label>Database Password <input name="db_pass" type="password" value="<?= htmlspecialchars($formValues['db_pass']) ?>" placeholder="Enter MariaDB password" /></label>
      <label>Allowed Origin (CORS) <input name="cors_origin" value="<?= htmlspecialchars($formValues['cors_origin']) ?>" /></label>
      <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
        <input type="checkbox" name="seed_demo" value="1" <?= $formValues['seed_demo'] ? 'checked' : '' ?> style="width:auto; margin:0;" />
        Seed 6 sample ERP products into MariaDB
      </label>

      <div class="actions">
        <button class="btn-secondary" type="submit" name="action" value="test">Test Connection</button>
        <button class="btn-primary" type="submit" name="action" value="install">Install Database &amp; Create config.php</button>
        <a href="../" style="color:#93c5fd; align-self:center; font-size:0.86rem; margin-left:auto;">Open App →</a>
      </div>
    </form>
  </div>
</body>
</html>
