/**
 * Visitor counter — Cloudflare Worker backed by a Workers KV namespace.
 *
 *   POST /hit    increments the "views" key and returns { count }
 *   GET  /count  reads "views" without incrementing
 *
 * Deployed by Terraform (infra/terraform) as the `portfolio-visitor-counter`
 * script with the KV namespace bound as COUNTER_KV. Keep the response shape in
 * sync with components/ui/VisitorCount.tsx.
 *
 * KV types are declared locally (instead of pulling @cloudflare/workers-types)
 * so this file type-checks with `npx tsc -p infra/worker` and no install step.
 */

export interface Env {
  COUNTER_KV: CounterKV;
}

interface CounterKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

const VIEWS_KEY = "views";
const ALLOWED_ORIGINS = new Set([
  "https://shabanshaikh.me",
  "http://localhost:3000",
]);
const FALLBACK_ORIGIN = "https://shabanshaikh.me";

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin":
      origin && ALLOWED_ORIGINS.has(origin) ? origin : FALLBACK_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(
  data: unknown,
  status: number,
  request: Request,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...corsHeaders(request),
    },
  });
}

async function readCount(env: Env): Promise<number> {
  const raw = await env.COUNTER_KV.get(VIEWS_KEY);
  const parsed = Number.parseInt(raw ?? "0", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export default {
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
      if (route === "/hit" && request.method === "POST") {
        const count = (await readCount(env)) + 1;
        await env.COUNTER_KV.put(VIEWS_KEY, String(count));
        return json({ count }, 200, request);
      }

      if (route === "/count" && request.method === "GET") {
        return json({ count: await readCount(env) }, 200, request);
      }
    } catch {
      return json({ error: "counter_unavailable" }, 503, request);
    }

    if (route === "/hit" || route === "/count") {
      return json({ error: "method_not_allowed" }, 405, request);
    }

    return json({ error: "not_found" }, 404, request);
  },
};
