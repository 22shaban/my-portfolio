terraform {
  # 1.6.0 is the floor for the `cloud` block; HCP Terraform runs 1.17.3, and
  # local CLI 1.17.x satisfies the same constraint.
  required_version = ">= 1.6.0"

  # State lives in HCP Terraform, not on disk. The workspace must use Local
  # execution mode: file() reads Worker bundles outside this directory, which a
  # remote run would not upload. The drift workflow authenticates with
  # TF_API_TOKEN.
  cloud {
    organization = "shaban-portfolio"

    workspaces {
      name = "portfolio-cloudflare"
    }
  }

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
  }
}

provider "cloudflare" {
  api_token = var.cloudflare_api_token
}

# KV namespace behind the `COUNTER_KV` binding. One key is stored: "views".
resource "cloudflare_workers_kv_namespace" "counter" {
  account_id = var.cloudflare_account_id
  title      = "${var.worker_name}-views"
}

locals {
  # Built by `npm run build` in infra/worker (esbuild, ESM). Terraform uploads
  # the bundle, so build before running plan/apply. `try()` keeps
  # `terraform validate` green on a fresh clone; the precondition below turns a
  # missing bundle into a clear plan-time error instead of an empty script.
  worker_bundle = "${path.module}/../worker/dist/index.js"
  worker_source = try(file(local.worker_bundle), "")
}

resource "cloudflare_workers_script" "counter" {
  account_id         = var.cloudflare_account_id
  name               = var.worker_name
  content            = local.worker_source
  module             = true
  compatibility_date = var.compatibility_date

  kv_namespace_binding {
    name         = "COUNTER_KV"
    namespace_id = cloudflare_workers_kv_namespace.counter.id
  }

  lifecycle {
    precondition {
      condition     = local.worker_source != ""
      error_message = "Worker bundle not found at ${local.worker_bundle}. Run `cd infra/worker && npm install && npm run build` first."
    }
  }
}
