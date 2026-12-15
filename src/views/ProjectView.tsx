import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChoroplethMap } from "../components/ChoroplethMap";
import { TipBox } from "../components/ChartTooltip";
import { fmt, monthLabel, pct, prettyType, WEEKDAYS } from "../lib/format";
import type { Historical, TypeProfile } from "../types";
import "./project.css";

// The group's final course presentation, redesigned as one-screen stories: each screen leads with
// its finding as a headline, backs it with two to four key numbers, and gives the rest of the
// screen to one or two visuals. Every number comes from historical.json (scripts/build_historical.py).

export const PROJECT_CHAPTERS = [
  { id: "cover", title: "The project", group: "Introduction" },
  { id: "dataset", title: "The dataset", group: "Introduction" },
  { id: "method", title: "Method and cleaning", group: "Introduction" },
  { id: "where", title: "Where", group: "Findings" },
  { id: "what", title: "What", group: "Findings" },
  { id: "how", title: "Weapon and place", group: "Findings" },
  { id: "victims", title: "Victims", group: "Findings" },
  { id: "report", title: "Reporting", group: "Findings" },
  { id: "rhythm", title: "Day and hour", group: "Findings" },
  { id: "evolution", title: "Evolution", group: "Findings" },
  { id: "conclusions", title: "Conclusions", group: "Wrap-up" },
  { id: "next", title: "Next steps", group: "Wrap-up" },
] as const;
export type ProjectChapterId = (typeof PROJECT_CHAPTERS)[number]["id"];

const TEAM = ["Chun Yeen Huang Lu", "Shinheui Lee Lee", "Yuan Liu", "Esther Martínez Mendoza", "Marina Wolff Branco"];
const SOURCE_URL = "https://data.lacity.org/Public-Safety/Crime-Data-from-2020-to-2024/2nrs-mtv8";
const DOWNTOWN_RESIDENTS = 62000; // Los Angeles Almanac (2024), as cited in the presentation

// Plain-English names for the LAPD descriptions that appear on these screens.
const NAMES: Record<string, string> = {
  "VEHICLE - STOLEN": "Stolen vehicle",
  "BATTERY - SIMPLE ASSAULT": "Simple assault",
  "THEFT OF IDENTITY": "Identity theft",
  "BURGLARY FROM VEHICLE": "Burglary from a vehicle",
  BURGLARY: "Burglary",
  "VANDALISM - FELONY ($400 & OVER, ALL CHURCH VANDALISMS)": "Vandalism ($400 or more)",
  "ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT": "Assault with a weapon",
  "THEFT PLAIN - PETTY ($950 & UNDER)": "Petty theft",
  "INTIMATE PARTNER - SIMPLE ASSAULT": "Intimate partner violence",
  "THEFT FROM MOTOR VEHICLE - PETTY ($950 & UNDER)": "Theft from a vehicle",
  "SEX OFFENDER REGISTRANT OUT OF COMPLIANCE": "Sex offender not registered",
  "EMBEZZLEMENT, GRAND THEFT ($950.01 & OVER)": "Embezzlement",
  "SEX,UNLAWFUL(INC MUTUAL CONSENT, PENETRATION W/ FRGN OBJ": "Unlawful sex",
  "DOCUMENT FORGERY / STOLEN FELONY": "Document forgery",
  "CRM AGNST CHLD (13 OR UNDER) (14-15 & SUSP 10 YRS OLDER)": "Crime against a child",
  "UNAUTHORIZED COMPUTER ACCESS": "Computer intrusion",
  "BUNCO, GRAND THEFT": "Fraud (bunco)",
  "LETTERS, LEWD  -  TELEPHONE CALLS, LEWD": "Lewd letters or calls",
  "THEFT-GRAND ($950.01 & OVER)EXCPT,GUNS,FOWL,LIVESTK,PROD": "Grand theft",
  PICKPOCKET: "Pickpocketing",
  "SHOPLIFTING-GRAND THEFT ($950.01 & OVER)": "Shoplifting ($950 or more)",
  "VEHICLE, STOLEN - OTHER (MOTORIZED SCOOTERS, BIKES, ETC)": "Stolen scooter or bike",
  "SHOPLIFTING - PETTY THEFT ($950 & UNDER)": "Shoplifting (petty)",
  "VEHICLE - ATTEMPT STOLEN": "Attempted vehicle theft",
  "DRIVING WITHOUT OWNER CONSENT (DWOC)": "Driving without owner consent",
  PIMPING: "Pimping",
  "ASSAULT WITH DEADLY WEAPON ON POLICE OFFICER": "Assault on a police officer",
  "THEFT FROM MOTOR VEHICLE - ATTEMPT": "Attempted theft from a vehicle",
  "HUMAN TRAFFICKING - COMMERCIAL SEX ACTS": "Human trafficking",
};
const name = (t: string) => NAMES[t] ?? prettyType(t);
const PERSON_CRIMES = new Set(["BATTERY - SIMPLE ASSAULT", "ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT", "INTIMATE PARTNER - SIMPLE ASSAULT"]);

const href = (id: ProjectChapterId) => `#/project/${id}`;
const round100 = (n: number) => Math.round(n / 100) * 100;
const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 13 }, tickLine: false };

/* ---------- Shell ---------- */

interface Screen {
  eyebrow?: string;
  title?: ReactNode;
  dek?: ReactNode;
  kpis?: { value: ReactNode; label: ReactNode }[];
  body: ReactNode;
  bare?: boolean; // the cover and wrap-up screens draw their own header
}

export function ProjectView({ d, chapter, onChapter }: { d: Historical; chapter: ProjectChapterId; onChapter: (c: ProjectChapterId) => void }) {
  const i = PROJECT_CHAPTERS.findIndex((c) => c.id === chapter);
  const prev = PROJECT_CHAPTERS[i - 1];
  const next = PROJECT_CHAPTERS[i + 1];
  const screen = useScreen(d, chapter);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select") || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowRight" && next) onChapter(next.id);
      if (e.key === "ArrowLeft" && prev) onChapter(prev.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="pj">
      <nav className="pj-nav" aria-label="Chapters">
        <ol>
          {PROJECT_CHAPTERS.map((c, n) => (
            <li key={c.id}>
              {c.group !== PROJECT_CHAPTERS[n - 1]?.group && <span className="pj-nav__group">{c.group}</span>}
              <a href={href(c.id)} aria-current={c.id === chapter ? "step" : undefined} onClick={(e) => { e.preventDefault(); onChapter(c.id); }}>
                <span className="pj-nav__n">{String(n + 1).padStart(2, "0")}</span>{c.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <article className={`pj-stage${screen.bare ? " pj-stage--bare" : ""}`} key={chapter}>
        {!screen.bare && (
          <header className="pj-head">
            <div className="pj-head__text">
              <p className="pj-eyebrow">{String(i + 1).padStart(2, "0")} · {screen.eyebrow ?? PROJECT_CHAPTERS[i].title}</p>
              <h2 className="pj-title">{screen.title}</h2>
              {screen.dek && <p className="pj-dek">{screen.dek}</p>}
            </div>
            {screen.kpis && (
              <dl className="pj-kpis">
                {screen.kpis.map((k, n) => (
                  <div key={n} className="pj-kpi">
                    <dt>{k.label}</dt>
                    <dd>{k.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </header>
        )}
        <div className="pj-body">{screen.body}</div>
        <footer className="pj-foot">
          {prev ? <a className="pj-foot__link" href={href(prev.id)} onClick={(e) => { e.preventDefault(); onChapter(prev.id); }}>← {prev.title}</a> : <span />}
          <div className="pj-progress" aria-label={`Chapter ${i + 1} of ${PROJECT_CHAPTERS.length}`}>
            <span className="pj-progress__bar"><i style={{ width: `${((i + 1) / PROJECT_CHAPTERS.length) * 100}%` }} /></span>
            {i + 1} / {PROJECT_CHAPTERS.length}
          </div>
          {next ? <a className="pj-foot__link pj-foot__link--next" href={href(next.id)} onClick={(e) => { e.preventDefault(); onChapter(next.id); }}>{next.title} →</a> : <span />}
        </footer>
      </article>
    </div>
  );
}

function useScreen(d: Historical, chapter: ProjectChapterId): Screen {
  switch (chapter) {
    case "cover": return Cover(d);
    case "dataset": return Dataset(d);
    case "method": return Method(d);
    case "where": return Where(d);
    case "what": return What(d);
    case "how": return How(d);
    case "victims": return Victims(d);
    case "report": return Report(d);
    case "rhythm": return Rhythm(d);
    case "evolution": return Evolution(d);
    case "conclusions": return Conclusions(d);
    case "next": return Next();
  }
}

/* ---------- Building blocks ---------- */

function Card({ title, note, actions, children, className }: { title?: ReactNode; note?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`pj-card${className ? ` ${className}` : ""}`}>
      {(title || actions) && (
        <header className="pj-card__head">
          <div>
            {title && <h3>{title}</h3>}
            {note && <p>{note}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className="pj-card__body">{children}</div>
    </section>
  );
}

function Legend({ items }: { items: [string, string][] }) {
  return <ul className="pj-legend">{items.map(([c, l]) => <li key={l}><i style={{ background: c }} />{l}</li>)}</ul>;
}

// Labeled horizontal bars in plain HTML, so labels stay full-size and rows share the card's height.
function Bars({ rows, max, onHover, active }: {
  rows: { key: string | number; label: ReactNode; value: number; text: string; color?: string; strong?: boolean }[];
  max?: number;
  onHover?: (key: string | number | null) => void;
  active?: string | number | null;
}) {
  const top = max ?? Math.max(...rows.map((r) => r.value));
  return (
    <ol className="pj-bars" onMouseLeave={() => onHover?.(null)}>
      {rows.map((r) => (
        <li key={r.key} className={`${r.strong ? "is-strong" : ""}${active != null && active !== r.key ? " is-dim" : ""}`} onMouseEnter={() => onHover?.(r.key)}>
          <span className="pj-bars__label">{r.label}</span>
          <span className="pj-bars__track"><i style={{ width: `${Math.max(0.5, (r.value / top) * 100)}%`, background: r.color ?? "var(--s1)" }} /></span>
          <span className="pj-bars__value">{r.text}</span>
        </li>
      ))}
    </ol>
  );
}

// One bar split into parts that add up to 100%, labeled in place and in a key below.
function Split({ parts }: { parts: { label: string; value: number; color: string; ink?: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const share = (v: number) => (v / total) * 100;
  return (
    <div className="pj-split">
      <div className="pj-split__bar">
        {parts.map((p) => (
          <span key={p.label} style={{ flexGrow: p.value, background: p.color, color: p.ink ?? "var(--text-1)" }} title={`${p.label}: ${pct(share(p.value))}`}>
            {share(p.value) >= 6 && <b>{pct(share(p.value))}</b>}
          </span>
        ))}
      </div>
      <ul className="pj-split__key">
        {parts.map((p) => <li key={p.label}><i style={{ background: p.color }} />{p.label} <b>{pct(share(p.value))}</b></li>)}
      </ul>
    </div>
  );
}

/* ---------- Introduction ---------- */

function Cover(d: Historical): Screen {
  const index: { id: ProjectChapterId; title: string; text: string }[] = [
    { id: "dataset", title: "The dataset", text: "Four years of LAPD records" },
    { id: "method", title: "Method and cleaning", text: "Four steps, six data problems fixed" },
    { id: "where", title: "Findings", text: "Where, what, how, who, when, and how it changed" },
    { id: "conclusions", title: "Conclusions and next steps", text: "Five takeaways and what to do with them" },
  ];
  return {
    bare: true,
    body: (
      <div className="pj-cover">
        <div className="pj-cover__main">
          <p className="pj-eyebrow">Exploratory data analysis · Final project · Group 5</p>
          <h1 className="pj-cover__title">Crime in Los Angeles, <span>2020–2023</span></h1>
          <p className="pj-cover__lead">What four years of police records say about where, when and to whom crime happens, and what the data gets wrong.</p>
          <ul className="pj-cover__team">{TEAM.map((n) => <li key={n}>{n}</li>)}</ul>
          <p className="pj-cover__course">Master's course in exploratory data analysis (MUDAB) · Barcelona School of Management, UPF</p>
        </div>
        <ol className="pj-cover__index">
          {index.map((s, n) => (
            <li key={s.id}>
              <a href={href(s.id)}>
                <span className="pj-cover__n">{n + 1}</span>
                <span><b>{s.title}</b><span>{s.text}</span></span>
                <span aria-hidden className="pj-cover__go">→</span>
              </a>
            </li>
          ))}
        </ol>
        <dl className="pj-cover__facts">
          <div><dd>{fmt(d.steps.raw_rows)}</dd><dt>crimes recorded</dt></div>
          <div><dd>4</dd><dt>years, 2020 to 2023</dt></div>
          <div><dd>{d.meta.areas}</dd><dt>LAPD areas</dt></div>
          <div><dd>{d.meta.crime_types}</dd><dt>types of crime</dt></div>
        </dl>
      </div>
    ),
  };
}

const KEPT: { q: string; text: string; cols: [string, string][] }[] = [
  { q: "When?", text: "Date and time of the crime and of the report", cols: [["date_occurred", "day it happened"], ["time_occurred", "time, stored as 1445 = 14:45"], ["date_reported", "day it was reported"]] },
  { q: "Where?", text: "Police area and type of place", cols: [["area_name", "one of 21 LAPD areas"], ["premise_description", "street, home, parking lot…"]] },
  { q: "What?", text: "Type of crime and weapon", cols: [["crime_description", "131 types"], ["weapon_description", "empty when there was none"]] },
  { q: "Who?", text: "The victim", cols: [["victim_age", "0 or below = unknown"], ["victim_sex", "X = unknown"], ["victim_descent", "ethnic origin"]] },
];
const DROPPED: { why: string; cols: string[] }[] = [
  { why: "Codes that repeat a description", cols: ["crime_code", "premise_code", "weapon_code", "crime_code_1"] },
  { why: "Extra crimes, almost always empty", cols: ["crime_code_2", "crime_code_3", "crime_code_4"] },
  { why: "Exact location; we work by area", cols: ["location", "cross_street", "latitude", "longitude", "reporting_district"] },
  { why: "Case status and severity", cols: ["status", "status_description", "part"] },
  { why: "Ids used for checks, then dropped", cols: ["division_number", "area"] },
  { why: "How the crime was done", cols: ["modus_operandi"] },
];

function Dataset(d: Historical): Screen {
  return {
    title: <>We kept 10 of the 28 columns: the ones that answer when, where, what and who.</>,
    dek: <>A sample of the LAPD's <a href={SOURCE_URL} target="_blank" rel="noreferrer">Crime Data from 2020 to 2024</a> on data.lacity.org, limited to 2020–2023. Each row is one reported crime.</>,
    kpis: [
      { value: fmt(d.steps.raw_rows), label: "rows" },
      { value: "28 → 10", label: "columns" },
    ],
    body: (
      <div className="pj-grid pj-grid--dataset">
        <div className="pj-questions">
          {KEPT.map((k) => (
            <section key={k.q} className="pj-q">
              <h3>{k.q}</h3>
              <p>{k.text}</p>
              <ul>{k.cols.map(([c, t]) => <li key={c}><code>{c}</code><span>{t}</span></li>)}</ul>
            </section>
          ))}
        </div>
        <Card title="18 columns dropped, and why">
          <ul className="pj-dropped">
            {DROPPED.map((g) => (
              <li key={g.why}>
                <b>{g.why}</b>
                <span>{g.cols.map((c) => <code key={c}>{c}</code>)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    ),
  };
}

function Method(d: Historical): Screen {
  const s = d.steps;
  const steps = [
    { title: "Clean", text: "Duplicates, missing values, errors, date formats" },
    { title: "Explore", text: "Each variable on its own" },
    { title: "Relate", text: "Crime, place, weapon, victim and report together" },
    { title: "Follow over time", text: "Trend, and patterns by hour, day and month" },
  ];
  const fixes: { n: number; problem: string; before: string[]; after: string }[] = [
    { n: s.duplicates_removed, problem: "duplicate crimes", before: ["same row twice"], after: "kept once" },
    { n: s.area_name_variants, problem: "spellings for 21 area names", before: ["Southeast", "SOUTHEAST", "southeast", "Southeast␣"], after: "Southeast" },
    { n: s.unknown_age, problem: "victim ages of 0 or below", before: ["0", "−1"], after: "unknown age" },
    { n: s.impossible_report_dates, problem: "reports dated 2047–2054", before: ["2051-03-04"], after: "report date removed" },
    { n: d.presentation.cleaning.numeric_times, problem: "times stored as numbers", before: ["1445"], after: "14:45" },
    { n: d.presentation.cleaning.missing_sex, problem: "victims with no sex recorded", before: ["(empty)"], after: "X, unknown" },
  ];
  return {
    title: <>Four steps, and six data problems fixed before any chart.</>,
    dek: <>Nothing was invented: unknown values were marked as unknown and left out of the statistics they would distort. {fmt(s.clean_rows)} of {fmt(s.raw_rows)} rows were kept.</>,
    body: (
      <div className="pj-grid pj-grid--method">
        <ol className="pj-steps">
          {steps.map((st, n) => (
            <li key={st.title}>
              <span className="pj-steps__n">{n + 1}</span>
              <div><b>{st.title}</b><span>{st.text}</span></div>
            </li>
          ))}
        </ol>
        <Card title="Problem found → how we fixed it">
          <table className="pj-fixes">
            <tbody>
              {fixes.map((f) => (
                <tr key={f.problem}>
                  <td className="pj-fixes__n">{fmt(f.n)}</td>
                  <td className="pj-fixes__problem">{f.problem}</td>
                  <td className="pj-fixes__before">{f.before.map((b) => <code key={b}>{b}</code>)}</td>
                  <td className="pj-fixes__arrow" aria-hidden>→</td>
                  <td className="pj-fixes__after"><code>{f.after}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    ),
  };
}

/* ---------- Findings ---------- */

function Where(d: Historical): Screen {
  const sorted = [...d.areas].sort((a, b) => b.n - a.n);
  const most = sorted[0];
  const least = sorted.at(-1)!;
  return {
    title: <>{most.area} has twice the crimes of {least.area}, with only about {fmt(DOWNTOWN_RESIDENTS)} residents.</>,
    dek: <>Downtown is where people work, shop and go out, so crime follows activity more than population. Hover an area to find it on the map.</>,
    kpis: [
      { value: fmt(most.n), label: `crimes in ${most.area}` },
      { value: fmt(least.n), label: `in ${least.area}` },
      { value: `${(most.n / least.n).toFixed(1)}×`, label: "difference" },
    ],
    body: <WhereBody d={d} sorted={sorted} />,
  };
}

function WhereBody({ d, sorted }: { d: Historical; sorted: Historical["areas"] }) {
  const [active, setActive] = useState<number | null>(null);
  const values = new Map(d.areas.map((a) => [a.area_id, a.n]));
  return (
    <div className="pj-grid pj-grid--where">
      <Card title="Crimes by LAPD area, 2020–2023">
        <ChoroplethMap values={values} format={fmt} legend="Crimes, 2020–2023" nameOf={(id) => d.areas.find((a) => a.area_id === id)?.area ?? ""} active={active} onActive={setActive}
          tipLines={(id) => [`${fmt(d.areas.find((a) => a.area_id === id)?.n ?? 0)} crimes`]} />
      </Card>
      <Card title="All 21 areas, ranked">
        <Bars active={active} onHover={(k) => setActive(k as number | null)}
          rows={sorted.map((a, n) => ({ key: a.area_id, label: a.area, value: a.n, text: fmt(a.n), color: n === 0 ? "var(--s2)" : "var(--s1)", strong: n === 0 || n === sorted.length - 1 }))} />
      </Card>
    </div>
  );
}

function What(d: Historical): Screen {
  const top10 = d.presentation.type_profiles;
  const share = (top10.reduce((a, t) => a + t.n, 0) / d.meta.rows) * 100;
  const property = top10.filter((t) => !PERSON_CRIMES.has(t.type)).length;
  return {
    title: <>{d.types_for_80pct} of {d.meta.crime_types} crime types make up 80% of all crimes, so we studied those one by one.</>,
    dek: <>Rather than lumping crimes into broad groups, we followed the Pareto principle. The ten most frequent alone are {pct(share)} of the total, and {property} of them are crimes against property.</>,
    kpis: [
      { value: d.types_for_80pct, label: "types = 80% of crimes" },
      { value: pct(share, 0), label: "in the top 10" },
      { value: `${property} of 10`, label: "against property" },
    ],
    body: (
      <div className="pj-grid pj-grid--what">
        <Card title="How fast crimes add up" note="Crime types ranked from most to least frequent; the line is their running share of all crimes">
          <Pareto d={d} />
        </Card>
        <Card title="The 10 most frequent crimes" actions={<Legend items={[["var(--s1)", "Property"], ["var(--s2)", "Against people"]]} />}>
          <Bars rows={top10.map((t) => ({ key: t.type, label: name(t.type), value: t.n, text: fmt(t.n), color: PERSON_CRIMES.has(t.type) ? "var(--s2)" : "var(--s1)" }))} />
        </Card>
      </div>
    ),
  };
}

function Pareto({ d }: { d: Historical }) {
  const counts = d.presentation.type_counts;
  const total = counts.reduce((a, b) => a + b, 0);
  const data = useMemo(() => {
    let run = 0;
    return counts.map((n, i) => {
      run += n;
      return { rank: i + 1, cum: Math.round((run / total) * 1000) / 10, n, type: d.top_types[i]?.type };
    });
  }, [counts, total, d.top_types]);
  const k = d.types_for_80pct;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 12, right: 20, left: 0, bottom: 20 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="rank" type="number" domain={[1, counts.length]} ticks={[1, k, 50, 100, counts.length]} {...AXIS}
          label={{ value: "Number of crime types, most frequent first", position: "insideBottom", offset: -14, fill: "var(--text-2)", fontSize: 13 }} />
        <YAxis {...AXIS} width={48} domain={[0, 100]} ticks={[0, 25, 50, 80, 100]} tickFormatter={(v: number) => `${v}%`} />
        <ReferenceArea x1={1} x2={k} fill="var(--s1)" fillOpacity={0.08} />
        <ReferenceLine y={80} stroke="var(--text-2)" strokeDasharray="4 4" />
        <ReferenceLine x={k} stroke="var(--text-2)" strokeDasharray="4 4" label={{ value: `${k} types → 80% of crimes`, position: "right", fill: "var(--text-1)", fontSize: 14, fontWeight: 600 }} />
        <Tooltip cursor={{ stroke: "var(--axis)" }} content={({ active, payload }) => active && payload?.length ? (
          <TipBox title={payload[0].payload.type ? name(payload[0].payload.type) : `Type #${payload[0].payload.rank}`}
            lines={[`${fmt(payload[0].payload.n)} crimes`, `Top ${payload[0].payload.rank} types: ${pct(payload[0].payload.cum)} of all crimes`]} />
        ) : null} />
        <Line dataKey="cum" stroke="var(--s1)" strokeWidth={3} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

const PLACES = ["Street", "Home", "Parking lot", "Sidewalk"] as const;
const WEAPONS = ["None", "Bodily force", "Firearm or knife"] as const;

function How(d: Historical): Screen {
  const w = d.presentation.weapons;
  const get = (g: string) => w.find((x) => x.group === g)?.n ?? 0;
  const armed = w.reduce((a, x) => a + x.n, 0);
  return {
    title: <>Two crimes in three involve no weapon, and thefts and assaults happen in different places.</>,
    dek: <>Thefts happen on the street, in parking lots and at home, without a weapon. Assaults happen on sidewalks and at home, with physical force. Click a column to sort the table.</>,
    body: (
      <div className="pj-grid pj-grid--stack">
        <Card title="Weapon used, all crimes">
          <Split parts={[
            { label: "No weapon", value: d.meta.rows - armed, color: "var(--grid)" },
            { label: "Bodily force (hands, fists, feet)", value: get("Bodily force"), color: "var(--s1)", ink: "#fff" },
            { label: "Firearm", value: get("Firearm"), color: "var(--s2)", ink: "#fff" },
            { label: "Other weapon or unknown", value: armed - get("Bodily force") - get("Firearm"), color: "var(--s1-faint)" },
          ]} />
        </Card>
        <Card title="Place and weapon for the 10 most frequent crimes" note="% of each crime. Home = house or apartment. Less common places are left out, so places don't add up to 100%.">
          <ProfileTable d={d} />
        </Card>
      </div>
    ),
  };
}

function ProfileTable({ d }: { d: Historical }) {
  const [sort, setSort] = useState<string>("None");
  const value = (t: TypeProfile, k: string) => (k in t.place ? t.place[k as keyof TypeProfile["place"]] : t.weapon[k as keyof TypeProfile["weapon"]]);
  const rows = [...d.presentation.type_profiles].sort((a, b) => value(b, sort) - value(a, sort));
  const Th = ({ c, split }: { c: string; split?: boolean }) => (
    <th className={split ? "pj-matrix__split" : undefined} aria-sort={sort === c ? "descending" : undefined}>
      <button onClick={() => setSort(c)}>{c}{sort === c ? " ↓" : ""}</button>
    </th>
  );
  return (
    <table className="pj-matrix">
      <thead>
        <tr className="pj-matrix__groups"><th /><th colSpan={PLACES.length}>Where it happens</th><th colSpan={WEAPONS.length} className="pj-matrix__split">Weapon</th></tr>
        <tr><th>Crime</th>{PLACES.map((c) => <Th key={c} c={c} />)}{WEAPONS.map((c, n) => <Th key={c} c={c} split={n === 0} />)}</tr>
      </thead>
      <tbody>
        {rows.map((t) => (
          <tr key={t.type}>
            <th scope="row">{name(t.type)}{PERSON_CRIMES.has(t.type) && <span className="pj-tag">against people</span>}</th>
            {[...PLACES, ...WEAPONS].map((c) => {
              const v = value(t, c);
              return <td key={c} className={c === "None" ? "pj-matrix__split" : undefined} style={seq(v)}>{v < 0.5 ? "·" : `${Math.round(v)}%`}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Blue intensity for a 0–100 share; white text on the darker half.
function seq(v: number): CSSProperties | undefined {
  if (v < 0.5) return undefined;
  const a = Math.min(1, v / 100);
  return { background: `color-mix(in srgb, var(--s1) ${Math.round(8 + a * 82)}%, var(--surface-1))`, color: a > 0.5 ? "#fff" : undefined };
}

function Victims(d: Historical): Screen {
  const p = d.presentation.type_profiles;
  const by = (t: string) => p.find((x) => x.type === t)!;
  const partner = by("INTIMATE PARTNER - SIMPLE ASSAULT");
  const adw = by("ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT");
  const vehicle = by("VEHICLE - STOLEN");
  const unknown = ((d.victims.sex.find((s) => s.sex === "X")?.n ?? 0) / d.meta.rows) * 100;
  const ages = p.filter((t) => t.median_age != null).map((t) => t.median_age!);
  return {
    title: <>The type of crime says much more about the victim's sex than about their age.</>,
    dek: <>Women are three in four victims of intimate partner violence; men are three in four victims of assault with a weapon. Median ages only range from {Math.min(...ages)} to {Math.max(...ages)}.</>,
    kpis: [
      { value: pct(partner.pct_female!, 0), label: "women, partner violence" },
      { value: pct(adw.pct_male!, 0), label: "men, assault with a weapon" },
      { value: d.victims.median_age, label: "median victim age" },
      { value: pct(unknown, 0), label: `sex unknown (${pct(vehicle.pct_sex_unknown, 0)} of stolen vehicles)` },
    ],
    body: (
      <div className="pj-grid pj-grid--two">
        <Card title="Victim sex by crime" note="Victims whose sex is known" actions={<Legend items={[["var(--s2)", "Women"], ["var(--s1)", "Men"]]} />}>
          <SexBars rows={[...p].filter((t) => t.pct_female != null).sort((a, b) => b.pct_female! - a.pct_female!)} />
        </Card>
        <Card title="Median victim age by crime" note={`In years. The dashed line is the median of all victims, ${d.victims.median_age}.`}>
          <AgeDots rows={[...p].filter((t) => t.median_age != null).sort((a, b) => a.median_age! - b.median_age!)} overall={d.victims.median_age} />
        </Card>
      </div>
    ),
  };
}

function SexBars({ rows }: { rows: TypeProfile[] }) {
  return (
    <ol className="pj-sex">
      {rows.map((t) => (
        <li key={t.type}>
          <span className="pj-bars__label">{name(t.type)}</span>
          <span className="pj-sex__bar">
            <i style={{ width: `${t.pct_female}%`, background: "var(--s2)" }}><b>{Math.round(t.pct_female!)}%</b></i>
            <i style={{ width: `${t.pct_male}%`, background: "var(--s1)" }}><b>{Math.round(t.pct_male!)}%</b></i>
            <span className="pj-sex__mid" aria-hidden />
          </span>
        </li>
      ))}
    </ol>
  );
}

function AgeDots({ rows, overall }: { rows: TypeProfile[]; overall: number }) {
  const lo = 30, hi = 46;
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <div className="pj-age">
      <ol>
        {rows.map((t) => (
          <li key={t.type}>
            <span className="pj-bars__label">{name(t.type)}</span>
            <span className="pj-age__track">
              <span className="pj-age__ref" style={{ left: x(overall) }} aria-hidden />
              <span className={`pj-age__dot${Math.abs(t.median_age! - overall) >= 4 ? " is-far" : ""}`} style={{ left: x(t.median_age!) }}>{t.median_age}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="pj-age__axis">
        <span />
        <span className="pj-age__ticks">{[30, 34, 38, 42, 46].map((v) => <span key={v} style={{ left: x(v) }}>{v}</span>)}</span>
      </div>
    </div>
  );
}

function Report(d: Historical): Screen {
  const r = d.presentation.report;
  return {
    title: <>Half of all crimes are reported the same day, but fraud and sexual crimes take weeks.</>,
    dek: <>The median wait is {r.median} day. The mean, {r.mean} days, is pulled up by crimes that victims discover late or find hard to report.</>,
    kpis: [
      { value: pct(r.same_day_pct, 0), label: "reported the same day" },
      { value: pct(r.within_week_pct, 0), label: "within a week" },
      { value: `${r.mean} days`, label: "mean wait" },
    ],
    body: (
      <div className="pj-grid pj-grid--stack">
        <Card title="Time from the crime to the report, all crimes">
          <Split parts={[
            { label: "Same day", value: r.same_day_pct, color: "var(--s1)", ink: "#fff" },
            { label: "1 to 7 days", value: r.within_week_pct - r.same_day_pct, color: "var(--s1-faint)" },
            { label: "More than a week", value: 100 - r.within_week_pct, color: "var(--s2)", ink: "#fff" },
          ]} />
        </Card>
        <Card title="The 10 crimes that take longest to report" note="Median days between the crime and the report (crime types with at least 100 cases)">
          <Bars rows={d.days_to_report.slice(0, 10).map((t) => ({ key: t.type, label: name(t.type), value: t.median, text: `${t.median} days`, color: "var(--s2)" }))} />
        </Card>
      </div>
    ),
  };
}

function Rhythm(d: Historical): Screen {
  const p = d.presentation;
  const w = p.weekday_totals;
  const peakHour = p.hour_totals.indexOf(Math.max(...p.hour_totals));
  const partner = p.type_profiles.find((t) => t.type === "INTIMATE PARTNER - SIMPLE ASSAULT")!;
  return {
    title: <>Crime peaks on Fridays and late afternoons; assaults shift to weekend nights.</>,
    dek: <>Each cell compares a crime's share on that day or hour with an even spread: orange is above it, blue below. Switch between weekdays and hours.</>,
    kpis: [
      { value: `+${((w[4] / w[1] - 1) * 100).toFixed(1)}%`, label: "Friday vs Tuesday" },
      { value: `${peakHour}:00`, label: "busiest hour" },
      { value: pct(partner.by_day[6], 0), label: "of partner violence falls on Sunday" },
    ],
    body: <RhythmBody d={d} />,
  };
}

function RhythmBody({ d }: { d: Historical }) {
  const [unit, setUnit] = useState<"day" | "hour">("day");
  const p = d.presentation;
  const labels = unit === "day" ? WEEKDAYS : Array.from({ length: 24 }, (_, h) => String(h));
  const even = 100 / labels.length;
  const totals = unit === "day" ? p.weekday_totals : p.hour_totals;
  const sum = totals.reduce((a, b) => a + b, 0);
  const rows = [
    { type: "All crimes", values: totals.map((n) => (n / sum) * 100), all: true },
    ...p.type_profiles.map((t) => ({ type: t.type, values: unit === "day" ? t.by_day : t.by_hour, all: false })),
  ];
  return (
    <div className="pj-grid pj-grid--one">
      <Card title={`Share of each crime by ${unit === "day" ? "weekday" : "hour of the day"}`}
        note={`Each row adds up to 100%. An even spread would be ${even.toFixed(1)}% per ${unit === "day" ? "day" : "hour"}.${unit === "hour" ? " Default times (00:01 and 12:00) are left out." : ""}`}
        actions={
          <div className="pj-actions">
            <Legend items={[["color-mix(in srgb, var(--s1) 60%, var(--surface-1))", "Below even"], ["color-mix(in srgb, var(--s2) 60%, var(--surface-1))", "Above even"]]} />
            <div className="pj-toggle" role="group" aria-label="Split by">
              <button aria-pressed={unit === "day"} onClick={() => setUnit("day")}>Weekday</button>
              <button aria-pressed={unit === "hour"} onClick={() => setUnit("hour")}>Hour</button>
            </div>
          </div>
        }>
        <table className={`pj-matrix pj-matrix--${unit}`}>
          <thead><tr><th>Crime</th>{labels.map((l) => <th key={l}>{unit === "hour" ? `${l}h` : l}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.type} className={r.all ? "is-total" : undefined}>
                <th scope="row">{r.all ? r.type : name(r.type)}</th>
                {r.values.map((v, n) => (
                  <td key={n} style={diverge(v / even)} title={`${labels[n]}: ${pct(v)}`}>{unit === "day" ? pct(v) : Math.round(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// Orange above an even share, blue below, neutral near it.
function diverge(ratio: number): CSSProperties | undefined {
  const dev = ratio - 1;
  if (Math.abs(dev) < 0.03) return undefined;
  const a = Math.min(1, Math.abs(dev) / 0.6);
  return { background: `color-mix(in srgb, ${dev > 0 ? "var(--s2)" : "var(--s1)"} ${Math.round(10 + a * 70)}%, var(--surface-1))`, color: a > 0.6 ? "#fff" : undefined };
}

function Evolution(d: Historical): Screen {
  const y = (yr: number) => d.yearly.find((x) => x.year === yr)!.n;
  const covid = d.stages.find((s) => s.stage === "COVID")!.avg;
  const stable = d.stages.find((s) => s.stage === "Stable")!.avg;
  return {
    title: <>After the COVID dip, crime climbed through 2022 and settled above its 2020 level.</>,
    dek: <>Central (Downtown) grew the most of the 21 areas; shoplifting and pickpocketing grew the most among crime types.</>,
    kpis: [
      { value: `+${((y(2023) / y(2020) - 1) * 100).toFixed(1)}%`, label: "crimes, 2020 → 2023" },
      { value: `≈ ${fmt(round100(covid))}`, label: "a month during COVID" },
      { value: `≈ ${fmt(round100(stable))}`, label: "a month in 2022–23" },
    ],
    body: (
      <div className="pj-grid pj-grid--evolution">
        <Card title="Crimes per month, 2020–2023" actions={<Legend items={[["var(--s1)", "Crimes"], ["color-mix(in srgb, var(--text-2) 25%, var(--surface-1))", "COVID restrictions (Mar 2020 – Jun 2021)"]]} />}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={d.monthly} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "")} interval={0} />
              <YAxis {...AXIS} width={52} tickFormatter={fmt} domain={[3400, 5600]} ticks={[3500, 4000, 4500, 5000, 5500]} />
              <ReferenceArea x1="2020-03" x2="2021-06" fill="var(--text-2)" fillOpacity={0.1} />
              <ReferenceLine y={covid} stroke="var(--text-2)" strokeDasharray="4 4" label={{ value: `COVID ≈ ${fmt(round100(covid))}/month`, position: "insideBottomRight", fill: "var(--text-2)", fontSize: 13 }} />
              <ReferenceLine y={stable} stroke="var(--s2)" strokeDasharray="4 4" label={{ value: `2022–23 ≈ ${fmt(round100(stable))}/month`, position: "insideTopLeft", fill: "var(--s2)", fontSize: 13, fontWeight: 600, dx: 120 }} />
              <Tooltip cursor={{ stroke: "var(--axis)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={monthLabel(payload[0].payload.month)} lines={[`${fmt(payload[0].payload.n)} crimes`]} />
              ) : null} />
              <Line dataKey="n" stroke="var(--s1)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Areas growing fastest and slowest" note="Change per year, 2020–2023">
          <Bars rows={[...d.areas.slice(0, 4), ...d.areas.slice(-2)].map((a, n) => ({ key: a.area_id, label: a.area, value: a.slope_pct, text: `+${a.slope_pct}%`, color: n === 0 ? "var(--s2)" : "var(--s1)" }))} />
        </Card>
        <Card title="Crime types rising and falling fastest" note={`Change per year, types with at least ${d.type_trends.min_cases} cases`}>
          <Diverging rows={[...d.type_trends.rising.slice(0, 4), ...d.type_trends.falling.slice(0, 2)].map((t) => ({ key: t.type, label: name(t.type), value: t.slope_pct }))} />
        </Card>
      </div>
    ),
  };
}

function Diverging({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.value)));
  return (
    <ol className="pj-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="pj-bars__label">{r.label}</span>
          <span className="pj-bars__track pj-bars__track--div">
            <span className="pj-bars__mid" aria-hidden />
            <i style={{ position: "absolute", top: 0, bottom: 0, width: `${(Math.abs(r.value) / max) * 50}%`, [r.value > 0 ? "left" : "right"]: "50%", background: r.value > 0 ? "var(--s2)" : "var(--s1)" }} />
          </span>
          <span className="pj-bars__value">{r.value > 0 ? "+" : "−"}{Math.abs(r.value)}%</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Wrap-up ---------- */

function Conclusions(d: Historical): Screen {
  const p = d.presentation.type_profiles;
  const t = (k: string) => p.find((x) => x.type === k)!;
  const y = (yr: number) => d.yearly.find((x) => x.year === yr)!.n;
  const slow = d.days_to_report.find((x) => x.type.startsWith("EMBEZZLEMENT"));
  const items: { figure: string; unit: string; title: string; text: string; to: ProjectChapterId }[] = [
    { figure: String(d.types_for_80pct), unit: `of ${d.meta.crime_types} types`, title: "A few types make up most crimes", to: "what", text: `They add up to 80% of cases, and 7 of the 10 most frequent are crimes against property.` },
    { figure: pct(t("INTIMATE PARTNER - SIMPLE ASSAULT").pct_female!, 0), unit: "women", title: "The victim depends on the crime", to: "victims", text: `Women are most victims of partner violence and identity theft (${pct(t("THEFT OF IDENTITY").pct_female!, 0)}); men, of assault with a weapon (${pct(t("ASSAULT WITH DEADLY WEAPON, AGGRAVATED ASSAULT").pct_male!, 0)}) and burglary (${pct(t("BURGLARY").pct_male!, 0)}). Median age: ${d.victims.median_age}.` },
    { figure: `+${((y(2023) / y(2020) - 1) * 100).toFixed(0)}%`, unit: "2020 → 2023", title: "After COVID, back up and a bit more", to: "evolution", text: "Crime rose from mid-2021 through 2022 and leveled off in 2022–2023. Central and shoplifting grew the most." },
    { figure: "2", unit: "patterns", title: "Thefts and assaults behave differently", to: "how", text: "Thefts: street, parking lots and homes, no weapon. Assaults: sidewalks and homes, physical force, weekend nights. Crime overall peaks in the late afternoon and on Fridays." },
    { figure: slow ? `${slow.median}` : "–", unit: "days for embezzlement", title: "Some crimes are reported late", to: "report", text: "Fraud, identity theft and sexual crimes or crimes against children take weeks to be reported; assaults, the same day." },
  ];
  return {
    bare: true,
    body: (
      <div className="pj-wrap">
        <header>
          <p className="pj-eyebrow">11 · Conclusions</p>
          <h2 className="pj-title">Five things the data shows</h2>
        </header>
        <ol className="pj-concl">
          {items.map((c, n) => (
            <li key={c.to}>
              <span className="pj-concl__n">{n + 1}</span>
              <span className="pj-concl__fig"><b>{c.figure}</b><span>{c.unit}</span></span>
              <div className="pj-concl__text">
                <b>{c.title}</b>
                <p>{c.text}</p>
              </div>
              <a href={href(c.to)} className="pj-more">See the evidence →</a>
            </li>
          ))}
        </ol>
      </div>
    ),
  };
}

function Next(): Screen {
  const cols: { title: string; items: { title: string; text: string; link?: [string, string] }[] }[] = [
    { title: "Extend the analysis", items: [
      { title: "Crimes per resident", text: "Bring in each area's population to compare areas fairly.", link: ["#/study/where", "Started: crimes per square mile on the study map"] },
      { title: "Street-level heat map", text: "Use latitude and longitude to see which streets concentrate crime inside each area." },
      { title: "A simple predictive model", text: "Predict the likeliest crime type from hour, day and place, carefully: it can repeat the biases in the data." },
    ] },
    { title: "Take action", items: [
      { title: "Patrols where and when they are needed", text: "Reinforce the areas and hours with the most crime: afternoons, Fridays and weekend nights." },
      { title: "Weekly tracking by area", text: "Review each area every week and assign resources based on what it shows.", link: ["#/", "This is what the Now view does with live data"] },
      { title: "Prevention campaigns", text: "On vehicle theft, and on fraud and identity theft, which are also reported late." },
    ] },
  ];
  return {
    bare: true,
    body: (
      <div className="pj-wrap">
        <header>
          <p className="pj-eyebrow">12 · Next steps</p>
          <h2 className="pj-title">Where to go from here</h2>
        </header>
        <div className="pj-next">
          {cols.map((c) => (
            <section key={c.title}>
              <h3>{c.title}</h3>
              <ol>
                {c.items.map((x) => (
                  <li key={x.title}>
                    <b>{x.title}</b>
                    <p>{x.text}</p>
                    {x.link && <a className="pj-more" href={x.link[0]}>{x.link[1]} →</a>}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
        <p className="pj-thanks">Thank you. Questions?</p>
      </div>
    ),
  };
}
