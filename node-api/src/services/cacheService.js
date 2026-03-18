const { createClient } = require('redis');
const logger = require('../middleware/logger');

let client = null;
let isConnected = false;

async function getClient() {
  if (client && isConnected) return client;

  client = createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    socket: { reconnectStrategy: (retries) => Math.min(retries * 50, 2000) }
  });

  client.on('error', (err) => {
    logger.warn(`Redis error: ${err.message}`);
    isConnected = false;
  });

  client.on('connect', () => {
    logger.info('Redis connected');
    isConnected = true;
  });

  client.on('end', () => { isConnected = false; });

  try {
    await client.connect();
  } catch (err) {
    logger.warn(`Redis unavailable, running without cache: ${err.message}`);
    client = null;
  }

  return client;
}

async function get(key) {
  try {
    const c = await getClient();
    if (!c) return null;
    const value = await c.get(key);
    return value ? JSON.parse(value) : null;
  } catch (err) {
    logger.warn(`Cache get failed: ${err.message}`);
    return null;
  }
}

async function set(key, value, ttlSeconds = 300) {
  try {
    const c = await getClient();
    if (!c) return;
    await c.setEx(key, ttlSeconds, JSON.stringify(value));
  } catch (err) {
    logger.warn(`Cache set failed: ${err.message}`);
  }
}

async function del(key) {
  try {
    const c = await getClient();
    if (!c) return;
    await c.del(key);
  } catch (err) {
    logger.warn(`Cache del failed: ${err.message}`);
  }
}

module.exports = { get, set, del };
