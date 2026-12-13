// Saves snapshots of the live NIBRS aggregates to public/data/: live-snapshot.json (the summary)
// and live-detail.json (the chapters). Run by .github/workflows/deploy.yml on every build and
// daily, so the site still has recent data when the city's API is slow or down.
import { writeFile, mkdir } from "node:fs/promises";
import { analyseMonths, fetchLiveDetail, fetchLiveSummary } from "../shared/live-queries.mjs";

const dir = new URL("../public/data/", import.meta.url);
await mkdir(dir, { recursive: true });

const summary = await fetchLiveSummary();
await writeFile(new URL("live-snapshot.json", dir), JSON.stringify(summary));
console.log(`Saved summary: ${summary.monthly.length} area-months, latest ${summary.latest}`);

const totals = new Map();
for (const r of summary.monthly) totals.set(r.month, (totals.get(r.month) ?? 0) + r.n);
const months = analyseMonths([...totals].map(([month, n]) => ({ month, n })), summary.currentMonth);
const detail = await fetchLiveDetail(fetch, months.compare);
await writeFile(new URL("live-detail.json", dir), JSON.stringify(detail));
console.log(`Saved detail: ${detail.codes.length} area-categories, ${detail.hours.length} hour cells, compare ${JSON.stringify(months.compare)}`);
