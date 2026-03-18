const axios = require('axios');
const logger = require('../middleware/logger');

const PHP_SERVICE_URL = process.env.PHP_SERVICE_URL || 'http://localhost:8080';
const TIMEOUT_MS = parseInt(process.env.PHP_SERVICE_TIMEOUT_MS || '3000');

/**
 * Calls the PHP Legacy Discount Service to calculate the final price.
 * Falls back gracefully if the service is unavailable.
 */
async function calculateDiscount(productId, basePrice, userId = null, couponCode = null) {
  try {
    const response = await axios.post(
      `${PHP_SERVICE_URL}/api/discounts/calculate`,
      { productId, basePrice, userId, couponCode },
      {
        timeout: TIMEOUT_MS,
        headers: { 'Content-Type': 'application/json', 'X-Service': 'scaleshop-node-api' }
      }
    );

    return response.data;
  } catch (err) {
    logger.warn(`PHP discount service unavailable: ${err.message}. Using base price.`);
    // Graceful fallback — return full price with no discount
    return {
      originalPrice: basePrice,
      discountedPrice: basePrice,
      discountPercent: 0,
      discountAmount: 0,
      couponApplied: false,
      fallback: true
    };
  }
}

module.exports = { calculateDiscount };
