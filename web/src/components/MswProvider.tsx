"use client";

import { useEffect, useState } from "react";

const ENABLED = process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true";

/**
 * Initializes MSW in the browser before rendering children when
 * NEXT_PUBLIC_ENABLE_MOCKS is true. Otherwise renders children directly.
 *
 * Place this once at the root of the tree (in `app/layout.tsx`).
 */
export function MswProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!ENABLED);

  useEffect(() => {
    if (!ENABLED) return;
    let cancelled = false;
    (async () => {
      const { worker } = await import("@/mocks/browser");
      await worker.start({
        onUnhandledRequest: "bypass",
        serviceWorker: { url: "/mockServiceWorker.js" },
      });
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) return null;
  return <>{children}</>;
}
