// Saves a snapshot of the live NIBRS aggregates to public/data/live-snapshot.json.
// Run daily by .github/workflows/refresh-data.yml so the site still has recent
// data when the city's API is slow or down.
import { writeFile, mkdir } from "node:fs/promises";
import { fetchLiveSummary } from "../shared/live-queries.mjs";

const out = new URL("../public/data/live-snapshot.json", import.meta.url);
const summary = await fetchLiveSummary();
await mkdir(new URL(".", out), { recursive: true });
await writeFile(out, JSON.stringify(summary));
console.log(`Saved snapshot: ${summary.monthly.length} months, latest ${summary.latest}`);
