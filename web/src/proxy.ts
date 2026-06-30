import { NextResponse, type NextRequest } from "next/server";

const DEFAULT_PUBLIC_HOSTS = ["fuckda.store"];
const EDGE_SECRET_HEADER = "x-meital-edge-secret";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function proxy(request: NextRequest) {
  const host = normalizeHost(request.headers.get("host") ?? request.nextUrl.host);

  if (!isAllowedRequestHost(host)) return forbiddenResponse("Forbidden host");
  if (!isLocalHost(host) && !hasValidEdgeSecret(request.headers)) {
    return forbiddenResponse("Forbidden edge");
  }

  return NextResponse.next();
}

function forbiddenResponse(message: string) {
  return new Response(message, {
    status: 403,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex",
    },
  });
}

export const config = {
  matcher: "/:path*",
};

export function isAllowedRequestHost(host: string) {
  if (isLocalHost(host)) return true;

  const allowedHosts = publicHostAllowlist();
  return allowedHosts.has(host);
}

export function hasValidEdgeSecret(headers: Headers) {
  const expectedSecret = process.env.EDGE_REQUEST_SECRET?.trim();
  if (!expectedSecret) return true;

  return headers.get(EDGE_SECRET_HEADER) === expectedSecret;
}

export function normalizeHost(value: string | null | undefined) {
  const rawHost = value?.trim().toLowerCase();
  if (!rawHost) return "";

  const host = rawHost.startsWith("[")
    ? rawHost.slice(0, rawHost.indexOf("]") + 1)
    : rawHost.split(":")[0] ?? "";

  return host.endsWith(".") ? host.slice(0, -1) : host;
}

function isLocalHost(host: string) {
  return LOCAL_HOSTS.has(host);
}

function publicHostAllowlist() {
  const configuredHosts = parseConfiguredHosts(process.env.ALLOWED_PUBLIC_HOSTS);
  return new Set(configuredHosts.length > 0 ? configuredHosts : DEFAULT_PUBLIC_HOSTS);
}

function parseConfiguredHosts(value: string | undefined) {
  return (
    value
      ?.split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map(parseHost)
      .filter(Boolean) ?? []
  );
}

function parseHost(value: string) {
  try {
    return normalizeHost(new URL(value.includes("://") ? value : `https://${value}`).host);
  } catch {
    return normalizeHost(value);
  }
}
