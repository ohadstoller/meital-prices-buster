import { checkDatabaseReadiness } from "@/lib/server/db";
import type { HealthResponse } from "@/types/api";

/** GET /api/health — basic liveness check for Railway. */
export const runtime = "nodejs";

export async function GET() {
  const body: HealthResponse = {
    status: "ok",
    timestamp: new Date().toISOString(),
    database: await checkDatabaseReadiness(),
  };
  return Response.json(body);
}
