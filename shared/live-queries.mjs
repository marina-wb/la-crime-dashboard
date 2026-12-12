// Live queries against the LAPD NIBRS dataset on data.lacity.org (Socrata SODA API).
// Shared by the browser app and by scripts/fetch_live.mjs (daily snapshot).
// Every aggregation runs server-side ($select/$group), so each call returns a few rows.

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

export async function fetchLiveSummary(fetchImpl = fetch) {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const yearAgo = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1));
  const lastYear = `date_occ >= '${iso(yearAgo)}' AND date_occ < '${iso(monthStart)}'`;

  const [monthly, types, areas, against, hours, latest] = await Promise.all([
    soql(fetchImpl, {
      $select: "date_trunc_ym(date_occ) AS month, count(*) AS n",
      $where: `date_occ >= '${NIBRS_START}'`,
      $group: "month",
      $order: "month",
      $limit: "200",
    }),
    soql(fetchImpl, {
      $select: "nibr_description AS type, count(*) AS n",
      $where: lastYear,
      $group: "nibr_description",
      $order: "n DESC",
      $limit: "12",
    }),
    soql(fetchImpl, {
      $select: "area_name AS area, count(*) AS n",
      $where: lastYear,
      $group: "area_name",
      $order: "n DESC",
      $limit: "50",
    }),
    soql(fetchImpl, {
      $select: "crime_against AS against, count(*) AS n",
      $where: lastYear,
      $group: "crime_against",
      $order: "n DESC",
      $limit: "10",
    }),
    soql(fetchImpl, {
      $select: "time_occ, count(*) AS n",
      $where: `${lastYear} AND time_occ IN ('1200', '0001', '1', '0000', '0')`,
      $group: "time_occ",
      $limit: "10",
    }),
    soql(fetchImpl, { $select: "max(date_occ) AS latest" }),
  ]);

  const toNum = (rows, key) => rows.map((r) => ({ ...r, [key]: r[key]?.trim?.() ?? r[key], n: Number(r.n) }));
  return {
    fetchedAt: new Date().toISOString(),
    datasetId: DATASET_ID,
    latest: latest[0]?.latest ?? null,
    window: { from: iso(yearAgo).slice(0, 10), to: iso(monthStart).slice(0, 10) },
    // The current month is still being filled in, so mark it partial.
    monthly: monthly.map((r) => ({
      month: r.month.slice(0, 7),
      n: Number(r.n),
      partial: r.month.slice(0, 7) === iso(monthStart).slice(0, 7),
    })),
    topTypes: toNum(types, "type"),
    areas: toNum(areas, "area"),
    crimeAgainst: toNum(against, "against"),
    defaultTimes: toNum(hours, "time_occ"),
  };
}
