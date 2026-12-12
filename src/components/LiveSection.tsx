import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DATASET_URL } from "../../shared/live-queries.mjs";
import { useLive } from "../lib/data";
import { fmt, monthLabel, pct, prettyType, shorten } from "../lib/format";
import { ChartCard, StatTile } from "./ChartCard";
import { TipBox, YTick } from "./ChartTooltip";

const labelWidth = typeof window !== "undefined" && window.innerWidth < 560 ? 150 : 220;
const AXIS = { stroke: "var(--axis)", tick: { fill: "var(--text-2)", fontSize: 12 }, tickLine: false };

export function LiveSection() {
  const { data, isPending, isError } = useLive();

  if (isPending) return <p className="status">Loading the latest LAPD data…</p>;
  if (isError || !data) {
    return <p className="status">The city's API is not responding right now and there is no saved snapshot yet. Try again later.</p>;
  }

  const complete = data.monthly.filter((m) => !m.partial);
  const lastYearTotal = data.crimeAgainst.reduce((s, a) => s + a.n, 0);
  const against = data.crimeAgainst.map((a) => ({ ...a, share: (a.n / lastYearTotal) * 100 }));
  const types = data.topTypes.slice(0, 10).map((t) => ({ ...t, label: shorten(prettyType(t.type), labelWidth < 200 ? 20 : 32) }));
  const areas = data.areas.slice(0, 21);
  const updated = new Date(data.fetchedAt).toLocaleDateString("en-US", { dateStyle: "medium" });

  return (
    <>
      <p className="badge">
        <span className={`dot ${data.source === "live" ? "dot--live" : ""}`} aria-hidden />
        {data.source === "live" ? "Live from" : `Snapshot of ${updated} from`}{" "}
        <a href={DATASET_URL} target="_blank" rel="noreferrer">data.lacity.org</a>
        {data.latest && <> · latest incident {new Date(data.latest).toLocaleDateString("en-US", { dateStyle: "medium" })}</>}
      </p>

      <div className="stats">
        <StatTile label={`offenses in the last 12 full months`} value={fmt(lastYearTotal)} note={`${data.window.from} to ${data.window.to}`} />
        {against.filter((a) => a.against).slice(0, 3).map((a) => (
          <StatTile key={a.against} label={`crimes against ${a.against.toLowerCase()}`} value={pct(a.share, 0)} />
        ))}
      </div>

      <div className="grid">
        <ChartCard
          wide
          title="Offenses per month since the NIBRS switch"
          takeaway="Each bar counts offenses, not incidents: under NIBRS one incident can hold several offenses. That is why these numbers cannot be put on the same axis as 2020–2023."
          table={{ columns: ["Month", "Offenses", "Complete?"], rows: data.monthly.map((m) => [monthLabel(m.month), m.n, m.partial ? "in progress" : "yes"]) }}
        >
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.monthly} margin={{ top: 10, right: 8, left: 0 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="month" {...AXIS} tickFormatter={(m: string) => (m.endsWith("-01") || m === complete[0]?.month ? monthLabel(m) : "")} interval={0} />
              <YAxis {...AXIS} width={52} tickFormatter={fmt} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={monthLabel(payload[0].payload.month)} lines={[`${fmt(payload[0].payload.n)} offenses`, payload[0].payload.partial ? "month still in progress" : ""]} />
              ) : null} />
              <Bar dataKey="n" radius={[4, 4, 0, 0]}>
                {data.monthly.map((m) => <Cell key={m.month} fill={m.partial ? "var(--s1-faint)" : "var(--s1)"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <p className="note">March 2024 starts on the 7th, when LAPD's new records system went live. The lighter bar is the current month, still being filled in.</p>
        </ChartCard>

        <ChartCard
          title="Top offenses, last 12 months"
          table={{ columns: ["Offense", "Count"], rows: data.topTypes.map((t) => [prettyType(t.type), t.n]) }}
        >
          <ResponsiveContainer width="100%" height={types.length * 26 + 40}>
            <BarChart data={types} layout="vertical" margin={{ left: 8, right: 24 }}>
              <XAxis type="number" {...AXIS} tickFormatter={fmt} />
              <YAxis type="category" dataKey="label" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={labelWidth} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={prettyType(payload[0].payload.type)} lines={[`${fmt(payload[0].payload.n)} offenses`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Offenses by area, last 12 months"
          table={{ columns: ["Area", "Offenses"], rows: areas.map((a) => [a.area, a.n]) }}
        >
          <ResponsiveContainer width="100%" height={areas.length * 22 + 40}>
            <BarChart data={areas} layout="vertical" margin={{ left: 8, right: 24 }}>
              <XAxis type="number" {...AXIS} tickFormatter={fmt} />
              <YAxis type="category" dataKey="area" stroke="var(--axis)" tickLine={false} tick={<YTick />} width={96} interval={0} />
              <Tooltip cursor={{ fill: "var(--hover)" }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={payload[0].payload.area} lines={[`${fmt(payload[0].payload.n)} offenses`]} />
              ) : null} />
              <Bar dataKey="n" fill="var(--s1)" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </>
  );
}
