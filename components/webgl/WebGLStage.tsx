"use client";

import { useEffect, useRef } from "react";
import type { FogScene } from "./FogScene";

export default function WebGLStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let scene: FogScene | null = null;
    let cancelled = false;
    let idleId = 0;
    let bootTimer = 0;
    let introTimer = 0;
    let fallbackTimer = 0;
    let scheduled = false;

    // three.js is the heaviest dependency in the app; compiling it is the only
    // >300ms long task on a desktop load. Load it only after the first paint
    // and the intro, so it never competes with hydration, the preloader or the
    // hero timeline.
    const boot = async () => {
      try {
        const { FogScene } = await import("./FogScene");
        if (cancelled) return;
        scene = new FogScene(canvas);
        scene.start();
      } catch {
        document.documentElement.classList.add("no-webgl");
      }
    };

    const ric = window.requestIdleCallback as
      | Window["requestIdleCallback"]
      | undefined;

    const schedule = () => {
      if (scheduled || cancelled) return;
      scheduled = true;
      if (typeof ric === "function") {
        idleId = ric(boot, { timeout: 2000 });
      } else {
        bootTimer = window.setTimeout(boot, 900);
      }
    };

    const onLoaded = () => {
      if (document.readyState === "complete") schedule();
      else window.addEventListener("load", onLoaded, { once: true });
    };

    // The hero reveal runs for ~2.2s after `app:ready`. Let it settle before
    // booting: the body gradient is already painted, so the fog can fade in
    // afterwards without any flash, and the Three.js compile never lands
    // mid-reveal.
    const INTRO_SETTLE_MS = 2400;
    const scheduleAfterIntro = () => {
      introTimer = window.setTimeout(schedule, INTRO_SETTLE_MS);
    };

    const preloader = document.querySelector("[data-preloader]");
    if (preloader && document.documentElement.dataset.ready !== "1") {
      // `/` shows the preloader first: `app:ready` fires when it finishes (or
      // almost immediately on a repeat visit). The fallback keeps the fog
      // alive if the loader ever fails to dispatch.
      window.addEventListener("app:ready", scheduleAfterIntro, { once: true });
      fallbackTimer = window.setTimeout(schedule, 8000);
    } else {
      // `/status` has no preloader: boot after `load` + an idle slot. The
      // canvas is transparent, so the body gradient shows until then.
      onLoaded();
    }

    return () => {
      cancelled = true;
      if (idleId) window.cancelIdleCallback(idleId);
      if (bootTimer) window.clearTimeout(bootTimer);
      if (introTimer) window.clearTimeout(introTimer);
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      window.removeEventListener("app:ready", scheduleAfterIntro);
      window.removeEventListener("load", onLoaded);
      scene?.dispose();
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
