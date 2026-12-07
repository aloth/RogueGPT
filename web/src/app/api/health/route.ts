import { NextResponse } from "next/server";
import { getFragmentsCollection } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  try {
    const collection = await getFragmentsCollection();
    const fragmentsCount = await collection.countDocuments({});
    return NextResponse.json({
      ok: true,
      db: "connected",
      database: process.env.MONGODB_DB || "realorfake",
      collection: process.env.MONGODB_COLLECTION || "fragments",
      fragmentsCount,
      latencyMs: Date.now() - startedAt,
      version: "2.0.0",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database connection failed";
    return NextResponse.json(
      {
        ok: false,
        db: "error",
        fragmentsCount: 0,
        error: message,
      },
      { status: 503 }
    );
  }
}
