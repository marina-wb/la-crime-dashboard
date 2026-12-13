import { geoMercator, geoPath } from "d3-geo";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useAreaShapes } from "../lib/data";

const STEPS = 7; // --seq-1 … --seq-7 in styles.css: light = low, dark = high (flipped in dark mode)
const W = 400; // viewBox width; the height follows LA's shape

interface Props {
  values: Map<number, number>; // keyed by LAPD area id
  format: (v: number) => string;
  legend: string;
  nameOf: (areaId: number) => string;
  tipLines?: (areaId: number) => ReactNode[];
  active: number | null; // hovered, possibly from a linked chart
  onActive: (areaId: number | null) => void;
  selected?: number | null; // clicked: a filter
  onSelect?: (areaId: number | null) => void;
}

export function ChoroplethMap({ values, format, legend, nameOf, tipLines, active, onActive, selected = null, onSelect }: Props) {
  const shapes = useAreaShapes();
  const box = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  const geo = useMemo(() => {
    if (!shapes.data) return null;
    const path = geoPath(geoMercator().fitWidth(W, shapes.data));
    return {
      height: Math.ceil(path.bounds(shapes.data)[1][1]),
      features: shapes.data.features.map((f) => ({ id: f.properties.area_id, d: path(f) ?? "" })),
    };
  }, [shapes.data]);

  if (shapes.isError) return <p className="status">Could not load the area outlines.</p>;
  if (!geo) return <p className="status">Loading the map…</p>;

  const nums = [...values.values()];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const step = (v: number) => Math.min(STEPS, 1 + Math.floor(((v - min) / (max - min || 1)) * STEPS));
  const ranked = [...values.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const outlined = geo.features.filter((f) => f.id === selected || f.id === active);

  const move = (e: React.MouseEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setPointer({ x: e.clientX - r.left, y: e.clientY - r.top });
  };
  const boxW = box.current?.clientWidth ?? 0;

  return (
    <div className="map" ref={box} onMouseMove={move} onMouseLeave={() => { setPointer(null); onActive(null); }}>
      <svg className="map__svg" viewBox={`0 0 ${W} ${geo.height}`} role="group" aria-label={`Map of the 21 LAPD areas: ${legend}`}>
        {geo.features.map((f) => {
          const v = values.get(f.id);
          const dim = selected !== null && selected !== f.id;
          return (
            <path
              key={f.id}
              d={f.d}
              className={`map__area${dim ? " map__area--dim" : ""}`}
              fill={v === undefined ? "var(--grid)" : `var(--seq-${step(v)})`}
              tabIndex={0}
              role={onSelect ? "button" : undefined}
              aria-pressed={onSelect ? selected === f.id : undefined}
              aria-label={`${nameOf(f.id)}: ${v === undefined ? "no data" : format(v)}`}
              onMouseEnter={() => onActive(f.id)}
              onFocus={() => onActive(f.id)}
              onBlur={() => onActive(null)}
              onClick={() => onSelect?.(selected === f.id ? null : f.id)}
              onKeyDown={(e) => {
                if (onSelect && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onSelect(selected === f.id ? null : f.id);
                }
              }}
            />
          );
        })}
        {outlined.map((f) => (
          <path key={`o${f.id}`} d={f.d} className={`map__outline${f.id === selected ? " map__outline--selected" : ""}`} />
        ))}
      </svg>

      <div className="map__legend">
        <div className="map__legend-title">{legend}</div>
        <div className="map__ramp">
          {Array.from({ length: STEPS }, (_, i) => <i key={i} style={{ background: `var(--seq-${i + 1})` }} />)}
        </div>
        <div className="map__ramp-labels"><span>{format(min)}</span><span>{format(max)}</span></div>
      </div>

      {active !== null && pointer && (
        <div className="tip map__tip" style={{ left: Math.min(pointer.x + 14, boxW - 200), top: pointer.y + 14 }}>
          <div className="tip__title">{nameOf(active)}</div>
          <div>{values.has(active) ? format(values.get(active)!) : "no data"} · {ordinal(ranked.indexOf(active) + 1)} of {ranked.length}</div>
          {tipLines?.(active).map((l, i) => <div key={i} className="tip__muted">{l}</div>)}
          {onSelect && <div className="tip__muted">{selected === active ? "Click to show all of LA" : "Click to filter"}</div>}
        </div>
      )}
    </div>
  );
}

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
};
