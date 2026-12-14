<?php
declare(strict_types=1);

$configPath = __DIR__ . '/config.php';
$examplePath = __DIR__ . '/config.example.php';
$config = file_exists($configPath) ? require $configPath : require $examplePath;

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: ' . ($config['cors_origin'] ?? '*'));
header('Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (!file_exists($configPath)) {
    http_response_code(503);
    echo json_encode([
        'ok' => false,
        'error' => 'php-api/config.php not found. Copy config.example.php to config.php with your MariaDB credentials.',
    ]);
    exit;
}

try {
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=%s',
        $config['db_host'],
        (int) ($config['db_port'] ?? 3306),
        $config['db_name'],
        $config['charset'] ?? 'utf8mb4'
    );

    $pdo = new PDO($dsn, $config['db_user'], $config['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'MariaDB connection failed: ' . $e->getMessage(),
    ]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->query('SELECT id, sku, name, category, price, stock, description, embedding FROM products ORDER BY id DESC');
    $rows = $stmt->fetchAll();

    $products = array_map(static function (array $row): array {
        $embedding = null;
        if (!empty($row['embedding'])) {
            $decoded = json_decode((string) $row['embedding'], true);
            if (is_array($decoded)) {
                $embedding = array_map('floatval', $decoded);
            }
        }
        return [
            'id' => (int) $row['id'],
            'sku' => (string) $row['sku'],
            'name' => (string) $row['name'],
            'category' => (string) $row['category'],
            'price' => (float) $row['price'],
            'stock' => (int) $row['stock'],
            'description' => (string) $row['description'],
            'embedding' => $embedding,
        ];
    }, $rows);

    echo json_encode(['ok' => true, 'products' => $products]);
    exit;
}

$rawBody = file_get_contents('php://input');
$input = json_decode($rawBody ?: '{}', true);
if (!is_array($input)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid JSON request body.']);
    exit;
}

if ($method === 'POST') {
    $sku = trim((string) ($input['sku'] ?? ''));
    $name = trim((string) ($input['name'] ?? ''));
    $category = trim((string) ($input['category'] ?? 'General'));
    $price = (float) ($input['price'] ?? 0);
    $stock = (int) ($input['stock'] ?? 0);
    $description = trim((string) ($input['description'] ?? ''));

    if ($name === '' || $description === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Product name and description are required.']);
        exit;
    }

    if ($sku === '') {
        $sku = 'ITEM-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
    }

    $embeddingJson = null;
    if (isset($input['embedding']) && is_array($input['embedding'])) {
        $embeddingJson = json_encode(array_map('floatval', $input['embedding']));
    }

    $stmt = $pdo->prepare(
        'INSERT INTO products (sku, name, category, price, stock, description, embedding)
         VALUES (:sku, :name, :category, :price, :stock, :description, :embedding)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           category = VALUES(category),
           price = VALUES(price),
           stock = VALUES(stock),
           description = VALUES(description),
           embedding = COALESCE(VALUES(embedding), embedding)'
    );

    $stmt->execute([
        ':sku' => $sku,
        ':name' => $name,
        ':category' => $category !== '' ? $category : 'General',
        ':price' => $price,
        ':stock' => $stock,
        ':description' => $description,
        ':embedding' => $embeddingJson,
    ]);

    echo json_encode([
        'ok' => true,
        'id' => (int) $pdo->lastInsertId(),
        'sku' => $sku,
    ]);
    exit;
}

if ($method === 'PATCH') {
    // Save browser-computed embeddings back to MariaDB so future visitors get instant search
    $updates = $input['embeddings'] ?? null;
    if (!is_array($updates)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Expected embeddings array.']);
        exit;
    }

    $stmt = $pdo->prepare('UPDATE products SET embedding = :embedding WHERE sku = :sku');
    $updatedCount = 0;

    foreach ($updates as $item) {
        if (!is_array($item) || empty($item['sku']) || !isset($item['embedding']) || !is_array($item['embedding'])) {
            continue;
        }
        $stmt->execute([
            ':sku' => (string) $item['sku'],
            ':embedding' => json_encode(array_map('floatval', $item['embedding'])),
        ]);
        $updatedCount += $stmt->rowCount();
    }

    echo json_encode(['ok' => true, 'updated' => $updatedCount]);
    exit;
}

http_response_code(405);
echo json_encode(['ok' => false, 'error' => 'Method not allowed.']);
