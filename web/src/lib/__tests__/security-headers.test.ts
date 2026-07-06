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
        expect.objectContaining({ key: "Content-Security-Policy" }),
      ]),
    );
    expect(
      globalRoute?.headers.find((header) => header.key === "Permissions-Policy")?.value,
    ).toContain("camera=(self)");

    const csp = globalRoute?.headers.find(
      (header) => header.key === "Content-Security-Policy",
    )?.value;
    expect(csp).toEqual(expect.stringContaining("frame-ancestors 'none'"));
    expect(cspDirective(csp, "script-src")).toContain("https://connect.facebook.net");
    expect(cspDirective(csp, "script-src")).toContain("https://static.cloudflareinsights.com");
    expect(cspDirective(csp, "img-src")).toContain("https://www.facebook.com");
    expect(cspDirective(csp, "connect-src")).toContain("https://www.facebook.com");
    expect(cspDirective(csp, "connect-src")).toContain("https://connect.facebook.net");
    expect(cspDirective(csp, "connect-src")).toContain("https://cloudflareinsights.com");
    expect(csp).not.toContain("*");
  });
});

function cspDirective(csp: string | undefined, directive: string) {
  return (
    csp
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${directive} `)) ?? ""
  );
}
