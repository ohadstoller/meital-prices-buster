"use client";

import { useEffect, useState } from "react";

const ENABLED = process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true";
const MOCK_SERVICE_WORKER_PATH = "/mockServiceWorker.js";

/**
 * Initializes MSW in the browser before rendering children when
 * NEXT_PUBLIC_ENABLE_MOCKS is true. Otherwise renders children directly.
 *
 * Place this once at the root of the tree (in `app/layout.tsx`).
 */
export function MswProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!ENABLED) {
      void unregisterStaleMockServiceWorkers().finally(() => {
        if (!cancelled) setReady(true);
      });
      return () => {
        cancelled = true;
      };
    }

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

async function unregisterStaleMockServiceWorkers() {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
  const registrations = await navigator.serviceWorker.getRegistrations();

  await Promise.all(
    registrations.map(async (registration) => {
      const scriptUrl =
        registration.active?.scriptURL ??
        registration.waiting?.scriptURL ??
        registration.installing?.scriptURL;
      if (!scriptUrl) return;
      if (new URL(scriptUrl).pathname !== MOCK_SERVICE_WORKER_PATH) return;
      await registration.unregister();
    }),
  );
}
