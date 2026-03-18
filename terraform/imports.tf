# ── Import blocks for resources that were pre-created via AWS CLI ─────────────
# Run once: terraform apply (imports are idempotent — safe to leave in place).

# ECR
import {
  to = aws_ecr_repository.services["node-api"]
  id = "scaleshop/node-api"
}

import {
  to = aws_ecr_repository.services["php-service"]
  id = "scaleshop/php-service"
}

# EKS cluster
import {
  to = aws_eks_cluster.main
  id = "scaleshop-cluster"
}

# EKS managed node group  (format: cluster_name:nodegroup_name)
import {
  to = aws_eks_node_group.main
  id = "scaleshop-cluster:scaleshop-nodes"
}

# IAM — cluster role
import {
  to = aws_iam_role.eks_cluster
  id = "scaleshop-eks-cluster-role"
}

import {
  to = aws_iam_role_policy_attachment.eks_cluster_policy
  id = "scaleshop-eks-cluster-role/arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
}

# IAM — node role
import {
  to = aws_iam_role.eks_nodes
  id = "scaleshop-eks-node-role"
}

import {
  to = aws_iam_role_policy_attachment.eks_worker_node_policy
  id = "scaleshop-eks-node-role/arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy"
}

import {
  to = aws_iam_role_policy_attachment.eks_cni_policy
  id = "scaleshop-eks-node-role/arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy"
}

import {
  to = aws_iam_role_policy_attachment.ecr_read_only
  id = "scaleshop-eks-node-role/arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
}

# IAM — LBC policy and role
import {
  to = aws_iam_policy.lbc
  id = "arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy"
}

import {
  to = aws_iam_role.lbc
  id = "AmazonEKSLoadBalancerControllerRole"
}

import {
  to = aws_iam_role_policy_attachment.lbc
  id = "AmazonEKSLoadBalancerControllerRole/arn:aws:iam::664161236446:policy/AWSLoadBalancerControllerIAMPolicy"
}

# OIDC provider
import {
  to = aws_iam_openid_connect_provider.eks
  id = "arn:aws:iam::664161236446:oidc-provider/oidc.eks.us-east-1.amazonaws.com/id/E9E8561A6B6C08EF47306917D3E99734"
}

# Helm — AWS Load Balancer Controller  (format: namespace/release-name)
import {
  to = helm_release.aws_lbc
  id = "kube-system/aws-load-balancer-controller"
}

# Kubernetes service account
import {
  to = kubernetes_service_account.lbc
  id = "kube-system/aws-load-balancer-controller"
}
