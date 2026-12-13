import { useState } from "react";
import { fmt, WEEKDAYS } from "../lib/format";

const STEPS = 7; // --seq-1 … --seq-7, the same ramp as the maps

// Weekday × hour grid that stretches to the height its panel gives it.
export function Heatmap({ cells, unit = "crimes" }: { cells: { day: number; hour: number; n: number }[]; unit?: string }) {
  const [hover, setHover] = useState<{ day: number; hour: number; n: number } | null>(null);
  const max = Math.max(...cells.map((c) => c.n));
  const min = Math.min(...cells.map((c) => c.n));
  const step = (n: number) => Math.min(STEPS, 1 + Math.floor(((n - min) / (max - min || 1)) * STEPS));
  const get = (d: number, h: number) => cells.find((c) => c.day === d && c.hour === h)?.n ?? 0;

  return (
    <div className="heatmap">
      <div className="heatmap__grid" role="img" aria-label={`${unit[0].toUpperCase()}${unit.slice(1)} by weekday and hour`}>
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="heatmap__hour">{h % 3 === 0 ? `${h}h` : ""}</span>
        ))}
        {WEEKDAYS.map((wd, d) => (
          <div key={wd} className="heatmap__row">
            <span className="heatmap__day">{wd}</span>
            {Array.from({ length: 24 }, (_, h) => {
              const n = get(d, h);
              return (
                <span
                  key={h}
                  className="heatmap__cell"
                  style={{ background: `var(--seq-${step(n)})` }}
                  onMouseEnter={() => setHover({ day: d, hour: h, n })}
                  onMouseLeave={() => setHover(null)}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="heatmap__foot">
        <span className="heatmap__legend">
          Fewer {Array.from({ length: STEPS }, (_, i) => <i key={i} style={{ background: `var(--seq-${i + 1})` }} />)} More
        </span>
        <span className="heatmap__readout">
          {hover ? `${WEEKDAYS[hover.day]} ${String(hover.hour).padStart(2, "0")}:00 · ${fmt(hover.n)} ${unit}` : "Hover a cell for the count"}
        </span>
      </div>
    </div>
  );
}
