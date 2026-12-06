/**
 * Edge synthetic monitor — Cloudflare Worker backed by D1.
 *
 *   scheduled()      pings three public targets every five minutes, stores one
 *                    row per target in `checks`, prunes rows older than 30 days,
 *                    and optionally posts failures to a Discord webhook.
 *   GET /status      returns overall status, per-target 24h uptime/latency and
 *                    the latest 24 samples used by the /status sparklines.
 *
 * Deployed by Terraform (infra/terraform/monitor.tf) as the
 * `portfolio-edge-monitor` script with the D1 database bound as MONITOR_DB.
 * Keep the response shape in sync with components/status/types.ts.
 *
 * D1 / scheduled-handler types are declared locally (instead of pulling
 * @cloudflare/workers-types) so this project type-checks with `npx tsc -p
 * infra/monitor` and no extra install.
 */

export interface Env {
  MONITOR_DB: D1Database;
  DISCORD_WEBHOOK_URL?: string;
}

interface D1Result<T> {
  success: boolean;
  results: T[];
  meta: { duration: number; changes: number; last_row_id: number };
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(
    statements: D1PreparedStatement[],
  ): Promise<D1Result<T>[]>;
}

interface ScheduledController {
  scheduledTime: number;
  cron: string;
}

const TARGETS = [
  "https://shabanshaikh.me",
  "https://portfolio-visitor-counter.shabanshaikhit.workers.dev/count",
  "https://github.com/22shaban",
] as const;

const REQUEST_TIMEOUT_MS = 10_000;
const RETENTION_DAYS = 30;
const WINDOW_MS = 24 * 60 * 60 * 1000;
const HISTORY_LIMIT = 24;

const ALLOWED_ORIGINS = new Set([
  "https://shabanshaikh.me",
  "http://localhost:3000",
]);
const FALLBACK_ORIGIN = "https://shabanshaikh.me";

interface CheckRow {
  target: string;
  status: number;
  latency_ms: number;
  ok: number;
  checked_at: string;
}

interface CheckSample {
  status: number;
  latency_ms: number;
  ok: boolean;
  checked_at: string;
}

interface TargetSummary {
  target: string;
  latest: CheckSample | null;
  uptime_24h: number | null;
  avg_latency_ms: number | null;
  checks: CheckSample[];
}

type OverallStatus = "operational" | "degraded" | "down" | "unknown";

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin":
      origin && ALLOWED_ORIGINS.has(origin) ? origin : FALLBACK_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(data: unknown, status: number, request: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...corsHeaders(request),
    },
  });
}

function hostname(target: string): string {
  try {
    return new URL(target).hostname;
  } catch {
    return target;
  }
}

async function probe(target: string): Promise<CheckRow> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let status = 0;

  try {
    const response = await fetch(target, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "portfolio-edge-monitor/1.0" },
    });
    status = response.status;
    // Don't download the body; the status code is all the monitor needs.
    try {
      await response.body?.cancel();
    } catch {
      // A body that cannot be cancelled is harmless.
    }
  } catch {
    status = 0;
  } finally {
    clearTimeout(timer);
  }

  return {
    target,
    status,
    latency_ms: Math.max(0, Math.round(performance.now() - started)),
    ok: status >= 200 && status <= 399 ? 1 : 0,
    checked_at: new Date().toISOString(),
  };
}

async function alertFailures(env: Env, rows: CheckRow[]): Promise<void> {
  const webhook = env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhook) return;

  const failed = rows.filter((row) => !row.ok);
  if (failed.length === 0) return;

  const lines = failed.map(
    (row) =>
      `• ${hostname(row.target)} — ${row.status || "no response"} (${row.latency_ms} ms)`,
  );
  const content = `**Edge monitor: ${failed.length}/${rows.length} target(s) failing**\n${lines.join("\n")}`;

  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content: content.slice(0, 1900),
        allowed_mentions: { parse: [] },
      }),
    });
  } catch {
    // Alerting is best effort: a Discord outage must not fail the check run.
  }
}

async function runChecks(env: Env): Promise<void> {
  const rows = await Promise.all(TARGETS.map((target) => probe(target)));

  const insert = env.MONITOR_DB.prepare(
    "INSERT INTO checks (target, status, latency_ms, ok, checked_at) VALUES (?, ?, ?, ?, ?)",
  );
  await env.MONITOR_DB.batch(
    rows.map((row) =>
      insert.bind(
        row.target,
        row.status,
        row.latency_ms,
        row.ok,
        row.checked_at,
      ),
    ),
  );

  const cutoff = new Date(
    Date.now() - RETENTION_DAYS * 86_400_000,
  ).toISOString();
  await env.MONITOR_DB.prepare(
    "DELETE FROM checks WHERE checked_at < ?",
  )
    .bind(cutoff)
    .run();

  await alertFailures(env, rows);
}

function sample(row: CheckRow): CheckSample {
  return {
    status: row.status,
    latency_ms: row.latency_ms,
    ok: row.ok === 1,
    checked_at: row.checked_at,
  };
}

function summarise(target: string, history: CheckRow[]): TargetSummary {
  // History arrives newest first from SQL.
  const latest = history[0] ?? null;
  const okCount = history.reduce((total, row) => total + (row.ok ? 1 : 0), 0);
  const latencies = history
    .filter((row) => row.ok === 1)
    .map((row) => row.latency_ms);
  const avgLatency =
    latencies.length > 0
      ? Math.round(
          latencies.reduce((total, value) => total + value, 0) /
            latencies.length,
        )
      : null;

  return {
    target,
    latest: latest ? sample(latest) : null,
    uptime_24h:
      history.length > 0
        ? Math.round((okCount / history.length) * 1000) / 10
        : null,
    avg_latency_ms: avgLatency,
    // Oldest → newest so the strip reads left to right.
    checks: history
      .slice(0, HISTORY_LIMIT)
      .reverse()
      .map(sample),
  };
}

async function statusPayload(env: Env): Promise<Record<string, unknown>> {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const result = await env.MONITOR_DB.prepare(
    "SELECT target, status, latency_ms, ok, checked_at FROM checks WHERE checked_at >= ? ORDER BY checked_at DESC, id DESC",
  )
    .bind(since)
    .all<CheckRow>();

  const byTarget = new Map<string, CheckRow[]>(
    TARGETS.map((target) => [target, []]),
  );
  for (const row of result.results) {
    const bucket = byTarget.get(row.target);
    if (bucket) bucket.push(row);
  }

  const targets = TARGETS.map((target) =>
    summarise(target, byTarget.get(target) ?? []),
  );

  const measured = targets.filter((target) => target.latest !== null).length;
  const targetsUp = targets.filter((target) => target.latest?.ok).length;

  const status: OverallStatus =
    measured === 0
      ? "unknown"
      : targetsUp === TARGETS.length
        ? "operational"
        : targetsUp > 0
          ? "degraded"
          : "down";

  return {
    status,
    generated_at: new Date().toISOString(),
    window_hours: 24,
    targets_up: targetsUp,
    targets_total: TARGETS.length,
    targets,
  };
}

export default {
  async scheduled(
    _controller: ScheduledController,
    env: Env,
  ): Promise<void> {
    await runChecks(env);
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const route = pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request),
      });
    }

    try {
      if (route === "/status" && request.method === "GET") {
        return json(await statusPayload(env), 200, request);
      }
    } catch {
      return json({ error: "monitor_unavailable" }, 503, request);
    }

    if (route === "/status") {
      return json({ error: "method_not_allowed" }, 405, request);
    }

    return json({ error: "not_found" }, 404, request);
  },
};
