import type { Assignment, SourceStatus } from "../types.ts";
import { classify } from "../classify.ts";
import { ensureSchema, type Db } from "./db.ts";

/** Dagens datum i svensk tid, ÅÅÅÅ-MM-DD. */
export const swedishDay = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });

const isoDay = (s: string | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

export interface SnapshotResult {
  day: string;
  stored: number;
  carried: number;
  sources: { source: string; ok: boolean; count: number }[];
}

/**
 * Sparar dagens ögonblicksbild: varje uppdrag läggs till (first_seen = idag) eller får
 * last_seen = idag. En källa som misslyckades idag får sina uppdrag från förra körningen
 * förlängda till idag, så att ett tillfälligt fel inte syns som att uppdragen försvann.
 * Kan köras flera gånger samma dag utan att räknas dubbelt.
 */
export async function storeSnapshot(
  db: Db,
  assignments: Assignment[],
  sources: SourceStatus[],
  { day = swedishDay(), duplicates = null as number | null } = {},
): Promise<SnapshotResult> {
  await ensureSchema(db);
  const unique = [...new Map(assignments.map((a) => [a.id, a])).values()];
  const cols = {
    id: [] as string[],
    source: [] as string[],
    title: [] as string[],
    url: [] as (string | null)[],
    company: [] as (string | null)[],
    location: [] as (string | null)[],
    region: [] as string[],
    workMode: [] as string[],
    categories: [] as string[],
    seniority: [] as string[],
    rate: [] as (number | null)[],
    duration: [] as (number | null)[],
    extent: [] as (number | null)[],
    published: [] as (string | null)[],
    deadline: [] as (string | null)[],
  };
  for (const a of unique) {
    const c = classify(a);
    cols.id.push(a.id);
    cols.source.push(a.source);
    cols.title.push(a.title.slice(0, 500));
    cols.url.push(a.url ?? null);
    cols.company.push(a.company?.slice(0, 200) ?? null);
    cols.location.push(a.location?.slice(0, 200) ?? null);
    cols.region.push(c.region);
    cols.workMode.push(c.workMode);
    cols.categories.push(c.categories.join("|"));
    cols.seniority.push(c.seniority);
    cols.rate.push(c.rateSek);
    cols.duration.push(c.durationMonths);
    cols.extent.push(c.extentPct);
    cols.published.push(isoDay(a.published));
    cols.deadline.push(isoDay(a.deadline));
  }

  if (unique.length) {
    await db.query(
      `INSERT INTO ur_assignments (id, source, title, url, company, location, region, work_mode, categories,
         seniority, rate_sek, duration_months, extent_pct, published, deadline, first_seen, last_seen)
       SELECT t.id, t.source, t.title, t.url, t.company, t.location, t.region, t.work_mode,
         CASE WHEN t.cats = '' THEN '{}'::text[] ELSE string_to_array(t.cats, '|') END,
         t.seniority, t.rate, t.duration, t.extent, t.published, t.deadline, $16::date, $16::date
       FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[],
         $9::text[], $10::text[], $11::int[], $12::real[], $13::int[], $14::date[], $15::date[])
         AS t(id, source, title, url, company, location, region, work_mode, cats, seniority, rate, duration, extent, published, deadline)
       ON CONFLICT (id) DO UPDATE SET
         source = EXCLUDED.source, title = EXCLUDED.title, url = EXCLUDED.url, company = EXCLUDED.company,
         location = EXCLUDED.location, region = EXCLUDED.region, work_mode = EXCLUDED.work_mode,
         categories = EXCLUDED.categories, seniority = EXCLUDED.seniority, rate_sek = EXCLUDED.rate_sek,
         duration_months = EXCLUDED.duration_months, extent_pct = EXCLUDED.extent_pct,
         published = EXCLUDED.published, deadline = EXCLUDED.deadline,
         seen_days = ur_assignments.seen_days + CASE WHEN ur_assignments.last_seen < EXCLUDED.last_seen THEN 1 ELSE 0 END,
         last_seen = GREATEST(ur_assignments.last_seen, EXCLUDED.last_seen)`,
      [
        cols.id, cols.source, cols.title, cols.url, cols.company, cols.location, cols.region, cols.workMode,
        cols.categories, cols.seniority, cols.rate, cols.duration, cols.extent, cols.published, cols.deadline, day,
      ],
    );
  }

  // Källor som inte gav något idag: förläng förra körningens uppdrag.
  const failed = sources.filter((s) => !s.ok && !s.idle).map((s) => s.source);
  let carried = 0;
  if (failed.length) {
    const rows = await db.query<{ n: string }>(
      `WITH prev AS (SELECT max(day) AS d FROM ur_runs WHERE day < $1::date),
       upd AS (UPDATE ur_assignments SET last_seen = $1::date
         WHERE source = ANY($2::text[]) AND last_seen = (SELECT d FROM prev) RETURNING 1)
       SELECT count(*)::text AS n FROM upd`,
      [day, failed],
    );
    carried = Number(rows[0]?.n ?? 0);
  }

  const summary = sources.map((s) => ({ source: s.source, ok: s.ok, count: s.count, idle: s.idle ?? false, error: s.error ?? null }));
  await db.query(
    `INSERT INTO ur_runs (day, ran_at, total, duplicates, sources) VALUES ($1::date, now(), $2, $3, $4::jsonb)
     ON CONFLICT (day) DO UPDATE SET ran_at = now(), total = EXCLUDED.total, duplicates = EXCLUDED.duplicates, sources = EXCLUDED.sources`,
    [day, unique.length, duplicates, JSON.stringify(summary)],
  );
  return { day, stored: unique.length, carried, sources: summary.map(({ source, ok, count }) => ({ source, ok, count })) };
}
