variable "project_id" {
  type        = string
  description = "Google Cloud project that holds the whole site."
}

variable "billing_account" {
  type        = string
  description = "Billing account id, like 000000-000000-000000."
}

variable "region" {
  type        = string
  description = "Everything runs here, next to the database."
  default     = "asia-south1" # Mumbai
}

variable "site_url" {
  type    = string
  default = "https://discovertarkarli.com"
}

variable "github_repository_id" {
  type        = string
  description = "Numeric id of the only repository allowed to deploy. The number cannot be taken over by renaming."
  default     = "1445775319"
}

variable "monthly_budget" {
  type        = number
  description = "Email alerts at 50, 90 and 100 percent of this amount, in the billing account's currency. Alerts do not stop spending; the spend cap does (docs/deployment.md)."
  default     = 10
}

variable "max_instances" {
  type        = number
  description = "Hard ceiling on copies of the site running at once."
  default     = 2
  validation {
    condition     = var.max_instances >= 1 && var.max_instances <= 5
    error_message = "Keep this between 1 and 5. Raising it raises the largest possible bill."
  }
}

variable "database_pool_max" {
  type    = number
  default = 5
}

variable "admin_emails" {
  type        = string
  description = "Comma-separated Google accounts that get admin access. Keep it out of git: set it in prod.auto.tfvars."
  sensitive   = true
}

variable "google_client_id" {
  type        = string
  description = "OAuth client id for Google sign-in. Empty turns it off."
  default     = ""
}

variable "supabase_url" {
  type        = string
  description = "Project address used for photo uploads. Empty turns uploads off."
  default     = ""
}

variable "email_from" {
  type        = string
  description = "Sender of account email, like \"Discover Tarkarli <hello@discovertarkarli.com>\". Its domain must be verified at Resend, and \"RESEND_API_KEY\" must be in secrets. Empty turns email off."
  default     = ""
}

variable "secrets" {
  type        = set(string)
  description = "Settings kept in Secret Manager. Each needs a value before run_site is true. Six are free; more cost a few cents a month each."
  default     = ["DATABASE_URL", "AUTH_SECRET", "CRON_SECRET", "AUTH_GOOGLE_SECRET", "SUPABASE_SERVICE_ROLE_KEY"]
}

variable "run_site" {
  type        = bool
  description = "False for the first apply, which creates the empty secrets. True once they hold values."
  default     = false
}
