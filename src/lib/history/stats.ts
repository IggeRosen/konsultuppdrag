import { ensureSchema, type Db } from "./db.ts";

// Statistik ur historiken. Ett uppdrag räknas som aktivt en dag om first_seen ≤ dag ≤ last_seen,
// nytt den dag det först sågs och försvunnet den dag det inte längre sågs. Den första
// körningen är en utgångspunkt: allt som fanns då räknas inte som nytt.

export const DIMENSIONS = {
  category: "Typ av uppdrag",
  source: "Källa",
  region: "Region",
  work_mode: "Arbetsform",
  seniority: "Senioritet",
  extent: "Omfattning",
  duration: "Uppdragslängd",
} as const;
export type Dimension = keyof typeof DIMENSIONS;

const DIM_SQL: Record<Exclude<Dimension, "category">, string> = {
  source: "a.source",
  region: "a.region",
  work_mode: "a.work_mode",
  seniority: "a.seniority",
  extent: "CASE WHEN a.extent_pct IS NULL THEN 'Ej angivet' WHEN a.extent_pct >= 80 THEN 'Heltid' ELSE 'Deltid' END",
  duration:
    "CASE WHEN a.duration_months IS NULL THEN 'Ej angivet' WHEN a.duration_months < 3 THEN 'Under 3 mån' WHEN a.duration_months <= 6 THEN '3–6 mån' WHEN a.duration_months <= 12 THEN '6–12 mån' ELSE 'Över 12 mån' END",
};

export interface DayPoint {
  day: string;
  active: number;
  /** null den första dagen (utgångspunkt). */
  new: number | null;
  removed: number | null;
}
export interface WeekPoint {
  week: string;
  key: string;
  active: number;
  new: number;
}
export interface HistoryStats {
  enabled: true;
  firstDay: string | null;
  lastDay: string | null;
  runs: { day: string; total: number; duplicates: number | null; failed: string[] }[];
  daily: DayPoint[];
  weekly: Record<Dimension, WeekPoint[]>;
  customers: { company: string; active: number; new: number }[];
  rates: { month: string; median: number; n: number }[];
  ratesByCategory: { key: string; median: number; n: number }[];
  lifetime: { source: string; medianDays: number; n: number }[];
  durationByCategory: { key: string; medianMonths: number; n: number }[];
  filters: { source: string | null; category: string | null; days: number };
  sources: string[];
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

export async function historyStats(
  db: Db,
  { days = 180, source = null as string | null, category = null as string | null } = {},
): Promise<HistoryStats> {
  await ensureSchema(db);
  const [{ first, last } = { first: null, last: null }] = await db.query<{ first: string | null; last: string | null }>(
    "SELECT min(day)::text AS first, max(day)::text AS last FROM ur_runs",
  );
  const sources = (await db.query<{ source: string }>("SELECT DISTINCT source FROM ur_assignments ORDER BY 1")).map((r) => r.source);
  const empty: HistoryStats = {
    enabled: true,
    firstDay: first,
    lastDay: last,
    runs: [],
    daily: [],
    weekly: Object.fromEntries(Object.keys(DIMENSIONS).map((k) => [k, []])) as unknown as Record<Dimension, WeekPoint[]>,
    customers: [],
    rates: [],
    ratesByCategory: [],
    lifetime: [],
    durationByCategory: [],
    filters: { source, category, days },
    sources,
  };
  if (!last) return empty;

  // $1 start, $2 källa, $3 kategori, $4 första körningen, $5 senaste körningen.
  const params = [null as string | null, source, category, first, last];
  const start = (await db.query<{ s: string }>("SELECT ($1::date - $2::int)::text AS s", [last, days]))[0].s;
  params[0] = start;
  const filtered = `SELECT * FROM ur_assignments WHERE ($2::text IS NULL OR source = $2) AND ($3::text IS NULL OR $3 = ANY(categories))`;

  const runs = await db.query<{ day: string; total: number; duplicates: number | null; sources: { source: string; ok: boolean; idle?: boolean }[] }>(
    "SELECT day::text, total, duplicates, sources FROM ur_runs WHERE day >= $1::date ORDER BY day",
    [start],
  );

  const daily = await db.query<{ day: string; active: string; new: string | null; removed: string | null }>(
    `WITH r AS (SELECT day, lag(day) OVER (ORDER BY day) AS prev FROM ur_runs),
     a AS (${filtered})
     SELECT r.day::text,
       count(a.id) FILTER (WHERE a.first_seen <= r.day AND a.last_seen >= r.day)::text AS active,
       CASE WHEN r.prev IS NULL THEN NULL ELSE count(a.id) FILTER (WHERE a.first_seen = r.day)::text END AS new,
       CASE WHEN r.prev IS NULL THEN NULL ELSE count(a.id) FILTER (WHERE a.last_seen = r.prev)::text END AS removed
     FROM r LEFT JOIN a ON a.first_seen <= r.day AND a.last_seen >= coalesce(r.prev, r.day)
     WHERE r.day >= $1::date AND $4::date IS NOT NULL AND $5::date IS NOT NULL
     GROUP BY r.day, r.prev ORDER BY r.day`,
    params,
  );

  const weekly = {} as Record<Dimension, WeekPoint[]>;
  for (const dim of Object.keys(DIMENSIONS) as Dimension[]) {
    const key =
      dim === "category"
        ? "CROSS JOIN LATERAL unnest(CASE WHEN cardinality(a.categories) = 0 THEN ARRAY['other'] ELSE a.categories END) AS k(key)"
        : `CROSS JOIN LATERAL (SELECT ${DIM_SQL[dim]}) AS k(key)`;
    const rows = await db.query<{ week: string; key: string; active: string; new: string }>(
      `WITH w AS (SELECT date_trunc('week', day)::date AS week, max(day) AS d FROM ur_runs WHERE day >= $1::date GROUP BY 1),
       a AS (${filtered})
       SELECT w.week::text, k.key,
         count(*) FILTER (WHERE a.first_seen <= w.d AND a.last_seen >= w.d)::text AS active,
         count(*) FILTER (WHERE a.first_seen >= w.week AND a.first_seen < w.week + 7 AND a.first_seen > $4::date)::text AS new
       FROM w JOIN a ON a.first_seen < w.week + 7 AND a.last_seen >= w.week ${key}
       WHERE $5::date IS NOT NULL
       GROUP BY 1, 2 ORDER BY 1, 2`,
      params,
    );
    weekly[dim] = rows.map((r) => ({ week: r.week, key: r.key, active: num(r.active), new: num(r.new) }));
  }

  const customers = await db.query<{ company: string; active: string; new: string }>(
    `WITH a AS (${filtered})
     SELECT company, count(*) FILTER (WHERE last_seen = $5::date)::text AS active,
       count(*) FILTER (WHERE first_seen > $4::date)::text AS new
     FROM a WHERE company IS NOT NULL AND company <> '' AND last_seen >= $1::date
     GROUP BY company ORDER BY count(*) DESC, company LIMIT 15`,
    params,
  );

  const rates = await db.query<{ month: string; median: string; n: string }>(
    `WITH a AS (${filtered})
     SELECT to_char(date_trunc('month', first_seen), 'YYYY-MM') AS month,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY rate_sek))::text AS median, count(*)::text AS n
     FROM a WHERE rate_sek IS NOT NULL AND last_seen >= $1::date AND $4::date IS NOT NULL AND $5::date IS NOT NULL
     GROUP BY 1 ORDER BY 1`,
    params,
  );

  const ratesByCategory = await db.query<{ key: string; median: string; n: string }>(
    `WITH a AS (${filtered})
     SELECT k AS key, round(percentile_cont(0.5) WITHIN GROUP (ORDER BY rate_sek))::text AS median, count(*)::text AS n
     FROM a CROSS JOIN LATERAL unnest(a.categories) AS k
     WHERE rate_sek IS NOT NULL AND last_seen >= $1::date AND $4::date IS NOT NULL AND $5::date IS NOT NULL
     GROUP BY k HAVING count(*) >= 3 ORDER BY percentile_cont(0.5) WITHIN GROUP (ORDER BY rate_sek) DESC`,
    params,
  );

  // Livslängd: uppdrag som försvunnit och som inte fanns redan vid första körningen.
  const lifetime = await db.query<{ source: string; median: string; n: string }>(
    `WITH a AS (${filtered})
     SELECT source, round(percentile_cont(0.5) WITHIN GROUP (ORDER BY last_seen - first_seen + 1))::text AS median, count(*)::text AS n
     FROM a WHERE last_seen < $5::date AND first_seen > $4::date AND last_seen >= $1::date
     GROUP BY source HAVING count(*) >= 3 ORDER BY percentile_cont(0.5) WITHIN GROUP (ORDER BY last_seen - first_seen + 1)`,
    params,
  );

  const durationByCategory = await db.query<{ key: string; median: string; n: string }>(
    `WITH a AS (${filtered})
     SELECT k AS key, round((percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_months))::numeric, 1)::text AS median, count(*)::text AS n
     FROM a CROSS JOIN LATERAL unnest(a.categories) AS k
     WHERE duration_months IS NOT NULL AND last_seen >= $1::date AND $4::date IS NOT NULL AND $5::date IS NOT NULL
     GROUP BY k HAVING count(*) >= 3 ORDER BY percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_months) DESC`,
    params,
  );

  return {
    ...empty,
    runs: runs.map((r) => ({
      day: r.day,
      total: r.total,
      duplicates: r.duplicates,
      failed: (r.sources ?? []).filter((s) => !s.ok && !s.idle).map((s) => s.source),
    })),
    daily: daily.map((d) => ({ day: d.day, active: num(d.active), new: d.new === null ? null : num(d.new), removed: d.removed === null ? null : num(d.removed) })),
    weekly,
    customers: customers.map((c) => ({ company: c.company, active: num(c.active), new: num(c.new) })),
    rates: rates.map((r) => ({ month: r.month, median: num(r.median), n: num(r.n) })),
    ratesByCategory: ratesByCategory.map((r) => ({ key: r.key, median: num(r.median), n: num(r.n) })),
    lifetime: lifetime.map((r) => ({ source: r.source, medianDays: num(r.median), n: num(r.n) })),
    durationByCategory: durationByCategory.map((r) => ({ key: r.key, medianMonths: num(r.median), n: num(r.n) })),
  };
}
