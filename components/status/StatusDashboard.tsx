"use client";

import { useEffect, useState } from "react";
import { getMonitorStatus } from "./api";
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

function formatUptime(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

function formatLatency(value: number | null): string {
  return value === null ? "—" : `${value} ms`;
}

function hostname(target: string): string {
  return target.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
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

function UptimeStrip({ checks }: { checks: CheckSample[] }) {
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
    <div
      className="mt-[1.2em] flex h-[1.2em] items-stretch gap-[2px]"
      role="img"
      aria-label={label}
    >
      {slots.map((check, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={`min-w-0 flex-1 rounded-[1px] ${
            check === null ? "bg-line" : check.ok ? "bg-ok" : "bg-down"
          }`}
        />
      ))}
    </div>
  );
}

export default function StatusDashboard() {
  const [data, setData] = useState<MonitorStatus | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let active = true;

    void getMonitorStatus().then((result) => {
      if (!active) return;
      setData(result);
      setSettled(true);
    });

    return () => {
      active = false;
    };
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

        <p
          className="text-xxs leading-[1.6] text-muted tab:text-right"
          suppressHydrationWarning
        >
          {data.targets_up}/{data.targets_total} targets reachable
          <br />
          generated {formatTimestamp(data.generated_at)}
        </p>
      </div>

      {data.targets.map((target) => (
        <article
          key={target.target}
          className="hairline-t py-[1.6em] last:border-b"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-[1.2em] gap-y-[0.35em]">
            <h3 className="display min-w-0 break-words text-m">
              {hostname(target.target)}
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
                {target.latest
                  ? target.latest.status || "No response"
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Last checked</dt>
              <dd
                className="mt-[0.25em] text-s"
                suppressHydrationWarning
              >
                {formatTimestamp(target.latest?.checked_at ?? null)}
              </dd>
            </div>
          </dl>
        </article>
      ))}
    </section>
  );
}
