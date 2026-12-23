# The free forwarder that gives Cloud Run in Mumbai its own domain. Needs CLOUDFLARE_API_TOKEN in the shell.
terraform {
  required_version = ">= 1.8"
  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }
  backend "gcs" {
    prefix = "edge"
  }
}

variable "account_id" { type = string }
variable "zone_id" { type = string }
variable "domain" {
  type    = string
  default = "discovertarkarli.com"
}
variable "origin" {
  type        = string
  description = "site_run_url from infra/gcp."
}

resource "cloudflare_workers_script" "site" {
  account_id         = var.account_id
  script_name        = "discover-tarkarli"
  main_module        = "worker.mjs"
  content            = file("${path.module}/worker.mjs")
  compatibility_date = "2026-12-01"
  bindings = [{
    name = "ORIGIN"
    type = "plain_text"
    text = var.origin
  }]
}

resource "cloudflare_workers_custom_domain" "site" {
  for_each   = toset([var.domain, "www.${var.domain}"])
  account_id = var.account_id
  zone_id    = var.zone_id
  hostname   = each.key
  service    = cloudflare_workers_script.site.script_name
}
