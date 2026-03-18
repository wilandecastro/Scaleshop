/**
 * k6 Load Test — ScaleShop Product Search
 *
 * Run:
 *   k6 run --vus 100 --duration 60s load-tests/product-search.js
 *   k6 run load-tests/product-search.js   (uses scenarios defined below)
 *
 * To output metrics to CloudWatch:
 *   K6_STATSD_ENABLE_TAGS=true k6 run --out statsd load-tests/product-search.js
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const errorRate       = new Rate('error_rate');
const searchDuration  = new Trend('search_duration_ms', true);
const detailDuration  = new Trend('detail_duration_ms', true);
const cacheHits       = new Counter('cache_hits');

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// ── Test scenarios ─────────────────────────────────────────────────────────────
export const options = {
  scenarios: {
    // Warm-up: 10 users for 30s
    warmup: {
      executor: 'constant-vus',
      vus: 10,
      duration: '30s',
      tags: { scenario: 'warmup' },
    },
    // Ramp-up to 1000 concurrent users
    stress: {
      executor: 'ramping-vus',
      startTime: '35s',
      startVUs: 0,
      stages: [
        { duration: '60s', target: 200 },
        { duration: '60s', target: 500 },
        { duration: '60s', target: 1000 },
        { duration: '60s', target: 1000 }, // sustain peak
        { duration: '30s', target: 0 },    // ramp down
      ],
      tags: { scenario: 'stress' },
    },
    // Spike test
    spike: {
      executor: 'ramping-vus',
      startTime: '320s',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 1000 },
        { duration: '30s', target: 1000 },
        { duration: '10s', target: 0 },
      ],
      tags: { scenario: 'spike' },
    },
  },

  thresholds: {
    // 95th percentile under 500ms
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    // Error rate below 1%
    error_rate: ['rate<0.01'],
    // Search stays fast
    search_duration_ms: ['p(95)<400'],
    // Detail endpoint with discount calculation
    detail_duration_ms: ['p(95)<600'],
  },
};

const SEARCH_QUERIES = ['keyboard', 'mouse', 'monitor', 'headphones', 'desk', ''];
const CATEGORIES     = ['electronics', 'furniture', ''];
const PRODUCT_IDS    = ['1', '2', '3', '4', '5', '6', '7', '8'];
const COUPONS        = ['SAVE10', 'SAVE15', 'WELCOME', '', ''];

function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ── Main test logic ────────────────────────────────────────────────────────────
export default function () {
  const headers = { 'Content-Type': 'application/json' };

  group('Product Search', () => {
    const query    = randomItem(SEARCH_QUERIES);
    const category = randomItem(CATEGORIES);
    const url      = `${BASE_URL}/api/products/search?query=${query}&category=${category}&limit=10`;

    const res = http.get(url, { headers, tags: { endpoint: 'search' } });
    const start = Date.now();

    const ok = check(res, {
      'search: status 200':       (r) => r.status === 200,
      'search: has items':        (r) => r.json('items') !== undefined,
      'search: has pagination':   (r) => r.json('pagination') !== undefined,
      'search: response time ok': (r) => r.timings.duration < 500,
    });

    errorRate.add(!ok);
    searchDuration.add(res.timings.duration);

    if (res.json('cached') === true) cacheHits.add(1);
  });

  sleep(Math.random() * 0.5);

  group('Product Detail with Discount', () => {
    const id     = randomItem(PRODUCT_IDS);
    const coupon = randomItem(COUPONS);
    const url    = `${BASE_URL}/api/products/${id}${coupon ? `?couponCode=${coupon}` : ''}`;

    const res = http.get(url, { headers, tags: { endpoint: 'detail' } });

    const ok = check(res, {
      'detail: status 200':         (r) => r.status === 200,
      'detail: has pricing':        (r) => r.json('pricing') !== undefined,
      'detail: has discountedPrice':(r) => r.json('pricing.discountedPrice') !== null,
    });

    errorRate.add(!ok);
    detailDuration.add(res.timings.duration);
  });

  sleep(Math.random() * 1);
}

// ── Summary output ─────────────────────────────────────────────────────────────
export function handleSummary(data) {
  return {
    'load-tests/results/summary.json': JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}

function textSummary(data, opts) {
  const metrics = data.metrics;
  return `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  ScaleShop Load Test Summary
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Total Requests : ${metrics.http_reqs?.values?.count ?? 'N/A'}
  Failed         : ${metrics.http_req_failed?.values?.count ?? 'N/A'}
  Error Rate     : ${((metrics.error_rate?.values?.rate ?? 0) * 100).toFixed(2)}%

  Search p95     : ${metrics.search_duration_ms?.values?.['p(95)']?.toFixed(0) ?? 'N/A'} ms
  Detail p95     : ${metrics.detail_duration_ms?.values?.['p(95)']?.toFixed(0) ?? 'N/A'} ms
  Overall p95    : ${metrics.http_req_duration?.values?.['p(95)']?.toFixed(0) ?? 'N/A'} ms
  Cache Hits     : ${metrics.cache_hits?.values?.count ?? 0}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
}
