import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ChoroplethMap } from "../components/ChoroplethMap";
import { TipBox, YTick } from "../components/ChartTooltip";
import { Heatmap } from "../components/Heatmap";
import { Panel, Segmented, Stat } from "../components/Panel";
import { shortName } from "../lib/areas";
import { useAreaShapes } from "../lib/data";
import { fmt, monthLabel, MONTHS, pct, prettyType, shorten } from "../lib/format";
import type { Historical } from "../types";

const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 11 }, tickLine: false };
const GRID = <CartesianGrid stroke="var(--grid)" vertical={false} />;
const H_BAR: [number, number, number, number] = [0, 3, 3, 0];
const narrow = () => typeof window !== "undefined" && window.innerWidth < 700;
const label = (s: string) => shorten(prettyType(s), narrow() ? 18 : 27);
const labelWidth = () => (narrow() ? 120 : 200);

export const CHAPTERS = [
  { id: "trend", title: "How crime evolved" },
  { id: "where", title: "Where it happens" },
  { id: "when", title: "When it happens" },
  { id: "what", title: "What crimes" },
  { id: "who", title: "Who the victims are" },
  { id: "quality", title: "What the data gets wrong" },
] as const;
export type ChapterId = (typeof CHAPTERS)[number]["id"];

interface Chapter {
  lead: ReactNode;
  stats: ReactNode;
  panels: ReactNode;
  layout?: "one" | "two" | "stack";
}

export function StudyView({ d, chapter, onChapter }: { d: Historical; chapter: ChapterId; onChapter: (c: ChapterId) => void }) {
  const index = CHAPTERS.findIndex((c) => c.id === chapter);
  const go = (delta: number) => onChapter(CHAPTERS[(index + delta + CHAPTERS.length) % CHAPTERS.length].id);

  // ← and → move between chapters, like slides.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select") || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const c = useChapter(d, chapter);

  return (
    <div className="study">
      <aside className="study__side">
        <nav aria-label="Chapters">
          <ol className="chapters">
            {CHAPTERS.map((ch, i) => (
              <li key={ch.id}>
                <a href={`#/study/${ch.id}`} aria-current={ch.id === chapter ? "step" : undefined} onClick={(e) => { e.preventDefault(); onChapter(ch.id); }}>
                  <span className="chapters__n">{i + 1}</span>{ch.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="study__story" key={chapter}>
          <p className="study__lead">{c.lead}</p>
          <div className="stats stats--column">{c.stats}</div>
        </div>
        <div className="study__pager">
          <button className="pager-btn" onClick={() => go(-1)} aria-label="Previous chapter">←</button>
          <span>{index + 1} / {CHAPTERS.length}</span>
          <button className="pager-btn" onClick={() => go(1)} aria-label="Next chapter">→</button>
        </div>
      </aside>
      <div className={`study__panels study__panels--${c.layout ?? "two"}`} key={chapter}>{c.panels}</div>
    </div>
  );
}

function useChapter(d: Historical, chapter: ChapterId): Chapter {
  switch (chapter) {
    case "trend": return Trend(d);
    case "where": return Where(d);
    case "when": return When(d);
    case "what": return What(d);
    case "who": return Who(d);
    case "quality": return Quality(d);
  }
}

function Trend(d: Historical): Chapter {
  const stage = (s: string) => d.stages.find((x) => x.stage === s)!;
  const covid = stage("COVID"), stable = stage("Stable"), pre = stage("Pre-COVID");
  return {
    layout: "one",
    lead: <>Crime did not rise steadily. It fell to about {fmt(covid.avg)} a month during COVID, recovered through 2021 and settled near {fmt(stable.avg)} a month in 2022–2023. A straight trend line (+{d.monthly_slope.per_month} a month) hides those three stages.</>,
    stats: (
      <>
        <Stat label="crimes analysed" value={fmt(d.meta.rows)} note={`${d.meta.from.slice(0, 4)}–${d.meta.to.slice(0, 4)}, ${d.meta.areas} LAPD areas`} />
        <Stat label="more crimes a month in 2022–23 than before COVID" value={`+${Math.round((stable.avg / pre.avg - 1) * 100)}%`} />
      </>
    ),
    panels: (
      <Panel
        title="Crimes per month, 2020–2023"
        subtitle={<span className="legend"><span><i style={{ background: "var(--s1)" }} />Crimes</span><span><i style={{ background: "var(--s2)" }} />3-month average</span><span><i className="dash" />Linear trend</span></span>}
        table={{ columns: ["Month", "Crimes", "3-month average"], rows: d.monthly.map((m) => [monthLabel(m.month), m.n, m.roll3 ?? "–"]) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={d.monthly} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}>
            {GRID}
            <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "")} interval={0} />
            <YAxis {...AXIS} width={44} tickFormatter={fmt} domain={[3000, "auto"]} />
            <ReferenceLine x="2020-03" stroke="var(--text-2)" strokeDasharray="3 3" label={{ value: "COVID lockdown", position: "insideTopLeft", fill: "var(--text-2)", fontSize: 11 }} />
            <Tooltip cursor={{ stroke: "var(--axis)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={monthLabel(payload[0].payload.month)} lines={[`${fmt(payload[0].payload.n)} crimes`, payload[0].payload.roll3 ? `3-month avg ${fmt(payload[0].payload.roll3)}` : ""]} />
            ) : null} />
            <Line dataKey="n" stroke="var(--s1)" strokeWidth={2} dot={false} />
            <Line dataKey="roll3" stroke="var(--s2)" strokeWidth={2} dot={false} />
            <Line dataKey="trend" stroke="var(--text-2)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </Panel>
    ),
  };
}

type WhereMetric = "growth" | "count" | "density";

function Where(d: Historical): Chapter {
  const fastest = d.areas[0];
  const most = d.areas.reduce((a, b) => (b.n > a.n ? b : a));
  return {
    layout: "two",
    lead: <>Every one of the 21 areas grew between 2020 and 2023. {fastest.area} grew fastest, +{fastest.slope_pct}% a year{most.area === fastest.area ? <>, and it also has the most crimes, packed into a few square miles of downtown</> : <>; {most.area} has the most crimes</>}. Hover the map or the bars to compare.</>,
    stats: (
      <>
        <Stat label={`${fastest.area}, the fastest-growing area`} value={`+${fastest.slope_pct}%`} note="change per year" />
        <Stat label={`${d.areas.at(-1)!.area}, the slowest`} value={`+${d.areas.at(-1)!.slope_pct}%`} note="change per year" />
      </>
    ),
    panels: <WherePanels d={d} />,
  };
}

function WherePanels({ d }: { d: Historical }) {
  const shapes = useAreaShapes();
  const [metric, setMetric] = useState<WhereMetric>("growth");
  const [active, setActive] = useState<number | null>(null);
  const years = Number(d.meta.to.slice(0, 4)) - Number(d.meta.from.slice(0, 4)) + 1;
  const sqMi = useMemo(() => new Map(shapes.data?.features.map((f) => [f.properties.area_id, f.properties.sq_mi]) ?? []), [shapes.data]);
  const values = new Map(d.areas.map((a) => [a.area_id, metric === "growth" ? a.slope_pct : metric === "count" ? a.n : a.n / years / (sqMi.get(a.area_id) ?? 1)]));
  const fmtMetric = (v: number) => (metric === "growth" ? `+${v.toFixed(1)}%` : fmt(v));
  const legend = { growth: "Change per year, 2020–2023", count: "Crimes, 2020–2023", density: "Crimes per sq mi per year" }[metric];
  const nameOf = (id: number) => d.areas.find((a) => a.area_id === id)?.area ?? shortName(shapes.data?.features.find((f) => f.properties.area_id === id)?.properties.name ?? "");

  return (
    <>
      <Panel
        title="The 21 LAPD areas"
        actions={<Segmented label="Color the map by" value={metric} onChange={setMetric} options={[{ value: "growth", label: "Growth" }, { value: "count", label: "Crimes" }, { value: "density", label: "Per sq mi" }]} />}
        table={{ columns: ["Area", "% per year", "Crimes 2020–23", "Per sq mi per year"], rows: d.areas.map((a) => [a.area, a.slope_pct, a.n, Math.round(a.n / years / (sqMi.get(a.area_id) ?? 1))]) }}
      >
        <ChoroplethMap
          values={values}
          format={fmtMetric}
          legend={legend}
          nameOf={nameOf}
          active={active}
          onActive={setActive}
          tipLines={(id) => {
            const a = d.areas.find((x) => x.area_id === id);
            return a ? [`${fmt(a.by_year["2020"])} crimes in 2020 → ${fmt(a.by_year["2023"])} in 2023`] : [];
          }}
        />
      </Panel>
      <Panel title="Growth by area" subtitle="Change per year, 2020–2023" table={{ columns: ["Area", "% per year", "2020", "2023"], rows: d.areas.map((a) => [a.area, a.slope_pct, a.by_year["2020"], a.by_year["2023"]]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={d.areas} layout="vertical" margin={{ left: 4, right: 16 }} onMouseLeave={() => setActive(null)}>
            <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v}%`} />
            <YAxis type="category" dataKey="area" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={92} interval={0} />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active: on, payload }) => on && payload?.length ? (
              <TipBox title={payload[0].payload.area} lines={[`+${payload[0].payload.slope_pct}% per year`, `${fmt(payload[0].payload.by_year["2020"])} (2020) → ${fmt(payload[0].payload.by_year["2023"])} (2023)`]} />
            ) : null} />
            <Bar dataKey="slope_pct" radius={H_BAR} maxBarSize={16} onMouseEnter={(_, i) => setActive(d.areas[i].area_id)}>
              {d.areas.map((a) => <Cell key={a.area_id} fill={active === null || active === a.area_id ? "var(--s1)" : "var(--s1-faint)"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    </>
  );
}

function When(d: Historical): Chapter {
  const top = d.month_profile.reduce((a, b) => (b.avg > a.avg ? b : a));
  const low = d.month_profile.reduce((a, b) => (b.avg < a.avg ? b : a));
  const peak = d.heatmap.reduce((a, b) => (b.n > a.n ? b : a));
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    layout: "stack",
    lead: <>Crime peaks in the afternoon and early evening and is lowest at dawn. Seasonality is weak: the busiest month has only {Math.round((top.avg / low.avg - 1) * 100)}% more crimes than the quietest. Default times (12:00 and 00:01) and dates (the 1st) are left out here.</>,
    stats: (
      <>
        <Stat label="busiest hour of the week" value={`${days[peak.day].slice(0, 3)} ${String(peak.hour).padStart(2, "0")}:00`} note={`${fmt(peak.n)} crimes in four years`} />
        <Stat label="busiest and quietest month" value={`${MONTHS[top.month - 1]} / ${MONTHS[low.month - 1]}`} />
      </>
    ),
    panels: (
      <>
        <Panel title="Crimes by weekday and hour" table={{ columns: ["Weekday", "Hour", "Crimes"], rows: d.heatmap.map((c) => [days[c.day], c.hour, c.n]) }}>
          <Heatmap cells={d.heatmap} />
        </Panel>
        <Panel title="Average crimes per calendar month" table={{ columns: ["Month", "Average crimes"], rows: d.month_profile.map((m) => [MONTHS[m.month - 1], m.avg]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.month_profile} margin={{ top: 8, right: 4, left: 0 }}>
              {GRID}
              <XAxis dataKey="month" {...AXIS} tickFormatter={(m: number) => MONTHS[m - 1]} interval={0} />
              <YAxis {...AXIS} width={44} tickFormatter={fmt} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={MONTHS[payload[0].payload.month - 1]} lines={[`${fmt(payload[0].payload.avg)} crimes on average`]} />
              ) : null} />
              <Bar dataKey="avg" fill="var(--s1)" radius={[3, 3, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </>
    ),
  };
}

function What(d: Historical): Chapter {
  const types = d.top_types.slice(0, 16).map((t) => ({ ...t, label: label(t.type) }));
  const days = d.days_to_report.slice(0, 10).map((t) => ({ ...t, label: label(t.type) }));
  return {
    layout: "two",
    lead: <>Crime is concentrated: {d.types_for_80pct} of {d.meta.crime_types} types make up 80% of all cases, most of them property crimes. Most crimes are reported within {d.days_to_report_overall_median} day, but fraud and sexual crimes take weeks, because victims find out late or find them hard to report.</>,
    stats: (
      <>
        <Stat label={`of ${d.meta.crime_types} crime types make up 80% of cases`} value={String(d.types_for_80pct)} />
        <Stat label="involved a weapon" value={pct(d.meta.weapon_pct, 0)} />
      </>
    ),
    panels: (
      <>
        <Panel title="Most frequent crime types" table={{ columns: ["Crime type", "Cases", "Cumulative %"], rows: d.top_types.map((t) => [prettyType(t.type), t.n, t.cum_pct]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={types} layout="vertical" margin={{ left: 4, right: 16 }}>
              <XAxis type="number" {...AXIS} tickFormatter={fmt} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth()} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`${fmt(payload[0].payload.n)} cases`, `cumulative ${pct(payload[0].payload.cum_pct)}`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={H_BAR} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Slowest crimes to report" subtitle="Median days between the crime and the report" table={{ columns: ["Crime type", "Median days", "Mean days", "Cases"], rows: d.days_to_report.map((t) => [prettyType(t.type), t.median, t.mean, t.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} layout="vertical" margin={{ left: 4, right: 16 }}>
              <XAxis type="number" {...AXIS} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth()} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`median ${payload[0].payload.median} days`, `mean ${payload[0].payload.mean} days`, `${fmt(payload[0].payload.n)} cases`]} />
              ) : null} />
              <Bar dataKey="median" fill="var(--s1)" radius={H_BAR} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </>
    ),
  };
}

function Who(d: Historical): Chapter {
  const known = d.victims.sex.filter((s) => s.sex !== "X").reduce((s, x) => s + x.n, 0);
  const female = d.victims.sex.find((s) => s.sex === "F")?.n ?? 0;
  return {
    layout: "two",
    lead: <>Victims are adults across the board, with a median age of {d.victims.median_age}. What changes by crime is sex: women are most victims of intimate partner assault and a minority in assault with a deadly weapon. Stolen vehicles almost never record a victim age.</>,
    stats: (
      <>
        <Stat label="median victim age" value={String(d.victims.median_age)} note={`${pct(d.victims.pct_18_64)} are 18–64`} />
        <Stat label="of victims with a recorded sex are women" value={pct((female / known) * 100, 0)} />
      </>
    ),
    panels: (
      <>
        <Panel title="Victim age" subtitle="Victims with a known age" table={{ columns: ["Age", "Victims"], rows: d.victims.age_hist.map((a) => [a.age, a.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.victims.age_hist} margin={{ top: 8, right: 4, left: 0 }} barCategoryGap={1}>
              {GRID}
              <XAxis dataKey="age" {...AXIS} interval={9} />
              <YAxis {...AXIS} width={44} tickFormatter={fmt} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={`Age ${payload[0].payload.age}`} lines={[`${fmt(payload[0].payload.n)} victims`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Victims of the 10 most frequent crimes" table={{ columns: ["Crime type", "Median age", "% female (of M/F)", "% age unknown"], rows: d.victims_by_type.map((v) => [prettyType(v.type), v.median_age ?? "–", v.pct_female ?? "–", v.pct_unknown_age]) }}>
          <div className="table-wrap">
            <table className="mini-table">
              <thead><tr><th>Crime type</th><th>Median age</th><th>% female</th><th>Age unknown</th></tr></thead>
              <tbody>
                {d.victims_by_type.map((v) => (
                  <tr key={v.type}>
                    <td title={prettyType(v.type)}>{label(v.type)}</td>
                    <td>{v.median_age ?? "–"}</td>
                    <td><Meter value={v.pct_female} /></td>
                    <td><Meter value={v.pct_unknown_age} muted /></td>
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

function Quality(d: Historical): Chapter {
  const expected = 100 / 30.4;
  const day1 = d.day1_by_type.map((t) => ({ ...t, label: label(t.type) }));
  const noon = d.default_minutes.find((m) => m.time === "12:00")!.n;
  const after = d.default_minutes.find((m) => m.time === "12:01")!.n;
  return {
    layout: "two",
    lead: <>The 1st of the month has {d.day1_vs_rest_pct}% more crimes than an average day. Nothing real explains it: it is the date recorded when the real one is unknown. If dates were real, about {expected.toFixed(1)}% of each crime would fall on the 1st; for identity theft it is {pct(d.day1_by_type[0].pct)}.</>,
    stats: (
      <>
        <Stat label="more crimes on the 1st than an average day" value={`+${d.day1_vs_rest_pct}%`} />
        <Stat label="crimes timed at exactly 12:00" value={fmt(noon)} note={`against ${fmt(after)} at 12:01: noon is a default time`} />
      </>
    ),
    panels: (
      <>
        <Panel title="Crimes by day of the month" subtitle="Days 29–31 are lower only because not every month has them" table={{ columns: ["Day", "Crimes"], rows: d.day_of_month.map((x) => [x.day, x.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.day_of_month} margin={{ top: 8, right: 4, left: 0 }}>
              {GRID}
              <XAxis dataKey="day" {...AXIS} interval={4} />
              <YAxis {...AXIS} width={44} tickFormatter={fmt} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={`Day ${payload[0].payload.day}`} lines={[`${fmt(payload[0].payload.n)} crimes`]} />
              ) : null} />
              <Bar dataKey="n" radius={[3, 3, 0, 0]}>
                {d.day_of_month.map((x) => <Cell key={x.day} fill={x.day === 1 ? "var(--s2)" : "var(--s1)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Share of each crime dated on the 1st" table={{ columns: ["Crime type", "% on day 1", "Cases"], rows: d.day1_by_type.map((t) => [prettyType(t.type), t.pct, t.n]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={day1} layout="vertical" margin={{ left: 4, right: 16, top: 16 }}>
              <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v}%`} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth()} interval={0} />
              <ReferenceLine x={expected} stroke="var(--text-2)" strokeDasharray="4 3" label={{ value: "expected", position: "top", fill: "var(--text-2)", fontSize: 11 }} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`${pct(payload[0].payload.pct)} dated on the 1st`, `${fmt(payload[0].payload.n)} cases`]} />
              ) : null} />
              <Bar dataKey="pct" fill="var(--s2)" radius={H_BAR} maxBarSize={16} />
            </BarChart>
          </ResponsiveContainer>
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
