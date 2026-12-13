import { useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { analyseMonths, type MonthAnalysis } from "../../shared/live-queries.mjs";
import { ChapterShell, type Chapter } from "../components/ChapterShell";
import { TipBox, YTick } from "../components/ChartTooltip";
import { ChoroplethMap } from "../components/ChoroplethMap";
import { Heatmap } from "../components/Heatmap";
import { Panel, Segmented, Stat } from "../components/Panel";
import { areaKey, shortName } from "../lib/areas";
import { useAreaShapes, useLive, useLiveDetail, type LiveDetailResult, type LiveResult } from "../lib/data";
import { fmt, monthLabel, monthRange, MONTHS, pct, prettyType, shorten, signed, WEEKDAYS } from "../lib/format";
import { codeName, statuteLabel } from "../lib/nibrs";
import { decompose, linearFit, MIN_MONTHS_FOR_SEASON, pctChange, rolling } from "../lib/trend";

export const LIVE_CHAPTERS = [
  { id: "now", title: "Right now" },
  { id: "trend", title: "How crime is evolving" },
  { id: "rising", title: "What is rising and falling" },
  { id: "where", title: "Where it happens" },
  { id: "when", title: "When it happens" },
  { id: "what", title: "What crimes" },
  { id: "who", title: "Who the victims are" },
  { id: "quality", title: "What the data gets wrong" },
] as const;
export type LiveChapterId = (typeof LIVE_CHAPTERS)[number]["id"];

const compact = (v: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 11 }, tickLine: false };
const GRID = <CartesianGrid stroke="var(--grid)" vertical={false} />;
const H_BAR: [number, number, number, number] = [0, 3, 3, 0];
const AGAINST_COLORS: Record<string, string> = { Property: "var(--s1)", Person: "var(--s2)", Society: "var(--s3)" };
const UP = "var(--s2)";
const DOWN = "var(--s1)";
const narrow = () => typeof window !== "undefined" && window.innerWidth < 700;
const labelWidth = () => (narrow() ? 120 : 190);

type Status = "ramp" | "complete" | "lagging" | "current";
const STATUS_FILL: Record<Status, string> = { ramp: "var(--axis)", complete: "var(--s1)", lagging: "var(--s1-faint)", current: "var(--s1-faint)" };
const STATUS_NOTE: Record<Status, string> = {
  ramp: "LAPD was still moving records to the new system",
  complete: "",
  lagging: "still filling in: late reports",
  current: "month in progress",
};

// Months between two YYYY-MM-DD dates, end excluded: ["2025-12", …, "2026-11"].
function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  const d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`);
  while (d.toISOString().slice(0, 10) < to) {
    out.push(d.toISOString().slice(0, 7));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}
const monthsOf = (from: string, to: string) => monthsBetween(`${from}-01`, `${to}-02`);
function sum<T extends { n: number }>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + r.n);
  return m;
}
const total = (m: Map<string, number>, keys: string[]) => keys.reduce((s, k) => s + (m.get(k) ?? 0), 0);
const sorted = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
function medianOfHistogram(rows: { v: number; n: number }[]) {
  const all = [...rows].sort((a, b) => a.v - b.v);
  const half = all.reduce((s, r) => s + r.n, 0) / 2;
  let acc = 0;
  for (const r of all) {
    acc += r.n;
    if (acc >= half) return r.v;
  }
  return null;
}

// Everything a chapter needs, already filtered to the selected area.
interface Ctx {
  d: LiveResult;
  det: LiveDetailResult | undefined;
  detError: boolean;
  months: MonthAnalysis; // city-wide: the same trusted months whatever the filter
  series: { month: string; n: number; status: Status }[]; // scoped
  scopedMonthly: Map<string, number>;
  area: number | null;
  setArea: (id: number | null) => void;
  scopeName: string;
  inScope: (name: string) => boolean;
  idOf: (name: string) => number | undefined;
  nameOf: (id: number) => string;
  sqMi: (id: number) => number;
}

export function LiveView({ chapter, onChapter }: { chapter: LiveChapterId; onChapter: (c: LiveChapterId) => void }) {
  const live = useLive();
  const shapes = useAreaShapes();
  const [area, setArea] = useState<number | null>(null); // filter, shared by every chapter

  const base = useMemo(() => {
    const d = live.data;
    if (!d || !shapes.data) return null;
    const byKey = new Map<string, { id: number; name: string; sqMi: number }>();
    for (const f of shapes.data.features) {
      byKey.set(areaKey(f.properties.name), { id: f.properties.area_id, name: shortName(f.properties.name), sqMi: f.properties.sq_mi });
    }
    const byId = new Map([...byKey.values()].map((a) => [a.id, a]));
    const cityMonthly = sum(d.monthly, (r) => r.month);
    const months = analyseMonths([...cityMonthly].map(([month, n]) => ({ month, n })), d.currentMonth);
    return { d, byKey, byId, months };
  }, [live.data, shapes.data]);

  const detail = useLiveDetail(base ? base.months.compare : undefined, base?.d.source === "snapshot");

  const ctx = useMemo<Ctx | null>(() => {
    if (!base) return null;
    const { d, byKey, byId, months } = base;
    const idOf = (name: string) => byKey.get(areaKey(name))?.id;
    const inScope = (name: string) => area === null || idOf(name) === area;
    const scopedMonthly = sum(d.monthly.filter((r) => inScope(r.area)), (r) => r.month);
    const complete = new Set(months.complete);
    const lagging = new Set(months.lagging);
    const series = [...scopedMonthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, n]) => ({
      month, n,
      status: (month >= d.currentMonth ? "current" : complete.has(month) ? "complete" : lagging.has(month) ? "lagging" : "ramp") as Status,
    }));
    const nameOf = (id: number) => byId.get(id)?.name ?? "";
    return {
      d, det: detail.data, detError: detail.isError, months, series, scopedMonthly, area, setArea,
      scopeName: area === null ? "All of Los Angeles" : nameOf(area),
      inScope, idOf, nameOf, sqMi: (id: number) => byId.get(id)?.sqMi || 1,
    };
  }, [base, detail.data, detail.isError, area]);

  if (live.isPending || shapes.isPending) return <p className="status view-status">Loading the latest LAPD data…</p>;
  if (live.isError || !ctx) {
    return <p className="status view-status">The city's API is not responding right now and there is no saved snapshot yet. Try again later.</p>;
  }

  const scope = (
    <div className="scope">
      <span className="scope__name">{ctx.scopeName}</span>
      {area !== null && <button className="chip" onClick={() => setArea(null)} aria-label="Clear area filter">Clear ×</button>}
    </div>
  );

  return (
    <ChapterShell
      chapters={LIVE_CHAPTERS}
      current={chapter}
      href={(id) => (id === "now" ? "#/" : `#/now/${id}`)}
      onChapter={onChapter}
      chapter={liveChapter(chapter, ctx)}
      scope={scope}
    />
  );
}

// Each chapter returns its story; panels with their own toggles are components.
function liveChapter(id: LiveChapterId, ctx: Ctx): Chapter {
  switch (id) {
    case "now": return Overview(ctx);
    case "trend": return Evolving(ctx);
    case "rising": return Rising(ctx);
    case "where": return Where(ctx);
    case "when": return When(ctx);
    case "what": return What(ctx);
    case "who": return Who(ctx);
    case "quality": return Quality(ctx);
  }
}

// ---------- shared bits ----------

function lastYearWindow(d: LiveResult) {
  const months = monthsBetween(d.window.from, d.window.to);
  return { months, label: monthRange(months[0], months.at(-1)!) };
}

function compareStat(ctx: Ctx) {
  const c = ctx.months.compare;
  if (!c) return { change: null as number | null, label: "", note: "not enough complete months yet" };
  const cur = total(ctx.scopedMonthly, monthsOf(c.from, c.to));
  const prev = total(ctx.scopedMonthly, monthsOf(c.prevFrom, c.prevTo));
  return { change: pctChange(cur, prev), label: `${monthRange(c.from, c.to)} vs ${monthRange(c.prevFrom, c.prevTo)}`, cur, prev };
}

function pending(ctx: Ctx): Chapter {
  return {
    layout: "one",
    lead: ctx.detError ? "This chapter's data could not be loaded from the city's API, and there is no saved snapshot yet." : "Loading this chapter from the city's API…",
    stats: null,
    panels: <p className="status">{ctx.detError ? "Try again later." : "Loading…"}</p>,
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const cityWide = (ctx: Ctx) => (ctx.area === null ? null : <span className="note-chip">all of LA</span>);

function MonthTooltip({ title, lines }: { title: string; lines: string[] }) {
  return <TipBox title={title} lines={lines.filter(Boolean)} />;
}

function Diverging({ rows, onPick, picked, unitLabel }: {
  rows: { key: string; label: string; change: number; cur: number; prev: number; id?: number }[];
  onPick?: (row: { id?: number }) => void;
  picked?: number | null;
  unitLabel: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 20 }}>
        <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v}%`} />
        <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth()} interval={0} />
        <ReferenceLine x={0} stroke="var(--text-2)" />
        <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
          <TipBox title={payload[0].payload.label} lines={[signed(payload[0].payload.change), `${fmt(payload[0].payload.prev)} → ${fmt(payload[0].payload.cur)} ${unitLabel}`, onPick ? "Click to filter" : ""]} />
        ) : null} />
        <Bar dataKey="change" radius={H_BAR} maxBarSize={14} onClick={onPick ? (_, i) => onPick(rows[i]) : undefined} cursor={onPick ? "pointer" : undefined}>
          {rows.map((r) => (
            <Cell key={r.key} fill={r.change > 0 ? UP : DOWN} fillOpacity={picked == null || picked === r.id ? 1 : 0.35} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ---------- 1. Right now ----------

function Overview(ctx: Ctx): Chapter {
  return {
    layout: "overview",
    lead: <>LAPD's latest records. Click an area on the map to filter every chapter; the chapters ask the same questions as the 2020–2023 study.</>,
    stats: <OverviewStats ctx={ctx} />,
    panels: <OverviewPanels ctx={ctx} />,
  };
}

function OverviewStats({ ctx }: { ctx: Ctx }) {
  const { months, label } = lastYearWindow(ctx.d);
  const n = total(ctx.scopedMonthly, months);
  const cmp = compareStat(ctx);
  const against = sorted(sum(ctx.d.against.filter((r) => ctx.inScope(r.area) && r.against), (r) => r.against));
  const againstTotal = against.reduce((s, [, v]) => s + v, 0);
  return (
    <>
      <Stat label="offenses, last 12 months" value={fmt(n)} note={label} />
      <Stat label="vs the same months a year before" value={cmp.change === null ? "–" : signed(cmp.change)} note={cmp.change === null ? cmp.note : cmp.label} />
      <div className="stat">
        <div className="stack" role="img" aria-label={against.map(([a, v]) => `${a} ${pct((v / againstTotal) * 100, 0)}`).join(", ")}>
          {against.map(([a, v]) => <span key={a} style={{ flexGrow: v, background: AGAINST_COLORS[a] ?? "var(--text-2)" }} />)}
        </div>
        <div className="stack__legend">
          {against.map(([a, v]) => <span key={a}><i style={{ background: AGAINST_COLORS[a] ?? "var(--text-2)" }} />{a} <b>{pct((v / againstTotal) * 100, 0)}</b></span>)}
        </div>
        <div className="stat__label">what the offenses target</div>
      </div>
    </>
  );
}

function OverviewPanels({ ctx }: { ctx: Ctx }) {
  const [type, setType] = useState<string | null>(null);
  const [metric, setMetric] = useState<"count" | "density">("count");
  const [hover, setHover] = useState<number | null>(null);
  const d = ctx.d;
  const types = sorted(sum(d.types.filter((r) => ctx.inScope(r.area)), (r) => r.type)).map(([t, n]) => ({ type: t, n }));
  const typeTotal = types.reduce((s, t) => s + t.n, 0);
  const topTypes = types.slice(0, 8);
  const maxType = topTypes[0]?.n ?? 1;
  const perArea = new Map<number, number>();
  for (const r of d.types) {
    if (type && r.type !== type) continue;
    const id = ctx.idOf(r.area);
    if (id !== undefined) perArea.set(id, (perArea.get(id) ?? 0) + r.n);
  }
  if (metric === "density") for (const [id, n] of perArea) perArea.set(id, n / ctx.sqMi(id));
  const nice = (t: string) => statuteLabel(t).label || prettyType(t);
  const legend = `${type ? nice(type) : "Offenses"}${metric === "density" ? " per sq mi" : ""}, last 12 months`;

  return (
    <>
      <Panel
        className="ov__map"
        title="Where"
        subtitle={type ? <>Showing <b>{shorten(nice(type), 36)}</b> · <button className="link-btn" onClick={() => setType(null)}>all offenses</button></> : "Click an area to filter"}
        actions={<Segmented label="Map metric" value={metric} onChange={setMetric} options={[{ value: "count", label: "Total" }, { value: "density", label: "Per sq mi" }]} />}
        table={{ columns: ["Area", metric === "count" ? "Offenses" : "Per sq mi"], rows: [...perArea.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => [ctx.nameOf(id), Math.round(v)]) }}
      >
        <ChoroplethMap values={perArea} format={fmt} legend={legend} nameOf={ctx.nameOf} active={hover} onActive={setHover} selected={ctx.area} onSelect={ctx.setArea} />
      </Panel>
      <Panel
        className="ov__trend"
        title="Offenses per month"
        subtitle="Grey: the new records system was still filling up. Light: months still filling in."
        table={{ columns: ["Month", "Offenses", "Note"], rows: ctx.series.map((m) => [monthLabel(m.month), m.n, STATUS_NOTE[m.status]]) }}
      >
        <MonthlyBars series={ctx.series} />
      </Panel>
      <Panel
        className="ov__types"
        title="Top offenses"
        subtitle="Click one to map it"
        table={{ columns: ["Offense", "Statute", "Count", "Share"], rows: types.map((t) => [nice(t.type), t.type, t.n, pct((t.n / typeTotal) * 100)]) }}
      >
        <ol className="rank">
          {topTypes.map((t) => (
            <li key={t.type}>
              <button className={`rank__row${type === t.type ? " rank__row--on" : ""}`} aria-pressed={type === t.type} onClick={() => setType(type === t.type ? null : t.type)} title={t.type}>
                <span className="rank__label">{nice(t.type)}</span>
                <span className="rank__bar"><span style={{ width: `${(t.n / maxType) * 100}%` }} /></span>
                <span className="rank__value">{fmt(t.n)}</span>
              </button>
            </li>
          ))}
        </ol>
      </Panel>
    </>
  );
}

function MonthlyBars({ series, overlay, overlayName }: { series: (Ctx["series"][number] & { line?: number | null })[]; overlay?: boolean; overlayName?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
        {GRID}
        <XAxis dataKey="month" {...AXIS} interval={0} tickFormatter={(m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "")} />
        <YAxis {...AXIS} width={44} tickFormatter={compact} />
        <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
          <MonthTooltip title={monthLabel(payload[0].payload.month)} lines={[
            `${fmt(payload[0].payload.n)} offenses`,
            STATUS_NOTE[payload[0].payload.status as Status],
            overlay && payload[0].payload.line != null ? `${overlayName}: ${fmt(payload[0].payload.line)}` : "",
          ]} />
        ) : null} />
        <Bar dataKey="n" radius={[3, 3, 0, 0]}>
          {series.map((m) => <Cell key={m.month} fill={STATUS_FILL[m.status]} />)}
        </Bar>
        {overlay && <Line dataKey="line" stroke="var(--s2)" strokeWidth={2.5} dot={false} connectNulls={false} isAnimationActive={false} />}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

// ---------- 2. How crime is evolving ----------

type Smooth = "roll3" | "linear" | "trend";

function Evolving(ctx: Ctx): Chapter {
  const complete = ctx.series.filter((m) => m.status === "complete");
  const values = complete.map((m) => m.n);
  const fit = values.length >= 3 ? linearFit(values) : null;
  const slopePct = fit ? (fit.slope / fit.mean) * 100 : null;
  const cmp = compareStat(ctx);
  const direction = slopePct === null ? "" : Math.abs(slopePct) < 0.15 ? "essentially flat" : slopePct > 0 ? "slowly rising" : "slowly falling";
  const first = complete[0]?.month;
  return {
    layout: "top-two",
    lead: fit && first ? (
      <>Since {monthLabel(first)}, when the new system's numbers settled, {ctx.area === null ? "LA has" : `${ctx.scopeName} has`} recorded about {fmt(fit.mean)} offenses a month. The straight-line trend is {direction}: {fit.slope > 0 ? "+" : "−"}{fmt(Math.abs(fit.slope))} a month ({slopePct!.toFixed(2)}% of the average).{cmp.change !== null && <> Comparing the same months, {monthRange(ctx.months.compare!.from, ctx.months.compare!.to)} had {Math.abs(cmp.change).toFixed(1)}% {cmp.change < 0 ? "fewer" : "more"} offenses than a year before.</>}</>
    ) : <>Not enough complete months yet to read a trend.</>,
    stats: (
      <>
        <Stat label="trend per month, straight line" value={fit ? `${fit.slope > 0 ? "+" : "−"}${fmt(Math.abs(fit.slope))}` : "–"} note={slopePct === null ? "" : `${slopePct.toFixed(2)}% of the monthly average`} />
        <Stat label="same months, one year apart" value={cmp.change === null ? "–" : signed(cmp.change)} note={cmp.change === null ? cmp.note : cmp.label} />
      </>
    ),
    panels: <EvolvingPanels ctx={ctx} />,
  };
}

function EvolvingPanels({ ctx }: { ctx: Ctx }) {
  const [smooth, setSmooth] = useState<Smooth>("roll3");
  const complete = ctx.series.filter((m) => m.status === "complete");
  const values = complete.map((m) => m.n);
  const fit = values.length >= 3 ? linearFit(values) : null;
  const roll = rolling(values, 3);
  const dec = decompose(complete);
  const lineOf = new Map<string, number | null>(complete.map((m, i) => [
    m.month,
    smooth === "roll3" ? roll[i] : smooth === "linear" ? fit?.at(i) ?? null : dec?.trend[i] ?? null,
  ]));
  const series = ctx.series.map((m) => ({ ...m, line: lineOf.get(m.month) ?? null }));
  const smoothName = { roll3: "3-month average", linear: "Straight-line trend", trend: "Long-term trend" }[smooth];

  // Year over year: each complete month against the same month a year before.
  const byMonth = new Map(ctx.series.map((m) => [m.month, m]));
  const yoy = complete.flatMap((m) => {
    const prevKey = `${Number(m.month.slice(0, 4)) - 1}${m.month.slice(4)}`;
    const prev = byMonth.get(prevKey);
    if (!prev || prev.status !== "complete") return [];
    return [{ month: m.month, change: pctChange(m.n, prev.n) ?? 0, n: m.n, prev: prev.n }];
  });

  // Seasonality: a real decomposition once there are two full years; until then, a rough profile.
  const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1);
  const profile = dec
    ? dec.seasonal.map((s) => ({ month: s.month, value: (s.value / mean) * 100 }))
    : Array.from({ length: 12 }, (_, i) => {
      const xs = complete.filter((m) => Number(m.month.slice(5, 7)) === i + 1).map((m) => m.n);
      return { month: i + 1, value: xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length / mean - 1) * 100 : 0 };
    });
  const missing = MIN_MONTHS_FOR_SEASON - complete.length;
  const ready = complete.length ? monthLabel(addMonth(complete.at(-1)!.month, missing + 2)) : "";

  return (
    <>
      <Panel
        className="tt__top"
        title="Offenses per month"
        subtitle={<span className="legend"><span><i style={{ background: "var(--s1)" }} />Complete months</span><span><i style={{ background: "var(--axis)" }} />System ramp-up</span><span><i style={{ background: "var(--s1-faint)" }} />Still filling in</span><span><i style={{ background: "var(--s2)" }} />{smoothName}</span></span>}
        actions={<Segmented label="Trend line" value={smooth} onChange={setSmooth} options={[
          { value: "roll3", label: "3-month avg" },
          { value: "linear", label: "Straight line" },
          { value: "trend", label: "Long-term", disabled: !dec },
        ]} />}
        table={{ columns: ["Month", "Offenses", smoothName, "Note"], rows: series.map((m) => [monthLabel(m.month), m.n, m.line == null ? "–" : Math.round(m.line), STATUS_NOTE[m.status]]) }}
      >
        <MonthlyBars series={series} overlay overlayName={smoothName} />
      </Panel>
      <Panel
        title="Same month, one year before"
        subtitle="Change against the same calendar month a year earlier"
        table={{ columns: ["Month", "Change", "Offenses", "A year before"], rows: yoy.map((r) => [monthLabel(r.month), signed(r.change), r.n, r.prev]) }}
      >
        {yoy.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={yoy} margin={{ top: 8, right: 4, left: 0 }}>
              {GRID}
              <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => MONTHS[Number(m.slice(5, 7)) - 1].slice(0, 1)} interval={0} />
              <YAxis {...AXIS} width={44} tickFormatter={(v: number) => `${v}%`} />
              <ReferenceLine y={0} stroke="var(--text-2)" />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={monthLabel(payload[0].payload.month)} lines={[signed(payload[0].payload.change), `${fmt(payload[0].payload.prev)} → ${fmt(payload[0].payload.n)}`]} />
              ) : null} />
              <Bar dataKey="change" radius={[2, 2, 2, 2]} maxBarSize={28}>
                {yoy.map((r) => <Cell key={r.month} fill={r.change > 0 ? UP : DOWN} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : <p className="status">Needs a complete month and the same month a year before.</p>}
      </Panel>
      <Panel
        title="Seasonal pattern"
        subtitle={dec
          ? `Seasonal decomposition: each month above or below the trend, as % of the average`
          : `Rough profile: ${complete.length} complete months. The full decomposition needs ${MIN_MONTHS_FOR_SEASON} and turns on around ${ready}.`}
        table={{ columns: ["Month", "% vs average"], rows: profile.map((p) => [MONTHS[p.month - 1], signed(p.value)]) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={profile} margin={{ top: 8, right: 4, left: 0 }}>
            {GRID}
            <XAxis dataKey="month" {...AXIS} tickFormatter={(m: number) => MONTHS[m - 1].slice(0, 1)} interval={0} />
            <YAxis {...AXIS} width={44} tickFormatter={(v: number) => `${v}%`} />
            <ReferenceLine y={0} stroke="var(--text-2)" />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={MONTHS[payload[0].payload.month - 1]} lines={[`${signed(payload[0].payload.value)} vs the average month`]} />
            ) : null} />
            <Bar dataKey="value" radius={[2, 2, 2, 2]} maxBarSize={28}>
              {profile.map((p) => <Cell key={p.month} fill={p.value > 0 ? UP : DOWN} fillOpacity={dec ? 1 : 0.6} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    </>
  );
}

const addMonth = (ym: string, k: number) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1));
  return d.toISOString().slice(0, 7);
};

// ---------- 3. What is rising and falling ----------

function categoryChanges(ctx: Ctx, det: LiveDetailResult) {
  const minCases = ctx.area === null ? 200 : 40;
  const cur = sum(det.codes.filter((r) => ctx.inScope(r.area)).map((r) => ({ code: r.code, n: r.cur })), (r) => r.code);
  const prev = sum(det.codes.filter((r) => ctx.inScope(r.area)).map((r) => ({ code: r.code, n: r.prev })), (r) => r.code);
  const all = [...new Set([...cur.keys(), ...prev.keys()])].map((code) => ({
    key: code, label: codeName(code), cur: cur.get(code) ?? 0, prev: prev.get(code) ?? 0,
    change: pctChange(cur.get(code) ?? 0, prev.get(code) ?? 0),
  }));
  const valid = all.filter((r) => r.change !== null && r.cur + r.prev >= minCases && r.key) as (typeof all[number] & { change: number })[];
  return { valid: valid.sort((a, b) => b.change - a.change), minCases, excluded: all.length - valid.length };
}

function Rising(ctx: Ctx): Chapter {
  const det = ctx.det;
  if (!det) return pending(ctx);
  const c = ctx.months.compare;
  if (!c) return { layout: "one", lead: "There are not yet two complete years of comparable months.", stats: null, panels: null };
  const { valid, minCases } = categoryChanges(ctx, det);
  const up = valid.filter((r) => r.change > 0);
  const down = valid.filter((r) => r.change < 0);
  return {
    layout: "two",
    lead: <>Comparing {monthRange(c.from, c.to)} with the same months of {c.prevFrom.slice(0, 4)}{ctx.area !== null && <> in {ctx.scopeName}</>}: {up[0] ? <>{up[0].label.toLowerCase()} grew the most ({signed(up[0].change, 0)})</> : "nothing grew"}{down.at(-1) ? <> and {down.at(-1)!.label.toLowerCase()} fell the most ({signed(down.at(-1)!.change, 0)})</> : null}. Categories with fewer than {minCases} cases are left out: as the course notebook found, tiny counts give extreme percentages.</>,
    stats: (
      <>
        <Stat label="offense categories rising" value={String(up.length)} note={`${down.length} falling`} />
        <Stat label="biggest rise among the 10 largest" value={(() => {
          const big = [...valid].sort((a, b) => b.cur - a.cur).slice(0, 10).sort((a, b) => b.change - a.change)[0];
          return big ? signed(big.change, 0) : "–";
        })()} note={[...valid].sort((a, b) => b.cur - a.cur).slice(0, 10).sort((a, b) => b.change - a.change)[0]?.label} />
      </>
    ),
    panels: <RisingPanels ctx={ctx} det={det} />,
  };
}

function RisingPanels({ ctx, det }: { ctx: Ctx; det: LiveDetailResult }) {
  const c = ctx.months.compare!;
  const { valid } = categoryChanges(ctx, det);
  const shown = valid.length > 16 ? [...valid.slice(0, 8), ...valid.slice(-8)] : valid;
  const curMonths = monthsOf(c.from, c.to);
  const prevMonths = monthsOf(c.prevFrom, c.prevTo);
  const areas = [...new Set(ctx.d.monthly.map((r) => ctx.idOf(r.area)).filter((x): x is number => x !== undefined))].map((id) => {
    const rows = ctx.d.monthly.filter((r) => ctx.idOf(r.area) === id);
    const m = sum(rows, (r) => r.month);
    const cur = total(m, curMonths);
    const prev = total(m, prevMonths);
    return { key: String(id), id, label: ctx.nameOf(id), cur, prev, change: pctChange(cur, prev) ?? 0 };
  }).sort((a, b) => b.change - a.change);

  return (
    <>
      <Panel
        title="Offense categories"
        subtitle={`${monthRange(c.from, c.to)} vs ${monthRange(c.prevFrom, c.prevTo)}${valid.length > 16 ? " · 8 biggest rises and falls" : ""}`}
        table={{ columns: ["Category", "Change", c.prevFrom.slice(0, 4), c.from.slice(0, 4)], rows: valid.map((r) => [r.label, signed(r.change), r.prev, r.cur]) }}
      >
        <Diverging rows={shown} unitLabel="offenses" />
      </Panel>
      <Panel
        title="Areas"
        subtitle="Click an area to filter"
        table={{ columns: ["Area", "Change", c.prevFrom.slice(0, 4), c.from.slice(0, 4)], rows: areas.map((r) => [r.label, signed(r.change), r.prev, r.cur]) }}
      >
        <Diverging rows={areas} unitLabel="offenses" picked={ctx.area} onPick={(r) => ctx.setArea(r.id === ctx.area ? null : r.id ?? null)} />
      </Panel>
    </>
  );
}

// ---------- 4. Where it happens ----------

type WhereMetric = "change" | "density" | "count";

function Where(ctx: Ctx): Chapter {
  const det = ctx.det;
  const premises = det ? sorted(sum(det.premises.filter((r) => ctx.inScope(r.area)), (r) => r.premise)) : [];
  const premTotal = premises.reduce((s, [, n]) => s + n, 0);
  const { months } = lastYearWindow(ctx.d);
  const perArea = new Map<number, number>();
  for (const r of ctx.d.monthly) {
    const id = ctx.idOf(r.area);
    if (id !== undefined && months.includes(r.month)) perArea.set(id, (perArea.get(id) ?? 0) + r.n);
  }
  const densest = [...perArea.entries()].map(([id, n]) => [id, n / ctx.sqMi(id)] as const).sort((a, b) => b[1] - a[1])[0];
  return {
    layout: "two",
    lead: <>{premises[0] ? <>{ctx.area === null ? "Across LA" : `In ${ctx.scopeName}`}, the most common place is {premises[0][0].toLowerCase()} ({pct((premises[0][1] / premTotal) * 100, 0)} of offenses with a known place), followed by {premises[1]?.[0].toLowerCase()} and {premises[2]?.[0].toLowerCase()}. </> : null}Color the map by the change against last year, by density or by total, and click an area to filter.</>,
    stats: (
      <>
        <Stat label="most offenses per sq mi" value={densest ? ctx.nameOf(densest[0]) : "–"} note={densest ? `${fmt(densest[1])} per sq mi, last 12 months` : ""} />
        <Stat label="offenses on the street or sidewalk" value={premTotal ? pct((premises.filter(([p]) => /street|sidewalk|highway|alley/i.test(p)).reduce((s, [, n]) => s + n, 0) / premTotal) * 100, 0) : "–"} />
      </>
    ),
    panels: <WherePanels ctx={ctx} premises={premises} premTotal={premTotal} />,
  };
}

function WherePanels({ ctx, premises, premTotal }: { ctx: Ctx; premises: [string, number][]; premTotal: number }) {
  const [metric, setMetric] = useState<WhereMetric>(ctx.months.compare ? "change" : "density");
  const [hover, setHover] = useState<number | null>(null);
  const c = ctx.months.compare;
  const { months } = lastYearWindow(ctx.d);
  const values = new Map<number, number>();
  const tip = new Map<number, string>();
  const ids = [...new Set(ctx.d.monthly.map((r) => ctx.idOf(r.area)).filter((x): x is number => x !== undefined))];
  for (const id of ids) {
    const m = sum(ctx.d.monthly.filter((r) => ctx.idOf(r.area) === id), (r) => r.month);
    const last12 = total(m, months);
    if (metric === "change" && c) {
      const cur = total(m, monthsOf(c.from, c.to));
      const prev = total(m, monthsOf(c.prevFrom, c.prevTo));
      values.set(id, pctChange(cur, prev) ?? 0);
      tip.set(id, `${fmt(prev)} → ${fmt(cur)} (${monthRange(c.from, c.to)} vs a year before)`);
    } else {
      values.set(id, metric === "density" ? last12 / ctx.sqMi(id) : last12);
      tip.set(id, `${fmt(last12)} offenses in the last 12 months`);
    }
  }
  const format = (v: number) => (metric === "change" ? signed(v) : fmt(v));
  const legend = { change: "Change vs the same months a year before", density: "Offenses per sq mi, last 12 months", count: "Offenses, last 12 months" }[metric];
  const top = premises.slice(0, 10);
  const max = top[0]?.[1] ?? 1;
  return (
    <>
      <Panel
        title="The 21 LAPD areas"
        actions={<Segmented label="Color the map by" value={metric} onChange={setMetric} options={[{ value: "change", label: "Change", disabled: !c }, { value: "density", label: "Per sq mi" }, { value: "count", label: "Total" }]} />}
        table={{ columns: ["Area", legend], rows: [...values.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => [ctx.nameOf(id), format(v)]) }}
      >
        <ChoroplethMap values={values} format={format} legend={legend} nameOf={ctx.nameOf} active={hover} onActive={setHover} selected={ctx.area} onSelect={ctx.setArea} tipLines={(id) => [tip.get(id) ?? ""]} diverging={metric === "change"} />
      </Panel>
      <Panel
        title="Places"
        subtitle="Type of place, last 12 months"
        table={{ columns: ["Place", "Offenses", "Share"], rows: premises.map(([p, n]) => [p, n, pct((n / premTotal) * 100)]) }}
      >
        {premises.length ? (
          <ol className="rank">
            {top.map(([p, n]) => (
              <li key={p}>
                <div className="rank__row rank__row--static" title={p}>
                  <span className="rank__label">{p}</span>
                  <span className="rank__bar"><span style={{ width: `${(n / max) * 100}%` }} /></span>
                  <span className="rank__value">{pct((n / premTotal) * 100, 1)}</span>
                </div>
              </li>
            ))}
          </ol>
        ) : <p className="status">{ctx.detError ? "Could not load the places." : "Loading…"}</p>}
      </Panel>
    </>
  );
}

// ---------- 5. When it happens ----------

function When(ctx: Ctx): Chapter {
  const det = ctx.det;
  if (!det) return pending(ctx);
  // The API counts weekdays from Sunday (0); the heatmap starts on Monday.
  const cells = new Map<string, number>();
  for (const r of det.hours) {
    if (!ctx.inScope(r.area)) continue;
    const k = `${(r.dow + 6) % 7}-${r.hour}`;
    cells.set(k, (cells.get(k) ?? 0) + r.n);
  }
  const heat = [...cells.entries()].map(([k, n]) => ({ day: Number(k.split("-")[0]), hour: Number(k.split("-")[1]), n }));
  const peak = heat.reduce((a, b) => (b.n > a.n ? b : a), heat[0] ?? { day: 0, hour: 0, n: 0 });
  const byDay = Array.from({ length: 7 }, (_, d) => heat.filter((c) => c.day === d).reduce((s, c) => s + c.n, 0));
  const busiestDay = byDay.indexOf(Math.max(...byDay));
  const quietDay = byDay.indexOf(Math.min(...byDay));
  const evening = heat.filter((c) => c.hour >= 15 && c.hour <= 22).reduce((s, c) => s + c.n, 0);
  const all = heat.reduce((s, c) => s + c.n, 0);
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  const complete = ctx.series.filter((m) => m.status === "complete");
  const profile = Array.from({ length: 12 }, (_, i) => {
    const xs = complete.filter((m) => Number(m.month.slice(5, 7)) === i + 1).map((m) => m.n);
    return { month: i + 1, avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0, years: xs.length };
  });
  const withData = profile.filter((p) => p.years);
  const top = withData.reduce((a, b) => (b.avg > a.avg ? b : a), withData[0]);
  const low = withData.reduce((a, b) => (b.avg < a.avg ? b : a), withData[0]);

  return {
    layout: "stack",
    lead: <>{pct((evening / (all || 1)) * 100, 0)} of offenses with a real time happen between 3 PM and 11 PM; the quietest hours are before dawn. {days[busiestDay]} is the busiest day and {days[quietDay]} the quietest. Times of exactly 00:00 and 12:00 are left out, because they are mostly defaults (see the last chapter).</>,
    stats: (
      <>
        <Stat label="busiest hour of the week" value={`${days[peak.day].slice(0, 3)} ${String(peak.hour).padStart(2, "0")}:00`} note={`${fmt(peak.n)} offenses in the last 12 months`} />
        {top && low && <Stat label="busiest and quietest month" value={`${MONTHS[top.month - 1]} / ${MONTHS[low.month - 1]}`} note={`${Math.round((top.avg / low.avg - 1) * 100)}% apart, complete months only`} />}
      </>
    ),
    panels: (
      <>
        <Panel title="Offenses by weekday and hour" subtitle="Last 12 months" table={{ columns: ["Weekday", "Hour", "Offenses"], rows: heat.sort((a, b) => a.day - b.day || a.hour - b.hour).map((c) => [WEEKDAYS[c.day], c.hour, c.n]) }}>
          <Heatmap cells={heat} unit="offenses" />
        </Panel>
        <Panel title="Average offenses per calendar month" subtitle={`Complete months since ${complete[0] ? monthLabel(complete[0].month) : "–"}; some months have one year of data, others two`} table={{ columns: ["Month", "Average offenses", "Years"], rows: profile.map((m) => [MONTHS[m.month - 1], Math.round(m.avg), m.years]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={profile} margin={{ top: 8, right: 4, left: 0 }}>
              {GRID}
              <XAxis dataKey="month" {...AXIS} tickFormatter={(m: number) => MONTHS[m - 1]} interval={0} />
              <YAxis {...AXIS} width={44} tickFormatter={compact} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={MONTHS[payload[0].payload.month - 1]} lines={[`${fmt(payload[0].payload.avg)} offenses on average`, `${payload[0].payload.years} year(s) of data`]} />
              ) : null} />
              <Bar dataKey="avg" fill="var(--s1)" radius={[3, 3, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </>
    ),
  };
}

// ---------- 6. What crimes ----------

function What(ctx: Ctx): Chapter {
  const det = ctx.det;
  if (!det) return pending(ctx);
  const cats = sorted(sum(det.codes.filter((r) => ctx.inScope(r.area)), (r) => r.code)).filter(([, n]) => n > 0);
  const all = cats.reduce((s, [, n]) => s + n, 0);
  let acc = 0;
  const rows = cats.map(([code, n]) => {
    acc += n;
    return { code, label: codeName(code), n, cum: (acc / all) * 100 };
  });
  const for80 = rows.findIndex((r) => r.cum >= 80) + 1;
  const q = det.areaQuality.filter((r) => ctx.inScope(r.area));
  const qn = q.reduce((s, r) => s + r.n, 0);
  const firearm = q.reduce((s, r) => s + r.firearm, 0);
  const report = det.report.filter((r) => r.n >= 100 && r.median !== null && r.code).sort((a, b) => (b.median! - a.median!) || ((b.mean ?? 0) - (a.mean ?? 0)));
  const slow = report.slice(0, 10).map((r) => ({ ...r, label: codeName(r.code) }));
  const top = rows.slice(0, 14);
  return {
    layout: "two",
    lead: <>Offenses are concentrated: {for80} of {rows.length} NIBRS categories make up 80% of them. {cap(rows.slice(0, 3).map((r) => r.label.toLowerCase()).join(", "))} lead. Most offenses are reported the same day, but {slow[0]?.label.toLowerCase()} and {slow[1]?.label.toLowerCase()} take {slow[0]?.median} and {slow[1]?.median} days at the median, because victims find out late.</>,
    stats: (
      <>
        <Stat label={`of ${rows.length} categories make up 80% of offenses`} value={String(for80)} />
        <Stat label="involved a firearm" value={qn ? pct((firearm / qn) * 100, 1) : "–"} note="handgun, rifle or other firearm recorded" />
      </>
    ),
    panels: (
      <>
        <Panel title="Most frequent offense categories" subtitle="Last 12 months" table={{ columns: ["Category", "Offenses", "Cumulative %"], rows: rows.map((r) => [r.label, r.n, pct(r.cum)]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top} layout="vertical" margin={{ left: 4, right: 16 }}>
              <XAxis type="number" {...AXIS} tickFormatter={compact} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth()} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={payload[0].payload.label} lines={[`${fmt(payload[0].payload.n)} offenses`, `cumulative ${pct(payload[0].payload.cum)}`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={H_BAR} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title={<>Slowest offenses to report {cityWide(ctx)}</>} subtitle="Median days between the offense and the report" table={{ columns: ["Category", "Median days", "Mean days", "Offenses"], rows: report.map((r) => [codeName(r.code), r.median ?? "–", r.mean === null ? "–" : r.mean.toFixed(1), r.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={slow} layout="vertical" margin={{ left: 4, right: 16 }}>
              <XAxis type="number" {...AXIS} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth()} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={payload[0].payload.label} lines={[`median ${payload[0].payload.median} days`, `mean ${Number(payload[0].payload.mean).toFixed(1)} days`, `${fmt(payload[0].payload.n)} offenses`]} />
              ) : null} />
              <Bar dataKey="median" fill="var(--s1)" radius={H_BAR} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </>
    ),
  };
}

// ---------- 7. Who the victims are ----------

function Who(ctx: Ctx): Chapter {
  const det = ctx.det;
  if (!det) return pending(ctx);
  const v = det.victims;
  const ages = new Map<number, number>();
  let noAge = 0;
  for (const r of v.ages) {
    if (!ctx.inScope(r.area)) continue;
    if (r.age === null || r.age < 1 || r.age > 99) noAge += r.n;
    else ages.set(r.age, (ages.get(r.age) ?? 0) + r.n);
  }
  const hist = [...ages.entries()].sort((a, b) => a[0] - b[0]).map(([age, n]) => ({ age, n }));
  const median = medianOfHistogram(hist.map((h) => ({ v: h.age, n: h.n })));
  const known = hist.reduce((s, h) => s + h.n, 0);
  const adults = hist.filter((h) => h.age >= 18 && h.age <= 64).reduce((s, h) => s + h.n, 0);
  const sexes = sum(v.sexes.filter((r) => ctx.inScope(r.area)), (r) => r.sex);
  const f = sexes.get("F") ?? 0;
  const m = sexes.get("M") ?? 0;
  const types = sorted(sum(v.types.filter((r) => ctx.inScope(r.area)), (r) => r.type));
  const typeTotal = types.reduce((s, [, n]) => s + n, 0);
  const people = types.find(([t]) => t === "Person")?.[1] ?? 0;
  const descents = sorted(sum(v.descents.filter((r) => ctx.inScope(r.area)), (r) => r.descent));
  const descTotal = descents.reduce((s, [, n]) => s + n, 0);
  const byOffense = v.byOffense.map((r) => ({ ...r, ...statuteLabel(r.type), pctFemale: r.female + r.male ? (r.female / (r.female + r.male)) * 100 : null, pctNoAge: (r.noAge / r.n) * 100 }));
  const ipv = byOffense.find((r) => /intimate partner|ipv/i.test(r.label));

  return {
    layout: "two",
    lead: <>Victims are adults across the board, with a median age of {median ?? "–"}. {pct((f / ((f + m) || 1)) * 100, 0)} of victims with a recorded sex are women, but that changes by offense{ipv ? <>: they are {pct(ipv.pctFemale ?? 0, 0)} of the victims of intimate partner violence</> : null}. Not every victim is a person: {pct(((typeTotal - people) / (typeTotal || 1)) * 100, 0)} are businesses, the public or government.</>,
    stats: (
      <>
        <Stat label="median victim age" value={String(median ?? "–")} note={`${pct((adults / (known || 1)) * 100)} are 18–64; ${fmt(noAge)} without a usable age`} />
        <Stat label="of victims with a recorded sex are women" value={pct((f / ((f + m) || 1)) * 100, 0)} />
        <Stat label="largest group by descent" value={descents[0] ? pct((descents[0][1] / descTotal) * 100, 0) : "–"} note={descents[0] ? `${descents[0][0]}; then ${descents[1]?.[0]} ${pct(((descents[1]?.[1] ?? 0) / descTotal) * 100, 0)}` : ""} />
      </>
    ),
    panels: (
      <>
        <Panel title="Victim age" subtitle="People with a known age, last 12 months" table={{ columns: ["Age", "Victims"], rows: hist.map((h) => [h.age, h.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hist} margin={{ top: 8, right: 4, left: 0 }} barCategoryGap={1}>
              {GRID}
              <XAxis dataKey="age" {...AXIS} interval={9} />
              <YAxis {...AXIS} width={44} tickFormatter={compact} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={`Age ${payload[0].payload.age}`} lines={[`${fmt(payload[0].payload.n)} victims`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title={<>Victims of the most common offenses {cityWide(ctx)}</>} table={{ columns: ["Offense", "Victims", "Median age", "% female (of M/F)", "% age unknown"], rows: byOffense.map((r) => [r.label, r.n, r.medianAge ?? "–", r.pctFemale === null ? "–" : pct(r.pctFemale), pct(r.pctNoAge)]) }}>
          <div className="table-wrap">
            <table className="mini-table">
              <thead><tr><th>Offense</th><th>Median age</th><th>% female</th><th>Age unknown</th></tr></thead>
              <tbody>
                {byOffense.map((r) => (
                  <tr key={r.type}>
                    <td title={r.type}>{shorten(r.label, narrow() ? 20 : 34)}</td>
                    <td>{r.medianAge ?? "–"}</td>
                    <td><Meter value={r.pctFemale} /></td>
                    <td><Meter value={r.pctNoAge} muted /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </>
    ),
  };
}

function Meter({ value, muted }: { value: number | null; muted?: boolean }) {
  if (value == null) return <span>–</span>;
  return (
    <span className="meter">
      <span className="meter__track"><span className={`meter__fill${muted ? " meter__fill--muted" : ""}`} style={{ width: `${value}%` }} /></span>
      <span className="meter__value">{Math.round(value)}%</span>
    </span>
  );
}

// ---------- 8. What the data gets wrong ----------

function Quality(ctx: Ctx): Chapter {
  const det = ctx.det;
  if (!det) return pending(ctx);
  const dom = sum(det.days.filter((r) => ctx.inScope(r.area)).map((r) => ({ d: String(r.day), n: r.n })), (r) => r.d);
  const days = Array.from({ length: 31 }, (_, i) => ({ day: i + 1, n: dom.get(String(i + 1)) ?? 0 }));
  const rest = days.filter((x) => x.day > 1 && x.day <= 28);
  const restAvg = rest.reduce((s, x) => s + x.n, 0) / rest.length;
  const day1Pct = (days[0].n / restAvg - 1) * 100;

  const q = det.areaQuality.filter((r) => ctx.inScope(r.area));
  const qs = (k: "n" | "late" | "t0000" | "t0001" | "t1200" | "t1201") => q.reduce((s, r) => s + r[k], 0);
  const n = qs("n");
  const back = det.backfilled.filter((r) => ctx.inScope(r.area));
  const backN = back.reduce((s, r) => s + r.n, 0);
  const oldest = back.map((r) => r.first).filter((x): x is string => !!x).sort()[0];
  const ramp = ctx.series.filter((m) => m.status === "ramp");
  const completeAvg = ctx.series.filter((m) => m.status === "complete").reduce((s, m) => s + m.n, 0) / (ctx.months.complete.length || 1);
  const lag = ctx.series.filter((m) => m.status === "lagging");
  const day1Types = sum(det.codes.filter((r) => ctx.inScope(r.area)).map((r) => ({ c: r.code, n: r.day1 })), (r) => r.c);
  const typeTotals = sum(det.codes.filter((r) => ctx.inScope(r.area)), (r) => r.code);
  const worstDay1 = [...day1Types.entries()].filter(([c]) => (typeTotals.get(c) ?? 0) >= (ctx.area === null ? 500 : 100))
    .map(([c, d1]) => ({ c, pct: (d1 / (typeTotals.get(c) ?? 1)) * 100 })).sort((a, b) => b.pct - a.pct)[0];

  const checks: { label: string; value: string; note: string }[] = [
    { label: "Offenses timed at exactly 00:00", value: fmt(qs("t0000")), note: `against ${fmt(qs("t0001"))} at 00:01: midnight is a default time` },
    { label: "Offenses timed at exactly 12:00", value: fmt(qs("t1200")), note: `against ${fmt(qs("t1201"))} at 12:01: noon is a default time too` },
    { label: "Dated on the 1st of the month", value: signed(day1Pct, 0), note: worstDay1 ? `vs an average day; ${pct(worstDay1.pct, 0)} of ${codeName(worstDay1.c).toLowerCase()} falls on the 1st (expected ~3.3%)` : "vs an average day" },
    { label: "Reported more than 30 days later", value: pct((qs("late") / (n || 1)) * 100, 1), note: "so the latest months keep growing after they end" },
    ...(lag.length ? [{ label: `${lag.map((m) => monthLabel(m.month)).join(", ")} so far`, value: pct((lag[0].n / (completeAvg || 1)) * 100, 0), note: "of a typical month: still filling in, left out of trends" }] : []),
    ...(ramp.length ? [{ label: `${monthRange(ramp[0].month, ramp.at(-1)!.month)}, average month`, value: pct(((ramp.reduce((s, m) => s + m.n, 0) / ramp.length) / (completeAvg || 1)) * 100, 0), note: "of a typical month: LAPD's new records system was filling up" }] : []),
    { label: "Records dated before March 2024", value: fmt(backN), note: oldest ? `entered later into the new system; the oldest is from ${oldest.slice(0, 4)}` : "entered later into the new system" },
  ];

  return {
    layout: "two",
    lead: <>Like the 2020–2023 data, today's records have default values that look like real patterns. The 1st of the month has {Math.round(day1Pct)}% more offenses than an average day, and 00:00 and 12:00 stand out as times. The new system also has edges: its first months are incomplete and the latest month is always still filling in, so trends here use complete months only.</>,
    stats: (
      <>
        <Stat label="more offenses on the 1st than an average day" value={signed(day1Pct, 0)} />
        <Stat label="offenses timed at exactly 00:00" value={fmt(qs("t0000"))} note={`against ${fmt(qs("t0001"))} at 00:01`} />
      </>
    ),
    panels: (
      <>
        <Panel title="Offenses by day of the month" subtitle="Last 12 months. Days 29–31 are lower only because not every month has them" table={{ columns: ["Day", "Offenses"], rows: days.map((x) => [x.day, x.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 8, right: 4, left: 0 }}>
              {GRID}
              <XAxis dataKey="day" {...AXIS} interval={4} />
              <YAxis {...AXIS} width={44} tickFormatter={compact} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={`Day ${payload[0].payload.day}`} lines={[`${fmt(payload[0].payload.n)} offenses`]} />
              ) : null} />
              <Bar dataKey="n" radius={[3, 3, 0, 0]}>
                {days.map((x) => <Cell key={x.day} fill={x.day === 1 ? "var(--s2)" : "var(--s1)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Checks on the live data" subtitle="Last 12 months unless noted" table={{ columns: ["Check", "Value", "What it means"], rows: checks.map((c) => [c.label, c.value, c.note]) }}>
          <ul className="checks">
            {checks.map((c) => (
              <li key={c.label}>
                <span className="checks__value">{c.value}</span>
                <span className="checks__text"><b>{c.label}</b><span>{c.note}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      </>
    ),
  };
}
