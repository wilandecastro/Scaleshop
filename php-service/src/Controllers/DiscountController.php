<?php

namespace Scaleshop\Controllers;

use Scaleshop\Services\DiscountCalculator;

class DiscountController
{
    private DiscountCalculator $calculator;

    public function __construct()
    {
        $this->calculator = new DiscountCalculator();
    }

    public function calculate(): void
    {
        $body = json_decode(file_get_contents('php://input'), true);

        if (!$body || !isset($body['productId'], $body['basePrice'])) {
            $this->json(['error' => 'productId and basePrice are required'], 400);
            return;
        }

        $basePrice = (float) $body['basePrice'];
        if ($basePrice <= 0) {
            $this->json(['error' => 'basePrice must be a positive number'], 422);
            return;
        }

        $result = $this->calculator->calculate(
            (string) $body['productId'],
            $basePrice,
            $body['userId']     ?? null,
            $body['couponCode'] ?? null,
            $body['category']   ?? null
        );

        $this->json($result, 200);
    }

    public function listCoupons(): void
    {
        // Expose available coupon codes (for demo/docs purposes)
        $this->json([
            'coupons' => ['SAVE10', 'SAVE15', 'SAVE20', 'FLAT5', 'FLAT20', 'WELCOME'],
            'note'    => 'Some coupons require a minimum order amount'
        ]);
    }

    private function json(array $data, int $status = 200): void
    {
        http_response_code($status);
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
