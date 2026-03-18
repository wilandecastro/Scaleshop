# ── EKS Cluster ───────────────────────────────────────────────────────────────

resource "aws_eks_cluster" "main" {
  name     = var.cluster_name
  version  = var.kubernetes_version
  role_arn = aws_iam_role.eks_cluster.arn

  # Match the setting used when the cluster was created via CLI (default = false).
  # Changing this forces cluster replacement, so we pin it explicitly.
  bootstrap_self_managed_addons = false

  vpc_config {
    subnet_ids              = data.aws_subnets.eks_eligible.ids
    endpoint_public_access  = true
    endpoint_private_access = false
    public_access_cidrs     = ["0.0.0.0/0"]
  }

  # Enable control-plane logging (applied as an update, not ForceNew)
  enabled_cluster_log_types = ["api", "audit", "authenticator"]

  depends_on = [
    aws_iam_role_policy_attachment.eks_cluster_policy,
  ]

  lifecycle {
    # Ignore subnet_ids so a fresh data source result that includes
    # additional AZs (e.g. us-east-1f) doesn't trigger an invalid update.
    # The cluster was created with a specific set of AZs; EKS enforces this.
    ignore_changes = [vpc_config[0].subnet_ids]
  }
}

# ── EKS Managed Node Group ────────────────────────────────────────────────────

resource "aws_eks_node_group" "main" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "scaleshop-nodes"
  node_role_arn   = aws_iam_role.eks_nodes.arn
  # Sort the subnet IDs so the order is deterministic and matches what
  # was used at creation time (prevents a ForceNew diff on subnet_ids).
  subnet_ids = sort(data.aws_subnets.eks_eligible.ids)

  instance_types = var.node_instance_types
  disk_size      = var.node_disk_size
  ami_type       = "AL2_x86_64"
  capacity_type  = "ON_DEMAND"

  scaling_config {
    min_size     = var.node_min_size
    max_size     = var.node_max_size
    desired_size = var.node_desired_size
  }

  update_config {
    max_unavailable = 1
  }

  depends_on = [
    aws_iam_role_policy_attachment.eks_worker_node_policy,
    aws_iam_role_policy_attachment.eks_cni_policy,
    aws_iam_role_policy_attachment.ecr_read_only,
  ]

  lifecycle {
    # Prevent Terraform from resetting desired_size if the cluster autoscaler
    # has adjusted it outside of Terraform.
    # Also ignore subnet_ids — the data source may return more AZs than were
    # originally used when the group was created via CLI, and changing subnets
    # forces replacement.
    ignore_changes = [scaling_config[0].desired_size, subnet_ids]
  }
}

# ── Subnet tags for ALB auto-discovery ───────────────────────────────────────
# The AWS Load Balancer Controller uses these tags to find subnets for
# internet-facing ALBs. Must be applied to all public subnets.

resource "aws_ec2_tag" "subnet_cluster" {
  for_each    = toset(data.aws_subnets.eks_eligible.ids)
  resource_id = each.value
  key         = "kubernetes.io/cluster/${var.cluster_name}"
  value       = "shared"
}

resource "aws_ec2_tag" "subnet_elb" {
  for_each    = toset(data.aws_subnets.eks_eligible.ids)
  resource_id = each.value
  key         = "kubernetes.io/role/elb"
  value       = "1"
}
