const express = require('express');
const router = express.Router();
const productService = require('../services/productService');
const discountService = require('../services/discountService');
const cache = require('../services/cacheService');
const logger = require('../middleware/logger');

// GET /api/products/search?query=&category=&minPrice=&maxPrice=&page=&limit=
router.get('/search', async (req, res) => {
  try {
    const { query, category, minPrice, maxPrice, page = 1, limit = 10 } = req.query;

    // Build cache key from query params
    const cacheKey = `search:${JSON.stringify({ query, category, minPrice, maxPrice, page, limit })}`;
    const cached = await cache.get(cacheKey);
    if (cached) {
      return res.json({ ...cached, cached: true });
    }

    const results = productService.search({ query, category, minPrice, maxPrice, page, limit });

    // Cache for 5 minutes
    await cache.set(cacheKey, results, 300);

    res.json({ ...results, cached: false });
  } catch (err) {
    logger.error(`Product search error: ${err.message}`);
    res.status(500).json({ error: 'Search failed' });
  }
});

// GET /api/products/:id — with optional discount calculation
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, couponCode } = req.query;

    const cacheKey = `product:${id}:${userId || 'anon'}:${couponCode || 'none'}`;
    const cached = await cache.get(cacheKey);
    if (cached) {
      return res.json({ ...cached, cached: true });
    }

    const product = productService.getById(id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Call PHP legacy service for discount calculation
    const pricing = await discountService.calculateDiscount(
      product.id,
      product.price,
      userId,
      couponCode
    );

    const response = { ...product, pricing };

    // Cache for 2 minutes (shorter TTL when personalized)
    const ttl = userId ? 120 : 300;
    await cache.set(cacheKey, response, ttl);

    res.json({ ...response, cached: false });
  } catch (err) {
    logger.error(`Product fetch error: ${err.message}`);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

module.exports = router;
