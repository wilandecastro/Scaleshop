<?php

namespace Scaleshop\Services;

class DiscountCalculator
{
    // Coupon definitions — in production these would live in a DB
    private const COUPONS = [
        'SAVE10'   => ['type' => 'percent', 'value' => 10,  'min_order' => 0],
        'SAVE15'   => ['type' => 'percent', 'value' => 15,  'min_order' => 50],
        'SAVE20'   => ['type' => 'percent', 'value' => 20,  'min_order' => 100],
        'FLAT5'    => ['type' => 'fixed',   'value' => 5,   'min_order' => 20],
        'FLAT20'   => ['type' => 'fixed',   'value' => 20,  'min_order' => 80],
        'WELCOME'  => ['type' => 'percent', 'value' => 12,  'min_order' => 0],
    ];

    // Category-based automatic discounts
    private const CATEGORY_DISCOUNTS = [
        'electronics' => 5,
        'furniture'   => 8,
    ];

    public function calculate(
        string $productId,
        float $basePrice,
        ?string $userId,
        ?string $couponCode,
        ?string $category = null
    ): array {
        $discount = 0.0;
        $couponApplied = false;
        $appliedRules = [];

        // 1. Category auto-discount
        if ($category && isset(self::CATEGORY_DISCOUNTS[$category])) {
            $catDiscount = self::CATEGORY_DISCOUNTS[$category];
            $discount += $catDiscount;
            $appliedRules[] = "Category discount: {$catDiscount}%";
        }

        // 2. Loyalty discount (mock: users with ID starting with 'VIP' get extra 5%)
        if ($userId && str_starts_with(strtoupper($userId), 'VIP')) {
            $discount += 5;
            $appliedRules[] = 'VIP loyalty discount: 5%';
        }

        // 3. Coupon code
        if ($couponCode) {
            $code = strtoupper(trim($couponCode));
            if (isset(self::COUPONS[$code])) {
                $coupon = self::COUPONS[$code];
                if ($basePrice >= $coupon['min_order']) {
                    if ($coupon['type'] === 'percent') {
                        $discount += $coupon['value'];
                        $appliedRules[] = "Coupon {$code}: {$coupon['value']}% off";
                    } elseif ($coupon['type'] === 'fixed') {
                        // Convert fixed amount to percent equivalent for unified calculation
                        $percentEquiv = ($coupon['value'] / $basePrice) * 100;
                        $discount += $percentEquiv;
                        $appliedRules[] = "Coupon {$code}: \${$coupon['value']} off";
                    }
                    $couponApplied = true;
                }
            }
        }

        // Cap total discount at 50%
        $discount = min($discount, 50.0);

        $discountAmount = round($basePrice * ($discount / 100), 2);
        $discountedPrice = round($basePrice - $discountAmount, 2);

        return [
            'originalPrice'   => $basePrice,
            'discountedPrice' => $discountedPrice,
            'discountPercent' => round($discount, 2),
            'discountAmount'  => $discountAmount,
            'couponApplied'   => $couponApplied,
            'appliedRules'    => $appliedRules,
            'fallback'        => false,
        ];
    }
}
