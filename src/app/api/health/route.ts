import { NextResponse } from "next/server";

export async function GET() {
    const checks: Record<string, string> = {
        status: "ok",
        timestamp: new Date().toISOString(),
        database: "not_checked", // Will be enhanced to ping DB
        planner: process.env.AZURE_AD_CLIENT_ID ? "configured" : "not_configured",
    };

    // Basic DB check: try to verify env var exists
    if (process.env.DATABASE_URL) {
        checks.database = "configured";
    } else {
        checks.database = "missing_url";
        checks.status = "degraded";
    }

    const statusCode = checks.status === "ok" ? 200 : 503;
    return NextResponse.json(checks, { status: statusCode });
}
