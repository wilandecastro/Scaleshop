# ScaleShop — Deployment Documentation

Complete guide for provisioning AWS infrastructure and deploying ScaleShop via GitHub Actions CI/CD.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Prerequisites](#3-prerequisites)
4. [AWS Infrastructure Provisioning (Manual CLI)](#4-aws-infrastructure-provisioning)
5. [Terraform Infrastructure Provisioning (IaC)](#5-terraform-infrastructure-provisioning)
6. [GitHub Configuration](#6-github-configuration)
7. [CI/CD Pipeline Overview](#7-cicd-pipeline-overview)
8. [Troubleshooting & Errors Encountered](#8-troubleshooting--errors-encountered) *(Errors 1–18)*
9. [Deployed Resources Reference](#9-deployed-resources-reference)
10. [Maintenance & Operations](#10-maintenance--operations)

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
| Terraform | ≥1.5.7 | `brew install terraform` (required for IaC provisioning) |
| Python 3 | 3.13 | pre-installed on macOS |
| pynacl (Python) | 1.6.2 | `pip3 install pynacl --no-deps --break-system-packages` |
| git | any | pre-installed |
| libsodium | any | `brew install libsodium` (required by pynacl) |

> **Note:** `eksctl` is **not** required. All EKS provisioning is done via the AWS CLI directly (Section 4) or via Terraform (Section 5).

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

## 4. AWS Infrastructure Provisioning (Manual CLI)

> **Alternative:** Section 5 covers the same infrastructure managed as Terraform IaC. Use whichever approach fits your workflow. Both are documented here for reference.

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

## 5. Terraform Infrastructure Provisioning

The `terraform/` directory contains HCL that manages the entire AWS infrastructure as code. All 16 resources provisioned in Section 4 are covered.

### 5.1 File Structure

```
terraform/
├── main.tf        # Provider configuration (AWS, TLS, Helm, Kubernetes)
├── variables.tf   # Input variables with defaults
├── data.tf        # Data sources (VPC, subnets, caller identity, OIDC thumbprint)
├── ecr.tf         # ECR repositories + lifecycle policies
├── iam.tf         # IAM roles + policies for cluster, nodes, and LBC
├── oidc.tf        # OIDC identity provider
├── eks.tf         # EKS cluster + managed node group + subnet tags
├── helm.tf        # Kubernetes service account + Helm release for LBC
├── outputs.tf     # Cluster endpoint, ECR URLs, role ARNs, etc.
├── imports.tf     # HCL import blocks for pre-existing resources
└── .gitignore     # Excludes .terraform/, *.tfstate, tfplan
```

### 5.2 Key Design Decisions

#### Provider chicken-and-egg: data sources, not resource references

The `helm` and `kubernetes` providers need the cluster endpoint at plan time. Using `aws_eks_cluster.main.endpoint` (a resource reference) fails because the value is `(known after apply)` before the cluster is in state — the provider falls back to `localhost:80` and errors out.

**Solution:** configure both providers using data sources that read the live cluster from AWS using the static cluster name variable:

```hcl
data "aws_eks_cluster" "current" {
  name = var.cluster_name
}
data "aws_eks_cluster_auth" "current" {
  name = var.cluster_name
}
provider "helm" {
  kubernetes {
    host                   = data.aws_eks_cluster.current.endpoint
    cluster_ca_certificate = base64decode(data.aws_eks_cluster.current.certificate_authority[0].data)
    token                  = data.aws_eks_cluster_auth.current.token
  }
}
```

This means `terraform plan` always reads the live cluster. For a **fresh deploy** (cluster doesn't exist yet) you must do a two-phase apply — see Section 5.4.

#### `bootstrap_self_managed_addons = false`

The AWS CLI creates EKS clusters with this attribute set to `false`. Terraform's default is `true`. It is a `ForceNew` attribute — any mismatch causes the plan to destroy and recreate the cluster. Pinned explicitly in `eks.tf`.

#### `ignore_changes` on subnets and desired_size

The VPC data source may return more subnets than were used when the cluster was originally created (e.g. `us-east-1f` was absent at creation time). EKS enforces that subnet AZs match exactly — adding a new subnet via Terraform is rejected by the API. Similarly, the Cluster Autoscaler modifies `desired_size` outside Terraform. Both are protected with `ignore_changes`:

```hcl
# eks.tf
lifecycle {
  ignore_changes = [vpc_config[0].subnet_ids]                            # cluster
  ignore_changes = [scaling_config[0].desired_size, subnet_ids]          # node group
}
```

#### IAM policy attachment uses literal ARN

The LBC attachment's `policy_arn` references `aws_iam_policy.lbc.arn`. During a plan where the policy document changes (even in-place), the ARN becomes `(known after apply)`, which makes the attachment appear to be a forced replacement. Using a literal string prevents this:

```hcl
resource "aws_iam_role_policy_attachment" "lbc" {
  role       = aws_iam_role.lbc.name
  policy_arn = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/AWSLoadBalancerControllerIAMPolicy"
}
```

#### ECR `for_each` uses a map, not a set

Using `toset(["scaleshop/node-api", ...])` as the `for_each` value caused import key resolution issues because slashes in the set key don't map cleanly to the resource address format `aws_ecr_repository.services["scaleshop/node-api"]`. A map avoids this:

```hcl
locals {
  ecr_repos = {
    node-api    = "scaleshop/node-api"
    php-service = "scaleshop/php-service"
  }
}
resource "aws_ecr_repository" "services" {
  for_each = local.ecr_repos
  name     = each.value
  ...
}
```

#### IAM policy has no `description` field

`description` on `aws_iam_policy` is a `ForceNew` attribute. The CLI-created policy had no description. Omitting the field in HCL keeps the import clean and avoids a destroy/recreate.

### 5.3 Importing Pre-existing Resources

Because the infrastructure was first provisioned via the AWS CLI (Section 4), all resources must be imported into Terraform state rather than created fresh. The `imports.tf` file contains HCL import blocks for all 16 resources:

```hcl
# ECR
import { to = aws_ecr_repository.services["node-api"];    id = "scaleshop/node-api" }
import { to = aws_ecr_repository.services["php-service"]; id = "scaleshop/php-service" }

# EKS
import { to = aws_eks_cluster.main;    id = "scaleshop-cluster" }
import { to = aws_eks_node_group.main; id = "scaleshop-cluster:scaleshop-nodes" }

# IAM — cluster role
import { to = aws_iam_role.eks_cluster;                       id = "scaleshop-eks-cluster-role" }
import { to = aws_iam_role_policy_attachment.eks_cluster_policy;
         id = "scaleshop-eks-cluster-role/arn:aws:iam::aws:policy/AmazonEKSClusterPolicy" }

# IAM — node role + attachments
import { to = aws_iam_role.eks_nodes; id = "scaleshop-eks-node-role" }
import { to = aws_iam_role_policy_attachment.eks_worker_node_policy; ... }
import { to = aws_iam_role_policy_attachment.eks_cni_policy; ... }
import { to = aws_iam_role_policy_attachment.ecr_read_only; ... }

# IAM — LBC
import { to = aws_iam_policy.lbc; id = "arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy" }
import { to = aws_iam_role.lbc;   id = "AmazonEKSLoadBalancerControllerRole" }
import { to = aws_iam_role_policy_attachment.lbc; id = "AmazonEKSLoadBalancerControllerRole/arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy" }

# OIDC
import { to = aws_iam_openid_connect_provider.eks;
         id = "arn:aws:iam::664161236446:oidc-provider/oidc.eks.us-east-1.amazonaws.com/id/E9E8561A6B6C08EF47306917D3E99734" }

# Helm + K8s SA
import { to = helm_release.aws_lbc;               id = "kube-system/aws-load-balancer-controller" }
import { to = kubernetes_service_account.lbc;     id = "kube-system/aws-load-balancer-controller" }
```

Import blocks are idempotent — they are safe to leave in place after the first apply.

### 5.4 Usage

#### Existing cluster (standard workflow)

```bash
cd terraform

# Initialize providers
terraform init

# Review what will change (reads live state from AWS)
terraform plan

# Apply — imports on first run, then idempotent
terraform apply
```

Expected output after the initial import run:
```
16 imported, 2 added, 11 changed, 0 destroyed.
```

On subsequent runs (no config changes):
```
No changes. Your infrastructure matches the configuration.
```

#### Fresh deploy (cluster doesn't exist yet)

Because the `helm` and `kubernetes` providers need the cluster endpoint at init time, you must apply in two phases:

```bash
# Phase 1: Create the EKS cluster (no helm/kubernetes resources yet)
terraform apply -target=aws_eks_cluster.main

# Phase 2: Apply everything else
terraform apply
```

#### Variables

All variables have defaults matching the production deployment. Override as needed:

```bash
terraform apply \
  -var="cluster_name=my-cluster" \
  -var="kubernetes_version=1.31" \
  -var="node_instance_types=[\"t3.large\"]" \
  -var="node_min_size=2" \
  -var="node_max_size=8" \
  -var="node_desired_size=3"
```

Or create a `terraform.tfvars` file:
```hcl
cluster_name         = "scaleshop-cluster"
kubernetes_version   = "1.30"
node_instance_types  = ["t3.medium"]
node_min_size        = 2
node_max_size        = 4
node_desired_size    = 2
aws_region           = "us-east-1"
environment          = "production"
```

#### Outputs

```bash
terraform output cluster_endpoint
terraform output ecr_node_api_url
terraform output ecr_php_service_url
terraform output lbc_role_arn
terraform output kubeconfig_command
```

---

## 6. GitHub Configuration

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

## 7. CI/CD Pipeline Overview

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

## 8. Troubleshooting & Errors Encountered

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

### Error 9 — Terraform: `RepositoryAlreadyExistsException` / `ResourceInUseException` / `EntityAlreadyExists`

**Message (multiple errors on first `terraform apply`):**
```
Error: creating ECR Repository (scaleshop/node-api): RepositoryAlreadyExistsException
Error: creating EKS Cluster (scaleshop-cluster): ResourceInUseException: Cluster already exists
Error: creating IAM Policy (AWSLoadBalancerControllerIAMPolicy): EntityAlreadyExists
```

**Cause:** Infrastructure was already provisioned via the AWS CLI (Section 4). Terraform tried to create resources that already existed.

**Fix:** Create `terraform/imports.tf` with HCL import blocks (Terraform ≥1.5 feature) for every pre-existing resource. Import blocks are declarative and idempotent — Terraform reads the live resource, reconciles it with the HCL config, and adopts it into state without recreating it.

```hcl
import {
  to = aws_ecr_repository.services["node-api"]
  id = "scaleshop/node-api"
}
import {
  to = aws_eks_cluster.main
  id = "scaleshop-cluster"
}
# ... (see terraform/imports.tf for all 16 blocks)
```

After adding the import blocks, re-run `terraform apply`. The plan will show `N to import` rather than `N to add`.

---

### Error 10 — Terraform: Wrong IAM role names created in state

**Cause:** During an initial partial apply (before import blocks were added), Terraform created two IAM roles with generated names that didn't match the CLI-created roles:
- Created: `scaleshop-cluster-cluster-role`, `scaleshop-cluster-node-role`
- Expected: `scaleshop-eks-cluster-role`, `scaleshop-eks-node-role`

This left orphan roles in AWS and the correct names were missing from state.

**Fix (three steps):**

1. Remove wrong entries from state:
```bash
terraform state rm aws_iam_role.eks_cluster
terraform state rm aws_iam_role.eks_nodes
```

2. Delete the orphan roles from AWS:
```bash
aws iam delete-role --role-name scaleshop-cluster-cluster-role
aws iam delete-role --role-name scaleshop-cluster-node-role
```

3. Ensure `iam.tf` uses the correct names matching the CLI-created roles:
```hcl
resource "aws_iam_role" "eks_cluster" {
  name = "scaleshop-eks-cluster-role"
  ...
}
resource "aws_iam_role" "eks_nodes" {
  name = "scaleshop-eks-node-role"
  ...
}
```

4. Re-run `terraform apply` — import blocks will now adopt the correct roles.

---

### Error 11 — Terraform: ECR `for_each` key error with slash in set value

**Message:**
```
Error: Invalid import id
The import ID "scaleshop/node-api" does not match the resource address
aws_ecr_repository.services["scaleshop/node-api"]
```

**Cause:** Using `toset(["scaleshop/node-api", "scaleshop/php-service"])` as the `for_each` value creates resource addresses with slashes in the key. The Terraform import resolution has issues mapping the import `id` to the resource address when the key contains slashes.

**Fix:** Switch from `toset` to an explicit map so the keys are simple strings without slashes:

```hcl
locals {
  ecr_repos = {
    node-api    = "scaleshop/node-api"
    php-service = "scaleshop/php-service"
  }
}
resource "aws_ecr_repository" "services" {
  for_each = local.ecr_repos
  name     = each.value
}
```

Import blocks use the simple key:
```hcl
import { to = aws_ecr_repository.services["node-api"];    id = "scaleshop/node-api" }
import { to = aws_ecr_repository.services["php-service"]; id = "scaleshop/php-service" }
```

---

### Error 12 — Terraform: `bootstrap_self_managed_addons` forces EKS cluster replacement

**Message:**
```
# aws_eks_cluster.main must be replaced
~ bootstrap_self_managed_addons = true -> false  # forces replacement
```

**Cause:** Terraform's `aws_eks_cluster` resource defaults `bootstrap_self_managed_addons` to `true`. The CLI-created cluster has it set to `false` (the AWS CLI default). This attribute is `ForceNew` — any change triggers a destroy + recreate of the entire cluster.

**Fix:** Explicitly set `bootstrap_self_managed_addons = false` in `eks.tf` to match the CLI-created value:

```hcl
resource "aws_eks_cluster" "main" {
  ...
  bootstrap_self_managed_addons = false
  ...
}
```

---

### Error 13 — Terraform: IAM policy `description` attribute forces replacement

**Message:**
```
# aws_iam_policy.lbc must be replaced
+ description = "IAM policy for AWS Load Balancer Controller"  # forces replacement
```

**Cause:** The `description` field on `aws_iam_policy` is a `ForceNew` attribute. The policy was created via the AWS CLI without a description. Adding a `description` in the Terraform HCL caused a plan showing destroy + recreate.

**Fix:** Remove the `description` field from the `aws_iam_policy` resource block entirely. Terraform will match the existing policy (no description) without forcing replacement.

---

### Error 14 — Terraform: Node group subnet drift (`us-east-1f`) triggers forced replacement

**Message:**
```
# aws_eks_node_group.main must be replaced
~ subnet_ids = [
    + "subnet-0dd83e3d58a3bca34",  # us-east-1f — not in original group
    ...
  ]
```

**Cause:** The VPC `data "aws_subnets"` source returned 5 subnets including `subnet-0dd83e3d58a3bca34` (`us-east-1f`) which wasn't part of the original node group created by the CLI. Changing `subnet_ids` on a managed node group forces replacement.

**Fix:** Add `ignore_changes` to prevent Terraform from acting on subnet drift for both the cluster and node group:

```hcl
resource "aws_eks_cluster" "main" {
  ...
  lifecycle {
    ignore_changes = [vpc_config[0].subnet_ids]
  }
}
resource "aws_eks_node_group" "main" {
  ...
  lifecycle {
    ignore_changes = [scaling_config[0].desired_size, subnet_ids]
  }
}
```

Additionally, `sort()` the subnet IDs in the node group to keep the declared order deterministic:
```hcl
subnet_ids = sort(data.aws_subnets.eks_eligible.ids)
```

---

### Error 15 — Terraform: LBC policy attachment forces replacement due to `(known after apply)` ARN

**Message:**
```
# aws_iam_role_policy_attachment.lbc must be replaced
~ policy_arn = "arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy"
              -> (known after apply)
```

**Cause:** `policy_arn` was set to `aws_iam_policy.lbc.arn`. When the IAM policy document changes (even an in-place update), Terraform marks the policy ARN as `(known after apply)`. The attachment then shows a forced replacement because `policy_arn` on `aws_iam_role_policy_attachment` is `ForceNew`.

**Fix:** Use a literal ARN string that interpolates only the account ID (which is always known):

```hcl
resource "aws_iam_role_policy_attachment" "lbc" {
  role       = aws_iam_role.lbc.name
  policy_arn = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/AWSLoadBalancerControllerIAMPolicy"
}
```

---

### Error 16 — Terraform: Kubernetes/Helm provider `connection refused` during plan

**Message:**
```
Error: Get "http://localhost/api/v1/namespaces/kube-system/serviceaccounts/...":
dial tcp [::1]:80: connect: connection refused
```

**Cause:** The `kubernetes` and `helm` providers were configured using a resource reference (`aws_eks_cluster.main.endpoint`). During `terraform plan`, the resource isn't in state yet, so the endpoint is `(known after apply)` and the provider falls back to `localhost:80`.

**Fix:** Configure both providers using data sources instead of resource references. Data sources resolve at plan time by reading live state from AWS using the static cluster name:

```hcl
data "aws_eks_cluster" "current" {
  name = var.cluster_name
}
data "aws_eks_cluster_auth" "current" {
  name = var.cluster_name
}
provider "kubernetes" {
  host                   = data.aws_eks_cluster.current.endpoint
  cluster_ca_certificate = base64decode(data.aws_eks_cluster.current.certificate_authority[0].data)
  token                  = data.aws_eks_cluster_auth.current.token
}
```

> **Note:** For a brand-new cluster (not yet created), you must still use the two-phase apply pattern: `terraform apply -target=aws_eks_cluster.main` first, then `terraform apply` for everything else.

---

### Error 17 — Terraform: EKS cluster VPC subnet update rejected by AWS API

**Message (during apply, not plan):**
```
Error: updating EKS Cluster (scaleshop-cluster): InvalidParameterException:
The provided list of subnets does not match the list of existing subnets in the cluster.
Subnets must belong to the exact set of AZs that were used at cluster creation.
```

**Cause:** Terraform attempted to update the cluster's VPC config to include `us-east-1f` (the new subnet returned by the data source). The EKS API rejects subnet changes that don't match the original AZ set exactly.

**Fix:** Add `lifecycle { ignore_changes = [vpc_config[0].subnet_ids] }` to `aws_eks_cluster.main` (see Error 14). This prevents Terraform from computing any diff on the cluster's subnet list.

---

### Error 18 — Browser shows `HTTP ERROR 404` on the root URL

**URL attempted:** `http://k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com/`

**Message:**
```
This page can't be found
No webpage was found for the web address: http://...
HTTP ERROR 404
```

**Cause:** The ALB ingress only defines two path rules — `/health` and `/api/products`. There is no rule for `/` (the root path). When a browser hits the root, the ALB has no matching backend to forward the request to, so it returns a 404. This is expected behavior — ScaleShop is a REST API backend, not a website with a homepage.

**Fix:** There is nothing to fix. Use the correct API paths:

```
/health
/api/products/:id
/api/products/search?query=...
/api/products/search?category=...
```

**Optional:** If you want `/` to return something useful (e.g. an API index), add a catch-all route to `node-api/src/app.js`:

```js
app.get('/', (req, res) => {
  res.json({
    service: 'scaleshop-api',
    version: '1.0.0',
    endpoints: ['/health', '/api/products/:id', '/api/products/search']
  });
});
```

Then add a `/` ingress path rule in `k8s/ingress.yaml` and push to `main`.

---

### Error 19 — `terraform destroy`: ECR `RepositoryNotEmptyException` + IAM `DeleteConflict`

**Messages:**
```
Error: ECR Repository (scaleshop/node-api) not empty, consider using force_delete:
RepositoryNotEmptyException: The repository cannot be deleted because it still contains images

Error: ECR Repository (scaleshop/php-service) not empty, consider using force_delete:
RepositoryNotEmptyException: ...

Error: deleting IAM Policy (AWSLoadBalancerControllerIAMPolicy): DeleteConflict:
Cannot delete a policy attached to entities.
```

**Cause:** Terraform's `aws_ecr_repository` resource by default refuses to delete a repository that still contains images. The IAM policy deletion fails with `DeleteConflict` when policy versions or attachments exist that Terraform's destroy order doesn't clear first.

**Fix — ECR:** Add `force_delete = true` to the ECR resource so `terraform destroy` deletes the repo and all images inside it:

```hcl
resource "aws_ecr_repository" "services" {
  for_each     = local.ecr_repos
  name         = each.value
  force_delete = true
  ...
}
```

**Fix — IAM Policy (manual fallback):** If the policy deletion still fails, manually delete all non-default policy versions then delete the policy:

```bash
POLICY_ARN="arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy"

# List and delete non-default versions
aws iam list-policy-versions --policy-arn $POLICY_ARN \
  --query "Versions[?!IsDefaultVersion].VersionId" --output text

# Delete non-default versions (repeat for each version ID)
aws iam delete-policy-version --policy-arn $POLICY_ARN --version-id v2

# Then delete the policy
aws iam delete-policy --policy-arn $POLICY_ARN
```

**After fixing the 3 failed resources**, the full teardown is complete. Verify with:

```bash
aws eks list-clusters --region us-east-1
aws ecr describe-repositories --region us-east-1 \
  --query "repositories[?contains(repositoryName,'scaleshop')].repositoryName"
aws iam get-role --role-name AmazonEKSLoadBalancerControllerRole 2>&1 | grep NoSuchEntity
```

All commands should return empty results / `NoSuchEntity`.

---

## 9. Deployed Resources Reference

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

## 10. Maintenance & Operations

### Accessing the API

ScaleShop is a pure REST API backend — there is no HTML frontend or homepage. The root path `/` returns a 404 by design because no ingress rule is defined for it. Use the following URLs directly:

| URL | Description |
|---|---|
| `/health` | Service health check |
| `/api/products/:id` | Single product with pricing |
| `/api/products/search?query=` | Full-text search |
| `/api/products/search?category=` | Filter by category |

**Examples (paste directly into a browser):**

```
http://k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com/health

http://k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com/api/products/1

http://k8s-scalesho-scalesho-cad7f900af-1683282707.us-east-1.elb.amazonaws.com/api/products/search?category=electronics
```

> **Note:** The ALB only serves **HTTP (port 80)**. Typing the URL without `http://` may cause your browser to try HTTPS and fail. Always prefix with `http://`.

---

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

**Option A — Terraform destroy (recommended if using IaC):**

```bash
# First delete Kubernetes application resources (not managed by Terraform)
kubectl delete namespace scaleshop

# Destroy all Terraform-managed infrastructure
cd terraform
terraform destroy
```

> **Warning:** `terraform destroy` will delete the EKS cluster, all node groups, ECR repositories (and their images), IAM roles, and the OIDC provider. It cannot be undone. Confirm the plan before typing `yes`.

**Option B — Manual CLI cleanup:**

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
