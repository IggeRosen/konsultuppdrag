import { NextResponse } from "next/server";
import { getDb } from "@/lib/history/db";
import { historyStats } from "@/lib/history/stats";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Statistik ur historiken: ?days=180&source=Ework&category=plm. */
export async function GET(req: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ enabled: false });
  const params = new URL(req.url).searchParams;
  const days = Math.min(730, Math.max(7, Number(params.get("days")) || 180));
  try {
    const stats = await historyStats(db, {
      days,
      source: params.get("source") || null,
      category: params.get("category") || null,
    });
    return NextResponse.json(stats, { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } });
  } catch (e) {
    return NextResponse.json({ enabled: true, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
