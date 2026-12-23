# Edge synthetic monitor: D1 database + Worker + five-minute cron trigger.
#
# The Worker bundle is built by `cd infra/monitor && npm run build` (esbuild,
# ESM). Terraform uploads the bundle, so build before plan/apply. `try()` keeps
# `terraform validate` green on a fresh clone; the precondition turns a missing
# bundle into a clear plan-time error instead of an empty script.

resource "cloudflare_d1_database" "monitor" {
  account_id = var.cloudflare_account_id
  name       = "portfolio-edge-monitor"
}

locals {
  monitor_bundle = "${path.module}/../monitor/dist/index.js"
  monitor_source = try(file(local.monitor_bundle), "")
}

resource "cloudflare_workers_script" "monitor" {
  account_id         = var.cloudflare_account_id
  name               = "portfolio-edge-monitor"
  content            = local.monitor_source
  module             = true
  compatibility_date = var.compatibility_date
  # The probe for the counter API fetches another Worker on the same
  # workers.dev zone (*.shabanshaikhit.workers.dev). Without this flag that
  # subrequest is routed back through the zone and fails with Cloudflare
  # Error 1042, which the monitor records as a false-positive 404. The flag
  # makes fetch() resolve the public hostname directly via Cloudflare's edge.
  compatibility_flags = ["global_fetch_strictly_public"]

  d1_database_binding {
    name        = "MONITOR_DB"
    database_id = cloudflare_d1_database.monitor.id
  }

  # Read-only token for the /drift GitHub reads. It is optional at runtime: the
  # Worker falls back to unauthenticated requests, but Workers share egress IPs
  # and would otherwise compete for the shared 60 req/h budget.
  secret_text_binding {
    name = "GITHUB_TOKEN"
    text = var.github_token
  }

  # Discord alerting is intentionally not Terraform-managed yet: Cloudflare
  # rejects an empty secret binding. The Worker still reads DISCORD_WEBHOOK_URL
  # if the secret is added manually (wrangler/dashboard) later.
  lifecycle {
    precondition {
      condition     = local.monitor_source != ""
      error_message = "Worker bundle not found at ${local.monitor_bundle}. Run `cd infra/monitor && npm install && npm run build` first."
    }
  }
}

resource "cloudflare_workers_cron_trigger" "monitor" {
  account_id  = var.cloudflare_account_id
  script_name = cloudflare_workers_script.monitor.name
  schedules   = ["*/5 * * * *"]
}
