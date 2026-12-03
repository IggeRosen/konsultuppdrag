"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Dimension, HistoryStats, WeekPoint } from "@/lib/history/stats";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/classify";

const DIMENSIONS: Record<Dimension, string> = {
  category: "Typ av uppdrag",
  source: "Källa",
  region: "Region",
  work_mode: "Arbetsform",
  seniority: "Senioritet",
  extent: "Omfattning",
  duration: "Uppdragslängd",
};
const MAX_SERIES = 8;
const nf = new Intl.NumberFormat("sv-SE");
const catLabel = (k: string) => (k === "other" ? "Övrigt" : (CATEGORY_LABEL.get(k) ?? k));
const keyLabel = (dim: Dimension, k: string) => (dim === "category" ? catLabel(k) : k);
const shortDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
const weekLabel = (d: string) => `v. ${isoWeek(d)}`;
function isoWeek(d: string) {
  const date = new Date(`${d}T12:00:00Z`);
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((date.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

type Stats = HistoryStats | { enabled: false } | { enabled: true; error: string };

/** Bredd på ett element i pixlar (diagrammen ritas i verklig storlek så att texten inte skalas). */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v: number) {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

interface Series {
  key: string;
  label: string;
  color: string;
  values: (number | null)[];
}

/** Linjediagram med hårkors och verktygstips. En y-axel; x = dagar eller veckor. */
function LineChart({ xs, series, formatX, height = 220, unit = "" }: { xs: string[]; series: Series[]; formatX: (x: string) => string; height?: number; unit?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const m = { top: 12, right: 12, bottom: 26, left: 40 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null))));
  const x = (i: number) => (xs.length <= 1 ? w / 2 : (i / (xs.length - 1)) * w);
  const y = (v: number) => h - (v / max) * h;
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const labelEvery = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(w / 70))));
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Rektangeln börjar m.left/2 till vänster om ritytan.
    const i = xs.length <= 1 ? 0 : Math.round(((e.clientX - r.left - m.left / 2) / w) * (xs.length - 1));
    setHover(Math.min(xs.length - 1, Math.max(0, i)));
  };
  return (
    <div className="viz" ref={ref}>
      <svg width={width} height={height} role="img" aria-label={series.map((s) => s.label).join(", ")}>
        <g transform={`translate(${m.left},${m.top})`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={0} x2={w} y1={y(t)} y2={y(t)} className="viz-grid" />
              <text x={-6} y={y(t)} dy="0.32em" textAnchor="end" className="viz-tick">
                {nf.format(Math.round(t))}
              </text>
            </g>
          ))}
          {xs.map((d, i) =>
            i % labelEvery === 0 || i === xs.length - 1 ? (
              <text key={d} x={x(i)} y={h + 18} textAnchor={i === 0 ? "start" : i === xs.length - 1 ? "end" : "middle"} className="viz-tick">
                {formatX(d)}
              </text>
            ) : null,
          )}
          {series.map((s) => {
            const pts = s.values.map((v, i) => (v === null ? null : `${x(i)},${y(v)}`));
            const path = pts.reduce<string>((acc, p, i) => (p === null ? acc : `${acc}${i === 0 || pts[i - 1] === null ? "M" : "L"}${p}`), "");
            return (
              <g key={s.key}>
                <path d={path} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {xs.length <= 2 &&
                  s.values.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />))}
              </g>
            );
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={0} y2={h} className="viz-cross" />
              {series.map((s) =>
                s.values[hover] === null ? null : (
                  <circle key={s.key} cx={x(hover)} cy={y(s.values[hover]!)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                ),
              )}
            </g>
          )}
          <rect x={-m.left / 2} y={0} width={w + m.left / 2} height={h} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
        </g>
      </svg>
      {hover !== null && (
        <div className="viz-tip" style={{ left: Math.min(width - 190, Math.max(0, m.left + x(hover) + 12)), top: m.top }}>
          <div className="viz-tip-title">{formatX(xs[hover])}</div>
          {[...series]
            .sort((a, b) => (b.values[hover] ?? -1) - (a.values[hover] ?? -1))
            .map((s) => (
              <div key={s.key} className="viz-tip-row">
                <span className="viz-key" style={{ background: s.color }} />
                <span className="viz-tip-label">{s.label}</span>
                <span className="viz-tip-value">{s.values[hover] === null ? "–" : `${nf.format(s.values[hover]!)}${unit}`}</span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/** Speglade staplar: nya uppåt, försvunna nedåt (samma skala, en nollinje). */
function MirrorBars({ days }: { days: HistoryStats["daily"] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pts = days.filter((d) => d.new !== null);
  const height = 180;
  const m = { top: 10, right: 12, bottom: 24, left: 40 };
  const w = width - m.left - m.right;
  const h = height - m.top - m.bottom;
  const max = niceMax(Math.max(1, ...pts.flatMap((d) => [d.new ?? 0, d.removed ?? 0])));
  const mid = h / 2;
  const bw = Math.max(2, Math.min(18, w / Math.max(1, pts.length) - 2));
  const x = (i: number) => (pts.length <= 1 ? w / 2 : (i / (pts.length - 1)) * (w - bw) + bw / 2);
  const sy = (v: number) => (v / max) * (mid - 2);
  const labelEvery = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(w / 70))));
  if (!pts.length) return <p className="chart-note">Nya och försvunna uppdrag syns från och med den andra dagliga körningen.</p>;
  return (
    <div className="viz" ref={ref}>
      <svg width={width} height={height} role="img" aria-label="Nya och försvunna uppdrag per dag">
        <g transform={`translate(${m.left},${m.top})`}>
          {[max, max / 2, 0, max / 2, max].map((t, i) => {
            const yy = i < 2 ? mid - sy(t) : i === 2 ? mid : mid + sy(t);
            return (
              <g key={i}>
                <line x1={0} x2={w} y1={yy} y2={yy} className={i === 2 ? "viz-axis" : "viz-grid"} />
                <text x={-6} y={yy} dy="0.32em" textAnchor="end" className="viz-tick">
                  {i === 2 ? "0" : nf.format(Math.round(t))}
                </text>
              </g>
            );
          })}
          {pts.map((d, i) => {
            const up = sy(d.new ?? 0);
            const down = sy(d.removed ?? 0);
            return (
              <g key={d.day} opacity={hover === null || hover === i ? 1 : 0.55}>
                {up > 0 && <rect x={x(i) - bw / 2} y={mid - 1 - up} width={bw} height={up} rx={Math.min(4, bw / 2)} fill="var(--s1)" />}
                {down > 0 && <rect x={x(i) - bw / 2} y={mid + 1} width={bw} height={down} rx={Math.min(4, bw / 2)} fill="var(--s2)" />}
                <rect x={x(i) - Math.max(bw, 10) / 2} y={0} width={Math.max(bw, 10)} height={h} fill="transparent" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
              </g>
            );
          })}
          {pts.map((d, i) =>
            i % labelEvery === 0 || i === pts.length - 1 ? (
              <text key={d.day} x={x(i)} y={h + 18} textAnchor="middle" className="viz-tick">
                {shortDay(d.day)}
              </text>
            ) : null,
          )}
        </g>
      </svg>
      <div className="viz-legend">
        <span>
          <span className="viz-key" style={{ background: "var(--s1)" }} /> Nya
        </span>
        <span>
          <span className="viz-key" style={{ background: "var(--s2)" }} /> Försvunna
        </span>
      </div>
      {hover !== null && (
        <div className="viz-tip" style={{ left: Math.min(width - 190, Math.max(0, m.left + x(hover) + 12)), top: m.top }}>
          <div className="viz-tip-title">{shortDay(pts[hover].day)}</div>
          <div className="viz-tip-row">
            <span className="viz-key" style={{ background: "var(--s1)" }} />
            <span className="viz-tip-label">Nya</span>
            <span className="viz-tip-value">{nf.format(pts[hover].new ?? 0)}</span>
          </div>
          <div className="viz-tip-row">
            <span className="viz-key" style={{ background: "var(--s2)" }} />
            <span className="viz-tip-label">Försvunna</span>
            <span className="viz-tip-value">{nf.format(pts[hover].removed ?? 0)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Liggande staplar (en serie, en färg) med värde och etikett; klick väljer raden. */
function HBars({
  rows,
  format = (v: number) => nf.format(v),
  onPick,
  picked,
}: {
  rows: { key: string; label: string; value: number; note?: string; color?: string }[];
  format?: (v: number) => string;
  onPick?: (key: string) => void;
  picked?: Set<string>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.key} title={`${r.label}: ${format(r.value)}${r.note ? ` (${r.note})` : ""}`}>
          <button
            type="button"
            className="hbar-row"
            disabled={!onPick}
            aria-pressed={onPick ? !!picked?.has(r.key) : undefined}
            onClick={() => onPick?.(r.key)}
          >
            <span className="hbar-label">
              {r.color && <span className="viz-key" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="hbar-track">
              <span className="hbar" style={{ width: `${(r.value / max) * 100}%` }} />
            </span>
            <span className="hbar-value">
              {format(r.value)}
              {r.note && <span className="hbar-note"> {r.note}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="kpi">
      <div className="kpi-value">{value}</div>
      <div className="kpi-label">{label}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

/** Fördelning över tid för en dimension: linjer för valda nycklar + staplar för senaste veckan. */
function Breakdown({ stats, dim, setDim }: { stats: HistoryStats; dim: Dimension; setDim: (d: Dimension) => void }) {
  const [measure, setMeasure] = useState<"active" | "new">("active");
  const points: WeekPoint[] = stats.weekly[dim] ?? [];
  const weeks = useMemo(() => [...new Set(points.map((p) => p.week))].sort(), [points]);
  const totals = useMemo(() => {
    const t = new Map<string, number>();
    for (const p of points) t.set(p.key, (t.get(p.key) ?? 0) + p[measure]);
    return [...t.entries()].sort((a, b) => b[1] - a[1]);
  }, [points, measure]);
  const lastWeek = weeks[weeks.length - 1];
  const latest = useMemo(
    () =>
      points
        .filter((p) => p.week === lastWeek)
        .map((p) => ({ key: p.key, value: p[measure] }))
        .filter((r) => r.value > 0)
        .sort((a, b) => b.value - a.value),
    [points, lastWeek, measure],
  );

  // Färg följer nyckeln: en fast plats per vald nyckel, som behålls tills den väljs bort.
  const [slots, setSlots] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    const init = new Map<string, number>();
    totals.slice(0, 5).forEach(([k], i) => init.set(k, i));
    setSlots(init);
    // Nytt urval bara när dimensionen byts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dim, stats]);
  const toggle = (k: string) =>
    setSlots((prev) => {
      const next = new Map(prev);
      if (next.has(k)) next.delete(k);
      else {
        if (next.size >= MAX_SERIES) return prev;
        const used = new Set(next.values());
        let s = 0;
        while (used.has(s)) s++;
        next.set(k, s);
      }
      return next;
    });

  const series: Series[] = [...slots.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([k, s]) => ({
      key: k,
      label: keyLabel(dim, k),
      color: `var(--s${s + 1})`,
      values: weeks.map((w) => points.find((p) => p.week === w && p.key === k)?.[measure] ?? 0),
    }));

  return (
    <figure className="chart chart-wide">
      <figcaption>Utveckling per vecka</figcaption>
      <div className="controls viz-controls">
        <label>
          Dela upp på{" "}
          <select value={dim} onChange={(e) => setDim(e.target.value as Dimension)}>
            {Object.entries(DIMENSIONS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <div className="seg" role="group" aria-label="Mått">
          <button aria-pressed={measure === "active"} onClick={() => setMeasure("active")}>
            Aktiva
          </button>
          <button aria-pressed={measure === "new"} onClick={() => setMeasure("new")}>
            Nya
          </button>
        </div>
      </div>
      {weeks.length ? (
        <>
          <div className="viz-legend">
            {series.map((s) => (
              <button key={s.key} type="button" className="viz-chip" onClick={() => toggle(s.key)} title="Ta bort ur diagrammet">
                <span className="viz-key" style={{ background: s.color }} /> {s.label} ×
              </button>
            ))}
          </div>
          <LineChart xs={weeks} series={series} formatX={weekLabel} />
          <p className="chart-note">
            {measure === "active"
              ? "Aktiva = annonser som fanns ute vid veckans sista körning."
              : "Nya = annonser som dök upp för första gången under veckan (den första körningen räknas inte)."}{" "}
            Ett uppdrag kan ha flera typer. Klicka på en rad nedan för att lägga till eller ta bort den i diagrammet (högst{" "}
            {MAX_SERIES}).
          </p>
          <h4 className="viz-sub">
            {measure === "active" ? "Aktiva" : "Nya"} {lastWeek ? `${weekLabel(lastWeek)}` : ""}
          </h4>
          <HBars
            rows={latest.map((r) => ({
              key: r.key,
              label: keyLabel(dim, r.key),
              value: r.value,
              color: slots.has(r.key) ? `var(--s${slots.get(r.key)! + 1})` : undefined,
            }))}
            onPick={toggle}
            picked={new Set(slots.keys())}
          />
          <details className="viz-table">
            <summary>Visa som tabell</summary>
            <div className="heat-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{DIMENSIONS[dim]}</th>
                    {weeks.map((w) => (
                      <th key={w}>{weekLabel(w)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {totals.map(([k]) => (
                    <tr key={k}>
                      <th scope="row">{keyLabel(dim, k)}</th>
                      {weeks.map((w) => (
                        <td key={w}>{points.find((p) => p.week === w && p.key === k)?.[measure] ?? 0}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <p className="chart-note">Ingen data i perioden.</p>
      )}
    </figure>
  );
}

export default function History({ active }: { active: boolean }) {
  const [days, setDays] = useState(180);
  const [source, setSource] = useState("");
  const [category, setCategory] = useState("");
  const [dim, setDim] = useState<Dimension>("category");
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapMsg, setSnapMsg] = useState<string | null>(null);
  const req = useRef(0);

  const fetchStats = useCallback(async () => {
    const id = ++req.current;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ days: String(days) });
      if (source) qs.set("source", source);
      if (category) qs.set("category", category);
      const res = await fetch(`/api/history?${qs}`);
      const json = (await res.json()) as Stats;
      if (id !== req.current) return;
      if ("error" in json && json.error) setError(json.error);
      setStats(json);
    } catch (e) {
      if (id === req.current) setError(e instanceof Error ? e.message : "Något gick fel");
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, [days, source, category]);

  useEffect(() => {
    if (active) fetchStats();
  }, [active, fetchStats]);

  const takeSnapshot = async () => {
    setSnapMsg("Hämtar alla källor och sparar … (kan ta en minut)");
    try {
      const res = await fetch("/api/history/snapshot");
      const json = await res.json();
      setSnapMsg(json.error ? `Fel: ${json.error}` : json.skipped ? json.skipped : `Sparade ${nf.format(json.stored)} uppdrag för ${json.day}.`);
      fetchStats();
    } catch (e) {
      setSnapMsg(`Fel: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  if (!stats) return <div className="list">{(loading || !error) && Array.from({ length: 3 }, (_, i) => <div className="skeleton" key={i} />)}{error && <div className="error">{error}</div>}</div>;
  if (!stats.enabled) {
    return (
      <section className="panel method" aria-label="Historik">
        <h3>Historiken är inte aktiverad</h3>
        <p>
          Historiken sparar varje natt vilka uppdrag som finns ute, så att det går att följa hur mängden och typen av uppdrag
          förändras. Den behöver en Postgres-databas: skapa en Neon-databas i Vercel-projektet (Storage → Marketplace → Neon)
          och koppla den till projektet. Då sätts <code>DATABASE_URL</code> automatiskt; gör sedan en ny driftsättning.
        </p>
      </section>
    );
  }
  if ("error" in stats) return <div className="error">Kunde inte läsa historiken: {stats.error}</div>;

  const s = stats;
  const latest = s.daily[s.daily.length - 1];
  const sum = (arr: (number | null)[]) => arr.reduce<number>((t, v) => t + (v ?? 0), 0);
  const last7 = s.daily.slice(-7);
  const prev7 = s.daily.slice(-14, -7);
  const new7 = sum(last7.map((d) => d.new));
  const newPrev = sum(prev7.map((d) => d.new));
  const removed7 = sum(last7.map((d) => d.removed));
  const change = prev7.length === 7 && newPrev > 0 ? Math.round(((new7 - newPrev) / newPrev) * 100) : null;
  const lifetimeAll = s.lifetime.length
    ? Math.round(s.lifetime.reduce((t, l) => t + l.medianDays * l.n, 0) / s.lifetime.reduce((t, l) => t + l.n, 0))
    : null;
  const failedRuns = s.runs.filter((r) => r.failed.length);

  return (
    <section aria-label="Historik">
      <div className="controls dup-controls">
        <label>
          Period{" "}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={30}>30 dagar</option>
            <option value={90}>90 dagar</option>
            <option value={180}>180 dagar</option>
            <option value={365}>1 år</option>
            <option value={730}>2 år</option>
          </select>
        </label>
        <label>
          Källa{" "}
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Alla</option>
            {s.sources.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label>
          Typ{" "}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Alla</option>
            {(["Språk", "Roll", "Område"] as const).map((g) => (
              <optgroup key={g} label={g}>
                {CATEGORIES.filter((c) => c.group === g).map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {loading && <span>Hämtar…</span>}
      </div>

      {!s.lastDay ? (
        <section className="panel method">
          <h3>Ingen historik ännu</h3>
          <p>
            Databasen är kopplad. Den första ögonblicksbilden tas automatiskt i natt (kl. 05.17), eller nu med knappen nedan.
            Sedan sparas en bild varje natt.
          </p>
          <p>
            <button className="btn" onClick={takeSnapshot}>
              Ta första ögonblicksbilden nu
            </button>{" "}
            {snapMsg}
          </p>
        </section>
      ) : (
        <>
          <div className="kpis">
            <Kpi label="aktiva uppdrag" value={nf.format(latest?.active ?? 0)} note={latest ? `vid körningen ${shortDay(latest.day)}` : undefined} />
            <Kpi
              label="nya senaste 7 dagarna"
              value={nf.format(new7)}
              note={change === null ? "jämförelse visas efter två veckor" : `${change >= 0 ? "+" : ""}${change} % mot veckan innan`}
            />
            <Kpi label="försvunna senaste 7 dagarna" value={nf.format(removed7)} note="inte längre ute hos källan" />
            <Kpi
              label="dagar ute (median)"
              value={lifetimeAll === null ? "–" : nf.format(lifetimeAll)}
              note={lifetimeAll === null ? "visas när uppdrag har hunnit försvinna" : "från första till sista dag ett uppdrag sågs"}
            />
          </div>
          <p className="chart-note">
            Historiken började {longDay(s.firstDay!)}. Uppdrag som fanns redan då räknas inte som nya.
            {s.filters.source || s.filters.category
              ? ` Filtrerat på ${[s.filters.source, s.filters.category && catLabel(s.filters.category)].filter(Boolean).join(" och ")}.`
              : ""}
          </p>

          <div className="charts">
            <figure className="chart chart-wide">
              <figcaption>Aktiva uppdrag per dag</figcaption>
              <LineChart
                xs={s.daily.map((d) => d.day)}
                series={[{ key: "active", label: "Aktiva uppdrag", color: "var(--s1)", values: s.daily.map((d) => d.active) }]}
                formatX={shortDay}
              />
            </figure>
            <figure className="chart chart-wide">
              <figcaption>Nya och försvunna uppdrag per dag</figcaption>
              <MirrorBars days={s.daily} />
            </figure>
          </div>

          <div className="charts">
            <Breakdown stats={s} dim={dim} setDim={setDim} />
          </div>

          <div className="charts charts-two">
            <figure className="chart">
              <figcaption>Vanligaste kunderna i perioden</figcaption>
              {s.customers.length ? (
                <HBars rows={s.customers.map((c) => ({ key: c.company, label: c.company, value: c.active + c.new, note: `${c.active} aktiva` }))} />
              ) : (
                <p className="chart-note">Inga kunder angivna.</p>
              )}
              <p className="chart-note">Antal uppdrag per kund (aktiva nu plus nya i perioden). Mäklare anger inte alltid kunden.</p>
            </figure>
            <figure className="chart">
              <figcaption>Timpris (median) per typ</figcaption>
              {s.ratesByCategory.length ? (
                <HBars rows={s.ratesByCategory.map((r) => ({ key: r.key, label: catLabel(r.key), value: r.median, note: `n=${r.n}` }))} format={(v) => `${nf.format(v)} kr`} />
              ) : (
                <p className="chart-note">För få uppdrag med angivet pris ännu.</p>
              )}
              {s.rates.length > 0 && (
                <p className="chart-note">
                  Median per månad: {s.rates.map((r) => `${r.month} ${nf.format(r.median)} kr (n=${r.n})`).join(" · ")}. Bara källor som
                  anger pris (främst Brainville och Cinode).
                </p>
              )}
            </figure>
            <figure className="chart">
              <figcaption>Dagar ute per källa (median)</figcaption>
              {s.lifetime.length ? (
                <HBars rows={s.lifetime.map((l) => ({ key: l.source, label: l.source, value: l.medianDays, note: `n=${l.n}` }))} format={(v) => `${v} d`} />
              ) : (
                <p className="chart-note">Visas när uppdrag som tillkommit efter starten har hunnit försvinna.</p>
              )}
            </figure>
            <figure className="chart">
              <figcaption>Uppdragslängd (median) per typ</figcaption>
              {s.durationByCategory.length ? (
                <HBars rows={s.durationByCategory.map((r) => ({ key: r.key, label: catLabel(r.key), value: r.medianMonths, note: `n=${r.n}` }))} format={(v) => `${nf.format(v)} mån`} />
              ) : (
                <p className="chart-note">För få uppdrag med angiven längd ännu.</p>
              )}
            </figure>
          </div>

          {failedRuns.length > 0 && (
            <p className="chart-note">
              Källor som inte svarade: {failedRuns.map((r) => `${shortDay(r.day)} ${r.failed.join(", ")}`).join(" · ")}. Deras uppdrag
              räknades som kvar de dagarna.
            </p>
          )}

          <details className="panel method">
            <summary>Så fungerar historiken</summary>
            <p>
              Varje natt hämtas alla källor och varje uppdrag sparas med första och senaste dag det sågs. Ett uppdrag är aktivt de
              dagar det finns ute, nytt den dag det först syns och försvunnet den dag det inte längre syns. Svarar en källa inte en
              natt räknas dess uppdrag som kvar.
            </p>
            <p>
              Typ av uppdrag bestäms av titel och beskrivning: språk (C, C++, C#/.NET, Java, Python m.fl.), roll (projektledning,
              testledning, testautomatisering, utveckling, arkitektur m.fl.) och område (PLM, AI/ML, DevOps/moln, data, inbyggda
              system m.fl.). Titeln räcker; i beskrivningen krävs oftast två omnämnanden. Region, arbetsform, senioritet, timpris,
              längd och omfattning tolkas ur källans fält och text.
            </p>
            <p>Platsbanken tas med bara om HISTORY_KEYWORDS är satt, eftersom den bara söks med nyckelord.</p>
          </details>
        </>
      )}
    </section>
  );
}
