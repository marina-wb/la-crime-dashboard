// Live queries against the LAPD NIBRS dataset on data.lacity.org (Socrata SODA API).
// Shared by the browser app and by scripts/fetch_live.mjs (daily snapshot).
// Every aggregation runs server-side ($select/$group) and is split by area, so the app can
// filter by area in the browser without asking the API again.

export const DATASET_ID = "k7nn-b2ep"; // LAPD NIBRS Offenses, March 2024 to present
export const DATASET_URL = `https://data.lacity.org/d/${DATASET_ID}`;
const BASE = `https://data.lacity.org/resource/${DATASET_ID}.json`;
// LAPD switched to the NIBRS records system on this date; earlier rows are back-filled outliers.
export const NIBRS_START = "2024-03-07T00:00:00";

const iso = (d) => d.toISOString().slice(0, 19);

async function soql(fetchImpl, params) {
  const url = `${BASE}?${new URLSearchParams(params)}`;
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`SODA ${res.status} for ${url}`);
  return res.json();
}

// The API pads area names with spaces ("Central   "); keep them tidy at the source.
const clean = (s) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

export async function fetchLiveSummary(fetchImpl = fetch) {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const yearAgo = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1));
  const lastYear = `date_occ >= '${iso(yearAgo)}' AND date_occ < '${iso(monthStart)}'`;

  const [monthly, types, against, latest] = await Promise.all([
    soql(fetchImpl, {
      $select: "area_name, date_trunc_ym(date_occ) AS month, count(*) AS n",
      $where: `date_occ >= '${NIBRS_START}'`,
      $group: "area_name, month",
      $limit: "5000",
    }),
    soql(fetchImpl, {
      $select: "area_name, nibr_description AS type, count(*) AS n",
      $where: lastYear,
      $group: "area_name, nibr_description",
      $limit: "20000",
    }),
    soql(fetchImpl, {
      $select: "area_name, crime_against AS against, count(*) AS n",
      $where: lastYear,
      $group: "area_name, crime_against",
      $limit: "1000",
    }),
    soql(fetchImpl, { $select: "max(date_occ) AS latest" }),
  ]);

  const currentMonth = iso(monthStart).slice(0, 7);
  return {
    fetchedAt: new Date().toISOString(),
    datasetId: DATASET_ID,
    latest: latest[0]?.latest ?? null,
    window: { from: iso(yearAgo).slice(0, 10), to: iso(monthStart).slice(0, 10) },
    currentMonth, // still being filled in
    monthly: monthly
      .filter((r) => r.month)
      .map((r) => ({ area: clean(r.area_name), month: r.month.slice(0, 7), n: Number(r.n) })),
    types: types.map((r) => ({ area: clean(r.area_name), type: clean(r.type), n: Number(r.n) })),
    against: against.map((r) => ({ area: clean(r.area_name), against: clean(r.against), n: Number(r.n) })),
  };
}
