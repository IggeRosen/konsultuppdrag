import pg from "pg";

// Databasen för historiken: Postgres (Neon via Vercel Marketplace). Anslutningen tas från
// DATABASE_URL (eller POSTGRES_URL), som Neon-integrationen sätter i Vercel-projektet.
// Tabellerna skapas automatiskt första gången. Utan anslutning är historiken avstängd.

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export const databaseUrl = () => process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? null;

let pool: pg.Pool | null = null;

/** Databasen, eller null om ingen anslutning är konfigurerad. */
export function getDb(): Db | null {
  const url = databaseUrl();
  if (!url) return null;
  if (!pool) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || url.startsWith("postgres:///");
    pool = new pg.Pool({ connectionString: url, max: 3, ssl: local ? undefined : { rejectUnauthorized: false } });
  }
  return poolDb(pool);
}

/** Db ovanpå en pg-pool (används även av testerna). */
export function poolDb(p: pg.Pool): Db {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const r = await p.query(text, params);
      return r.rows as T[];
    },
  };
}

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS ur_runs (
  day date PRIMARY KEY,
  ran_at timestamptz NOT NULL DEFAULT now(),
  total int NOT NULL,
  duplicates int,
  sources jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS ur_assignments (
  id text PRIMARY KEY,
  source text NOT NULL,
  title text NOT NULL,
  url text,
  company text,
  location text,
  region text NOT NULL,
  work_mode text NOT NULL,
  categories text[] NOT NULL DEFAULT '{}',
  seniority text NOT NULL,
  rate_sek int,
  duration_months real,
  extent_pct int,
  published date,
  deadline date,
  first_seen date NOT NULL,
  last_seen date NOT NULL,
  seen_days int NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS ur_assignments_seen ON ur_assignments (first_seen, last_seen);
CREATE INDEX IF NOT EXISTS ur_assignments_source ON ur_assignments (source);
`;

const ensured = new WeakSet<Db>();
export async function ensureSchema(db: Db) {
  if (ensured.has(db)) return;
  await db.query(SCHEMA);
  ensured.add(db);
}
