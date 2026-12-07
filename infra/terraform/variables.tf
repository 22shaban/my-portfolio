variable "cloudflare_api_token" {
  description = "Cloudflare API token with Workers Scripts:Edit and Workers KV Storage:Edit on the account."
  type        = string
  sensitive   = true
}

variable "cloudflare_account_id" {
  description = "Cloudflare account id that owns the Worker and KV namespace."
  type        = string
}

variable "worker_name" {
  description = "Name of the Worker script on Cloudflare (also its workers.dev subdomain)."
  type        = string
  default     = "portfolio-visitor-counter"

  validation {
    condition     = can(regex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$", var.worker_name))
    error_message = "worker_name must be a lowercase Workers script name (letters, digits, hyphens)."
  }
}

variable "compatibility_date" {
  description = "Workers runtime compatibility date for the deployed script."
  type        = string
  default     = "2025-06-01"
}

variable "workers_subdomain" {
  description = "Optional workers.dev subdomain (e.g. \"shaban\"), used only to build the worker_url output."
  type        = string
  default     = ""
}

variable "github_token" {
  description = "Read-only GitHub token used by the monitor Worker's /drift proxy to lift GitHub's 60 req/h unauthenticated limit (Workers share egress IPs). Needs only public-repo read access."
  type        = string
  sensitive   = true

  validation {
    condition     = length(trimspace(var.github_token)) > 0
    error_message = "github_token must be a non-empty GitHub token; create a read-only fine-grained token for the portfolio repo."
  }
}

variable "discord_webhook_url" {
  description = "Reserved for future Terraform-managed monitor alerting. Not currently bound because Cloudflare rejects an empty secret."
  type        = string
  default     = ""
  sensitive   = true
}
