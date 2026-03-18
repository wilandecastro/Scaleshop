# ── Cluster ───────────────────────────────────────────────────────────────────

output "cluster_name" {
  description = "EKS cluster name"
  value       = aws_eks_cluster.main.name
}

output "cluster_endpoint" {
  description = "EKS cluster API server endpoint"
  value       = aws_eks_cluster.main.endpoint
}

output "cluster_version" {
  description = "Kubernetes version running on the cluster"
  value       = aws_eks_cluster.main.version
}

output "kubeconfig_command" {
  description = "Run this command to configure kubectl for this cluster"
  value       = "aws eks update-kubeconfig --name ${aws_eks_cluster.main.name} --region ${var.aws_region}"
}

# ── ECR ───────────────────────────────────────────────────────────────────────

output "ecr_registry_url" {
  description = "ECR registry base URL (prefix for all image URIs)"
  value       = "${data.aws_caller_identity.current.account_id}.dkr.ecr.${var.aws_region}.amazonaws.com"
}

output "ecr_node_api_url" {
  description = "Full ECR repository URL for the Node.js API"
  value       = aws_ecr_repository.services["scaleshop/node-api"].repository_url
}

output "ecr_php_service_url" {
  description = "Full ECR repository URL for the PHP service"
  value       = aws_ecr_repository.services["scaleshop/php-service"].repository_url
}

# ── IAM ───────────────────────────────────────────────────────────────────────

output "lbc_role_arn" {
  description = "IAM role ARN used by the AWS Load Balancer Controller (IRSA)"
  value       = aws_iam_role.lbc.arn
}

output "node_role_arn" {
  description = "IAM role ARN used by EKS worker nodes"
  value       = aws_iam_role.eks_nodes.arn
}

# ── OIDC ──────────────────────────────────────────────────────────────────────

output "oidc_provider_arn" {
  description = "ARN of the IAM OIDC provider for the cluster"
  value       = aws_iam_openid_connect_provider.eks.arn
}

output "oidc_issuer_url" {
  description = "OIDC issuer URL (without https://) — used in IRSA trust policies"
  value       = replace(aws_iam_openid_connect_provider.eks.url, "https://", "")
}

# ── Network ───────────────────────────────────────────────────────────────────

output "vpc_id" {
  description = "VPC used by the EKS cluster"
  value       = data.aws_vpc.default.id
}

output "subnet_ids" {
  description = "Subnet IDs used by EKS nodes and the ALB"
  value       = data.aws_subnets.eks_eligible.ids
}
