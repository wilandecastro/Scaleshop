<?php
declare(strict_types=1);

require_once __DIR__ . '/../vendor/autoload.php';

use Scaleshop\Controllers\DiscountController;

header('Content-Type: application/json');
header('X-Service: scaleshop-php-discount');

$method = $_SERVER['REQUEST_METHOD'];
$path   = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// ── Router ────────────────────────────────────────────────────────────────────
if ($path === '/health' && $method === 'GET') {
    echo json_encode([
        'status'    => 'ok',
        'service'   => 'scaleshop-php-discount',
        'timestamp' => date('c'),
    ]);
    exit;
}

if ($path === '/api/discounts/calculate' && $method === 'POST') {
    (new DiscountController())->calculate();
    exit;
}

if ($path === '/api/discounts/coupons' && $method === 'GET') {
    (new DiscountController())->listCoupons();
    exit;
}

// 404
http_response_code(404);
echo json_encode(['error' => 'Route not found', 'path' => $path]);
