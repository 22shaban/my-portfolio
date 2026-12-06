"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getMonitorStatus } from "./api";
import { ArrowUpRight } from "@/components/ui/icons";
import type { OverallStatus } from "./types";

const LABELS: Record<OverallStatus, string> = {
  operational: "All systems operational",
  degraded: "Partial outage",
  down: "Major outage",
  unknown: "Status unknown",
};

/**
 * Header link to /status, styled like the LinkedIn/GitHub links. Renders
 * nothing until the monitor answers, so a missing env var or an unreachable
 * Worker leaves the header unchanged.
 *
 * On `/status` itself the pill becomes the current-page marker: no outbound
 * arrow, full-strength `text-fg` and `aria-current="page"`.
 *
 * No motion is added here; the arrow hover transition is collapsed by the
 * global `prefers-reduced-motion` rule in globals.css.
 */
export default function StatusPill() {
  const pathname = usePathname();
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

  const current = pathname === "/status";

  const tone =
    status === "operational"
      ? "bg-ok"
      : status === "unknown"
        ? "bg-muted"
        : "bg-down";

  return (
    <Link
      href="/status"
      className={`arrow-link text-xxs${current ? " text-fg" : ""}`}
      data-cursor="STATUS"
      aria-current={current ? "page" : undefined}
      aria-label={`System status: ${LABELS[status]}`}
    >
      <span className="inline-flex items-center gap-[0.35em]">
        <span
          className={`inline-block h-[6px] w-[6px] shrink-0 rounded-full ${tone}`}
          aria-hidden="true"
        />
        Status
      </span>
      {current ? null : <ArrowUpRight className="h-[0.85em] w-[0.85em]" />}
    </Link>
  );
}
