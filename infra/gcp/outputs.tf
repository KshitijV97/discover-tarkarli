output "site_run_url" {
  description = "Google's own address for the site, used by the forwarder in infra/edge."
  value       = var.run_site ? google_cloud_run_v2_service.site[0].uri : null
}
output "github_variables" {
  description = "Repository variables the deploy job reads. None is secret."
  value = {
    GCP_PROJECT_ID = var.project_id
    GCP_REGION     = var.region
    GCP_WIF        = google_iam_workload_identity_pool_provider.main.name
    GCP_DEPLOYER   = google_service_account.deployer.email
  }
}
