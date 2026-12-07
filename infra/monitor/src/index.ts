/**
 * Edge synthetic monitor — Cloudflare Worker backed by D1.
 *
 *   scheduled()      pings three public targets every five minutes, stores one
 *                    row per target in `checks`, prunes rows older than 30 days,
 *                    and optionally posts failures to a Discord webhook.
 *   GET /status      returns overall status, per-target 24h uptime/latency and
 *                    the latest 24 samples used by the /status sparklines.
 *   GET /drift       edge-cached proxy for the Terraform drift workflow and its
 *                    open `infra-drift` issue, so browsers never call GitHub's
 *                    60 req/h unauthenticated API directly.
 *
 * Deployed by Terraform (infra/terraform/monitor.tf) as the
 * `portfolio-edge-monitor` script with the D1 database bound as MONITOR_DB.
 * Keep the response shapes in sync with components/status/types.ts and
 * components/status/InfraDriftCard.tsx.
 *
 * D1 / scheduled-handler types are declared locally (instead of pulling
 * @cloudflare/workers-types) so this project type-checks with `npx tsc -p
 * infra/monitor` and no extra install.
 */

export interface Env {
  MONITOR_DB: D1Database;
  DISCORD_WEBHOOK_URL?: string;
  /** Optional read-only GitHub token; raises the 60 req/h unauthenticated limit. */
  GITHUB_TOKEN?: string;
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

const GITHUB_RUNS_URL =
  "https://api.github.com/repos/22shaban/my-portfolio/actions/workflows/terraform-drift.yml/runs?per_page=1&status=completed";
const GITHUB_ISSUES_URL =
  "https://api.github.com/repos/22shaban/my-portfolio/issues?labels=infra-drift&state=open&per_page=1";
const GITHUB_HEADERS = {
  "User-Agent": "portfolio-edge-monitor/1.0",
  Accept: "application/vnd.github+json",
};

/**
 * Workers share egress IPs, so the unauthenticated 60 req/h budget is shared
 * with every other tenant on the same address. A read-only token lifts the
 * limit; without one the proxy still works, just closer to the edge of it.
 */
function githubHeaders(env: Env): Record<string, string> {
  const token = env.GITHUB_TOKEN?.trim();
  return token
    ? { ...GITHUB_HEADERS, Authorization: `Bearer ${token}` }
    : GITHUB_HEADERS;
}

/** Edge cache TTL for `/drift`; keeps GitHub reads under 60 req/h. */
const DRIFT_CACHE_CONTROL = "public, max-age=300";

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

type DriftStatus = "in_sync" | "drift" | "error" | "unavailable";
type DriftTrigger = "schedule" | "manual";

interface DriftPayload {
  status: DriftStatus;
  last_audited: string | null;
  trigger: DriftTrigger | null;
  run_url: string | null;
  issue_url: string | null;
}

interface DriftRun {
  url: string;
  conclusion: string | null;
  trigger: DriftTrigger;
  startedAt: string | null;
}

/**
 * Subset of the Workers `caches.default` API used here. `caches` is non-standard
 * (`WebWorker` types only know `CacheStorage`), so it is read off `globalThis`.
 */
interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

function edgeCache(): EdgeCache | null {
  const globalCaches = (
    globalThis as unknown as { caches?: { default?: EdgeCache } }
  ).caches;
  return globalCaches?.default ?? null;
}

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

async function fetchGithub(url: string, env: Env): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: githubHeaders(env),
      signal: controller.signal,
    });

    if (!response.ok) {
      // 403 is GitHub's rate limit; anything else is an outage. Both are
      // treated as "no answer" and never cached.
      try {
        await response.body?.cancel();
      } catch {
        // A body that cannot be cancelled is harmless.
      }
      return null;
    }

    return (await response.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function readRun(payload: unknown): DriftRun | null {
  if (typeof payload !== "object" || payload === null) return null;

  const runs = (payload as { workflow_runs?: unknown }).workflow_runs;
  if (!Array.isArray(runs) || runs.length === 0) return null;

  const first: unknown = runs[0];
  if (typeof first !== "object" || first === null) return null;

  const run = first as Record<string, unknown>;
  if (typeof run.html_url !== "string") return null;

  const event = typeof run.event === "string" ? run.event : "";

  return {
    url: run.html_url,
    conclusion: typeof run.conclusion === "string" ? run.conclusion : null,
    // The workflow only runs on the cron and `workflow_dispatch`.
    trigger: event === "schedule" ? "schedule" : "manual",
    startedAt:
      typeof run.run_started_at === "string"
        ? run.run_started_at
        : typeof run.created_at === "string"
          ? run.created_at
          : null,
  };
}

function readIssueUrl(payload: unknown): string | null {
  if (!Array.isArray(payload)) return null;

  for (const item of payload) {
    if (typeof item !== "object" || item === null) continue;
    const issue = item as Record<string, unknown>;
    // The issues endpoint also returns pull requests; ignore those.
    if (issue.pull_request !== undefined && issue.pull_request !== null) {
      continue;
    }
    if (typeof issue.html_url === "string") return issue.html_url;
  }

  return null;
}

/**
 * One read of the drift workflow + its open issue. Both requests run in
 * parallel and every failure resolves to a payload the card can render.
 */
async function loadDrift(env: Env): Promise<DriftPayload> {
  const [runsPayload, issuesPayload] = await Promise.all([
    fetchGithub(GITHUB_RUNS_URL, env),
    fetchGithub(GITHUB_ISSUES_URL, env),
  ]);

  const run = readRun(runsPayload);
  const issueUrl = readIssueUrl(issuesPayload);

  if (issueUrl) {
    return {
      status: "drift",
      last_audited: run?.startedAt ?? null,
      trigger: run?.trigger ?? null,
      run_url: run?.url ?? null,
      issue_url: issueUrl,
    };
  }

  if (!Array.isArray(issuesPayload) || !run) {
    return {
      status: "unavailable",
      last_audited: null,
      trigger: null,
      run_url: null,
      issue_url: null,
    };
  }

  const base = {
    last_audited: run.startedAt,
    trigger: run.trigger,
    run_url: run.url,
  };

  if (run.conclusion === "success") {
    return { status: "in_sync", ...base, issue_url: null };
  }
  if (run.conclusion === "failure" || run.conclusion === "timed_out") {
    return { status: "error", ...base, issue_url: null };
  }

  // Cancelled/skipped/neutral runs are not a completed audit either way.
  return {
    status: "unavailable",
    last_audited: null,
    trigger: null,
    run_url: null,
    issue_url: null,
  };
}

function driftJson(
  payload: DriftPayload,
  request: Request,
  cacheControl: string,
): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cacheControl,
      ...corsHeaders(request),
    },
  });
}

/**
 * `GET /drift`: `caches.default` keyed on the request URL. The cached entry is
 * the payload only, so the CORS headers are rebuilt for each caller's Origin.
 * Only definitive answers are cached; a GitHub failure returns `unavailable`
 * with `no-store` so the next request retries immediately.
 */
async function handleDrift(request: Request, env: Env): Promise<Response> {
  const cache = edgeCache();
  const cacheKey = new Request(request.url, { method: "GET" });

  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const payload = (await cached.json()) as DriftPayload;
        return driftJson(payload, request, DRIFT_CACHE_CONTROL);
      }
    } catch {
      // An unreadable entry behaves like a miss and is rewritten below.
    }
  }

  const payload = await loadDrift(env);
  const cacheable = payload.status !== "unavailable";

  if (cacheable && cache) {
    try {
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(payload), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": DRIFT_CACHE_CONTROL,
          },
        }),
      );
    } catch {
      // Caching is an optimisation; never fail the request over it.
    }
  }

  return driftJson(
    payload,
    request,
    cacheable ? DRIFT_CACHE_CONTROL : "no-store",
  );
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
      if (route === "/drift" && request.method === "GET") {
        return await handleDrift(request, env);
      }
    } catch {
      return json({ error: "monitor_unavailable" }, 503, request);
    }

    if (route === "/status" || route === "/drift") {
      return json({ error: "method_not_allowed" }, 405, request);
    }

    return json({ error: "not_found" }, 404, request);
  },
};
