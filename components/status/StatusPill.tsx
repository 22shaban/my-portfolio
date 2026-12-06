"use client";

import { useEffect, useState } from "react";
import { getMonitorStatus } from "./api";
import type { OverallStatus } from "./types";

const LABELS: Record<OverallStatus, string> = {
  operational: "All systems operational",
  degraded: "Partial outage",
  down: "Major outage",
  unknown: "Status unknown",
};

/**
 * Footer link to /status. Renders nothing until the monitor answers, so a
 * missing env var or an unreachable Worker leaves the footer unchanged.
 */
export default function StatusPill() {
  const [status, setStatus] = useState<OverallStatus | null>(null);

  useEffect(() => {
    let active = true;

    void getMonitorStatus().then((data) => {
      if (active && data) setStatus(data.status);
    });

    return () => {
      active = false;
    };
  }, []);

  if (!status) return null;

  const tone =
    status === "operational"
      ? "bg-ok"
      : status === "unknown"
        ? "bg-muted"
        : "bg-down";

  return (
    <a
      href="/status"
      className="group leading-[1.6]"
      data-cursor="STATUS"
      aria-label={`System status: ${LABELS[status]}`}
    >
      <span className="block text-muted">Status</span>
      <span className="inline-flex items-center gap-[0.5em]">
        <span
          className={`inline-block h-[0.55em] w-[0.55em] rounded-full ${tone}`}
          aria-hidden="true"
        />
        <span className="group-hover:underline">{LABELS[status]}</span>
      </span>
    </a>
  );
}
