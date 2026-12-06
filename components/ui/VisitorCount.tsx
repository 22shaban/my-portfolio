"use client";

import { useEffect, useState } from "react";

/**
 * Visitor counter backed by the Cloudflare Worker in infra/worker.
 *
 * - First render of a browser session POSTs /hit once and remembers it in
 *   sessionStorage; reloads and later page loads GET /count instead.
 * - Renders null while loading, when NEXT_PUBLIC_COUNTER_API_URL is unset, or
 *   when the API fails, so the hero never shows a broken state.
 */

const API_URL = process.env.NEXT_PUBLIC_COUNTER_API_URL?.replace(/\/+$/, "");
const SESSION_KEY = "visitor-count:counted";

function alreadyCounted(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberCounted(): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    // Storage blocked (private mode): the next load may POST again.
  }
}

async function requestCount(): Promise<number | null> {
  if (!API_URL) return null;

  const counted = alreadyCounted();

  try {
    const response = await fetch(`${API_URL}${counted ? "/count" : "/hit"}`, {
      method: counted ? "GET" : "POST",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (!response.ok) return null;

    const data: unknown = await response.json();
    const value =
      typeof data === "object" && data !== null && "count" in data
        ? (data as { count: unknown }).count
        : undefined;

    if (typeof value !== "number" || !Number.isFinite(value)) return null;

    if (!counted) rememberCounted();
    return value;
  } catch {
    // Offline, blocked by an extension, or a bad URL: fail silently.
    return null;
  }
}

// One request per page load. React Strict Mode runs effects twice in dev, and
// the footer can remount on App Router navigation; sharing the promise keeps
// POST /hit at most once per session.
let pending: Promise<number | null> | null = null;

function getCount(): Promise<number | null> {
  pending ??= requestCount();
  return pending;
}

export default function VisitorCount() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    void getCount().then((value) => {
      if (active && value !== null) setCount(value);
    });

    return () => {
      active = false;
    };
  }, []);

  if (count === null) return null;

  return (
    <span className="inline-flex h-[2.6em] shrink-0 items-center gap-2 whitespace-nowrap border border-line bg-panel px-2.5">
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-ok"
        aria-hidden="true"
      />
      <span className="text-xxs text-muted tracking-wider">Visits</span>
      <span
        className="text-xxs font-medium text-fg tabular-nums"
        suppressHydrationWarning
      >
        {String(count).padStart(4, "0")}
      </span>
    </span>
  );
}
