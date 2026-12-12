import { useState, type ReactNode } from "react";

interface Props {
  title: string;
  takeaway?: ReactNode;
  source?: string;
  table?: { columns: string[]; rows: (string | number)[][] };
  children: ReactNode;
  wide?: boolean;
}

// Every chart has a table view, so no reading depends on color alone.
export function ChartCard({ title, takeaway, source, table, children, wide }: Props) {
  const [showTable, setShowTable] = useState(false);
  return (
    <figure className={`card${wide ? " card--wide" : ""}`}>
      <header className="card__head">
        <h3>{title}</h3>
        {table && (
          <button className="link-btn" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
            {showTable ? "Show chart" : "Show table"}
          </button>
        )}
      </header>
      {takeaway && <p className="card__takeaway">{takeaway}</p>}
      {showTable && table ? (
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
      ) : (
        <div className="card__plot">{children}</div>
      )}
      {source && <figcaption className="card__source">{source}</figcaption>}
    </figure>
  );
}

export function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
      {note && <div className="stat__note">{note}</div>}
    </div>
  );
}
