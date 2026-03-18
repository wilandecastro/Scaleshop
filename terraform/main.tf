terraform {
  required_version = ">= 1.5"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.0"
    }
  }

  # Uncomment and configure to store state remotely (recommended for teams):
  # backend "s3" {
  #   bucket         = "scaleshop-terraform-state"
  #   key            = "scaleshop/terraform.tfstate"
  #   region         = "us-east-1"
  #   dynamodb_table = "scaleshop-terraform-locks"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "scaleshop"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

provider "tls" {}

# Data sources for the Helm/Kubernetes provider configuration.
# Using data sources (not resource references) allows 'terraform plan' to read
# the live cluster even during imports, avoiding the chicken-and-egg issue where
# the provider needs the endpoint before the resource is in state.
# Fresh deploys: run 'terraform apply -target=aws_eks_cluster.main' first.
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

provider "kubernetes" {
  host                   = data.aws_eks_cluster.current.endpoint
  cluster_ca_certificate = base64decode(data.aws_eks_cluster.current.certificate_authority[0].data)
  token                  = data.aws_eks_cluster_auth.current.token
}
