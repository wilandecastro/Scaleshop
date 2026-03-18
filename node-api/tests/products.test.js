const request = require('supertest');
const app = require('../src/app');

// Mock Redis so tests run without a real Redis instance
jest.mock('../src/services/cacheService', () => ({
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(undefined),
  del: jest.fn().mockResolvedValue(undefined)
}));

// Mock PHP discount service
jest.mock('../src/services/discountService', () => ({
  calculateDiscount: jest.fn().mockResolvedValue({
    originalPrice: 149.99,
    discountedPrice: 127.49,
    discountPercent: 15,
    discountAmount: 22.50,
    couponApplied: true,
    fallback: false
  })
}));

describe('Health Endpoints', () => {
  it('GET /health returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('scaleshop-node-api');
  });
});

describe('Product Search', () => {
  it('GET /api/products/search returns results', async () => {
    const res = await request(app).get('/api/products/search');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('items');
    expect(res.body).toHaveProperty('pagination');
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('filters by query string', async () => {
    const res = await request(app).get('/api/products/search?query=keyboard');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items[0].name.toLowerCase()).toContain('keyboard');
  });

  it('filters by category', async () => {
    const res = await request(app).get('/api/products/search?category=furniture');
    expect(res.status).toBe(200);
    res.body.items.forEach(item => {
      expect(item.category).toBe('furniture');
    });
  });

  it('filters by price range', async () => {
    const res = await request(app).get('/api/products/search?minPrice=50&maxPrice=150');
    expect(res.status).toBe(200);
    res.body.items.forEach(item => {
      expect(item.price).toBeGreaterThanOrEqual(50);
      expect(item.price).toBeLessThanOrEqual(150);
    });
  });

  it('returns empty array for no matches', async () => {
    const res = await request(app).get('/api/products/search?query=doesnotexist12345');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(0);
    expect(res.body.pagination.total).toBe(0);
  });

  it('paginates results correctly', async () => {
    const res = await request(app).get('/api/products/search?page=1&limit=3');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeLessThanOrEqual(3);
    expect(res.body.pagination.limit).toBe(3);
  });
});

describe('Product Detail', () => {
  it('GET /api/products/1 returns a product with pricing', async () => {
    const res = await request(app).get('/api/products/1');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('1');
    expect(res.body).toHaveProperty('pricing');
    expect(res.body.pricing).toHaveProperty('discountedPrice');
  });

  it('returns 404 for unknown product', async () => {
    const res = await request(app).get('/api/products/9999');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Product not found');
  });

  it('applies coupon code via PHP service', async () => {
    const res = await request(app).get('/api/products/1?couponCode=SAVE15');
    expect(res.status).toBe(200);
    expect(res.body.pricing.couponApplied).toBe(true);
    expect(res.body.pricing.discountPercent).toBe(15);
  });
});
