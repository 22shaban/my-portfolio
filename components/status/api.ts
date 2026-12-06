import type { MonitorStatus, OverallStatus } from "./types";

const API_URL = process.env.NEXT_PUBLIC_MONITOR_API_URL?.replace(/\/+$/, "");

const STATUSES: OverallStatus[] = [
  "operational",
  "degraded",
  "down",
  "unknown",
];

function isMonitorStatus(value: unknown): value is MonitorStatus {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Partial<MonitorStatus>;
  return (
    typeof data.status === "string" &&
    STATUSES.includes(data.status as OverallStatus) &&
    Array.isArray(data.targets)
  );
}

async function requestStatus(): Promise<MonitorStatus | null> {
  if (!API_URL) return null;

  try {
    const response = await fetch(`${API_URL}/status`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) return null;

    const data: unknown = await response.json();
    return isMonitorStatus(data) ? data : null;
  } catch {
    // Offline, blocked by an extension, CORS, or a bad URL: fail silently.
    return null;
  }
}

// One request per page load. React Strict Mode runs effects twice in dev, and
// the pill + dashboard can mount together; sharing the promise keeps it to one
// fetch without caching stale data across navigations.
let pending: Promise<MonitorStatus | null> | null = null;

export function getMonitorStatus(): Promise<MonitorStatus | null> {
  pending ??= requestStatus();
  return pending;
}

/**
 * Re-fetch on demand (the `/status` refresh button). Replaces the shared
 * promise so a later `getMonitorStatus()` sees the fresh payload instead of
 * the one from page load.
 */
export function refreshMonitorStatus(): Promise<MonitorStatus | null> {
  pending = requestStatus();
  return pending;
}
