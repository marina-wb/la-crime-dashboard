import { useState } from "react";
import { fmt, WEEKDAYS } from "../lib/format";

// Sequential blue ramp (light = few crimes, dark = many). Steps from the validated reference palette.
const RAMP = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];

export function Heatmap({ cells }: { cells: { day: number; hour: number; n: number }[] }) {
  const [hover, setHover] = useState<{ day: number; hour: number; n: number } | null>(null);
  const max = Math.max(...cells.map((c) => c.n));
  const min = Math.min(...cells.map((c) => c.n));
  const color = (n: number) => RAMP[Math.min(RAMP.length - 1, Math.floor(((n - min) / (max - min + 1)) * RAMP.length))];
  const get = (d: number, h: number) => cells.find((c) => c.day === d && c.hour === h)?.n ?? 0;

  return (
    <div className="heatmap">
      <div className="heatmap__grid" role="img" aria-label="Crimes by weekday and hour">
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
                  style={{ background: color(n) }}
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
          Fewer {RAMP.map((c) => <i key={c} style={{ background: c }} />)} More
        </span>
        <span className="heatmap__readout">
          {hover ? `${WEEKDAYS[hover.day]} ${String(hover.hour).padStart(2, "0")}:00 – ${fmt(hover.n)} crimes` : "Hover a cell for the count"}
        </span>
      </div>
    </div>
  );
}
