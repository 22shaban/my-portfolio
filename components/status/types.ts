/** Shape returned by the edge monitor's `GET /status` endpoint. */

export type OverallStatus = "operational" | "degraded" | "down" | "unknown";

export type CheckSample = {
  status: number;
  latency_ms: number;
  ok: boolean;
  checked_at: string;
};

export type TargetStatus = {
  target: string;
  latest: CheckSample | null;
  uptime_24h: number | null;
  avg_latency_ms: number | null;
  /** Oldest → newest, at most 24 samples. */
  checks: CheckSample[];
};

export type MonitorStatus = {
  status: OverallStatus;
  generated_at: string;
  window_hours: number;
  targets_up: number;
  targets_total: number;
  targets: TargetStatus[];
};
