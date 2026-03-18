# ── OIDC Provider ─────────────────────────────────────────────────────────────
# Required for IRSA (IAM Roles for Service Accounts).
# Associates the EKS cluster's OIDC issuer with AWS IAM so pods can assume
# IAM roles via projected service account tokens.

resource "aws_iam_openid_connect_provider" "eks" {
  url = aws_eks_cluster.main.identity[0].oidc[0].issuer

  client_id_list = ["sts.amazonaws.com"]

  # The thumbprint of the OIDC issuer's root CA certificate.
  # Fetched dynamically from the TLS certificate chain.
  thumbprint_list = [data.tls_certificate.oidc.certificates[0].sha1_fingerprint]

  depends_on = [aws_eks_cluster.main]
}
