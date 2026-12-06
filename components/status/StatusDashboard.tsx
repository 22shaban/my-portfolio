"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getMonitorStatus, refreshMonitorStatus } from "./api";
import { RefreshIcon } from "@/components/ui/icons";
import type {
  CheckSample,
  MonitorStatus,
  OverallStatus,
  TargetStatus,
} from "./types";

const OVERALL_LABEL: Record<OverallStatus, string> = {
  operational: "All systems operational",
  degraded: "Partial outage",
  down: "Major outage",
  unknown: "Status unknown",
};

/**
 * Human titles for the URLs the monitor probes. Unknown targets fall back to
 * their hostname, so adding a probe to the Worker never needs a component edit.
 */
const TARGET_TITLES: Record<string, string> = {
  "https://shabanshaikh.me": "Portfolio frontend",
  "https://portfolio-visitor-counter.shabanshaikhit.workers.dev/count":
    "Edge visitor API",
  "https://github.com/22shaban": "GitHub profile",
};

/** Minimum time the refresh button stays busy so its state is perceptible. */
const REFRESH_MIN_MS = 420;

type Stamp = { day: string; month: string; year: string; time: string };

/**
 * Deterministic clock readout for a given zone. `en-GB` + `hour12: false` is
 * pinned so the browser locale cannot change the shape, and `formatToParts`
 * avoids relying on the locale's connector text.
 */
function stamp(date: Date, timeZone: string): Stamp {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const fields: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") fields[part.type] = part.value;
  }

  return {
    day: fields.day,
    month: fields.month.toUpperCase(),
    year: fields.year,
    time: `${fields.hour}:${fields.minute}`,
  };
}

/** `<DD MMM YYYY, HH:MM> UTC · <HH:MM> IST`, e.g. `06 DEC 2026, 12:15 UTC · 17:45 IST`. */
function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  const utc = stamp(date, "UTC");
  const ist = stamp(date, "Asia/Kolkata");

  return `${utc.day} ${utc.month} ${utc.year}, ${utc.time} UTC · ${ist.time} IST`;
}

function formatIstTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${stamp(date, "Asia/Kolkata").time} IST`;
}

function formatUptime(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

function formatLatency(value: number | null): string {
  return value === null ? "—" : `${value} ms`;
}

function hostname(target: string): string {
  return target.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

function targetTitle(target: string): string {
  const key = target.replace(/\/+$/, "").toLowerCase();
  return TARGET_TITLES[key] ?? hostname(target);
}

function overallTone(status: OverallStatus): string {
  if (status === "operational") return "text-ok";
  if (status === "unknown") return "text-muted";
  return "text-down";
}

function targetTone(target: TargetStatus): string {
  if (!target.latest) return "text-muted";
  return target.latest.ok ? "text-ok" : "text-down";
}

function targetLabel(target: TargetStatus): string {
  if (!target.latest) return "No data";
  return target.latest.ok ? "Operational" : "Down";
}

function slotLabel(check: CheckSample | null, index: number): string {
  const position = `Check ${index + 1} of 24`;
  if (!check) return `${position}: no sample recorded`;
  const status = check.status || "no response";
  return `${position}, ${formatIstTime(check.checked_at)}: ${check.latency_ms} ms, HTTP ${status}`;
}

function TooltipReadout({ check }: { check: CheckSample | null }) {
  if (!check) {
    return <span className="text-muted">No sample</span>;
  }

  return (
    <>
      <span className="text-fg">{check.latency_ms} ms</span>
      <span className="px-[0.35em] text-muted">·</span>
      <span className={check.ok ? "text-ok" : "text-down"}>
        HTTP {check.status || "—"}
      </span>
      <span className="px-[0.35em] text-muted">·</span>
      <span className="text-muted">{formatIstTime(check.checked_at)}</span>
    </>
  );
}

function UptimeStrip({ checks }: { checks: CheckSample[] }) {
  const [active, setActive] = useState<number | null>(null);

  const recent = checks.slice(-24);
  const down = recent.filter((check) => !check.ok).length;
  const offset = 24 - recent.length;
  const slots = Array.from({ length: 24 }, (_, index) =>
    index < offset ? null : (recent[index - offset] ?? null),
  );

  const label =
    recent.length > 0
      ? `Last ${recent.length} checks: ${recent.length - down} up, ${down} down`
      : "No checks recorded yet";

  return (
    <div className="mt-[1.1em]">
      {/* The readout gets its own reserved line: it never floats over the URL
          above and can never push a 390px viewport sideways. Screen readers
          already get the same detail from each bar's aria-label. */}
      <p
        className="flex h-[1.1em] items-center justify-end text-[10px] leading-none tracking-[0.02em]"
        aria-hidden="true"
      >
        {active === null ? (
          <span className="text-muted">Hover a bar for detail</span>
        ) : (
          <TooltipReadout check={slots[active] ?? null} />
        )}
      </p>

      <div
        className="mt-[0.45em] flex h-[1.2em] items-stretch gap-[2px]"
        role="group"
        aria-label={label}
      >
        {slots.map((check, index) => (
          <button
            key={index}
            type="button"
            tabIndex={0}
            aria-label={slotLabel(check, index)}
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(index)}
            onBlur={() => setActive(null)}
            className={`min-w-0 flex-1 rounded-[1px] ${
              check === null ? "bg-line" : check.ok ? "bg-ok" : "bg-down"
            } ${
              active === index
                ? "outline outline-1 outline-offset-2 outline-fg"
                : ""
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export default function StatusDashboard() {
  const [data, setData] = useState<MonitorStatus | null>(null);
  const [settled, setSettled] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const mountedRef = useRef(true);
  const refreshingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    void getMonitorStatus().then((result) => {
      if (!active) return;
      setData(result);
      setSettled(true);
    });

    return () => {
      active = false;
      mountedRef.current = false;
    };
  }, []);

  const onRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);

    const started = Date.now();
    const result = await refreshMonitorStatus();
    const elapsed = Date.now() - started;

    // A local Worker answers in milliseconds; hold the loading state briefly so
    // the button visibly responds instead of flickering.
    if (elapsed < REFRESH_MIN_MS) {
      await new Promise((resolve) =>
        setTimeout(resolve, REFRESH_MIN_MS - elapsed),
      );
    }

    if (!mountedRef.current) return;
    if (result) setData(result);
    setSettled(true);
    setRefreshing(false);
    refreshingRef.current = false;
  }, []);

  // The server and the first client render both show this branch, so no
  // Date/locale output can cause a hydration mismatch.
  if (!settled) {
    return (
      <div className="hairline-t py-[1.6em] text-xxs text-muted" role="status">
        Checking targets…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="hairline-t hairline-b py-[1.6em]" role="status">
        <p className="text-ms text-down">Status feed unavailable</p>
        <p className="mt-[0.6em] max-w-[46ch] text-xxs leading-[1.6] text-muted">
          The monitor API did not answer, so this page shows nothing rather than
          a stale or invented state.
        </p>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          aria-busy={refreshing}
          className="mt-[1.2em] inline-flex items-center gap-[0.55em] border border-line bg-panel px-[0.9em] py-[0.55em] text-xxs text-muted transition-colors duration-300 hover:border-fg hover:text-fg disabled:opacity-70"
          data-cursor="REFRESH"
        >
          <RefreshIcon
            className={`h-[1em] w-[1em] ${refreshing ? "animate-spin" : ""}`}
          />
          {refreshing ? "Refreshing" : "Refresh"}
        </button>
      </div>
    );
  }

  return (
    <section aria-labelledby="status-summary">
      <div className="hairline-t hairline-b flex flex-col gap-[1em] py-[1.4em] tab:flex-row tab:items-end tab:justify-between">
        <div>
          <p className="label text-muted">Live systems</p>
          <h2
            id="status-summary"
            className={`display mt-[0.5em] text-l ${overallTone(data.status)}`}
          >
            {OVERALL_LABEL[data.status]}
          </h2>
        </div>

        <div className="flex flex-col items-start gap-[0.9em] tab:items-end">
          <p
            className="text-xxs leading-[1.6] text-muted tab:text-right"
            suppressHydrationWarning
          >
            {data.targets_up}/{data.targets_total} targets reachable
            <br />
            generated {formatTimestamp(data.generated_at)}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-busy={refreshing}
            className="inline-flex items-center gap-[0.55em] border border-line bg-panel px-[0.9em] py-[0.55em] text-xxs text-muted transition-colors duration-300 hover:border-fg hover:text-fg disabled:opacity-70"
            data-cursor="REFRESH"
          >
            <RefreshIcon
              className={`h-[1em] w-[1em] ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing" : "Refresh"}
          </button>
        </div>
      </div>

      {data.targets.map((target) => (
        <article
          key={target.target}
          className="hairline-t py-[1.6em] last:border-b"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-[1.2em] gap-y-[0.35em]">
            <h3 className="display min-w-0 break-words text-m">
              {targetTitle(target.target)}
            </h3>
            <span className={`text-xxs ${targetTone(target)}`}>
              {targetLabel(target)}
            </span>
          </div>

          <p className="mt-[0.4em] break-all text-xxs text-muted">
            {target.target}
          </p>

          <UptimeStrip checks={target.checks} />

          <dl className="mt-[1.2em] grid grid-cols-2 gap-x-[1.4em] gap-y-[0.9em] text-xxs tab:grid-cols-4">
            <div>
              <dt className="text-muted">Uptime 24h</dt>
              <dd className="mt-[0.25em] text-s">
                {formatUptime(target.uptime_24h)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Avg latency</dt>
              <dd className="mt-[0.25em] text-s">
                {formatLatency(target.avg_latency_ms)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Last status</dt>
              <dd className="mt-[0.25em] text-s">
                {target.latest ? target.latest.status || "No response" : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Last checked</dt>
              <dd className="mt-[0.25em] text-s" suppressHydrationWarning>
                {formatTimestamp(target.latest?.checked_at ?? null)}
              </dd>
            </div>
          </dl>
        </article>
      ))}
    </section>
  );
}
