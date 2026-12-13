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
