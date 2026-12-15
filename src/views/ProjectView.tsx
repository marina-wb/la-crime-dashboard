import { useMemo, useState, type ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ChapterShell, type Chapter } from "../components/ChapterShell";
import { ChoroplethMap } from "../components/ChoroplethMap";
import { TipBox, YTick } from "../components/ChartTooltip";
import { ChartKey, Panel, Segmented, Stat } from "../components/Panel";
import { shortName } from "../lib/areas";
import { useAreaShapes } from "../lib/data";
import { fmt, monthLabel, pct, prettyType, shorten, WEEKDAYS } from "../lib/format";
import type { Historical, TypeProfile } from "../types";

// The group's final presentation for the course, rebuilt as interactive screens.
// Every number comes from historical.json, built from the same cleaned sample as the study.

const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 11 }, tickLine: false };
const GRID = <CartesianGrid stroke="var(--grid)" vertical={false} />;
const H_BAR: [number, number, number, number] = [0, 3, 3, 0];

export const PROJECT_CHAPTERS = [
  { id: "cover", title: "The project", group: "Introduction" },
  { id: "dataset", title: "The dataset", group: "Introduction" },
  { id: "steps", title: "Steps we followed", group: "Method" },
  { id: "cleaning", title: "Cleaning", group: "Method" },
  { id: "where", title: "Where crime concentrates", group: "Results and insights" },
  { id: "pareto", title: "A few types dominate", group: "Results and insights" },
  { id: "top", title: "Top 10 crimes and weapons", group: "Results and insights" },
  { id: "victims", title: "The victim depends on the crime", group: "Results and insights" },
  { id: "profiles", title: "Place and weapon", group: "Results and insights" },
  { id: "report", title: "Time to report", group: "Results and insights" },
  { id: "rhythm", title: "Day and hour", group: "Results and insights" },
  { id: "evolution", title: "Evolution", group: "Results and insights" },
  { id: "conclusions", title: "Conclusions", group: "Wrap-up" },
  { id: "next", title: "Next steps", group: "Wrap-up" },
] as const;
export type ProjectChapterId = (typeof PROJECT_CHAPTERS)[number]["id"];

// Only Marina's name is shown until the rest of the group agrees to appear on a public site.
const TEAM = ["Marina Wolff Branco", "and four classmates"];
const SOURCE_URL = "https://data.lacity.org/Public-Safety/Crime-Data-from-2020-to-2024/2nrs-mtv8";
// Downtown residents, Los Angeles Almanac (2024), as cited in the presentation.
const DOWNTOWN_RESIDENTS = 62000;

// Short names for the ten most frequent crimes, as in the slides.
const SHORT: Record<string, string> = {
  "VEHICLE - STOLEN": "Stolen vehicle",
  "BATTERY - SIMPLE ASSAULT": "Simple assault",
  "THEFT OF IDENTITY": "Identity theft",
  "BURGLARY FROM VEHICLE": "Burglary from vehicle",
  BURGLARY: "Burglary",
  "VANDALISM - FELONY ($400 & OVER, ALL CHURCH VANDALISMS)": "Felony vandalism",
  "ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT": "Assault with a weapon",
  "THEFT PLAIN - PETTY ($950 & UNDER)": "Petty theft",
  "INTIMATE PARTNER - SIMPLE ASSAULT": "Intimate partner violence",
  "THEFT FROM MOTOR VEHICLE - PETTY ($950 & UNDER)": "Theft from vehicle",
};
const PERSON_CRIMES = new Set(["BATTERY - SIMPLE ASSAULT", "ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT", "INTIMATE PARTNER - SIMPLE ASSAULT"]);
const short = (t: string) => SHORT[t] ?? shorten(prettyType(t), 28);

function go(id: ProjectChapterId) {
  return `#/project/${id}`;
}
const More = ({ to, children }: { to: string; children: ReactNode }) => <a className="more-link" href={to}>{children} →</a>;

export function ProjectView({ d, chapter, onChapter }: { d: Historical; chapter: ProjectChapterId; onChapter: (c: ProjectChapterId) => void }) {
  return <ChapterShell chapters={PROJECT_CHAPTERS} current={chapter} href={go} onChapter={onChapter} chapter={useChapter(d, chapter)} ask={false} />;
}

function useChapter(d: Historical, chapter: ProjectChapterId): Chapter {
  switch (chapter) {
    case "cover": return Cover();
    case "dataset": return Dataset(d);
    case "steps": return Steps();
    case "cleaning": return Cleaning(d);
    case "where": return Where(d);
    case "pareto": return Pareto(d);
    case "top": return Top(d);
    case "victims": return Victims(d);
    case "profiles": return Profiles(d);
    case "report": return Report(d);
    case "rhythm": return Rhythm(d);
    case "evolution": return Evolution(d);
    case "conclusions": return Conclusions(d);
    case "next": return NextSteps();
  }
}

/* ---------- Introduction ---------- */

function Cover(): Chapter {
  const sections: { id: ProjectChapterId; n: number; title: string; text: string }[] = [
    { id: "dataset", n: 1, title: "The dataset", text: "LAPD crime records, 2020–2023" },
    { id: "steps", n: 2, title: "Steps we followed", text: "From raw file to questions" },
    { id: "cleaning", n: 3, title: "Cleaning", text: "What was wrong and how we fixed it" },
    { id: "where", n: 4, title: "Results and insights", text: "Where, what, who, when and how it changed" },
    { id: "conclusions", n: 5, title: "Conclusions and next steps", text: "What we learned and what to do next" },
  ];
  return {
    layout: "cover",
    lead: null,
    stats: null,
    panels: (
      <section className="cover">
        <div className="cover__head">
          <p className="cover__kicker">Exploratory data analysis · Final project</p>
          <h1 className="cover__title">Los Angeles Crime Data <span>(2020–2023)</span></h1>
          <p className="cover__course">Master's course in exploratory data analysis (MUDAB), Barcelona School of Management, UPF. Group 5.</p>
          <ul className="cover__team">{TEAM.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
        <ol className="cover__index">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={go(s.id)}>
                <span className="cover__n">{s.n}</span>
                <span><b>{s.title}</b><span>{s.text}</span></span>
              </a>
            </li>
          ))}
        </ol>
        <p className="cover__note">The talk was given in Spanish; these screens rebuild its slides in English, with the charts made interactive. Use ← and → to move through them.</p>
      </section>
    ),
  };
}

const COLUMNS: { name: string; kept: boolean; why: string }[] = [
  { name: "division_number", kept: false, why: "Record id. Used to find duplicates, then dropped." },
  { name: "date_reported", kept: true, why: "Kept: date the crime was reported." },
  { name: "date_occurred", kept: true, why: "Kept: date the crime happened." },
  { name: "time_occurred", kept: true, why: "Kept: time the crime happened (read as 1445 = 14:45)." },
  { name: "area", kept: false, why: "Area code. Used to check the 21 area names, then dropped." },
  { name: "area_name", kept: true, why: "Kept: one of the 21 LAPD areas." },
  { name: "reporting_district", kept: false, why: "Sub-area: more detail than the questions need." },
  { name: "part", kept: false, why: "Severity class, not needed for the questions." },
  { name: "crime_code", kept: false, why: "Code; the description says the same in words." },
  { name: "crime_description", kept: true, why: "Kept: type of crime (131 types)." },
  { name: "modus_operandi", kept: false, why: "Codes for how the crime was done; no question uses them." },
  { name: "victim_age", kept: true, why: "Kept: victim age (0 or negative means unknown)." },
  { name: "victim_sex", kept: true, why: "Kept: victim sex (X = unknown)." },
  { name: "victim_descent", kept: true, why: "Kept: victim descent." },
  { name: "premise_code", kept: false, why: "Code; the description says the same in words." },
  { name: "premise_description", kept: true, why: "Kept: where it happened (street, home, parking lot…)." },
  { name: "weapon_code", kept: false, why: "Code; the description says the same in words." },
  { name: "weapon_description", kept: true, why: "Kept: weapon used, empty when there was none." },
  { name: "status", kept: false, why: "Case status, not needed for the questions." },
  { name: "status_description", kept: false, why: "Case status, not needed for the questions." },
  { name: "crime_code_1", kept: false, why: "Repeats crime_code." },
  { name: "crime_code_2", kept: false, why: "Additional crimes, almost always empty." },
  { name: "crime_code_3", kept: false, why: "Additional crimes, almost always empty." },
  { name: "crime_code_4", kept: false, why: "Additional crimes, almost always empty." },
  { name: "location", kept: false, why: "Exact address; we work by area." },
  { name: "cross_street", kept: false, why: "Only filled at intersections (84% empty)." },
  { name: "latitude", kept: false, why: "Exact coordinates, with some 0 values that are not real." },
  { name: "longitude", kept: false, why: "Exact coordinates, with some 0 values that are not real." },
];

function Dataset(d: Historical): Chapter {
  return {
    layout: "one",
    lead: <>A sample of the LAPD's <a href={SOURCE_URL} target="_blank" rel="noreferrer">Crime Data from 2020 to 2024</a> (data.lacity.org), limited to 2020–2023. Each row is one crime: when and where it happened, what it was, the victim and the weapon. We kept the 10 columns our questions need.</>,
    stats: (
      <>
        <Stat label="Crimes recorded" value={fmt(d.steps.raw_rows)} note={`${fmt(d.meta.rows)} after cleaning`} />
        <Stat label="Years" value="4" note="2020 to 2023" />
        <Stat label="Police areas" value={fmt(d.meta.areas)} />
        <Stat label="Crime types" value={fmt(d.meta.crime_types)} />
      </>
    ),
    panels: <ColumnsPanel />,
  };
}

function ColumnsPanel() {
  const [hover, setHover] = useState<string | null>(null);
  const kept = COLUMNS.filter((c) => c.kept).length;
  const info = COLUMNS.find((c) => c.name === hover);
  return (
    <Panel className="panel--chart" title={`From ${COLUMNS.length} columns to ${kept}`} subtitle="Hover a column to see why it was kept or dropped"
      legend={<ChartKey items={[{ color: "var(--s1)", label: "Kept" }, { color: "var(--grid)", label: "Dropped" }]} />}>
      <div className="columns">
        <ul className="columns__grid">
          {COLUMNS.map((c) => (
            <li key={c.name}>
              <button className={`col-chip${c.kept ? " col-chip--kept" : ""}${hover === c.name ? " col-chip--on" : ""}`}
                onMouseEnter={() => setHover(c.name)} onFocus={() => setHover(c.name)} onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)}>
                {c.name}
              </button>
            </li>
          ))}
        </ul>
        <p className="columns__why">{info ? <><b>{info.name}</b> · {info.why}</> : <>The 10 blue columns answer the questions: when, where, what, who and how. Codes, exact locations and case status were dropped.</>}</p>
      </div>
    </Panel>
  );
}

/* ---------- Method ---------- */

function Steps(): Chapter {
  const steps = [
    { n: 1, title: "Cleaning", text: "Duplicates, missing values, errors and date formats", to: go("cleaning") },
    { n: 2, title: "Exploration", text: "Each variable on its own", to: "#/study/what" },
    { n: 3, title: "Relationships", text: "Crime, place, weapon, victim and report", to: go("profiles") },
    { n: 4, title: "Evolution", text: "Trend, and patterns by hour, day and month", to: go("evolution") },
  ];
  return {
    layout: "one",
    lead: <>Four steps, one after the other: first make the data trustworthy, then look at each variable, then cross them, and finally follow them over time. Each step opens the screens that show it.</>,
    stats: null,
    panels: (
      <Panel className="panel--chart" title="Steps we followed">
        <ol className="steps">
          {steps.map((s) => (
            <li key={s.n}>
              <a className="step" href={s.to}>
                <span className="step__n">{s.n}</span>
                <b className="step__title">{s.title}</b>
                <span className="step__text">{s.text}</span>
                <span className="step__go">Open →</span>
              </a>
            </li>
          ))}
        </ol>
      </Panel>
    ),
  };
}

function Cleaning(d: Historical): Chapter {
  const s = d.steps;
  const rows: { problem: ReactNode; count: number; fix: string; before: string[]; after: string }[] = [
    { count: s.duplicates_removed, problem: "duplicate crimes", fix: "Removed", before: ["Same row, twice"], after: "Kept once" },
    { count: s.area_name_variants, problem: "names for 21 areas", fix: "One name per area", before: ["Southeast", "SOUTHEAST", "southeast", "“Southeast ”"], after: "Southeast" },
    { count: s.unknown_age, problem: "ages of 0 or below", fix: "Age unknown", before: ["0", "−1"], after: "Unknown, left out of age statistics" },
    { count: s.impossible_report_dates, problem: "reports dated 2047–2054", fix: "Report date removed", before: ["Reported 2051-03-04"], after: "Report date unknown" },
    { count: d.presentation.cleaning.numeric_times, problem: "times stored as numbers", fix: "Hour and minutes", before: ["1445", "1"], after: "14:45 and 00:01" },
    { count: d.presentation.cleaning.missing_sex, problem: "victims without a sex", fix: "Unknown (X)", before: ["(empty)"], after: "X" },
  ];
  return {
    layout: "one",
    lead: <>Six problems, each with a simple fix. Nothing was invented: unknown values were marked as unknown and kept out of the statistics they would distort. Click a row to see an example.</>,
    stats: (
      <>
        <Stat label="Rows kept" value={fmt(s.clean_rows)} note={`of ${fmt(s.raw_rows)}; ${s.no_premise_removed} more had no place and were dropped`} />
      </>
    ),
    panels: <CleaningPanel rows={rows} />,
  };
}

function CleaningPanel({ rows }: { rows: { problem: ReactNode; count: number; fix: string; before: string[]; after: string }[] }) {
  const [on, setOn] = useState(1);
  const r = rows[on];
  return (
    <Panel className="panel--chart" title="Problem found → treatment">
      <div className="cleaning">
        <ul className="cleaning__list">
          {rows.map((x, i) => (
            <li key={i}>
              <button className={`cleaning__row${i === on ? " cleaning__row--on" : ""}`} onClick={() => setOn(i)} onMouseEnter={() => setOn(i)} aria-pressed={i === on}>
                <span className="cleaning__problem"><b>{fmt(x.count)}</b> {x.problem}</span>
                <span className="cleaning__arrow" aria-hidden>→</span>
                <span className="cleaning__fix">{x.fix}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="cleaning__example" aria-live="polite">
          <span className="cleaning__label">Before</span>
          <div className="cleaning__before">{r.before.map((b) => <code key={b}>{b}</code>)}</div>
          <span className="cleaning__down" aria-hidden>↓</span>
          <span className="cleaning__label">After</span>
          <div className="cleaning__after"><code>{r.after}</code></div>
        </div>
      </div>
    </Panel>
  );
}

/* ---------- Results ---------- */

function Where(d: Historical): Chapter {
  const most = d.areas.reduce((a, b) => (b.n > a.n ? b : a));
  const least = d.areas.reduce((a, b) => (b.n < a.n ? b : a));
  return {
    layout: "one",
    lead: <>{most.area} (Downtown) has the most crimes of the 21 areas, though few people live there: it is where people work, shop and go out, so counting crimes per resident would be misleading. {least.area}, in the northeast San Fernando Valley, has the fewest.</>,
    stats: (
      <>
        <Stat label={`crimes in ${most.area} (Downtown), the area with the most`} value={fmt(most.n)} />
        <Stat label="residents in Downtown: a lot of activity, few people" value={`≈ ${fmt(DOWNTOWN_RESIDENTS)}`} note="Los Angeles Almanac (2024)" />
        <Stat label={`crimes in ${least.area}, the area with the fewest`} value={fmt(least.n)} />
      </>
    ),
    panels: <WherePanel d={d} />,
  };
}

function WherePanel({ d }: { d: Historical }) {
  const shapes = useAreaShapes();
  const [metric, setMetric] = useState<"count" | "density">("count");
  const [active, setActive] = useState<number | null>(null);
  const sqMi = useMemo(() => new Map(shapes.data?.features.map((f) => [f.properties.area_id, f.properties.sq_mi]) ?? []), [shapes.data]);
  const values = new Map(d.areas.map((a) => [a.area_id, metric === "count" ? a.n : a.n / 4 / (sqMi.get(a.area_id) ?? 1)]));
  const nameOf = (id: number) => d.areas.find((a) => a.area_id === id)?.area ?? shortName(shapes.data?.features.find((f) => f.properties.area_id === id)?.properties.name ?? "");
  return (
    <Panel
      title="Crimes by LAPD area, 2020–2023"
      actions={<Segmented label="Color the map by" value={metric} onChange={setMetric} options={[{ value: "count", label: "Crimes" }, { value: "density", label: "Per sq mi" }]} />}
      table={{ columns: ["Area", "Crimes 2020–23", "Per sq mi per year"], rows: [...d.areas].sort((a, b) => b.n - a.n).map((a) => [a.area, a.n, Math.round(a.n / 4 / (sqMi.get(a.area_id) ?? 1))]) }}
    >
      <ChoroplethMap values={values} format={fmt} legend={metric === "count" ? "Crimes, 2020–2023" : "Crimes per sq mi per year"} nameOf={nameOf} active={active} onActive={setActive}
        tipLines={(id) => {
          const a = d.areas.find((x) => x.area_id === id);
          return a ? [`${fmt(a.n)} crimes in four years`] : [];
        }} />
    </Panel>
  );
}

function Pareto(d: Historical): Chapter {
  return {
    layout: "one",
    lead: <>There are {d.meta.crime_types} crime types, but most are rare. Instead of a generic grouping, we followed the Pareto principle and studied the types that make up most of the cases. Hover the chart to see how much the first types add up to.</>,
    stats: (
      <>
        <Stat label="different crime types" value={String(d.meta.crime_types)} />
        <Stat label={`types (${Math.round((d.types_for_80pct / d.meta.crime_types) * 100)}%) explain 80% of cases`} value={String(d.types_for_80pct)} />
      </>
    ),
    panels: <ParetoPanel d={d} />,
  };
}

function ParetoPanel({ d }: { d: Historical }) {
  const counts = d.presentation.type_counts;
  const total = counts.reduce((a, b) => a + b, 0);
  const data = useMemo(() => {
    let run = 0;
    return counts.map((n, i) => {
      run += n;
      return { rank: i + 1, n, cum: Math.round((run / total) * 1000) / 10, name: d.top_types[i]?.type };
    });
  }, [counts, total, d.top_types]);
  return (
    <Panel className="panel--chart" title="Crimes per type, from most to least frequent"
      legend={<ChartKey items={[{ color: "var(--s1)", label: "Crimes" }, { color: "var(--s2)", label: "Cumulative %", mark: "line" }]} />}
      table={{ columns: ["Rank", "Crime type", "Crimes", "Cumulative %"], rows: data.slice(0, 20).map((x) => [x.rank, x.name ? prettyType(x.name) : "", x.n, x.cum]) }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={1}>
          {GRID}
          <XAxis dataKey="rank" {...AXIS} ticks={[1, 20, 40, 60, 80, 100, 120]} />
          <YAxis yAxisId="n" {...AXIS} width={48} tickFormatter={fmt} />
          <YAxis yAxisId="cum" orientation="right" {...AXIS} width={40} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
          <ReferenceLine yAxisId="cum" y={80} stroke="var(--text-2)" strokeDasharray="3 3" label={{ value: `${d.types_for_80pct} types = 80%`, position: "insideBottomRight", fill: "var(--text-2)", fontSize: 11 }} />
          <ReferenceLine yAxisId="n" x={d.types_for_80pct} stroke="var(--text-2)" strokeDasharray="3 3" />
          <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
            <TipBox title={payload[0].payload.name ? prettyType(payload[0].payload.name) : `Type #${payload[0].payload.rank}`}
              lines={[`${fmt(payload[0].payload.n)} crimes`, `Top ${payload[0].payload.rank} types: ${pct(payload[0].payload.cum)} of all crimes`]} />
          ) : null} />
          <Bar yAxisId="n" dataKey="n" isAnimationActive={false}>
            {data.map((x) => <Cell key={x.rank} fill={x.rank <= d.types_for_80pct ? "var(--s1)" : "var(--s1-faint)"} />)}
          </Bar>
          <Line yAxisId="cum" dataKey="cum" stroke="var(--s2)" strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </Panel>
  );
}

function Top(d: Historical): Chapter {
  const p = d.presentation;
  const top10 = p.type_profiles;
  const share = (top10.reduce((a, t) => a + t.n, 0) / d.meta.rows) * 100;
  const property = top10.filter((t) => !PERSON_CRIMES.has(t.type)).length;
  const firearm = p.weapons.find((w) => w.group === "Firearm")!;
  const types = top10.map((t) => ({ ...t, label: short(t.type), person: PERSON_CRIMES.has(t.type) }));
  return {
    layout: "two",
    lead: <>The ten most frequent crimes are mostly against property: vehicles, homes and identity. Most crimes involve no weapon at all, and when there is one, it is usually the body itself (hands, fists, feet).</>,
    stats: (
      <>
        <Stat label="of all crimes are one of these 10" value={pct(share)} />
        <Stat label="are property crimes" value={`${property} of 10`} />
        <Stat label="of crimes had no weapon recorded" value={pct(100 - d.meta.weapon_pct)} />
        <Stat label="of all crimes involved a firearm" value={`≈ ${Math.round((firearm.n / d.meta.rows) * 100)}%`} />
      </>
    ),
    panels: (
      <>
        <Panel title="The 10 most frequent crimes" subtitle={<ChartKey items={[{ color: "var(--s1)", label: "Property" }, { color: "var(--s2)", label: "Against people" }]} />}
          table={{ columns: ["Crime", "Cases", "Kind"], rows: types.map((t) => [t.label, t.n, t.person ? "Against people" : "Property"]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={types} layout="vertical" margin={{ left: 4, right: 16 }}>
              <XAxis type="number" {...AXIS} tickFormatter={fmt} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={160} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`${fmt(payload[0].payload.n)} cases`, pct((payload[0].payload.n / d.meta.rows) * 100) + " of all crimes"]} />
              ) : null} />
              <Bar dataKey="n" radius={H_BAR} maxBarSize={18}>
                {types.map((t) => <Cell key={t.type} fill={t.person ? "var(--s2)" : "var(--s1)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Which weapons are used?" subtitle={`Crimes with a weapon recorded (${pct(d.meta.weapon_pct)} of the total)`}
          table={{ columns: ["Weapon", "Crimes", "% of crimes with a weapon"], rows: p.weapons.map((w) => [w.group, w.n, w.pct]) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={p.weapons} layout="vertical" margin={{ left: 4, right: 16 }}>
              <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v}%`} />
              <YAxis type="category" dataKey="group" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={120} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={payload[0].payload.group} lines={[`${pct(payload[0].payload.pct)} of crimes with a weapon`, `${fmt(payload[0].payload.n)} crimes`]} />
              ) : null} />
              <Bar dataKey="pct" radius={H_BAR} maxBarSize={22}>
                {p.weapons.map((w) => <Cell key={w.group} fill={w.group === "Bodily force" ? "var(--s1)" : w.group === "Unknown or other" ? "var(--axis)" : "var(--s1-faint)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </>
    ),
  };
}

function Victims(d: Historical): Chapter {
  const p = d.presentation.type_profiles;
  const unknownSex = ((d.victims.sex.find((s) => s.sex === "X")?.n ?? 0) / d.meta.rows) * 100;
  const byType = (t: string) => p.find((x) => x.type === t)!;
  const vehicle = byType("VEHICLE - STOLEN");
  const partner = byType("INTIMATE PARTNER - SIMPLE ASSAULT");
  const adw = byType("ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT");
  const burglary = byType("BURGLARY");
  const withAge = p.filter((t) => t.median_age != null);
  const modeCount = withAge.filter((t) => t.age_mode_band === "25–34").length;
  return {
    layout: "two",
    lead: <>Who the victim is depends on the crime, but mostly through sex, not age. Women are most victims of intimate partner violence; men, of assault with a weapon and burglary. The median age barely moves: almost every crime sits between 35 and 39.</>,
    stats: (
      <>
        <Stat label="of victims have an unknown sex (X)" value={pct(unknownSex, 0)} note={`${pct(vehicle.pct_sex_unknown)} in stolen vehicles, where the victim is often a company`} />
        <Stat label="women in partner violence · men in assault with a weapon" value={`${Math.round(partner.pct_female!)}% · ${Math.round(adw.pct_male!)}%`} />
        <Stat label="median age of all victims" value={`${d.victims.median_age} years`} note={`${partner.median_age} in partner violence vs ${burglary.median_age} in burglary; 25–34 is the most common age in ${modeCount} of ${withAge.length} crimes`} />
      </>
    ),
    panels: <VictimPanels d={d} />,
  };
}

function VictimPanels({ d }: { d: Historical }) {
  const rows = [...d.presentation.type_profiles].filter((t) => t.pct_female != null).sort((a, b) => b.pct_female! - a.pct_female!).map((t) => ({ ...t, label: short(t.type) }));
  const ages = [...d.presentation.type_profiles].filter((t) => t.median_age != null).sort((a, b) => b.median_age! - a.median_age!).map((t) => ({ ...t, label: short(t.type) }));
  return (
    <>
      <Panel title="Victim sex by crime" subtitle="Victims with a known sex, %"
        legend={<ChartKey items={[{ color: "var(--s2)", label: "Women" }, { color: "var(--s1)", label: "Men" }]} />}
        table={{ columns: ["Crime", "% women", "% men", "% unknown sex"], rows: rows.map((t) => [t.label, t.pct_female ?? "–", t.pct_male ?? "–", t.pct_sex_unknown]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" stackOffset="expand" margin={{ left: 4, right: 16 }}>
            <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} />
            <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={160} interval={0} />
            <ReferenceLine x={0.5} stroke="var(--text-2)" strokeDasharray="3 3" />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={prettyType(payload[0].payload.type)} lines={[`Women ${pct(payload[0].payload.pct_female)} · men ${pct(payload[0].payload.pct_male)}`, `Sex unknown in ${pct(payload[0].payload.pct_sex_unknown)} of cases`]} />
            ) : null} />
            <Bar dataKey="pct_female" stackId="s" fill="var(--s2)" maxBarSize={18} />
            <Bar dataKey="pct_male" stackId="s" fill="var(--s1)" maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>
      <Panel title="Median victim age by crime" subtitle="Years; the line is the median of all victims"
        table={{ columns: ["Crime", "Median age", "Most common age"], rows: ages.map((t) => [t.label, t.median_age ?? "–", t.age_mode_band ?? "–"]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={ages} layout="vertical" margin={{ left: 4, right: 16 }}>
            <XAxis type="number" {...AXIS} domain={[0, 50]} />
            <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={160} interval={0} />
            <ReferenceLine x={d.victims.median_age} stroke="var(--text-1)" strokeDasharray="3 3" label={{ value: `${d.victims.median_age}`, position: "top", fill: "var(--text-2)", fontSize: 11 }} />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={prettyType(payload[0].payload.type)} lines={[`Median age ${payload[0].payload.median_age}`, `Most common: ${payload[0].payload.age_mode_band}`]} />
            ) : null} />
            <Bar dataKey="median_age" radius={H_BAR} maxBarSize={18}>
              {ages.map((t) => <Cell key={t.type} fill={t.median_age! <= 33 || t.median_age! >= 44 ? "var(--s1)" : "var(--s1-faint)"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    </>
  );
}

const PLACES = ["Street", "Home", "Parking lot", "Sidewalk"] as const;
const WEAPONS = ["None", "Bodily force", "Firearm or knife"] as const;

function Profiles(d: Historical): Chapter {
  return {
    layout: "one",
    lead: <>Crossing place and weapon splits the top crimes into two profiles. Thefts happen on the street, in parking lots and at home, with no weapon. Assaults happen on sidewalks and at home, with physical force. Click a column to sort by it.</>,
    stats: (
      <>
        <Stat label="Thefts" value="No weapon" note="Street, parking lots and homes" />
        <Stat label="Assaults" value="Bodily force" note="Sidewalks and homes" />
      </>
    ),
    panels: <ProfilesPanel d={d} />,
  };
}

function ProfilesPanel({ d }: { d: Historical }) {
  const [sort, setSort] = useState<string>("None");
  const value = (t: TypeProfile, k: string) => (k in t.place ? t.place[k as keyof TypeProfile["place"]] : t.weapon[k as keyof TypeProfile["weapon"]]);
  const rows = [...d.presentation.type_profiles].sort((a, b) => value(b, sort) - value(a, sort));
  const cols = [...PLACES, ...WEAPONS];
  return (
    <Panel className="panel--chart" title="Place and weapon: two crime profiles" subtitle="% of each crime. Home = house + apartment. Places do not add to 100% (other places are left out); weapons do, with other weapons."
      table={{ columns: ["Crime", ...cols], rows: rows.map((t) => [short(t.type), ...cols.map((c) => value(t, c))]) }}>
      <div className="table-wrap">
        <table className="matrix">
          <thead>
            <tr><th /><th colSpan={PLACES.length} className="matrix__group">Place (% of the crime)</th><th colSpan={WEAPONS.length} className="matrix__group">Weapon (% of the crime)</th></tr>
            <tr>
              <th>Crime</th>
              {cols.map((c) => (
                <th key={c} className={WEAPONS.includes(c as never) && c === "None" ? "matrix__split" : undefined}>
                  <button className="matrix__sort" aria-pressed={sort === c} onClick={() => setSort(c)}>{c}{sort === c ? " ↓" : ""}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.type}>
                <td title={prettyType(t.type)}>{short(t.type)}</td>
                {cols.map((c) => {
                  const v = value(t, c);
                  return <td key={c} className={`matrix__cell${c === "None" ? " matrix__split" : ""}`} style={shade(v, 100)}>{v < 0.5 ? "–" : Math.round(v)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// Cell color on the sequential ramp; text flips to white on the darker steps.
function shade(v: number, max: number, min = 0) {
  const step = Math.min(7, 1 + Math.floor(((v - min) / (max - min || 1)) * 7));
  if (v <= 0.5) return undefined;
  return { background: `var(--seq-${step})`, color: step >= 5 ? "var(--on-seq)" : undefined };
}

function Report(d: Historical): Chapter {
  const r = d.presentation.report;
  const days = d.days_to_report.slice(0, 10).map((t) => ({ ...t, label: shorten(prettyType(t.type), 30) }));
  return {
    layout: "one",
    lead: <>Almost everything is reported within a day. The exceptions are crimes the victim discovers late or finds hard to report: fraud, identity theft, and sexual crimes or crimes against children, which take weeks.</>,
    stats: (
      <>
        <Stat label="median time to report" value={`${r.median} day`} note={`The mean, ${r.mean} days, is pulled up by a few late reports`} />
        <Stat label="are reported the same day" value={pct(r.same_day_pct)} />
        <Stat label="within a week or less" value={`≈ ${Math.round(r.within_week_pct)}%`} />
      </>
    ),
    panels: (
      <Panel title="Crimes that take longest to report" subtitle="Median days between the crime and the report, types with at least 100 cases"
        table={{ columns: ["Crime type", "Median days", "Mean days", "Cases"], rows: d.days_to_report.map((t) => [prettyType(t.type), t.median, t.mean, t.n]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} layout="vertical" margin={{ left: 4, right: 24 }}>
            <XAxis type="number" {...AXIS} />
            <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={230} interval={0} />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={prettyType(payload[0].payload.type)} lines={[`Median ${payload[0].payload.median} days`, `Mean ${payload[0].payload.mean} days`, `${fmt(payload[0].payload.n)} cases`]} />
            ) : null} />
            <Bar dataKey="median" fill="var(--s1)" radius={H_BAR} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    ),
  };
}

function Rhythm(d: Historical): Chapter {
  const w = d.presentation.weekday_totals;
  return {
    layout: "stack",
    lead: <>Crime has a weekly and a daily rhythm, and each type keeps its own. Assaults lean to the weekend and the night; thefts to weekdays and working hours. Click a crime in the table to see its profile against all crimes.</>,
    stats: (
      <>
        <Stat label="more crimes on Friday than on Tuesday" value={`+${(((w[4] / w[1]) - 1) * 100).toFixed(1)}%`} />
        <Stat label="If crime were spread evenly" value="14.3% · 4.2%" note="per weekday · per hour" />
      </>
    ),
    panels: <RhythmPanels d={d} />,
  };
}

function RhythmPanels({ d }: { d: Historical }) {
  const [unit, setUnit] = useState<"day" | "hour">("day");
  const [sel, setSel] = useState<string | null>(null);
  const p = d.presentation;
  const labels = unit === "day" ? WEEKDAYS : Array.from({ length: 24 }, (_, h) => String(h));
  const totals = unit === "day" ? p.weekday_totals : p.hour_totals;
  const sum = totals.reduce((a, b) => a + b, 0);
  const all = totals.map((n) => (n / sum) * 100);
  const uniform = 100 / labels.length;
  const rows = p.type_profiles.map((t) => ({ type: t.type, values: unit === "day" ? t.by_day : t.by_hour }));
  const max = Math.max(...rows.flatMap((r) => r.values));
  const min = Math.min(...rows.flatMap((r) => r.values));
  const picked = rows.find((r) => r.type === sel);
  const chart = labels.map((l, i) => ({ label: l, all: Math.round(all[i] * 10) / 10, type: picked ? picked.values[i] : null }));
  return (
    <>
      <Panel title={`Share of each crime by ${unit === "day" ? "weekday" : "hour of the day"}`} subtitle={`Each row adds up to 100%; an even spread would be ${uniform.toFixed(1)}% per ${unit === "day" ? "day" : "hour"}. Default times (00:01, 12:00) left out.`}
        actions={<Segmented label="Split by" value={unit} onChange={setUnit} options={[{ value: "day", label: "Weekday" }, { value: "hour", label: "Hour" }]} />}
        table={{ columns: ["Crime", ...labels], rows: rows.map((r) => [short(r.type), ...r.values]) }}>
        <div className="table-wrap">
          <table className={`matrix matrix--${unit}`}>
            <thead><tr><th>Crime</th>{labels.map((l) => <th key={l}>{l}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.type} className={`matrix__row${sel === r.type ? " matrix__row--on" : ""}`} onClick={() => setSel(sel === r.type ? null : r.type)}>
                  <td title={prettyType(r.type)}><button className="matrix__pick" aria-pressed={sel === r.type}>{short(r.type)}</button></td>
                  {r.values.map((v, i) => <td key={i} className="matrix__cell" style={shade(v, max, min)} title={`${labels[i]}: ${pct(v)}`}>{unit === "day" ? v.toFixed(1) : Math.round(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title={picked ? `${short(picked.type)} vs all crimes` : `All crimes by ${unit === "day" ? "weekday" : "hour"}`} subtitle="% of crimes"
        legend={<ChartKey items={[{ color: "var(--s1-faint)", label: "All crimes" }, ...(picked ? [{ color: "var(--s2)", label: short(picked.type), mark: "line" as const }] : [])]} />}
        table={{ columns: [unit === "day" ? "Weekday" : "Hour", "All crimes %", ...(picked ? [`${short(picked.type)} %`] : [])], rows: chart.map((c) => [c.label, c.all, ...(picked ? [c.type ?? 0] : [])]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            {GRID}
            <XAxis dataKey="label" {...AXIS} interval={0} />
            <YAxis {...AXIS} width={40} tickFormatter={(v: number) => `${v}%`} />
            <ReferenceLine y={uniform} stroke="var(--text-2)" strokeDasharray="3 3" />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={unit === "day" ? payload[0].payload.label : `${payload[0].payload.label}:00`} lines={[`All crimes ${pct(payload[0].payload.all)}`, picked ? `${short(picked.type)} ${pct(payload[0].payload.type)}` : ""]} />
            ) : null} />
            <Bar dataKey="all" fill="var(--s1-faint)" radius={[3, 3, 0, 0]} maxBarSize={48} isAnimationActive={false} />
            {picked && <Line dataKey="type" stroke="var(--s2)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--s2)" }} isAnimationActive={false} />}
          </ComposedChart>
        </ResponsiveContainer>
      </Panel>
    </>
  );
}

function Evolution(d: Historical): Chapter {
  const y = (yr: number) => d.yearly.find((x) => x.year === yr)!.n;
  const covid = d.stages.find((s) => s.stage === "COVID")!.avg;
  const stable = d.stages.find((s) => s.stage === "Stable")!.avg;
  const area = d.areas[0];
  const shop = [...d.type_trends.rising].sort((a, b) => b.n - a.n)[0];
  return {
    layout: "top-two",
    lead: <>Crime dipped during COVID, rose from mid-2021 through 2022 and leveled off in 2022–2023, above where it started. {area.area} is the area that grew most, and {prettyType(shop.type).toLowerCase().replace(/ \(.*\)/, "")} is the most common of the fast-rising crimes.</>,
    stats: (
      <>
        <Stat label="crimes from 2020 to 2023" value={`+${((y(2023) / y(2020) - 1) * 100).toFixed(1)}%`} />
        <Stat label="a month during COVID" value={`≈ ${fmt(Math.round(covid / 100) * 100)}`} />
        <Stat label="a month in 2022–2023" value={`≈ ${fmt(Math.round(stable / 100) * 100)}`} />
      </>
    ),
    panels: <EvolutionPanels d={d} covid={covid} stable={stable} />,
  };
}

function EvolutionPanels({ d, covid, stable }: { d: Historical; covid: number; stable: number }) {
  const types = [...d.type_trends.rising, ...d.type_trends.falling].sort((a, b) => b.slope_pct - a.slope_pct).map((t) => ({ ...t, label: shorten(prettyType(t.type), 26) }));
  const areas = d.areas.map((a) => ({ ...a }));
  return (
    <>
      <Panel title="Crimes per month, 2020–2023"
        legend={<ChartKey items={[{ color: "var(--s1)", label: "Crimes", mark: "line" }, { color: "var(--hover)", label: "COVID dip (Mar 2020 – Jun 2021)" }]} />}
        table={{ columns: ["Month", "Crimes"], rows: d.monthly.map((m) => [monthLabel(m.month), m.n]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={d.monthly} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}>
            {GRID}
            <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "")} interval={0} />
            <YAxis {...AXIS} width={44} tickFormatter={fmt} domain={[3000, "auto"]} />
            <ReferenceArea x1="2020-03" x2="2021-06" fill="var(--text-2)" fillOpacity={0.08} />
            <ReferenceLine y={covid} stroke="var(--text-2)" strokeDasharray="3 3" label={{ value: `COVID ≈ ${fmt(Math.round(covid / 100) * 100)}/month`, position: "insideBottomLeft", fill: "var(--text-2)", fontSize: 11 }} />
            <ReferenceLine y={stable} stroke="var(--s2)" strokeDasharray="3 3" label={{ value: `2022–23 ≈ ${fmt(Math.round(stable / 100) * 100)}/month`, position: "insideTopRight", fill: "var(--s2)", fontSize: 11 }} />
            <Tooltip cursor={{ stroke: "var(--axis)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={monthLabel(payload[0].payload.month)} lines={[`${fmt(payload[0].payload.n)} crimes`]} />
            ) : null} />
            <Line dataKey="n" stroke="var(--s1)" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </Panel>
      <Panel title="Trend by area" subtitle={`Change per year, 2020–2023. ${areas[0].area} in orange; hover for each area.`} table={{ columns: ["Area", "% per year", "2020", "2023"], rows: areas.map((a) => [a.area, a.slope_pct, a.by_year["2020"], a.by_year["2023"]]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={areas} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            {GRID}
            <XAxis dataKey="area" {...AXIS} tick={false} height={8} />
            <YAxis {...AXIS} width={36} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={payload[0].payload.area} lines={[`+${payload[0].payload.slope_pct}% per year`, `${fmt(payload[0].payload.by_year["2020"])} (2020) → ${fmt(payload[0].payload.by_year["2023"])} (2023)`]} />
            ) : null} />
            <Bar dataKey="slope_pct" radius={[3, 3, 0, 0]} maxBarSize={20}>
              {areas.map((a, i) => <Cell key={a.area_id} fill={i === 0 ? "var(--s2)" : "var(--s1)"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>
      <Panel title="Fastest rising and falling crime types" subtitle={`Change per year, types with at least ${d.type_trends.min_cases} cases`}
        table={{ columns: ["Crime type", "% per year", "Cases"], rows: types.map((t) => [prettyType(t.type), t.slope_pct, t.n]) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={types} layout="vertical" margin={{ left: 4, right: 16 }}>
            <XAxis type="number" {...AXIS} tickFormatter={(v: number) => `${v}%`} />
            <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={180} interval={0} />
            <ReferenceLine x={0} stroke="var(--text-2)" />
            <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={prettyType(payload[0].payload.type)} lines={[`${payload[0].payload.slope_pct > 0 ? "+" : ""}${payload[0].payload.slope_pct}% per year`, `${fmt(payload[0].payload.n)} cases`]} />
            ) : null} />
            <Bar dataKey="slope_pct" radius={H_BAR} maxBarSize={14}>
              {types.map((t) => <Cell key={t.type} fill={t.slope_pct > 0 ? "var(--s2)" : "var(--s1)"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    </>
  );
}

/* ---------- Wrap-up ---------- */

function Conclusions(d: Historical): Chapter {
  const p = d.presentation.type_profiles;
  const t = (k: string) => p.find((x) => x.type === k)!;
  const property = p.filter((x) => !PERSON_CRIMES.has(x.type)).length;
  const items: { title: string; text: ReactNode; to: ProjectChapterId }[] = [
    { title: "A few types make up most crimes", to: "pareto", text: <>Only {d.types_for_80pct} of {d.meta.crime_types} types add up to 80% of cases; {property} of the 10 most frequent are property crimes.</> },
    { title: "The victim depends on the crime", to: "victims", text: <>Women: {pct(t("INTIMATE PARTNER - SIMPLE ASSAULT").pct_female!)} of intimate partner violence victims and {pct(t("THEFT OF IDENTITY").pct_female!)} of identity theft. Men: {Math.round(t("ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT").pct_male!)}% of assault with a weapon and {pct(t("BURGLARY").pct_male!)} of burglary. Median age: {d.victims.median_age}.</> },
    { title: "After COVID, back to the earlier level and a bit more", to: "evolution", text: <>Crime rose from mid-2021 through 2022 and leveled off in 2022–2023. Central and shoplifting grew the most.</> },
    { title: "Thefts and assaults: two patterns of place and time", to: "profiles", text: <>Thefts: street, parking lots and homes, afternoon and evening, no weapon. Assaults: sidewalks and homes, weekends, physical force. Peaks in the late afternoon, on Fridays and on weekend nights; the month barely matters.</> },
    { title: "Some crimes are reported late", to: "report", text: <>Fraud, identity theft and sexual crimes or crimes against children take weeks to be reported; assaults, the same day.</> },
  ];
  return {
    layout: "cover",
    lead: null,
    stats: null,
    panels: (
      <section className="wrap">
        <h2 className="wrap__title">Conclusions</h2>
        <ol className="conclusions">
          {items.map((c, i) => (
            <li key={c.to}>
              <span className="conclusions__n">{i + 1}</span>
              <div>
                <b>{c.title}</b>
                <p>{c.text}</p>
                <More to={go(c.to)}>See the evidence</More>
              </div>
            </li>
          ))}
        </ol>
      </section>
    ),
  };
}

function NextSteps(): Chapter {
  const extend: { title: string; text: string; link?: { to: string; label: string } }[] = [
    { title: "Crimes per resident", text: "Take each area's population into account to compare them fairly.", link: { to: "#/study/where", label: "Started: the map shows crimes per square mile" } },
    { title: "Street-level heat map", text: "Use latitude and longitude to see which streets concentrate crime within each area." },
    { title: "A simple predictive model", text: "Predict the most likely crime type from the hour, day and place. Carefully, because it can repeat the biases in the data." },
  ];
  const act: { title: string; text: string; link?: { to: string; label: string } }[] = [
    { title: "More patrols where and when they are needed", text: "Reinforce patrols in the areas and hours with more crime: afternoons, Fridays and weekend nights." },
    { title: "Weekly tracking by area", text: "Review each area's crimes every week and assign resources based on what it shows.", link: { to: "#/", label: "This is what the Now view does with live data" } },
    { title: "Prevention campaigns", text: "On vehicle theft, and on fraud and identity theft, which are also reported late." },
  ];
  const Col = ({ title, items }: { title: string; items: typeof extend }) => (
    <section className="next__col">
      <h3>{title}</h3>
      <ul>
        {items.map((x) => (
          <li key={x.title}>
            <b>{x.title}</b>
            <p>{x.text}</p>
            {x.link && <More to={x.link.to}>{x.link.label}</More>}
          </li>
        ))}
      </ul>
    </section>
  );
  return {
    layout: "cover",
    lead: null,
    stats: null,
    panels: (
      <section className="wrap">
        <h2 className="wrap__title">Next steps</h2>
        <div className="next">
          <Col title="Extend the analysis" items={extend} />
          <Col title="Take action" items={act} />
        </div>
        <p className="cover__note">Thank you! Questions?</p>
      </section>
    ),
  };
}
