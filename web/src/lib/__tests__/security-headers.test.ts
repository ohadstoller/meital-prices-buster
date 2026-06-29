// @vitest-environment node

import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("Next.js security headers", () => {
  it("does not expose the framework-powered-by header", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("sets browser hardening headers on every route", async () => {
    const routes = await nextConfig.headers?.();
    const globalRoute = routes?.find((route) => route.source === "/:path*");

    expect(globalRoute?.headers).toEqual(
      expect.arrayContaining([
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        expect.objectContaining({ key: "Permissions-Policy" }),
        expect.objectContaining({ key: "Content-Security-Policy-Report-Only" }),
      ]),
    );
    expect(
      globalRoute?.headers.find((header) => header.key === "Permissions-Policy")?.value,
    ).toContain("camera=(self)");
    expect(
      globalRoute?.headers.find(
        (header) => header.key === "Content-Security-Policy-Report-Only",
      )?.value,
    ).toEqual(expect.stringContaining("frame-ancestors 'none'"));
  });
});
