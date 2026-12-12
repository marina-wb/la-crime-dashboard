import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { Historical } from "../types";
import { fmt, monthLabel, MONTHS, pct, prettyType, shorten } from "../lib/format";
import { ChartCard, StatTile } from "./ChartCard";
import { TipBox, YTick } from "./ChartTooltip";
import { useState } from "react";
import { AreaMap } from "./AreaMap";
import { Heatmap } from "./Heatmap";

const labelWidth = typeof window !== "undefined" && window.innerWidth < 560 ? 150 : 220;
const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 12 }, tickLine: false };
const GRID = <CartesianGrid stroke="var(--grid)" vertical={false} />;
const BAR_RADIUS: [number, number, number, number] = [0, 4, 4, 0];

export function HistoricalSection({ d }: { d: Historical }) {
  const covid = d.stages.find((s) => s.stage === "COVID")!;
  const stable = d.stages.find((s) => s.stage === "Stable")!;
  const pre = d.stages.find((s) => s.stage === "Pre-COVID")!;
  const topTypes = d.top_types.slice(0, 16).map((t) => ({ ...t, label: shorten(prettyType(t.type), labelWidth < 200 ? 20 : 32) }));
  const days = d.days_to_report.slice(0, 10).map((t) => ({ ...t, label: shorten(prettyType(t.type), labelWidth < 200 ? 20 : 32) }));
  const day1 = d.day1_by_type.map((t) => ({ ...t, label: shorten(prettyType(t.type), labelWidth < 200 ? 20 : 32) }));
  const expectedDay1 = 100 / 30.4;
  // Area highlighted on the map; the growth chart below follows it, and vice versa.
  const [activeArea, setActiveArea] = useState<number | null>(null);
  const years = Number(d.meta.to.slice(0, 4)) - Number(d.meta.from.slice(0, 4)) + 1;
  const fastest = d.areas[0];
  const most = d.areas.reduce((a, b) => (b.n > a.n ? b : a));

  return (
    <>
      <div className="stats">
        <StatTile label="crimes analysed" value={fmt(d.meta.rows)} note={`${d.meta.from.slice(0, 4)}–${d.meta.to.slice(0, 4)}, ${d.meta.areas} LAPD areas`} />
        <StatTile label={`of ${d.meta.crime_types} crime types make up 80% of cases`} value={String(d.types_for_80pct)} />
        <StatTile label="more crimes per month in 2022–23 than pre-COVID" value={`+${Math.round((stable.avg / pre.avg - 1) * 100)}%`} />
        <StatTile label="median victim age" value={`${d.victims.median_age}`} note={`${pct(d.victims.pct_18_64)} are 18–64`} />
      </div>

      <h2 className="section-title">1. How crime evolved</h2>
      <div className="grid">
        <ChartCard
          wide
          title="Crimes per month, 2020–2023"
          takeaway={<>Not a steady rise: crime fell to about {fmt(covid.avg)} a month during COVID, recovered through 2021 and settled at about {fmt(stable.avg)} a month in 2022–2023. The linear trend (+{d.monthly_slope.per_month}/month) hides those three stages.</>}
          table={{ columns: ["Month", "Crimes", "3-month average"], rows: d.monthly.map((m) => [monthLabel(m.month), m.n, m.roll3 ?? "–"]) }}
        >
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={d.monthly} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              {GRID}
              <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "")} interval={0} />
              <YAxis {...AXIS} width={48} tickFormatter={fmt} domain={[3000, "auto"]} />
              <ReferenceLine x="2020-03" stroke="var(--text-2)" strokeDasharray="3 3" label={{ value: "COVID lockdown", position: "insideTopLeft", fill: "var(--text-2)", fontSize: 12 }} />
              <Tooltip
                cursor={{ stroke: "var(--axis)" }}
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <TipBox title={monthLabel(payload[0].payload.month)} lines={[`${fmt(payload[0].payload.n)} crimes`, payload[0].payload.roll3 ? `3-month avg ${fmt(payload[0].payload.roll3)}` : ""]} />
                  ) : null
                }
              />
              <Line dataKey="n" stroke="var(--s1)" strokeWidth={2} dot={false} name="Crimes per month" />
              <Line dataKey="roll3" stroke="var(--s2)" strokeWidth={2} dot={false} name="3-month average" />
              <Line dataKey="trend" stroke="var(--text-2)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} name="Linear trend" />
            </ComposedChart>
          </ResponsiveContainer>
          <div className="legend">
            <span><i style={{ background: "var(--s1)" }} />Crimes per month</span>
            <span><i style={{ background: "var(--s2)" }} />3-month average</span>
            <span><i className="dash" />Linear trend</span>
          </div>
        </ChartCard>

        <ChartCard
          wide
          title="Crime across LAPD's 21 areas"
          takeaway={<>Every area grew between 2020 and 2023. {fastest.area} grew fastest (+{fastest.slope_pct}% a year){most.area === fastest.area ? <> and also has the most crimes ({fmt(most.n)}), packed into a few square miles of downtown</> : <>; {most.area} has the most crimes ({fmt(most.n)})</>}. Switch the coloring to compare growth, totals, density and the latest twelve months.</>}
          table={{ columns: ["Area", "% per year", "Crimes 2020–23", "2020", "2023"], rows: d.areas.map((a) => [a.area, a.slope_pct, a.n, a.by_year["2020"], a.by_year["2023"]]) }}
        >
          <AreaMap areas={d.areas} years={years} active={activeArea} onActive={setActiveArea} />
        </ChartCard>

        <ChartCard
          title="Growth by area (% change per year)"
          takeaway={<>All 21 areas grew. Central grew fastest (+{d.areas[0].slope_pct}% a year); {d.areas.at(-1)!.area} barely moved.</>}
          table={{ columns: ["Area", "% per year", "2020", "2023"], rows: d.areas.map((a) => [a.area, a.slope_pct, a.by_year["2020"], a.by_year["2023"]]) }}
        >
          <ResponsiveContainer width="100%" height={d.areas.length * 22 + 40}>
            <BarChart data={d.areas} layout="vertical" margin={{ left: 8, right: 24 }} onMouseLeave={() => setActiveArea(null)}>
              <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v}%`} />
              <YAxis type="category" dataKey="area" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={96} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={payload[0].payload.area} lines={[`+${payload[0].payload.slope_pct}% per year`, `${fmt(payload[0].payload.by_year["2020"])} (2020) → ${fmt(payload[0].payload.by_year["2023"])} (2023)`]} />
              ) : null} />
              <Bar dataKey="slope_pct" radius={BAR_RADIUS} barSize={14} onMouseEnter={(_, i) => setActiveArea(d.areas[i].area_id)}>
                {d.areas.map((a) => (
                  <Cell key={a.area_id} fill={activeArea === null || activeArea === a.area_id ? "var(--s1)" : "var(--s1-faint)"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="When crime happens"
          takeaway="Crime peaks in the afternoon and early evening and is lowest at dawn. Default times (12:00 and 00:01) are excluded, see section 3."
          table={{ columns: ["Weekday", "Hour", "Crimes"], rows: d.heatmap.map((c) => [["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][c.day], c.hour, c.n]) }}
        >
          <Heatmap cells={d.heatmap} />
          <p className="note">Monthly profile (excluding day-1 dates): highest in {MONTHS[d.month_profile.reduce((a, b) => (b.avg > a.avg ? b : a)).month - 1]}, lowest in {MONTHS[d.month_profile.reduce((a, b) => (b.avg < a.avg ? b : a)).month - 1]}. Seasonality is weak.</p>
        </ChartCard>
      </div>

      <h2 className="section-title">2. What crimes, and who they affect</h2>
      <div className="grid">
        <ChartCard
          title="Most frequent crime types"
          takeaway={<>Crime is concentrated: {d.types_for_80pct} of {d.meta.crime_types} types account for 80% of all cases. Most of the top ones are property crimes.</>}
          table={{ columns: ["Crime type", "Cases", "Cumulative %"], rows: d.top_types.map((t) => [prettyType(t.type), t.n, t.cum_pct]) }}
        >
          <ResponsiveContainer width="100%" height={topTypes.length * 26 + 40}>
            <BarChart data={topTypes} layout="vertical" margin={{ left: 8, right: 24 }}>
              <XAxis type="number" {...AXIS} tickFormatter={fmt} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`${fmt(payload[0].payload.n)} cases`, `cumulative ${pct(payload[0].payload.cum_pct)}`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={BAR_RADIUS} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Victims of the 10 most frequent crimes"
          takeaway="Victims are adults across the board (median age 33–44). Sex differs by crime: 76% of intimate partner assault victims are women, against 27% for assault with a deadly weapon. Stolen vehicles almost never record a victim age."
          table={{
            columns: ["Crime type", "Median age", "% female (of M/F)", "% age unknown"],
            rows: d.victims_by_type.map((v) => [prettyType(v.type), v.median_age ?? "–", v.pct_female ?? "–", v.pct_unknown_age]),
          }}
        >
          <table className="mini-table">
            <thead>
              <tr><th>Crime type</th><th>Median age</th><th>% female</th><th>Age unknown</th></tr>
            </thead>
            <tbody>
              {d.victims_by_type.map((v) => (
                <tr key={v.type}>
                  <td>{shorten(prettyType(v.type), 40)}</td>
                  <td>{v.median_age ?? "–"}</td>
                  <td><Meter value={v.pct_female} /></td>
                  <td><Meter value={v.pct_unknown_age} muted /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </ChartCard>

        <ChartCard
          wide
          title="Slowest crimes to report (median days)"
          takeaway={<>Most crimes are reported the same day or the next (overall median {d.days_to_report_overall_median} {d.days_to_report_overall_median === 1 ? "day" : "days"}). Fraud and sexual crimes take weeks, because victims discover them late or find them hard to report.</>}
          table={{ columns: ["Crime type", "Median days", "Mean days", "Cases"], rows: d.days_to_report.map((t) => [prettyType(t.type), t.median, t.mean, t.n]) }}
        >
          <ResponsiveContainer width="100%" height={days.length * 26 + 40}>
            <BarChart data={days} layout="vertical" margin={{ left: 8, right: 24 }}>
              <XAxis type="number" {...AXIS} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`median ${payload[0].payload.median} days`, `mean ${payload[0].payload.mean} days`, `${fmt(payload[0].payload.n)} cases`]} />
              ) : null} />
              <Bar dataKey="median" fill="var(--s1)" radius={BAR_RADIUS} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <h2 className="section-title">3. A data quality finding: default dates</h2>
      <div className="grid">
        <ChartCard
          title="Crimes by day of the month"
          takeaway={<>The 1st of the month has {d.day1_vs_rest_pct}% more crimes than the average day. Nothing real explains it: it is the date recorded when the real one is unknown.</>}
          table={{ columns: ["Day", "Crimes"], rows: d.day_of_month.map((x) => [x.day, x.n]) }}
        >
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={d.day_of_month} margin={{ top: 10, right: 8, left: 0 }}>
              {GRID}
              <XAxis dataKey="day" {...AXIS} interval={1} />
              <YAxis {...AXIS} width={48} tickFormatter={fmt} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={`Day ${payload[0].payload.day}`} lines={[`${fmt(payload[0].payload.n)} crimes`]} />
              ) : null} />
              <Bar dataKey="n" radius={[4, 4, 0, 0]}>
                {d.day_of_month.map((x) => <Cell key={x.day} fill={x.day === 1 ? "var(--s2)" : "var(--s1)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <p className="note">Days 29–31 are lower only because not every month has them.</p>
        </ChartCard>

        <ChartCard
          title="Share of each crime dated on the 1st"
          takeaway={<>If dates were real, about {expectedDay1.toFixed(1)}% of each crime would fall on the 1st. For identity theft it is {pct(day1[0].pct)}: victims rarely know when it happened. The same happens with times: {fmt(d.default_minutes.find((m) => m.time === "12:00")!.n)} crimes at 12:00 vs {d.default_minutes.find((m) => m.time === "12:01")!.n} at 12:01.</>}
          table={{ columns: ["Crime type", "% on day 1", "Cases"], rows: d.day1_by_type.map((t) => [prettyType(t.type), t.pct, t.n]) }}
        >
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={day1} layout="vertical" margin={{ left: 8, right: 24 }}>
              <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v}%`} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth} interval={0} />
              <ReferenceLine x={expectedDay1} stroke="var(--text-2)" strokeDasharray="4 3" label={{ value: "expected", position: "top", fill: "var(--text-2)", fontSize: 12 }} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`${pct(payload[0].payload.pct)} dated on the 1st`, `${fmt(payload[0].payload.n)} cases`]} />
              ) : null} />
              <Bar dataKey="pct" fill="var(--s2)" radius={BAR_RADIUS} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </>
  );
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
