"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "@/components/ui/icons";
import { formatTimestamp } from "./format";

/**
 * Public, token-free reads of the drift workflow. Unauthenticated GitHub API
 * calls are limited to 60/hour per IP, so both requests fail soft: the card
 * shows a muted fallback instead of disturbing the rest of `/status`.
 */
const RUNS_URL =
  "https://api.github.com/repos/22shaban/my-portfolio/actions/workflows/terraform-drift.yml/runs?per_page=1&status=completed";
const ISSUES_URL =
  "https://api.github.com/repos/22shaban/my-portfolio/issues?labels=infra-drift&state=open&per_page=1";

type AuditStatus = "drift" | "in-sync" | "error" | "unavailable";

type AuditRun = {
  htmlUrl: string;
  /** GitHub's run conclusion; `null` only while a run is still going. */
  conclusion: string | null;
  event: string;
  /** When the audit actually ran (UTC ISO-8601). */
  startedAt: string | null;
};

type AuditReport = {
  status: AuditStatus;
  run: AuditRun | null;
  issueUrl: string | null;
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

async function fetchJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    // Offline, blocked, rate-limited or CORS: treat as "no answer".
    return null;
  }
}

function readRun(payload: unknown): AuditRun | null {
  if (typeof payload !== "object" || payload === null) return null;
  const runs = (payload as { workflow_runs?: unknown }).workflow_runs;
  if (!Array.isArray(runs) || runs.length === 0) return null;

  const first: unknown = runs[0];
  if (typeof first !== "object" || first === null) return null;

  const run = first as Record<string, unknown>;
  if (typeof run.html_url !== "string") return null;

  return {
    htmlUrl: run.html_url,
    conclusion: typeof run.conclusion === "string" ? run.conclusion : null,
    event: typeof run.event === "string" ? run.event : "",
    startedAt:
      typeof run.run_started_at === "string"
        ? run.run_started_at
        : typeof run.created_at === "string"
          ? run.created_at
          : null,
  };
}

function readOpenIssue(payload: unknown): { htmlUrl: string } | null {
  if (!Array.isArray(payload)) return null;

  const issue = payload.find((item) => {
    if (typeof item !== "object" || item === null) return false;
    const record = item as Record<string, unknown>;
    // The issues endpoint also returns pull requests; ignore those.
    return (
      (record.pull_request === undefined || record.pull_request === null) &&
      typeof record.html_url === "string"
    );
  });

  return issue
    ? { htmlUrl: (issue as Record<string, unknown>).html_url as string }
    : null;
}

/** A single report for this page load; `refreshAudit()` bypasses it. */
let pending: Promise<AuditReport> | null = null;

async function requestAudit(): Promise<AuditReport> {
  const [runsPayload, issuesPayload] = await Promise.all([
    fetchJson(RUNS_URL),
    fetchJson(ISSUES_URL),
  ]);

  // `null` means the request failed; an empty array is a valid "no issue".
  const issuesKnown = Array.isArray(issuesPayload);
  const issue = readOpenIssue(issuesPayload);
  const run = readRun(runsPayload);

  if (issue) {
    return { status: "drift", run, issueUrl: issue.htmlUrl };
  }
  if (!issuesKnown || !run) {
    return { status: "unavailable", run, issueUrl: null };
  }
  if (run.conclusion === "success") {
    return { status: "in-sync", run, issueUrl: null };
  }
  if (run.conclusion === "failure" || run.conclusion === "timed_out") {
    return { status: "error", run, issueUrl: null };
  }
  // Cancelled/skipped/neutral runs are not a completed audit either way.
  return { status: "unavailable", run, issueUrl: null };
}

function getAudit(): Promise<AuditReport> {
  pending ??= requestAudit();
  return pending;
}

function refreshAudit(): Promise<AuditReport> {
  pending = requestAudit();
  return pending;
}

/**
 * Live summary of the daily Terraform drift workflow, read from the public
 * GitHub API in the browser. `refreshToken` is bumped by the dashboard's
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
  const trigger = report?.run
    ? report.run.event === "schedule"
      ? "Schedule"
      : "Manual"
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
                    rel="noreferrer"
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
                {formatTimestamp(report.run?.startedAt ?? null)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-muted">Trigger</dt>
              <dd className="mt-[0.25em] text-s">{trigger}</dd>
            </div>
          </dl>

          {report.run ? (
            <a
              href={report.run.htmlUrl}
              target="_blank"
              rel="noreferrer"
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
