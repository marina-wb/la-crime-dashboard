const nf = new Intl.NumberFormat("en-US");
export const fmt = (n: number) => nf.format(Math.round(n));
export const pct = (n: number, digits = 1) => `${n.toFixed(digits)}%`;

// LAPD descriptions are ALL CAPS with odd punctuation; make them readable without losing meaning.
const KEEP_UPPER = new Set(["ADW", "LA", "II", "III", "W/", "FRGN", "OBJ"]);
export function prettyType(s: string): string {
  return s
    .toLowerCase()
    .split(" ")
    .map((w) => (KEEP_UPPER.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ")
    .replace(/\s*-\s*/g, " – ")
    .replace(/,(\S)/g, ", $1")
    .replace(/\/(\w)/g, (_, c: string) => `/${c.toUpperCase()}`);
}

export const shorten = (s: string, max = 38) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
};
export const longDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const yearSpan = (from: string, to: string) => {
  const a = from.slice(0, 4);
  const b = to.slice(0, 4);
  return a === b ? a : `${a}–${b}`;
};
// "Jan–Oct 2026", or "Dec 2025 – Nov 2026" across years.
export const monthRange = (from: string, to: string) => {
  if (from === to) return monthLabel(from);
  if (from.slice(0, 4) === to.slice(0, 4)) return `${MONTHS[Number(from.slice(5, 7)) - 1]}–${monthLabel(to)}`;
  return `${monthLabel(from)} – ${monthLabel(to)}`;
};
export const signed = (v: number, digits = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}%`;
