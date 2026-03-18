const express = require('express');
const router = express.Router();
const { createClient } = require('redis');

// GET /health — liveness probe
router.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'scaleshop-node-api', timestamp: new Date().toISOString() });
});

// GET /health/ready — readiness probe (checks Redis)
router.get('/ready', async (req, res) => {
  const checks = { api: 'ok', redis: 'unknown' };

  try {
    const client = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    await client.connect();
    await client.ping();
    await client.disconnect();
    checks.redis = 'ok';
  } catch {
    checks.redis = 'unavailable';
  }

  const allHealthy = Object.values(checks).every(v => v === 'ok');
  res.status(allHealthy ? 200 : 503).json({ status: allHealthy ? 'ready' : 'degraded', checks });
});

module.exports = router;
