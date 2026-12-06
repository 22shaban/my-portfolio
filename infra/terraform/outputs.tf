output "worker_name" {
  description = "Deployed Worker script name."
  value       = cloudflare_workers_script.counter.name
}

output "kv_namespace_id" {
  description = "Id of the COUNTER_KV namespace (paste into infra/worker/wrangler.toml for local dev)."
  value       = cloudflare_workers_kv_namespace.counter.id
}

output "worker_url" {
  description = "Public base URL for the counter API, or null when workers_subdomain is unset."
  value = (
    var.workers_subdomain == ""
    ? null
    : "https://${cloudflare_workers_script.counter.name}.${var.workers_subdomain}.workers.dev"
  )
}

output "counter_api_url_hint" {
  description = "Value to use for NEXT_PUBLIC_COUNTER_API_URL."
  value       = "https://${cloudflare_workers_script.counter.name}.${var.workers_subdomain == "" ? "<your-subdomain>" : var.workers_subdomain}.workers.dev"
}

output "monitor_d1_id" {
  description = "Id of the portfolio-edge-monitor D1 database (paste into infra/monitor/wrangler.toml for local dev)."
  value       = cloudflare_d1_database.monitor.id
}

output "monitor_worker_url" {
  description = "Public base URL for the monitor API, or null when workers_subdomain is unset."
  value = (
    var.workers_subdomain == ""
    ? null
    : "https://${cloudflare_workers_script.monitor.name}.${var.workers_subdomain}.workers.dev"
  )
}

output "monitor_api_url_hint" {
  description = "Value to use for NEXT_PUBLIC_MONITOR_API_URL."
  value       = "https://${cloudflare_workers_script.monitor.name}.${var.workers_subdomain == "" ? "<your-subdomain>" : var.workers_subdomain}.workers.dev"
}
