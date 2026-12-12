import { geoMercator, geoPath } from "d3-geo";
import { useMemo, useState } from "react";
import { useAreaShapes, useLive } from "../lib/data";
import { fmt } from "../lib/format";
import type { Historical } from "../types";

type MetricKey = "growth" | "count" | "density" | "live";

interface Metric {
  label: string; // button text
  legend: string; // what the color means
  format: (v: number) => string;
}

const METRICS: Record<MetricKey, Metric> = {
  growth: { label: "Growth", legend: "Change per year, 2020–2023", format: (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%` },
  count: { label: "Crimes", legend: "Crimes recorded, 2020–2023", format: fmt },
  density: { label: "Per sq mi", legend: "Crimes per square mile per year, 2020–2023", format: fmt },
  live: { label: "Last 12 months", legend: "Offenses in the last 12 full months (NIBRS)", format: fmt },
};

const STEPS = 7; // --seq-1 … --seq-7 in styles.css, light = low, dark = high (flipped in dark mode)
const W = 400; // viewBox width; the height follows LA's shape

// The boundary file says "North Hollywood" and "West Los Angeles"; the crime data and the live API
// use short names, and the live API pads them with spaces.
const ALIASES: Record<string, string> = { "n hollywood": "north hollywood", "west la": "west los angeles" };
export const areaKey = (name: string) => {
  const k = name.trim().replace(/\s+/g, " ").toLowerCase();
  return ALIASES[k] ?? k;
};

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

interface Props {
  areas: Historical["areas"];
  years: number;
  active: number | null;
  onActive: (areaId: number | null) => void;
}

export function AreaMap({ areas, years, active, onActive }: Props) {
  const shapes = useAreaShapes();
  const live = useLive();
  const [metric, setMetric] = useState<MetricKey>("growth");

  const geo = useMemo(() => {
    if (!shapes.data) return null;
    const projection = geoMercator().fitWidth(W, shapes.data);
    const path = geoPath(projection);
    const height = Math.ceil(path.bounds(shapes.data)[1][1]);
    const features = shapes.data.features.map((f) => ({ ...f.properties, d: path(f) ?? "" }));
    return { height, features };
  }, [shapes.data]);

  // One value per area id, for every metric.
  const values = useMemo(() => {
    const sqMi = new Map(shapes.data?.features.map((f) => [f.properties.area_id, f.properties.sq_mi]) ?? []);
    const idByKey = new Map(shapes.data?.features.map((f) => [areaKey(f.properties.name), f.properties.area_id]) ?? []);
    const out: Record<MetricKey, Map<number, number>> = {
      growth: new Map(areas.map((a) => [a.area_id, a.slope_pct])),
      count: new Map(areas.map((a) => [a.area_id, a.n])),
      density: new Map(areas.filter((a) => sqMi.get(a.area_id)).map((a) => [a.area_id, a.n / years / sqMi.get(a.area_id)!])),
      live: new Map(),
    };
    for (const a of live.data?.areas ?? []) {
      const id = idByKey.get(areaKey(a.area));
      if (id !== undefined) out.live.set(id, (out.live.get(id) ?? 0) + a.n);
    }
    return out;
  }, [areas, years, shapes.data, live.data]);

  if (shapes.isError) return <p className="status">Could not load the area outlines.</p>;
  if (!geo) return <p className="status">Loading the map…</p>;

  const current = values[metric];
  const nums = [...current.values()];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const step = (v: number) => Math.min(STEPS, 1 + Math.floor(((v - min) / (max - min || 1)) * STEPS));
  const ranked = [...current.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const nameOf = (id: number) => areas.find((a) => a.area_id === id)?.area ?? geo.features.find((f) => f.area_id === id)?.name ?? "";
  const shown = active ?? ranked[0];
  const activeShape = geo.features.find((f) => f.area_id === active);
  const m = METRICS[metric];
  const liveReady = values.live.size > 0;

  return (
    <div className="areamap">
      <svg
        className="areamap__svg"
        viewBox={`0 0 ${W} ${geo.height}`}
        role="group"
        aria-label={`Map of the 21 LAPD areas, colored by ${m.legend.toLowerCase()}`}
        onMouseLeave={() => onActive(null)}
      >
        {geo.features.map((f) => {
          const v = current.get(f.area_id);
          return (
            <path
              key={f.area_id}
              d={f.d}
              className="areamap__area"
              fill={v === undefined ? "var(--grid)" : `var(--seq-${step(v)})`}
              tabIndex={0}
              aria-label={`${nameOf(f.area_id)}: ${v === undefined ? "no data" : m.format(v)}`}
              onMouseEnter={() => onActive(f.area_id)}
              onFocus={() => onActive(f.area_id)}
              onBlur={() => onActive(null)}
              onClick={() => onActive(f.area_id)}
            />
          );
        })}
        {activeShape && <path d={activeShape.d} className="areamap__outline" />}
      </svg>

      <div className="areamap__side">
        <div className="seg" role="group" aria-label="Color the map by">
          {(Object.keys(METRICS) as MetricKey[]).map((k) => (
            <button
              key={k}
              className="seg__btn"
              aria-pressed={metric === k}
              disabled={k === "live" && !liveReady}
              title={k === "live" && !liveReady ? "Live data is still loading or unavailable" : undefined}
              onClick={() => setMetric(k)}
            >
              {METRICS[k].label}
            </button>
          ))}
        </div>

        <div className="areamap__legend">
          <div className="areamap__legend-title">{m.legend}</div>
          <div className="areamap__ramp">
            {Array.from({ length: STEPS }, (_, i) => <i key={i} style={{ background: `var(--seq-${i + 1})` }} />)}
          </div>
          <div className="areamap__ramp-labels"><span>{m.format(min)}</span><span>{m.format(max)}</span></div>
        </div>

        <div className="areamap__readout" aria-live="polite">
          <div className="areamap__name">{nameOf(shown)}</div>
          <div className="areamap__value">{current.has(shown) ? m.format(current.get(shown)!) : "no data"}</div>
          <div className="areamap__rank">
            {active === null ? "Highest of the 21 areas. Hover or tab through the map to compare." : `${ordinal(ranked.indexOf(shown) + 1)} of ${ranked.length} areas`}
          </div>
          <dl className="areamap__facts">
            {(Object.keys(METRICS) as MetricKey[]).filter((k) => k !== metric && values[k].has(shown)).map((k) => (
              <div key={k}><dt>{METRICS[k].legend}</dt><dd>{METRICS[k].format(values[k].get(shown)!)}</dd></div>
            ))}
          </dl>
        </div>

        <p className="note">
          {metric === "live"
            ? "NIBRS counts offenses, not incidents, so these numbers are not comparable with 2020–2023. Compare areas, not periods."
            : "Counts come from the course sample of LAPD records, so compare areas with each other rather than reading them as citywide totals."}
        </p>
      </div>
    </div>
  );
}
