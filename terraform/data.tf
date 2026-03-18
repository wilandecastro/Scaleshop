# Current AWS account and region
data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

# Default VPC
data "aws_vpc" "default" {
  default = true
}

# Default subnets — exclude us-east-1e (EKS control plane not supported there)
data "aws_subnets" "eks_eligible" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }

  filter {
    name   = "defaultForAz"
    values = ["true"]
  }

  filter {
    name   = "availabilityZone"
    values = ["us-east-1a", "us-east-1b", "us-east-1c", "us-east-1d", "us-east-1f"]
  }
}

# EKS-optimised Amazon Linux 2 AMI (used implicitly by the managed node group)
data "aws_ssm_parameter" "eks_ami" {
  name = "/aws/service/eks/optimized-ami/${var.kubernetes_version}/amazon-linux-2/recommended/image_id"
}

# TLS certificate for the OIDC issuer (needed to register the OIDC provider)
data "tls_certificate" "oidc" {
  url = aws_eks_cluster.main.identity[0].oidc[0].issuer
}
