"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "@/components/ui/icons";
import { formatTimestamp } from "./format";

/**
 * The monitor Worker proxies the two public drift reads behind a five-minute
 * edge cache (`GET /drift`), so browsers never hit GitHub's 60 req/h
 * unauthenticated API directly. A missing env var, network failure, bad payload
 * or non-2xx response fails soft: the card shows a muted fallback instead of
 * disturbing the rest of `/status`.
 */
const API_URL = process.env.NEXT_PUBLIC_MONITOR_API_URL?.replace(/\/+$/, "");

type ProxyStatus = "in_sync" | "drift" | "error" | "unavailable";

type AuditStatus = "drift" | "in-sync" | "error" | "unavailable";

type DriftPayload = {
  status: ProxyStatus;
  last_audited: string | null;
  trigger: "schedule" | "manual" | null;
  run_url: string | null;
  issue_url: string | null;
};

type AuditReport = {
  status: AuditStatus;
  lastAudited: string | null;
  trigger: "schedule" | "manual" | null;
  runUrl: string | null;
  issueUrl: string | null;
};

const PROXY_STATUSES: ProxyStatus[] = [
  "in_sync",
  "drift",
  "error",
  "unavailable",
];

const STATUS_MAP: Record<ProxyStatus, AuditStatus> = {
  in_sync: "in-sync",
  drift: "drift",
  error: "error",
  unavailable: "unavailable",
};

const LABELS: Record<AuditStatus, string> = {
  drift: "Drift detected",
  "in-sync": "In sync · 0 drift",
  error: "Audit error",
  unavailable: "Audit unavailable",
};

const TONES: Record<AuditStatus, string> = {
  drift: "text-down",
  "in-sync": "text-ok",
  error: "text-down",
  unavailable: "text-muted",
};

const DOTS: Record<AuditStatus, string> = {
  drift: "bg-down",
  "in-sync": "bg-ok",
  error: "bg-down",
  unavailable: "bg-muted",
};

function readDriftPayload(value: unknown): DriftPayload | null {
  if (typeof value !== "object" || value === null) return null;

  const data = value as Partial<DriftPayload>;
  if (
    typeof data.status !== "string" ||
    !PROXY_STATUSES.includes(data.status as ProxyStatus)
  ) {
    return null;
  }

  return {
    status: data.status as ProxyStatus,
    last_audited:
      typeof data.last_audited === "string" ? data.last_audited : null,
    trigger:
      data.trigger === "schedule" || data.trigger === "manual"
        ? data.trigger
        : null,
    run_url: typeof data.run_url === "string" ? data.run_url : null,
    issue_url: typeof data.issue_url === "string" ? data.issue_url : null,
  };
}

const FALLBACK: AuditReport = {
  status: "unavailable",
  lastAudited: null,
  trigger: null,
  runUrl: null,
  issueUrl: null,
};

async function requestAudit(): Promise<AuditReport> {
  if (!API_URL) return FALLBACK;

  try {
    const response = await fetch(`${API_URL}/drift`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return FALLBACK;

    const payload = readDriftPayload(await response.json());
    if (!payload) return FALLBACK;

    return {
      status: STATUS_MAP[payload.status],
      lastAudited: payload.last_audited,
      trigger: payload.trigger,
      runUrl: payload.run_url,
      issueUrl: payload.issue_url,
    };
  } catch {
    // Offline, blocked, CORS or a bad URL: treat as "no answer".
    return FALLBACK;
  }
}

/** A single report for this page load; `refreshAudit()` bypasses it. */
let pending: Promise<AuditReport> | null = null;

function getAudit(): Promise<AuditReport> {
  pending ??= requestAudit();
  return pending;
}

function refreshAudit(): Promise<AuditReport> {
  pending = requestAudit();
  return pending;
}

/**
 * Live summary of the daily Terraform drift workflow, read through the edge
 * monitor's cached `/drift` proxy. `refreshToken` is bumped by the dashboard's
 * `↻ REFRESH` button so one click refreshes both the monitor and the audit.
 *
 * Nothing renders here until the first request settles, so the prerendered HTML
 * and the first client render both show the same "Checking audit…" line.
 */
export default function InfraDriftCard({
  refreshToken = 0,
}: {
  refreshToken?: number;
}) {
  const [report, setReport] = useState<AuditReport | null>(null);

  useEffect(() => {
    let active = true;
    const request = refreshToken === 0 ? getAudit() : refreshAudit();

    void request.then((result) => {
      if (!active) return;
      setReport(result);
    });

    return () => {
      active = false;
    };
  }, [refreshToken]);

  const status = report?.status;
  const trigger =
    report?.trigger === "schedule"
      ? "Schedule"
      : report?.trigger === "manual"
        ? "Manual"
        : "—";

  return (
    <article
      className="hairline-t py-[1.6em] last:border-b"
      aria-labelledby="drift-audit-heading"
    >
      <p className="label text-muted">Infrastructure as code</p>
      <h3 id="drift-audit-heading" className="display mt-[0.5em] text-m">
        Terraform drift audit
      </h3>
      <p className="mt-[0.4em] text-xxs text-muted">
        HCP Terraform · Cloudflare edge · Daily 04:30 UTC
      </p>

      {report === null ? (
        <p className="mt-[1.2em] text-xxs text-muted" role="status">
          Checking audit…
        </p>
      ) : (
        <div className="mt-[1.2em] flex flex-wrap items-end justify-between gap-x-[1.4em] gap-y-[1.2em]">
          <dl className="grid grid-cols-2 gap-x-[1.4em] gap-y-[0.9em] text-xxs tab:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-muted">Status</dt>
              <dd
                className={`mt-[0.25em] flex items-center gap-[0.5em] text-s ${TONES[status ?? "unavailable"]}`}
              >
                <span
                  className={`inline-block h-[6px] w-[6px] shrink-0 rounded-full ${DOTS[status ?? "unavailable"]}`}
                  aria-hidden="true"
                />
                {status === "drift" && report.issueUrl ? (
                  <a
                    href={report.issueUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arrow-link transition-colors duration-300 hover:text-fg"
                    data-cursor="OPEN"
                  >
                    {LABELS.drift}
                    <ArrowUpRight className="h-[0.8em] w-[0.8em]" />
                  </a>
                ) : (
                  <span className="min-w-0 break-words">
                    {LABELS[status ?? "unavailable"]}
                  </span>
                )}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-muted">Last audited</dt>
              <dd className="mt-[0.25em] text-s" suppressHydrationWarning>
                {formatTimestamp(report.lastAudited)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-muted">Trigger</dt>
              <dd className="mt-[0.25em] text-s">{trigger}</dd>
            </div>
          </dl>

          {report.runUrl ? (
            <a
              href={report.runUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-[0.5em] border border-line bg-panel px-[1em] py-[0.7em] text-xxs text-muted transition-colors duration-300 hover:border-fg hover:text-fg"
              data-cursor="OPEN"
            >
              View audit run
              <ArrowUpRight className="h-[0.85em] w-[0.85em]" />
            </a>
          ) : null}
        </div>
      )}
    </article>
  );
}
