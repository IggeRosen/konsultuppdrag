import { test, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { poolDb } from "../src/lib/history/db.ts";
import { storeSnapshot } from "../src/lib/history/snapshot.ts";
import { historyStats } from "../src/lib/history/stats.ts";
import type { Assignment, SourceStatus } from "../src/lib/types.ts";

// Körs mot en riktig Postgres när TEST_DATABASE_URL är satt (t.ex.
// postgres://ur:ur@localhost/ur_test); annars hoppas testerna över.
const url = process.env.TEST_DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url }) : null;
after(() => pool?.end());

const a = (id: string, source: string, title: string, extra: Partial<Assignment> = {}): Assignment => ({
  id,
  source,
  title,
  url: `https://example.com/${id}`,
  ...extra,
});
const ok = (source: string, count: number): SourceStatus => ({ source, ok: true, count, strategies: [], fetchedAt: "" });
const failed = (source: string): SourceStatus => ({ source, ok: false, count: 0, strategies: [], error: "fel", fetchedAt: "" });

test("historik: nya, försvunna, aktiva, felande källa och statistik", { skip: !pool && "TEST_DATABASE_URL saknas" }, async () => {
  const db = poolDb(pool!);
  await db.query("DROP TABLE IF EXISTS ur_assignments; DROP TABLE IF EXISTS ur_runs;");

  const java = a("x:1", "X", "Senior Javautvecklare", { location: "Solna", rate: "900 kr/tim", duration: "12 månader", company: "Kund AB" });
  const plm = a("x:2", "X", "PLM-konsult Teamcenter", { location: "Finspång", workMode: "Hybrid", company: "Kund AB" });
  const pm = a("y:1", "Y", "Projektledare IT", { location: "Göteborg", rate: "1 100 kr/tim", company: "Annan AB" });

  // Dag 1 (utgångspunkt): tre uppdrag.
  await storeSnapshot(db, [java, plm, pm], [ok("X", 2), ok("Y", 1)], { day: "2026-12-01", duplicates: 0 });
  // Dag 2: PLM försvinner, ett nytt testuppdrag tillkommer. Körs två gånger (idempotent).
  const test1 = a("y:2", "Y", "Testautomatiserare Python", { location: "Malmö" });
  await storeSnapshot(db, [java, pm, test1], [ok("X", 1), ok("Y", 2)], { day: "2026-12-02" });
  await storeSnapshot(db, [java, pm, test1], [ok("X", 1), ok("Y", 2)], { day: "2026-12-02" });
  // Dag 3: källa Y misslyckas – dess uppdrag förlängs i stället för att räknas som försvunna.
  const r3 = await storeSnapshot(db, [java], [ok("X", 1), failed("Y")], { day: "2026-12-03" });
  assert.equal(r3.carried, 2);

  const rows = await db.query<{ id: string; first_seen: string; last_seen: string; seen_days: number; categories: string[]; region: string }>(
    "SELECT id, first_seen::text, last_seen::text, seen_days, categories, region FROM ur_assignments ORDER BY id",
  );
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(byId["x:1"].seen_days, 3);
  assert.equal(byId["x:2"].last_seen, "2026-12-01");
  assert.equal(byId["y:1"].last_seen, "2026-12-03");
  assert.deepEqual(byId["x:2"].categories, ["plm"]);
  assert.equal(byId["x:2"].region, "Östergötland");
  assert.deepEqual(byId["y:2"].categories.sort(), ["python", "testauto"]);

  const s = await historyStats(db, { days: 30 });
  assert.equal(s.firstDay, "2026-12-01");
  assert.deepEqual(
    s.daily.map((d) => [d.day, d.active, d.new, d.removed]),
    [
      ["2026-12-01", 3, null, null],
      ["2026-12-02", 3, 1, 1],
      ["2026-12-03", 3, 0, 0],
    ],
  );
  assert.deepEqual(s.runs.map((r) => r.failed), [[], [], ["Y"]]);
  // Kategorier: Python och testautomatisering är nya den här veckan; PLM var aktiv men inte ny.
  const cat = s.weekly.category;
  assert.ok(cat.some((p) => p.key === "testauto" && p.new === 1));
  assert.ok(cat.every((p) => p.key !== "plm" || p.new === 0));
  assert.ok(s.weekly.source.some((p) => p.key === "Y" && p.active === 2));
  assert.equal(s.customers[0].company, "Kund AB");
  assert.equal(s.rates[0].median, 1000);
  assert.deepEqual(s.sources, ["X", "Y"]);

  // Filter på kategori.
  const onlyPlm = await historyStats(db, { days: 30, category: "plm" });
  assert.deepEqual(onlyPlm.daily.map((d) => d.active), [1, 0, 0]);
  const onlyY = await historyStats(db, { days: 30, source: "Y" });
  assert.deepEqual(onlyY.daily.map((d) => d.new), [null, 1, 0]);
});
