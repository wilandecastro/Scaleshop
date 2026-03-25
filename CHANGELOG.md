# ScaleShop — Project Changelog

A record of every build phase, commit, and update made to the ScaleShop project from initial setup to full-stack deployment.

---

## Phase 4 — React Frontend + README · 2026-03-25

**Commits:** `172783d`, `b68e67a`

### Frontend (React/TypeScript)
- Built full ecommerce UI from scratch at `frontend/`
- Stack: React 18, TypeScript, Vite, Tailwind CSS, Zustand, TanStack Query, React Router, Lucide icons
- **Pages:** Home (hero, featured products, category banners, coupon showcase), Product Catalog, Product Detail, Checkout, Order Success
- **Components:** Header (sticky, mobile-responsive, search), Footer, ProductCard, ProductFilters (sidebar), StarRating, CartDrawer (slide-in)
- Live coupon application on product detail page — calls `GET /api/products/:id?couponCode=` and reflects real discount data from the PHP service
- Persisted cart via Zustand with discount-aware subtotals
- Vite dev proxy: `/api` and `/health` forwarded to `localhost:3000` for local development
- Multi-stage Dockerfile (Node build → nginx serve) for production deployment
- `frontend/.env.example` documents `VITE_API_URL` for ALB endpoint override

### Repo hygiene
- Added root `.gitignore` — excludes `node_modules/`, `.terraform/`, `dist/`, `.env`, `*.tfstate`
- Added `iam_policy.json` — LBC IAM policy document
- Added `force_delete = true` to ECR repositories in `terraform/ecr.tf` for clean `terraform destroy`

### Documentation
- `README.md` — full project overview covering all 4 phases, architecture diagram, repo structure, local dev setup, coupon reference, Terraform usage, live deployment details, and full tech stack table
- `CHANGELOG.md` — this file

---

## Phase 3 — Terraform IaC + CI/CD Pipeline · 2026-03-18

**Commits:** `12ca1ef`, `9692d06`, `e8fb58d`, `f120ae0`

### Terraform Infrastructure as Code
- Created `terraform/` directory managing all 16 AWS resources as HCL
- **Resources covered:** EKS cluster, managed node group, 2× ECR repositories, IAM roles (cluster, nodes, LBC), IAM policy attachments, IAM policy (LBC), OIDC identity provider, Kubernetes service account, Helm release for AWS Load Balancer Controller
- **Provider bootstrap fix:** configured `kubernetes` and `helm` providers using `data "aws_eks_cluster"` data sources instead of resource references — prevents `localhost:80 connection refused` during plan when cluster is `(known after apply)`
- **`imports.tf`:** HCL import blocks (Terraform ≥1.5) for all 16 pre-existing CLI-provisioned resources — idempotent across runs
- **Subnet drift guard:** `lifecycle { ignore_changes = [vpc_config[0].subnet_ids] }` on cluster and `ignore_changes = [scaling_config[0].desired_size, subnet_ids]` on node group — prevents forced replacement from VPC data source returning extra subnets (e.g. `us-east-1f`)
- **`bootstrap_self_managed_addons = false`:** explicitly pinned to match CLI-created cluster and avoid `ForceNew` replacement
- **ECR `for_each` map:** switched from `toset()` to explicit map with simple keys (`node-api`, `php-service`) to resolve import address resolution issues with slash characters in set keys
- **IAM policy ARN literal:** `policy_arn` on attachment uses `"arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/..."` instead of `aws_iam_policy.lbc.arn` — prevents `(known after apply)` from triggering `ForceNew` on the attachment
- **IAM `description` omitted:** `ForceNew` attribute — omitting it avoids destroy/recreate when importing CLI-created policy with no description

### CI/CD Pipeline (GitHub Actions)
- 5-stage pipeline: Test Node API → Test PHP Service → Build & Push to ECR → Deploy to EKS → Smoke Tests
- ECR image URI constructed directly in deploy job from secrets + `github.sha` (fixes placeholder substitution bug)
- Added `package-lock.json` to enable npm dependency caching in CI
- Newman (Postman CLI) smoke tests run post-deploy against the live ALB endpoint

### Errors resolved (documented in `scalableshop.md` §8, errors 9–18)
| # | Error | Fix |
|---|---|---|
| 9 | `RepositoryAlreadyExistsException` / `ResourceInUseException` on first apply | Added `imports.tf` with HCL import blocks for all 16 resources |
| 10 | Wrong IAM role names created in state | Removed from state, deleted orphan roles from AWS, corrected names in HCL |
| 11 | ECR `for_each` key slash resolution failure | Switched from `toset()` to explicit map with simple keys |
| 12 | `bootstrap_self_managed_addons` forces cluster replacement | Explicitly set `= false` in `eks.tf` |
| 13 | IAM policy `description` forces replacement | Removed `description` field from HCL |
| 14 | Node group subnet drift (`us-east-1f`) triggers replacement | `ignore_changes` on subnet_ids + `sort()` for determinism |
| 15 | LBC policy attachment `(known after apply)` ARN forces replacement | Literal ARN string with account ID interpolation |
| 16 | Kubernetes/Helm provider `connection refused localhost:80` | Switched to data sources for cluster endpoint |
| 17 | EKS API rejects subnet update during apply | `ignore_changes` on cluster VPC subnet_ids |
| 18 | Browser 404 on root URL | Expected — API has no `/` route; use `/health` or `/api/products` |

---

## Phase 2 — EKS Deployment · 2026-03-10

**Commits:** `903fd8a`, `0bca05a`

### Kubernetes Manifests (`k8s/`)
- Namespace `scaleshop` for full resource isolation
- ConfigMap with all service environment variables (`NODE_ENV`, `REDIS_URL`, `PHP_SERVICE_URL`, etc.)
- **node-api deployment:** 2 replicas, rolling update (max 1 surge, 0 unavailable), pod anti-affinity, liveness + readiness probes, resource requests/limits (`100m`/`128Mi` → `500m`/`512Mi`)
- **php-service deployment:** 2 replicas, same rolling strategy, health probes
- **redis deployment:** 1 replica, 256 MB maxmemory, LRU eviction
- **HPA:** node-api scales 2–10 pods, triggers at CPU > 60% or memory > 70%; scale-up +2 pods/60 s, scale-down −1 pod/120 s with 60 s stabilisation
- **ALB Ingress:** internet-facing, IP target type; routes `/api/products/*` and `/health` to node-api:80; explicit subnet annotation (4 subnets) to skip `us-east-1e` AZ which doesn't support EKS control plane

### Fixes applied
- Switched from HTTPS to HTTP-only ALB (removed placeholder SSL cert ARN that caused listener errors)
- Pinned explicit subnet IDs in ingress annotation to bypass auto-discovery returning incompatible AZ
- Fixed ECR image URI construction in CI deploy job (was using unresolved placeholder variable)

### Errors resolved (documented in `scalableshop.md` §8, errors 1–8)
| # | Error | Fix |
|---|---|---|
| 1 | `UnsupportedAvailabilityZoneException` on cluster create | Excluded `us-east-1e` from subnet list |
| 2 | Node group creation failed — subnet AZ mismatch | Matched subnets to cluster-compatible AZs |
| 3 | ALB controller CrashLoopBackOff | Correct OIDC trust policy + IAM role binding |
| 4 | Ingress stuck in Pending — ALB not provisioned | Fixed service account annotation with correct role ARN |
| 5 | `InvalidParameterException` — subnet auto-discovery failure | Pinned subnets explicitly in ingress annotation |
| 6 | HTTPS listener error — invalid certificate ARN | Removed SSL annotation, switched to HTTP-only |
| 7 | CI deploy job — image URI not resolving | Constructed URI directly from secrets + git SHA |
| 8 | `npm ci` failing in CI — missing lock file | Added `package-lock.json` |

---

## Phase 1 — Core Microservices Backend · 2026-03-05

**Commit:** `993040b`

### Node.js API (`node-api/`)
- Express 4 app with Helmet (security headers), CORS, and express-rate-limit (500 req / 15 min on `/api/`)
- Structured logging with Winston
- **`GET /api/products/search`** — full-text + category + price range filtering, pagination (`page`, `limit`), Redis-cached 5 min
- **`GET /api/products/:id`** — product detail with live pricing from PHP service; personalised cache key includes `userId` and `couponCode` (2 min TTL); anonymous requests cached 5 min
- **`GET /health`** — liveness probe
- **`GET /health/ready`** — readiness probe (checks Redis connectivity)
- 8 in-memory products: electronics (keyboard, mouse, hub, monitor, headphones, webcam, laptop stand) and furniture (desk mat, standing desk)
- Graceful degradation: if PHP service times out (3 s), returns base price with `fallback: true`

### PHP Discount Service (`php-service/`)
- PHP 8.2-FPM + nginx (port 8080), PSR-4 autoloading, no framework
- **`POST /api/discounts/calculate`** — applies rules in order: category discount → VIP loyalty → coupon code; max 50% total
- Category discounts: electronics 5%, furniture 8%
- VIP discount: +5% for `userId` starting with `VIP_`
- 6 coupon codes with type (`percent` / `fixed`) and minimum order thresholds
- **`GET /api/discounts/coupons`** — lists available codes
- **`GET /health`** — service health check
- Multi-stage Dockerfile: Composer build stage → PHP-FPM + nginx runtime, non-root user

### Redis Cache (`redis/`)
- Redis 7 Alpine, 256 MB max memory, `allkeys-lru` eviction policy
- Node.js client wrapper with `get`, `set` (with TTL), and `del` helpers
- Graceful fallback — cache miss never causes an error, just fetches fresh data

### Local Development
- `docker-compose.yml` — all three services on `scaleshop-network`, port mappings for direct access
- Jest test suite for Node API (health, search, product detail, pagination, coupon application)
- Postman collection + Newman smoke tests

---

## Live Deployment

| Resource | Details |
|---|---|
| EKS Cluster | `scaleshop-cluster` · Kubernetes 1.30 · `us-east-1` |
| Node type | `t3.medium` · 2 nodes |
| ALB Endpoint | `k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com` |
| ECR (node-api) | `664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/node-api` |
| ECR (php-service) | `664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/php-service` |
| AWS Account | `664161236446` · region `us-east-1` |
