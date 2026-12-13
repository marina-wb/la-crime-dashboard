import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChoroplethMap } from "../components/ChoroplethMap";
import { TipBox } from "../components/ChartTooltip";
import { Panel, Segmented, Stat } from "../components/Panel";
import { areaKey, shortName } from "../lib/areas";
import { useAreaShapes, useLive } from "../lib/data";
import { fmt, monthLabel, pct, prettyType, shorten } from "../lib/format";

type MapMetric = "count" | "density";
const compact = (v: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 11 }, tickLine: false };
const AGAINST_COLORS: Record<string, string> = { Property: "var(--s1)", Person: "var(--s2)", Society: "var(--s3)" };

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
function sum<T extends { n: number }>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + r.n);
  return m;
}
const shiftYear = (ymd: string, years: number) => `${Number(ymd.slice(0, 4)) + years}${ymd.slice(4)}`;

export function LiveView() {
  const live = useLive();
  const shapes = useAreaShapes();
  const [area, setArea] = useState<number | null>(null); // filter
  const [hover, setHover] = useState<number | null>(null);
  const [type, setType] = useState<string | null>(null); // recolors the map
  const [metric, setMetric] = useState<MapMetric>("count");

  const areaInfo = useMemo(() => {
    const byKey = new Map<string, { id: number; name: string; sqMi: number }>();
    for (const f of shapes.data?.features ?? []) {
      byKey.set(areaKey(f.properties.name), { id: f.properties.area_id, name: shortName(f.properties.name), sqMi: f.properties.sq_mi });
    }
    return { byKey, byId: new Map([...byKey.values()].map((a) => [a.id, a])) };
  }, [shapes.data]);

  const view = useMemo(() => {
    const d = live.data;
    if (!d || !shapes.data) return null;
    const idOf = (name: string) => areaInfo.byKey.get(areaKey(name))?.id;
    const inScope = (name: string) => area === null || idOf(name) === area;

    const monthlyMap = sum(d.monthly.filter((r) => inScope(r.area)), (r) => r.month);
    const monthly = [...monthlyMap.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([month, n]) => ({ month, n, partial: month === d.currentMonth }));

    const last12 = monthsBetween(d.window.from, d.window.to);
    const prev12 = monthsBetween(shiftYear(d.window.from, -1), d.window.from);
    const total = last12.reduce((s, m) => s + (monthlyMap.get(m) ?? 0), 0);
    const nibrsStart = "2024-03";
    const prevComplete = prev12.every((m) => m > nibrsStart && monthlyMap.has(m));
    const prevTotal = prev12.reduce((s, m) => s + (monthlyMap.get(m) ?? 0), 0);
    const change = prevComplete && prevTotal > 0 ? (total / prevTotal - 1) * 100 : null;

    const types = [...sum(d.types.filter((r) => inScope(r.area)), (r) => r.type).entries()]
      .sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ type: t, n }));
    const typeTotal = types.reduce((s, t) => s + t.n, 0);

    const against = [...sum(d.against.filter((r) => inScope(r.area) && r.against), (r) => r.against).entries()]
      .sort((a, b) => b[1] - a[1]);
    const againstTotal = against.reduce((s, [, n]) => s + n, 0);

    // Map: last-12-month offenses per area, optionally of one offense type.
    const perArea = new Map<number, number>();
    for (const r of d.types) {
      if (type && r.type !== type) continue;
      const id = idOf(r.area);
      if (id !== undefined) perArea.set(id, (perArea.get(id) ?? 0) + r.n);
    }
    if (metric === "density") for (const [id, n] of perArea) perArea.set(id, n / (areaInfo.byId.get(id)?.sqMi || 1));

    return { monthly, total, change, types, typeTotal, against, againstTotal, perArea, window: d.window };
  }, [live.data, shapes.data, areaInfo, area, type, metric]);

  if (live.isPending || shapes.isPending) return <p className="status view-status">Loading the latest LAPD data…</p>;
  if (live.isError || !view) {
    return <p className="status view-status">The city's API is not responding right now and there is no saved snapshot yet. Try again later.</p>;
  }

  const nameOf = (id: number) => areaInfo.byId.get(id)?.name ?? "";
  const scope = area === null ? "All of Los Angeles" : nameOf(area);
  const topTypes = view.types.slice(0, 8);
  const maxType = topTypes[0]?.n ?? 1;
  const windowLabel = `${monthLabel(view.window.from.slice(0, 7))} – ${monthLabel(monthsBetween(view.window.from, view.window.to).at(-1)!)}`;
  const mapLegend = `${type ? prettyType(type) : "Offenses"}${metric === "density" ? " per sq mi" : ""}, last 12 months`;

  return (
    <div className="live">
      <Panel
        className="live__map"
        title="Where"
        subtitle={type ? <>Showing <b>{shorten(prettyType(type), 36)}</b> · <button className="link-btn" onClick={() => setType(null)}>all offenses</button></> : "Click an area to filter the rest of the page"}
        actions={<Segmented label="Map metric" value={metric} onChange={setMetric} options={[{ value: "count", label: "Total" }, { value: "density", label: "Per sq mi" }]} />}
        table={{ columns: ["Area", metric === "count" ? "Offenses" : "Per sq mi"], rows: [...view.perArea.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => [nameOf(id), Math.round(v)]) }}
      >
        <ChoroplethMap
          values={view.perArea}
          format={fmt}
          legend={mapLegend}
          nameOf={nameOf}
          active={hover}
          onActive={setHover}
          selected={area}
          onSelect={setArea}
        />
      </Panel>

      <div className="live__summary">
        <div className="scope">
          <span className="scope__name">{scope}</span>
          {area !== null && <button className="chip" onClick={() => setArea(null)} aria-label="Clear area filter">Clear ×</button>}
        </div>
        <div className="stats">
          <Stat label="offenses, last 12 months" value={fmt(view.total)} note={windowLabel} />
          <Stat
            label="vs the 12 months before"
            value={view.change === null ? "–" : `${view.change > 0 ? "+" : ""}${view.change.toFixed(1)}%`}
            note={view.change === null ? "not enough NIBRS history yet" : `${view.change > 0 ? "more" : "fewer"} offenses`}
          />
          <div className="stat stat--wide">
            <div className="stack" role="img" aria-label={view.against.map(([a, n]) => `${a} ${pct((n / view.againstTotal) * 100, 0)}`).join(", ")}>
              {view.against.map(([a, n]) => (
                <span key={a} style={{ flexGrow: n, background: AGAINST_COLORS[a] ?? "var(--text-2)" }} />
              ))}
            </div>
            <div className="stack__legend">
              {view.against.map(([a, n]) => (
                <span key={a}><i style={{ background: AGAINST_COLORS[a] ?? "var(--text-2)" }} />{a} <b>{pct((n / view.againstTotal) * 100, 0)}</b></span>
              ))}
            </div>
            <div className="stat__label">what the offenses target</div>
          </div>
        </div>
      </div>

      <Panel
        className="live__trend"
        title="Offenses per month"
        subtitle="Since LAPD moved to NIBRS in March 2024. The lighter bar is the current month, still filling in."
        table={{ columns: ["Month", "Offenses"], rows: view.monthly.map((m) => [monthLabel(m.month) + (m.partial ? " (in progress)" : ""), m.n]) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={view.monthly} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="month" {...AXIS} interval={0} tickFormatter={(m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "")} />
            <YAxis {...AXIS} width={44} tickFormatter={compact} />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={monthLabel(payload[0].payload.month)} lines={[`${fmt(payload[0].payload.n)} offenses`, payload[0].payload.partial ? "month still in progress" : ""]} />
            ) : null} />
            <Bar dataKey="n" radius={[3, 3, 0, 0]}>
              {view.monthly.map((m) => <Cell key={m.month} fill={m.partial ? "var(--s1-faint)" : "var(--s1)"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      <Panel
        className="live__types"
        title="Top offenses"
        subtitle="Click one to map it"
        table={{ columns: ["Offense", "Count", "Share"], rows: view.types.map((t) => [prettyType(t.type), t.n, pct((t.n / view.typeTotal) * 100)]) }}
      >
        <ol className="rank">
          {topTypes.map((t) => (
            <li key={t.type}>
              <button
                className={`rank__row${type === t.type ? " rank__row--on" : ""}`}
                aria-pressed={type === t.type}
                onClick={() => setType(type === t.type ? null : t.type)}
                title={prettyType(t.type)}
              >
                <span className="rank__label">{prettyType(t.type)}</span>
                <span className="rank__bar"><span style={{ width: `${(t.n / maxType) * 100}%` }} /></span>
                <span className="rank__value">{fmt(t.n)}</span>
              </button>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
