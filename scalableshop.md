# ScaleShop — Deployment Documentation

Complete guide for provisioning AWS infrastructure and deploying ScaleShop via GitHub Actions CI/CD.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Prerequisites](#3-prerequisites)
4. [AWS Infrastructure Provisioning](#4-aws-infrastructure-provisioning)
5. [GitHub Configuration](#5-github-configuration)
6. [CI/CD Pipeline Overview](#6-cicd-pipeline-overview)
7. [Troubleshooting & Errors Encountered](#7-troubleshooting--errors-encountered)
8. [Deployed Resources Reference](#8-deployed-resources-reference)
9. [Maintenance & Operations](#9-maintenance--operations)

---

## 1. Project Overview

ScaleShop is a microservices e-commerce backend consisting of:

| Service | Language | Description |
|---|---|---|
| `node-api` | Node.js 20 | Primary REST API (products, health checks) |
| `php-service` | PHP 8.2 | Legacy catalog service |
| `redis` | Redis | Session / caching layer |

Deployed on **AWS EKS** (Kubernetes 1.30) in `us-east-1` via a **GitHub Actions** CI/CD pipeline that builds Docker images, pushes to **ECR**, and deploys to the cluster.

---

## 2. Architecture

```
GitHub Push (main)
       │
       ▼
GitHub Actions CI/CD
  ├── Job 1: Test Node.js API (Jest)
  ├── Job 2: Test PHP Service (syntax check)
  ├── Job 3: Build & Push to ECR
  ├── Job 4: Deploy to EKS
  │     ├── kubectl apply (namespace, configmap, redis, services, deployments, ingress)
  │     └── kubectl set image (rolling update with new SHA tag)
  └── Job 5: API Smoke Tests (Newman / Postman)

AWS (us-east-1)
  ├── ECR
  │   ├── scaleshop/node-api
  │   └── scaleshop/php-service
  └── EKS: scaleshop-cluster
        ├── Namespace: scaleshop
        ├── Deployments: node-api (×2), php-service (×2), redis (×1)
        ├── HPA: node-api (2–10 replicas, CPU 60% / memory 70%)
        └── ALB Ingress → node-api:80
              k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com
```

---

## 3. Prerequisites

### 3.1 Required CLI Tools

Install all tools before starting. Verified versions used in this deployment:

| Tool | Version | Install |
|---|---|---|
| AWS CLI | 2.27.49 | `brew install awscli` |
| kubectl | ≥1.30 | `brew install kubectl` |
| Helm | 3.x | `brew install helm` |
| Python 3 | 3.13 | pre-installed on macOS |
| pynacl (Python) | 1.6.2 | `pip3 install pynacl --no-deps --break-system-packages` |
| git | any | pre-installed |
| libsodium | any | `brew install libsodium` (required by pynacl) |

> **Note:** `eksctl` is **not** required. All EKS provisioning is done via the AWS CLI directly.

### 3.2 AWS IAM Permissions

The AWS user/role used (`DevOpsAdmin` in this case) must have permissions to:

- `iam:CreateRole`, `iam:AttachRolePolicy`, `iam:PutRolePolicy`, `iam:CreateServiceLinkedRole`
- `iam:CreateOpenIDConnectProvider`
- `iam:CreatePolicy`
- `eks:CreateCluster`, `eks:CreateNodegroup`, `eks:DescribeCluster`, `eks:UpdateKubeconfig`
- `ecr:CreateRepository`, `ecr:GetAuthorizationToken`, `ecr:BatchCheckLayerAvailability`, etc.
- `ec2:DescribeVpcs`, `ec2:DescribeSubnets`, `ec2:CreateTags`
- `elasticloadbalancing:*`

### 3.3 GitHub Repository

- Repository must exist and your local git remote must point to it
- A GitHub Personal Access Token (PAT) with `repo` and `admin:repo_hook` scopes is needed to set secrets programmatically

### 3.4 AWS Account

- AWS credentials configured locally (`aws configure` or environment variables)
- Default VPC present in `us-east-1` (used for EKS)

---

## 4. AWS Infrastructure Provisioning

All steps performed sequentially. Commands shown use `us-east-1` and account `664161236446`.

### Step 1 — Create ECR Repositories

```bash
aws ecr create-repository --repository-name scaleshop/node-api --region us-east-1
aws ecr create-repository --repository-name scaleshop/php-service --region us-east-1
```

### Step 2 — Create IAM Role for EKS Control Plane

```bash
aws iam create-role \
  --role-name scaleshop-eks-cluster-role \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Principal": { "Service": "eks.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }]
  }'

aws iam attach-role-policy \
  --role-name scaleshop-eks-cluster-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonEKSClusterPolicy
```

### Step 3 — Identify VPC and Subnets

```bash
VPC_ID=$(aws ec2 describe-vpcs \
  --filters "Name=isDefault,Values=true" \
  --region us-east-1 \
  --query "Vpcs[0].VpcId" --output text)

aws ec2 describe-subnets \
  --filters "Name=vpc-id,Values=$VPC_ID" "Name=defaultForAz,Values=true" \
  --region us-east-1 \
  --query "Subnets[*].[SubnetId,AvailabilityZone]" --output text
```

Subnets used (avoid `us-east-1e` — EKS does not support control plane in that AZ):

| Subnet ID | AZ |
|---|---|
| `subnet-01ade99d5b253cd2f` | us-east-1c |
| `subnet-049eed80ca85a7f01` | us-east-1d |
| `subnet-0a554d404848253ec` | us-east-1a |
| `subnet-08e36a6e1c7639e2e` | us-east-1b |

### Step 4 — Create EKS Cluster

```bash
aws eks create-cluster \
  --name scaleshop-cluster \
  --region us-east-1 \
  --kubernetes-version 1.30 \
  --role-arn arn:aws:iam::664161236446:role/scaleshop-eks-cluster-role \
  --resources-vpc-config \
    subnetIds=subnet-01ade99d5b253cd2f,subnet-049eed80ca85a7f01,subnet-0a554d404848253ec,subnet-08e36a6e1c7639e2e,\
    endpointPublicAccess=true,endpointPrivateAccess=false

# Wait ~10 minutes
aws eks wait cluster-active --name scaleshop-cluster --region us-east-1
```

### Step 5 — Create IAM Role for Node Group

```bash
aws iam create-role \
  --role-name scaleshop-eks-node-role \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Principal": { "Service": "ec2.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }]
  }'

aws iam attach-role-policy --role-name scaleshop-eks-node-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy
aws iam attach-role-policy --role-name scaleshop-eks-node-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy
aws iam attach-role-policy --role-name scaleshop-eks-node-role \
  --policy-arn arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly
```

### Step 6 — Create Managed Node Group

```bash
aws eks create-nodegroup \
  --cluster-name scaleshop-cluster \
  --nodegroup-name scaleshop-nodes \
  --region us-east-1 \
  --node-role arn:aws:iam::664161236446:role/scaleshop-eks-node-role \
  --subnets \
    subnet-01ade99d5b253cd2f \
    subnet-049eed80ca85a7f01 \
    subnet-0a554d404848253ec \
    subnet-08e36a6e1c7639e2e \
  --instance-types t3.medium \
  --scaling-config minSize=2,maxSize=4,desiredSize=2 \
  --ami-type AL2_x86_64 \
  --disk-size 20

# Wait ~5 minutes
aws eks wait nodegroup-active \
  --cluster-name scaleshop-cluster \
  --nodegroup-name scaleshop-nodes \
  --region us-east-1
```

### Step 7 — Configure kubectl

```bash
aws eks update-kubeconfig --name scaleshop-cluster --region us-east-1

# Verify
kubectl get nodes
```

### Step 8 — Install AWS Load Balancer Controller

The ALB ingress requires the AWS Load Balancer Controller. Installing it involves 4 sub-steps.

#### 8a — Enable OIDC Provider

```bash
OIDC_URL=$(aws eks describe-cluster --name scaleshop-cluster --region us-east-1 \
  --query "cluster.identity.oidc.issuer" --output text)

THUMBPRINT=$(echo | openssl s_client -connect oidc.eks.us-east-1.amazonaws.com:443 2>/dev/null \
  | openssl x509 -fingerprint -noout 2>/dev/null \
  | sed 's/://g' | awk -F= '{print tolower($2)}')

aws iam create-open-id-connect-provider \
  --url "$OIDC_URL" \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list "$THUMBPRINT"
```

#### 8b — Create IAM Policy for LBC

```bash
curl -sO https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.7.2/docs/install/iam_policy.json

aws iam create-policy \
  --policy-name AWSLoadBalancerControllerIAMPolicy \
  --policy-document file://iam_policy.json
```

> **Important:** The v2.7.2 policy file is missing some permissions. After creating the policy, add the inline policy below (see [Troubleshooting #5](#error-5--alb-ingress-stuck-faileddeploymodel--elasticloadbalancingdescribelistenerattributes)).

#### 8c — Create IAM Role for LBC (IRSA)

```bash
OIDC_ID="oidc.eks.us-east-1.amazonaws.com/id/E9E8561A6B6C08EF47306917D3E99734"

aws iam create-role \
  --role-name AmazonEKSLoadBalancerControllerRole \
  --assume-role-policy-document "{
    \"Version\": \"2012-10-17\",
    \"Statement\": [{
      \"Effect\": \"Allow\",
      \"Principal\": {
        \"Federated\": \"arn:aws:iam::664161236446:oidc-provider/${OIDC_ID}\"
      },
      \"Action\": \"sts:AssumeRoleWithWebIdentity\",
      \"Condition\": {
        \"StringEquals\": {
          \"${OIDC_ID}:aud\": \"sts.amazonaws.com\",
          \"${OIDC_ID}:sub\": \"system:serviceaccount:kube-system:aws-load-balancer-controller\"
        }
      }
    }]
  }"

aws iam attach-role-policy \
  --role-name AmazonEKSLoadBalancerControllerRole \
  --policy-arn arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy

# Add missing permissions not included in the v2.7.2 policy file
aws iam put-role-policy \
  --role-name AmazonEKSLoadBalancerControllerRole \
  --policy-name LBCMissingPermissions \
  --policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Action": [
        "ec2:DescribeRouteTables",
        "ec2:DescribeAvailabilityZones",
        "elasticloadbalancing:DescribeListenerAttributes",
        "elasticloadbalancing:ModifyListenerAttributes"
      ],
      "Resource": "*"
    }]
  }'
```

#### 8d — Create Kubernetes Service Account & Install via Helm

```bash
kubectl create serviceaccount aws-load-balancer-controller -n kube-system

kubectl annotate serviceaccount aws-load-balancer-controller \
  -n kube-system \
  eks.amazonaws.com/role-arn=arn:aws:iam::664161236446:role/AmazonEKSLoadBalancerControllerRole

helm repo add eks https://aws.github.io/eks-charts
helm repo update

helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system \
  --set clusterName=scaleshop-cluster \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller \
  --set region=us-east-1 \
  --set vpcId=vpc-0bbb6000da008b496

# Verify
kubectl rollout status deployment/aws-load-balancer-controller -n kube-system
```

### Step 9 — Tag Subnets for ALB Discovery

```bash
for SUBNET in \
  subnet-01ade99d5b253cd2f \
  subnet-049eed80ca85a7f01 \
  subnet-0a554d404848253ec \
  subnet-08e36a6e1c7639e2e; do
  aws ec2 create-tags \
    --resources $SUBNET \
    --tags \
      Key=kubernetes.io/cluster/scaleshop-cluster,Value=shared \
      Key=kubernetes.io/role/elb,Value=1 \
    --region us-east-1
done
```

---

## 5. GitHub Configuration

### 5.1 Required Secrets

Set in **Settings → Secrets and variables → Actions**:

| Secret | Value | How to get |
|---|---|---|
| `AWS_ACCESS_KEY_ID` | IAM access key | AWS IAM console |
| `AWS_SECRET_ACCESS_KEY` | IAM secret key | AWS IAM console |
| `AWS_ACCOUNT_ID` | `664161236446` | `aws sts get-caller-identity` |
| `API_BASE_URL` | `http://<alb-dns>` | `kubectl get ingress -n scaleshop` after first deploy |

### 5.2 Set Secrets Programmatically (Python + PyNaCl)

GitHub requires secrets to be encrypted with the repo's public key using libsodium sealed box.

```bash
# Install dependencies
brew install libsodium
pip3 install pynacl --no-deps --break-system-packages
```

```python
import json, base64, urllib.request
from nacl.public import PublicKey, SealedBox

TOKEN  = "<your-github-pat>"
REPO   = "owner/Repo"
HEADERS = {
    "Authorization": f"token {TOKEN}",
    "Accept": "application/vnd.github+json",
    "Content-Type": "application/json"
}

def gh_get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())

def gh_put(url, body):
    data = json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers=HEADERS, method="PUT")
    with urllib.request.urlopen(req) as r:
        return r.status

pk_data = gh_get(f"https://api.github.com/repos/{REPO}/actions/secrets/public-key")
key_id, pub_key = pk_data["key_id"], base64.b64decode(pk_data["key"])

def encrypt_secret(pub_key_bytes, value):
    return base64.b64encode(SealedBox(PublicKey(pub_key_bytes)).encrypt(value.encode())).decode()

secrets = {
    "AWS_ACCOUNT_ID": "664161236446",
    "API_BASE_URL": "http://<alb-dns>",
}

for name, value in secrets.items():
    enc = encrypt_secret(pub_key, value)
    status = gh_put(
        f"https://api.github.com/repos/{REPO}/actions/secrets/{name}",
        {"encrypted_value": enc, "key_id": key_id}
    )
    print(f"{name}: HTTP {status}")
```

### 5.3 Create `production` Environment

Required because the deploy job uses `environment: production`.

```bash
curl -X PUT \
  -H "Authorization: token <your-pat>" \
  -H "Accept: application/vnd.github+json" \
  -d '{}' \
  "https://api.github.com/repos/owner/Repo/environments/production"
```

---

## 6. CI/CD Pipeline Overview

File: `.github/workflows/ci-cd.yml`

```
Trigger: push to main OR PR against main

Job 1: test-node-api
  - actions/setup-node@v4 (Node 20, npm cache)
  - npm ci
  - npm test --coverage
  - Upload coverage artifact

Job 2: test-php-service
  - shivammathur/setup-php@v2 (PHP 8.2)
  - composer install --no-dev
  - PHP syntax check (php -l)

Job 3: build-and-push  [only on push to main]
  - needs: [test-node-api, test-php-service]
  - Configure AWS credentials
  - Login to ECR
  - docker build + push node-api (tagged with SHA + latest)
  - docker build + push php-service (tagged with SHA + latest)

Job 4: deploy  [environment: production]
  - needs: build-and-push
  - Configure AWS credentials
  - aws eks update-kubeconfig
  - kubectl apply (namespace → configmap → redis → php-service → node-api → ingress)
  - kubectl set image (rolling update to SHA tag)
  - kubectl rollout status (wait for both deployments)

Job 5: smoke-tests
  - needs: deploy
  - newman run (Postman collection at tests/postman/scaleshop.postman_collection.json)
  - Upload JUnit results artifact
```

### Key Design Decisions

**Image URI construction in deploy job:**
The deploy job constructs the ECR image URI directly from secrets and `github.sha` rather than using inter-job `outputs`. This is necessary because GitHub Actions masks secret values (the account ID) inside job outputs, which causes the output to be evaluated as an empty string in the downstream job.

```yaml
- name: Update images in EKS
  env:
    REGISTRY: ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.${{ env.AWS_REGION }}.amazonaws.com
    TAG: ${{ github.sha }}
  run: |
    kubectl set image deployment/node-api \
      node-api=$REGISTRY/scaleshop/node-api:$TAG \
      -n scaleshop
    kubectl set image deployment/php-service \
      php-service=$REGISTRY/scaleshop/php-service:$TAG \
      -n scaleshop
```

---

## 7. Troubleshooting & Errors Encountered

### Error 1 — EKS cluster creation: `UnsupportedAvailabilityZoneException`

**Message:**
```
Cannot create cluster 'scaleshop-cluster' because EKS does not support creating
control plane instances in us-east-1e
```

**Cause:** `us-east-1e` does not support EKS control plane instances.

**Fix:** Exclude `us-east-1e` (`subnet-0bac0543f6f2d3327`) from the subnet list when creating the cluster. Only use subnets in `us-east-1a`, `us-east-1b`, `us-east-1c`, `us-east-1d`, `us-east-1f`.

---

### Error 2 — Node group: `CREATE_FAILED` / `AccessDenied` (service-linked role)

**Message:**
```
Amazon EKS Nodegroups was unable to assume the service-linked role in your account
```

**Cause:** The EKS nodegroup service-linked role (`AWSServiceRoleForAmazonEKSNodegroup`) existed in the account but may not have been available immediately when the first node group creation was attempted.

**Fix:**
1. Delete the failed node group: `aws eks delete-nodegroup --cluster-name scaleshop-cluster --nodegroup-name scaleshop-nodes --region us-east-1`
2. Wait for deletion: `aws eks wait nodegroup-deleted ...`
3. Re-create the node group — it succeeds on the second attempt.

> Verify the service-linked role exists: `aws iam get-role --role-name AWSServiceRoleForAmazonEKSNodegroup`
> If it doesn't exist: `aws iam create-service-linked-role --aws-service-name eks-nodegroup.amazonaws.com`

---

### Error 3 — GitHub Actions Run #2: `Some specified paths were not resolved, unable to cache dependencies`

**Job:** `Test Node.js API` → `Setup Node.js`

**Cause:** The `node-api/package-lock.json` file was not committed to the repository. The `actions/setup-node@v4` action requires the lock file to exist for npm caching.

**Fix:** Generate and commit the lock file:
```bash
cd node-api && npm install
git add package-lock.json
git commit -m "chore: add package-lock.json for npm cache in CI"
git push origin main
```

---

### Error 4 — GitHub Actions Run #3: `kubectl set image` → `spec.template.spec.containers[0].image: Required value`

**Job:** `Deploy to AWS EKS` → `Update Node API image in EKS`

**Cause:** The CI workflow was passing the ECR image URI via inter-job `outputs`:
```yaml
outputs:
  node-image: ${{ steps.node-meta.outputs.image }}
```
The image URI contains the AWS account ID (`664161236446`), which is registered as a secret. GitHub Actions **masks secret values** throughout the pipeline — including inside job output variables passed to downstream jobs. The masked output evaluates to `***...` or empty string, making `kubectl set image deployment/node-api node-api= -n scaleshop` set an empty image, which fails Kubernetes validation.

**Fix:** Remove the inter-job output entirely. Instead, reconstruct the image URI from secrets + `github.sha` directly inside the deploy job:

```yaml
- name: Update images in EKS
  env:
    REGISTRY: ${{ secrets.AWS_ACCOUNT_ID }}.dkr.ecr.${{ env.AWS_REGION }}.amazonaws.com
    TAG: ${{ github.sha }}
  run: |
    kubectl set image deployment/node-api \
      node-api=$REGISTRY/scaleshop/node-api:$TAG \
      -n scaleshop
    kubectl set image deployment/php-service \
      php-service=$REGISTRY/scaleshop/php-service:$TAG \
      -n scaleshop
```

Also updated `k8s/node-api/deployment.yaml` and `k8s/php-service/deployment.yaml` to replace placeholder image URLs with the real ECR registry, so `kubectl apply` creates pods with a valid image reference on first deploy.

---

### Error 5 — ALB Ingress stuck: `FailedBuildModel` / `ec2:DescribeRouteTables`

**Message:**
```
Failed build model due to couldn't auto-discover subnets: failed to list subnets
by reachability: operation error EC2: DescribeRouteTables ... UnauthorizedOperation
```

**Cause:** The official AWS LBC IAM policy file downloaded from v2.7.2 is missing the `ec2:DescribeRouteTables` permission required for the controller to auto-discover which subnets are routable.

**Fix (two-part):**

1. Add the missing permissions as an inline policy on the LBC role:
```bash
aws iam put-role-policy \
  --role-name AmazonEKSLoadBalancerControllerRole \
  --policy-name LBCMissingPermissions \
  --policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Action": [
        "ec2:DescribeRouteTables",
        "ec2:DescribeAvailabilityZones",
        "elasticloadbalancing:DescribeListenerAttributes",
        "elasticloadbalancing:ModifyListenerAttributes"
      ],
      "Resource": "*"
    }]
  }'
```

2. Bypass auto-discovery entirely by pinning subnets explicitly in the ingress annotation (faster and avoids permission issues):
```yaml
alb.ingress.kubernetes.io/subnets: subnet-01ade99d5b253cd2f,subnet-049eed80ca85a7f01,subnet-0a554d404848253ec,subnet-08e36a6e1c7639e2e
```

3. Restart the LBC deployment to pick up new IAM permissions:
```bash
kubectl rollout restart deployment/aws-load-balancer-controller -n kube-system
```

4. Tag subnets so the ALB controller can identify them:
```bash
aws ec2 create-tags \
  --resources <subnet-id> \
  --tags \
    Key=kubernetes.io/cluster/scaleshop-cluster,Value=shared \
    Key=kubernetes.io/role/elb,Value=1 \
  --region us-east-1
```

---

### Error 6 — ALB Ingress: `FailedDeployModel` / `elasticloadbalancing:DescribeListenerAttributes`

**Message:**
```
Failed deploy model due to operation error Elastic Load Balancing v2:
DescribeListenerAttributes ... AccessDenied
```

**Cause:** Same root cause as Error 5 — the v2.7.2 policy file is also missing `elasticloadbalancing:DescribeListenerAttributes`.

**Fix:** Included in the inline policy added in Error 5's fix above. Restart the LBC deployment after applying.

---

### Error 7 — `pynacl` installation conflict with Homebrew Python

**Message:**
```
Cannot uninstall cffi 1.17.1 — The package's contents are unknown: no RECORD file
was found for cffi.
```

**Cause:** `cffi` was installed by Homebrew and cannot be managed by pip.

**Fix:** Install `pynacl` without its dependencies (cffi is already present via Homebrew):
```bash
brew install libsodium
pip3 install pynacl --no-deps --break-system-packages
```

---

### Error 8 — Ingress `ssl-redirect` with placeholder ACM certificate

**Cause:** The original `k8s/ingress.yaml` had hardcoded placeholder values:
- `alb.ingress.kubernetes.io/certificate-arn: "arn:aws:acm:YOUR_REGION:YOUR_ACCOUNT_ID:certificate/YOUR_CERT_ID"`
- `alb.ingress.kubernetes.io/ssl-redirect: "443"`
- `host: api.scaleshop.example.com`

Without a real ACM certificate and a registered domain, the ALB cannot provision HTTPS.

**Fix:** Simplified the ingress to HTTP-only for the initial deployment:
```yaml
annotations:
  alb.ingress.kubernetes.io/listen-ports: '[{"HTTP": 80}]'
  # removed: ssl-redirect, certificate-arn
spec:
  rules:
    - http:   # removed host: field — ALB DNS works directly
```

To add HTTPS later: issue an ACM certificate, add the cert ARN annotation, and restore `ssl-redirect`.

---

## 8. Deployed Resources Reference

### AWS Resources

| Resource | Name / ARN |
|---|---|
| EKS Cluster | `scaleshop-cluster` (us-east-1, K8s 1.30) |
| Node Group | `scaleshop-nodes` (2× t3.medium, min 2 / max 4) |
| ECR — Node API | `664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/node-api` |
| ECR — PHP Service | `664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/php-service` |
| VPC | `vpc-0bbb6000da008b496` |
| ALB DNS | `k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com` |
| IAM — Cluster Role | `scaleshop-eks-cluster-role` |
| IAM — Node Role | `scaleshop-eks-node-role` |
| IAM — LBC Role | `AmazonEKSLoadBalancerControllerRole` |
| IAM — LBC Policy | `AWSLoadBalancerControllerIAMPolicy` |
| OIDC Provider | `oidc.eks.us-east-1.amazonaws.com/id/E9E8561A6B6C08EF47306917D3E99734` |

### Kubernetes Resources (namespace: `scaleshop`)

| Kind | Name | Replicas |
|---|---|---|
| Deployment | `node-api` | 2 (HPA: 2–10) |
| Deployment | `php-service` | 2 |
| Deployment | `redis` | 1 |
| Service | `node-api` | ClusterIP :80 |
| Service | `php-service` | ClusterIP :8080 |
| Service | `redis` | ClusterIP :6379 |
| Ingress | `scaleshop-ingress` | ALB, HTTP :80 |
| HPA | `node-api-hpa` | CPU 60% / Mem 70% |
| ConfigMap | `scaleshop-config` | — |

### GitHub Secrets Set

| Secret | Purpose |
|---|---|
| `AWS_ACCESS_KEY_ID` | ECR login, EKS kubeconfig |
| `AWS_SECRET_ACCESS_KEY` | ECR login, EKS kubeconfig |
| `AWS_ACCOUNT_ID` | ECR registry URL construction |
| `API_BASE_URL` | Newman smoke test base URL |

---

## 9. Maintenance & Operations

### Check cluster health

```bash
kubectl get nodes
kubectl get pods -n scaleshop
kubectl get ingress -n scaleshop
```

### View application logs

```bash
kubectl logs -l app=node-api -n scaleshop --tail=100
kubectl logs -l app=php-service -n scaleshop --tail=100
```

### Manual deploy (without pushing to main)

```bash
aws eks update-kubeconfig --name scaleshop-cluster --region us-east-1
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/redis/
kubectl apply -f k8s/php-service/
kubectl apply -f k8s/node-api/
kubectl apply -f k8s/ingress.yaml

# Roll out a specific image tag
IMAGE=664161236446.dkr.ecr.us-east-1.amazonaws.com/scaleshop/node-api:<sha>
kubectl set image deployment/node-api node-api=$IMAGE -n scaleshop
kubectl rollout status deployment/node-api -n scaleshop
```

### Scale nodes

```bash
aws eks update-nodegroup-config \
  --cluster-name scaleshop-cluster \
  --nodegroup-name scaleshop-nodes \
  --scaling-config minSize=2,maxSize=8,desiredSize=4 \
  --region us-east-1
```

### Add HTTPS (future)

1. Request ACM certificate for your domain in `us-east-1`
2. Point your domain's CNAME to the ALB DNS name
3. Update `k8s/ingress.yaml`:
```yaml
annotations:
  alb.ingress.kubernetes.io/listen-ports: '[{"HTTP": 80}, {"HTTPS": 443}]'
  alb.ingress.kubernetes.io/ssl-redirect: "443"
  alb.ingress.kubernetes.io/certificate-arn: "arn:aws:acm:us-east-1:664161236446:certificate/<cert-id>"
spec:
  rules:
    - host: api.yourdomain.com
      http: ...
```
4. Push to `main` — the pipeline will apply the updated ingress.

### Tear down (full cleanup)

```bash
# Delete EKS resources
kubectl delete namespace scaleshop

# Delete node group and cluster
aws eks delete-nodegroup --cluster-name scaleshop-cluster --nodegroup-name scaleshop-nodes --region us-east-1
aws eks wait nodegroup-deleted --cluster-name scaleshop-cluster --nodegroup-name scaleshop-nodes --region us-east-1
aws eks delete-cluster --name scaleshop-cluster --region us-east-1

# Delete ECR repos
aws ecr delete-repository --repository-name scaleshop/node-api --force --region us-east-1
aws ecr delete-repository --repository-name scaleshop/php-service --force --region us-east-1

# Delete IAM roles and policies
aws iam detach-role-policy --role-name scaleshop-eks-cluster-role --policy-arn arn:aws:iam::aws:policy/AmazonEKSClusterPolicy
aws iam delete-role --role-name scaleshop-eks-cluster-role
# ... repeat for node role and LBC role
```
