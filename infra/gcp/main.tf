# Discover Tarkarli on Google Cloud: one project, one region (Mumbai), no always-on machines.
# Secret values are never written here or into the state file.

locals {
  services = toset([
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "cloudscheduler.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "serviceusage.googleapis.com",
    "sts.googleapis.com",
  ])
  placeholder = "us-docker.pkg.dev/cloudrun/container/hello" # until the first deploy
  # Account email (invites, application news) is on only when a sender address is set.
  email = var.email_from == "" ? {} : { EMAIL_PROVIDER = "resend", EMAIL_FROM = var.email_from }
  settings = merge(local.email, {
    AUTH_URL             = var.site_url
    NEXT_PUBLIC_SITE_URL = var.site_url
    DATABASE_POOL_MAX    = tostring(var.database_pool_max)
    ADMIN_EMAILS         = var.admin_emails
    AUTH_GOOGLE_ID       = var.google_client_id
    SUPABASE_URL         = var.supabase_url
  })
}

data "google_project" "this" {}

resource "google_project_service" "api" {
  for_each           = local.services
  service            = each.key
  disable_on_destroy = false
}

# --- Images ---------------------------------------------------------------

resource "google_artifact_registry_repository" "site" {
  repository_id = "site"
  format        = "DOCKER"
  location      = var.region
  depends_on    = [google_project_service.api]

  # Keeps storage inside the free 0.5 GB while leaving two versions to roll back to.
  cleanup_policies {
    id     = "keep-latest"
    action = "KEEP"
    most_recent_versions { keep_count = 3 }
  }
  cleanup_policies {
    id     = "delete-the-rest"
    action = "DELETE"
    condition { older_than = "86400s" }
  }
}

# --- Identities: each can do one job ----------------------------------------

resource "google_service_account" "site" {
  account_id   = "site-runtime"
  display_name = "Runs the site; reads its secrets and nothing else"
  depends_on   = [google_project_service.api]
}

resource "google_service_account" "deployer" {
  account_id   = "github-deployer"
  display_name = "Deploys from the main branch on GitHub"
  depends_on   = [google_project_service.api]
}

resource "google_service_account" "scheduler" {
  account_id   = "daily-scheduler"
  display_name = "Starts the daily job"
  depends_on   = [google_project_service.api]
}

# --- Secrets: created empty, filled by hand ---------------------------------

resource "google_secret_manager_secret" "site" {
  for_each  = var.secrets
  secret_id = each.key
  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
  depends_on = [google_project_service.api]
}

resource "google_secret_manager_secret_iam_member" "site" {
  for_each  = google_secret_manager_secret.site
  secret_id = each.value.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.site.member
}

# --- The site ---------------------------------------------------------------

resource "google_cloud_run_v2_service" "site" {
  count               = var.run_site ? 1 : 0
  name                = "site"
  location            = var.region
  deletion_protection = true
  ingress             = "INGRESS_TRAFFIC_ALL"

  template {
    service_account                  = google_service_account.site.email
    timeout                          = "60s"
    max_instance_request_concurrency = 40
    scaling {
      min_instance_count = 0
      max_instance_count = var.max_instances
    }
    containers {
      image = local.placeholder
      ports { container_port = 8080 }
      resources {
        limits            = { cpu = "1", memory = "512Mi" }
        cpu_idle          = true # pay only while answering a request
        startup_cpu_boost = true
      }
      dynamic "env" {
        for_each = nonsensitive(keys(local.settings))
        content {
          name  = env.value
          value = local.settings[env.value]
        }
      }
      dynamic "env" {
        for_each = var.secrets
        content {
          name = env.value
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.site[env.value].secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }

  # GitHub changes the image on every deploy; everything else is decided here.
  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version]
  }
  depends_on = [google_secret_manager_secret_iam_member.site]
}

resource "google_cloud_run_v2_service_iam_member" "public" {
  count    = var.run_site ? 1 : 0
  name     = google_cloud_run_v2_service.site[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# --- Jobs: same image, started on demand --------------------------------------

resource "google_cloud_run_v2_job" "job" {
  for_each = var.run_site ? {
    migrate = { script = "scripts/migrate.mjs", secret = "DATABASE_URL", env = {} }
    daily   = { script = "scripts/run-daily.mjs", secret = "CRON_SECRET", env = { SITE_URL = google_cloud_run_v2_service.site[0].uri } }
  } : {}
  name                = each.key
  location            = var.region
  deletion_protection = false

  template {
    template {
      service_account = google_service_account.site.email
      timeout         = "300s"
      max_retries     = 1
      containers {
        image   = local.placeholder
        command = ["node"]
        args    = [each.value.script]
        resources { limits = { cpu = "1", memory = "512Mi" } }
        dynamic "env" {
          for_each = each.value.env
          content {
            name  = env.key
            value = env.value
          }
        }
        env {
          name = each.value.secret
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.site[each.value.secret].secret_id
              version = "latest"
            }
          }
        }
      }
    }
  }
  lifecycle {
    ignore_changes = [template[0].template[0].containers[0].image, client, client_version]
  }
  depends_on = [google_secret_manager_secret_iam_member.site]
}

resource "google_cloud_run_v2_job_iam_member" "scheduler" {
  count    = var.run_site ? 1 : 0
  name     = google_cloud_run_v2_job.job["daily"].name
  location = var.region
  role     = "roles/run.invoker"
  member   = google_service_account.scheduler.member
}

resource "google_cloud_scheduler_job" "daily" {
  count            = var.run_site ? 1 : 0
  name             = "daily"
  description      = "Balance reminders, kitchen summary, expired holds, message retries"
  region           = var.region
  schedule         = "0 8 * * *"
  time_zone        = "Asia/Kolkata"
  attempt_deadline = "60s"
  retry_config { retry_count = 2 }
  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/${google_cloud_run_v2_job.job["daily"].id}:run"
    oauth_token { service_account_email = google_service_account.scheduler.email }
  }
}

# --- Deploys from GitHub, with no stored key ------------------------------------

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  depends_on                = [google_project_service.api]
}

resource "google_iam_workload_identity_pool_provider" "main" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "main-branch"
  attribute_mapping = {
    "google.subject"          = "assertion.sub"
    "attribute.repository_id" = "assertion.repository_id"
  }
  # The repository is public: only a push to its own main branch may deploy, never a pull request.
  attribute_condition = "assertion.repository_id == '${var.github_repository_id}' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'push'"
  oidc { issuer_uri = "https://token.actions.githubusercontent.com" }
}

resource "google_service_account_iam_member" "github" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository_id/${var.github_repository_id}"
}

resource "google_artifact_registry_repository_iam_member" "deployer" {
  repository = google_artifact_registry_repository.site.name
  location   = var.region
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.deployer.member
}

resource "google_project_iam_member" "deployer" {
  project = var.project_id
  role    = "roles/run.developer"
  member  = google_service_account.deployer.member
}

resource "google_service_account_iam_member" "deployer_as_site" {
  service_account_id = google_service_account.site.name
  role               = "roles/iam.serviceAccountUser"
  member             = google_service_account.deployer.member
}

# --- Budget alerts, to the billing account's owner --------------------------------

resource "google_billing_budget" "monthly" {
  billing_account = var.billing_account
  display_name    = "Discover Tarkarli, whole project"
  budget_filter { projects = ["projects/${data.google_project.this.number}"] }
  amount {
    specified_amount { units = tostring(var.monthly_budget) }
  }
  dynamic "threshold_rules" {
    for_each = [0.5, 0.9, 1.0]
    content { threshold_percent = threshold_rules.value }
  }
  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }
  depends_on = [google_project_service.api]
}
