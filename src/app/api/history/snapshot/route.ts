import { NextResponse } from "next/server";
import { loadAssignments } from "@/lib/load";
import { parseKeywords } from "@/lib/match";
import { analyzeDuplicates } from "@/lib/duplicates";
import { getDb } from "@/lib/history/db";
import { storeSnapshot, swedishDay } from "@/lib/history/snapshot";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Daglig ögonblicksbild till historiken. Anropas av Vercel Cron (se vercel.json), som skickar
 * "Authorization: Bearer $CRON_SECRET". Utan nyckel får vägen bara köras om dagens bild saknas,
 * så att första bilden kan tas direkt i webbläsaren; ?force=1 med nyckel (eller ?key=) tar om den.
 * HISTORY_KEYWORDS (kommaseparerade) tar även med Platsbanken och Brainvilles sökning på de orden.
 */
export async function GET(req: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ error: "Historiken är inte aktiverad: DATABASE_URL saknas." }, { status: 503 });
  const params = new URL(req.url).searchParams;
  const secret = process.env.CRON_SECRET;
  const authorized =
    !!secret && (req.headers.get("authorization") === `Bearer ${secret}` || params.get("key") === secret);
  const day = swedishDay();
  const done = await db
    .query<{ n: string }>("SELECT count(*)::text AS n FROM ur_runs WHERE day = $1::date", [day])
    .catch(() => [{ n: "0" }]);
  if (Number(done[0]?.n ?? 0) > 0 && !(authorized && params.get("force") === "1")) {
    return NextResponse.json({ day, skipped: "Dagens ögonblicksbild finns redan." });
  }
  const keywords = parseKeywords(process.env.HISTORY_KEYWORDS ?? "");
  const { assignments, sources } = await loadAssignments(keywords, "any", true);
  let duplicates: number | null = null;
  try {
    duplicates = analyzeDuplicates(assignments).redundant;
  } catch {
    /* dubblettanalysen är inte nödvändig för bilden */
  }
  const result = await storeSnapshot(db, assignments, sources, { day, duplicates });
  return NextResponse.json({ ...result, duplicates });
}
