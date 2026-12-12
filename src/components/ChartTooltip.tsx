import type { ReactNode } from "react";

// Recharts passes { active, payload, label }; we render our own box so text stays in text tokens.
export function TipBox({ title, lines }: { title: ReactNode; lines: ReactNode[] }) {
  return (
    <div className="tip">
      <div className="tip__title">{title}</div>
      {lines.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
}

// Single-line category tick: Recharts wraps long labels by default, which breaks bar alignment.
export function YTick(props: { x?: number | string; y?: number | string; payload?: { value: string } }) {
  return (
    <text x={Number(props.x)} y={Number(props.y)} dy={4} textAnchor="end" fill="var(--text-2)" fontSize={12}>
      {props.payload?.value}
    </text>
  );
}
