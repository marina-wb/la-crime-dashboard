import { useState, type ReactNode } from "react";

interface Props {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  table?: { columns: string[]; rows: (string | number)[][] };
  /** Show the table under the chart instead of swapping the two with a button. */
  tableBelow?: boolean;
  /** Color key, drawn in the chart's lower-right corner. */
  legend?: ReactNode;
  className?: string;
  children: ReactNode;
}

function DataTable({ table }: { table: { columns: string[]; rows: (string | number)[][] } }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{table.columns.map((c) => <th key={c}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>{r.map((v, j) => <td key={j}>{typeof v === "number" ? v.toLocaleString("en-US") : v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A titled region that fills the space its grid cell gives it. The chart inside sits in an
// absolutely positioned box, so Recharts measures the cell instead of pushing it taller.
// Every chart has a table, so no reading depends on color alone.
export function Panel({ title, subtitle, actions, table, tableBelow, legend, className, children }: Props) {
  const [showTable, setShowTable] = useState(false);
  const key = legend && <div className="panel__legend">{legend}</div>;
  return (
    <section className={`panel${className ? ` ${className}` : ""}`}>
      <header className="panel__head">
        <div>
          <h3 className="panel__title">{title}</h3>
          {subtitle && <p className="panel__subtitle">{subtitle}</p>}
        </div>
        <div className="panel__actions">
          {actions}
          {table && !tableBelow && (
            <button className="link-btn" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
              {showTable ? "Chart" : "Table"}
            </button>
          )}
        </div>
      </header>
      {tableBelow ? (
        <div className="panel__stack">
          <div className="panel__plot">
            <div className="fill">{children}</div>
            {key}
          </div>
          {table && <div className="panel__table"><DataTable table={table} /></div>}
        </div>
      ) : (
        <div className="panel__body">
          {showTable && table ? <div className="fill"><DataTable table={table} /></div> : (
            <>
              <div className="fill">{children}</div>
              {key}
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function ChartKey({ items }: { items: { color: string; label: string; mark?: "bar" | "line" }[] }) {
  return (
    <div className="key">
      {items.map((item) => (
        <span key={item.label}><i className={item.mark === "line" ? "key__line" : undefined} style={{ background: item.color }} />{item.label}</span>
      ))}
    </div>
  );
}

export function Stat({ label, value, note }: { label: ReactNode; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
      {note && <div className="stat__note">{note}</div>}
    </div>
  );
}

// Segmented control used for metric switches.
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} className="seg__btn" aria-pressed={value === o.value} disabled={o.disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
