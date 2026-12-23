terraform {
  required_version = ">= 1.8"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
  }
  # Bucket name is given at init: -backend-config="bucket=<project id>-tofu-state"
  backend "gcs" {
    prefix = "prod"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
  # The budget API needs to know which project's quota to use.
  billing_project       = var.project_id
  user_project_override = true
}
