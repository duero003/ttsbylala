"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // PWA support is an enhancement; ignore registration failures.
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return null;
}
