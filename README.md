# ScaleShop

A cloud-native e-commerce platform built on a microservices architecture and deployed to AWS EKS. The project covers the full stack — backend APIs, infrastructure as code, CI/CD automation, and a modern React frontend.

![Architecture](architecture.png)

---

## Project Summary

ScaleShop was built in four major phases, each adding a new layer of production readiness:

### Phase 1 — Core Microservices Backend
The foundation: two backend services wired together with Redis caching and a local Docker Compose environment.

- **Node.js API** (Express, port 3000) — product search with category/price/query filters, paginated results, and product detail with real-time pricing. Rate-limited (500 req / 15 min), secured with Helmet, CORS-enabled, and structured logging via Winston.
- **PHP Discount Service** (PHP 8.2 + nginx, port 8080) — isolated pricing engine that calculates category discounts (5–8%), VIP loyalty discounts (5% for user IDs prefixed `VIP_`), and six coupon codes (`SAVE10`, `SAVE15`, `SAVE20`, `FLAT5`, `FLAT20`, `WELCOME`). Max total discount capped at 50%.
- **Redis** (port 6379) — LRU cache with a 256 MB limit. Search results cached for 5 minutes; product detail cached for 2–5 minutes depending on personalisation. Graceful degradation if Redis is unavailable.
- **Docker Compose** — single-command local environment with all three services networked together.

### Phase 2 — Kubernetes on AWS EKS
All three services promoted to a production-grade Kubernetes deployment on AWS.

- **EKS cluster** (`scaleshop-cluster`, Kubernetes 1.30, `us-east-1`, `t3.medium` nodes)
- **Namespace isolation** — all resources in the `scaleshop` namespace
- **Deployments** — 2 replicas each for node-api and php-service; 1 for Redis
- **HPA** — node-api scales 2–10 pods on CPU > 60% or memory > 70%
- **ALB Ingress** — AWS Application Load Balancer routes `/api/products/*` and `/health` to node-api; explicit subnet pinning to avoid unsupported AZs
- **ConfigMap** — centralised environment config for all services
- **Rolling updates** — zero-downtime deploys (max 1 surge, 0 unavailable)
- **Pod anti-affinity** — pods spread across nodes for resilience
- **ECR** — private container registry with `latest` + git-SHA tags

### Phase 3 — CI/CD Pipeline + Terraform IaC
Full automation from code push to live deployment, plus the entire AWS infrastructure defined as code.

**GitHub Actions pipeline** (`.github/workflows/ci-cd.yml`):
1. Test Node.js API — Jest with coverage
2. Test PHP Service — syntax check via PHP 8.2
3. Build & push both Docker images to ECR (tagged `latest` + git SHA)
4. Deploy to EKS — `kubectl apply` all manifests, rolling image update, 120 s rollout wait
5. Smoke tests — Newman (Postman CLI) validates all key endpoints post-deploy

**Terraform** (`terraform/`):
- Manages all 16 AWS resources: EKS cluster, managed node group, ECR repos, IAM roles + policy attachments, OIDC provider, Kubernetes service account, and Helm release for the AWS Load Balancer Controller
- Provider chicken-and-egg solved with data sources (not resource references) for the `kubernetes` and `helm` providers
- `lifecycle { ignore_changes }` guards against subnet drift and Cluster Autoscaler desiredSize changes
- HCL import blocks (`imports.tf`) adopt pre-existing CLI-provisioned resources into state — idempotent across runs
- `force_delete = true` on ECR repos for clean `terraform destroy`

### Phase 4 — React Frontend
A full ecommerce UI that integrates directly with the live backend APIs.

- **React 18 + TypeScript + Vite** — type-safe, fast build
- **Tailwind CSS** — utility-first design system with custom brand colours, card shadows, and animation utilities
- **TanStack Query** — server state management with 2-minute stale time matching API cache TTLs
- **Zustand** — persisted cart store with discount-aware subtotals
- **React Router** — client-side routing for all pages
- **Pages:** Home (hero, featured products, coupon showcase), Product Catalog (filters, sort, search, pagination), Product Detail (live coupon application via API, qty selector), Checkout (shipping form, order summary, tax/shipping calc), Order Success
- **Cart drawer** — slide-in panel with coupon hints, qty controls, discount display
- **Dockerfile** — multi-stage build (Node → nginx), proxies `/api` to node-api

---

## Architecture

```
Browser
  └── React Frontend (Vite / nginx)
        └── /api/* proxied to →
              AWS ALB
                └── EKS (scaleshop namespace)
                      ├── node-api (2–10 pods, HPA)
                      │     ├── GET /api/products/search
                      │     ├── GET /api/products/:id
                      │     └── GET /health
                      ├── php-service (2 pods)
                      │     └── POST /api/discounts/calculate
                      └── redis (1 pod, LRU cache)
```

**Data flow for product detail with discount:**
1. Frontend calls `GET /api/products/:id?couponCode=SAVE15`
2. node-api checks Redis cache (miss → forward)
3. node-api calls php-service `POST /api/discounts/calculate`
4. php-service applies category + VIP + coupon rules, returns pricing
5. node-api caches result, responds to frontend
6. Frontend renders original price, discounted price, applied rules

---

## Repository Structure

```
scaleshop/
├── node-api/               # Node.js Express API
│   ├── src/
│   │   ├── app.js
│   │   ├── routes/         # products.js, health.js
│   │   ├── services/       # productService, discountService, cacheService
│   │   └── middleware/     # logger.js
│   ├── tests/              # Jest unit tests
│   └── Dockerfile
├── php-service/            # PHP discount engine
│   ├── public/index.php
│   ├── src/
│   │   ├── Controllers/DiscountController.php
│   │   └── Services/DiscountCalculator.php
│   └── Dockerfile
├── frontend/               # React/TypeScript UI
│   ├── src/
│   │   ├── pages/          # Home, Products, ProductDetail, Checkout, OrderSuccess
│   │   ├── components/     # Header, Footer, ProductCard, ProductFilters, CartDrawer
│   │   ├── store/          # cartStore.ts (Zustand)
│   │   ├── api/            # client.ts (Axios)
│   │   └── types/          # index.ts
│   ├── Dockerfile
│   └── vite.config.ts
├── k8s/                    # Kubernetes manifests
│   ├── namespace.yaml
│   ├── configmap.yaml
│   ├── ingress.yaml
│   ├── node-api/           # deployment, service, hpa
│   ├── php-service/        # deployment, service
│   └── redis/              # deployment, service
├── terraform/              # AWS infrastructure as code
│   ├── eks.tf, ecr.tf, iam.tf, oidc.tf, helm.tf
│   ├── imports.tf          # HCL import blocks for existing resources
│   └── variables.tf
├── tests/postman/          # Newman smoke tests
├── load-tests/             # Load testing scripts
├── docker-compose.yml      # Local development
├── .github/workflows/      # CI/CD pipeline
└── scalableshop.md         # Full deployment runbook
```

---

## Running Locally

**Prerequisites:** Docker, Docker Compose

```bash
git clone https://github.com/wilandecastro/Scaleshop.git
cd Scaleshop

# Start all backend services
docker-compose up

# API available at http://localhost:3000
# PHP service at http://localhost:8080
```

**Start the frontend:**
```bash
cd frontend
npm install
npm run dev   # → http://localhost:5173
```

The Vite dev server proxies `/api` and `/health` to `localhost:3000` — no CORS config needed.

**API examples:**
```bash
curl http://localhost:3000/health
curl "http://localhost:3000/api/products/search?category=electronics"
curl "http://localhost:3000/api/products/1?couponCode=SAVE15"
```

---

## Coupon Codes

| Code | Type | Value | Min Order |
|---|---|---|---|
| `SAVE10` | % | 10% off | None |
| `SAVE15` | % | 15% off | $50 |
| `SAVE20` | % | 20% off | $100 |
| `WELCOME` | % | 12% off | None |
| `FLAT5` | Fixed | $5 off | $20 |
| `FLAT20` | Fixed | $20 off | $80 |

Category discounts (electronics 5%, furniture 8%) and VIP loyalty discounts (5% for `VIP_` user IDs) are applied automatically. Total discount is capped at 50%.

---

## Terraform

```bash
cd terraform
terraform init
terraform plan
terraform apply
```

On the first run against a CLI-provisioned cluster, the import blocks in `imports.tf` adopt all 16 existing resources into state. Subsequent runs are idempotent.

For a brand-new cluster, apply in two phases (provider bootstrap requirement):
```bash
terraform apply -target=aws_eks_cluster.main
terraform apply
```

---

## CI/CD

Every push to `main` triggers the GitHub Actions pipeline:

```
Test Node API → Test PHP Service → Build & Push to ECR → Deploy to EKS → Smoke Tests
```

Required GitHub secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ECR_REGISTRY`, `EKS_CLUSTER_NAME`.

---

## Live Deployment

| Resource | Value |
|---|---|
| EKS Cluster | `scaleshop-cluster` (us-east-1) |
| ALB Endpoint | `k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com` |
| ECR (node-api) | `664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/node-api` |
| ECR (php-service) | `664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/php-service` |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Zustand, TanStack Query |
| API | Node.js 20, Express, Winston, Helmet, Redis client |
| Pricing | PHP 8.2, nginx, PSR-4 |
| Cache | Redis 7 (LRU, 256 MB) |
| Container | Docker (multi-stage builds), Docker Compose |
| Orchestration | Kubernetes 1.30, AWS EKS |
| Ingress | AWS ALB Controller (Helm) |
| Registry | AWS ECR |
| IaC | Terraform ≥ 1.5 |
| CI/CD | GitHub Actions, Newman |
