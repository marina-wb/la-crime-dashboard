// Live queries against the LAPD NIBRS dataset on data.lacity.org (Socrata SODA API).
// Shared by the browser app and by scripts/fetch_live.mjs (daily snapshot).
// Every aggregation runs server-side ($select/$group) and is split by area, so the app can
// filter by area in the browser without asking the API again.

export const DATASET_ID = "k7nn-b2ep"; // LAPD NIBRS Offenses, March 2024 to present
export const DATASET_URL = `https://data.lacity.org/d/${DATASET_ID}`;
export const VICTIMS_ID = "gqf2-vm2j"; // LAPD NIBRS Victims: age, sex and descent, one row per victim
export const VICTIMS_URL = `https://data.lacity.org/d/${VICTIMS_ID}`;
const resource = (id) => `https://data.lacity.org/resource/${id}.json`;
// LAPD switched to the NIBRS records system on this date; earlier rows are back-filled outliers.
export const NIBRS_START = "2024-03-07T00:00:00";

const iso = (d) => d.toISOString().slice(0, 19);
// "2026-03" (+ k months) -> "2026-03-01T00:00:00"
const monthIso = (ym, k = 0) => iso(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)));
const addMonths = (ym, k) => monthIso(ym, k).slice(0, 7);

// Which months can be trusted for trends. Two things distort the ends of the series:
// - the start: LAPD moved to the new records system in March 2024 and the first months hold only
//   part of the records (they climb from ~2,500 to ~14,000 a month before settling near 18,000);
// - the end: offenses are reported late and the city refreshes the dataset every two weeks, so the
//   last month or two are still filling in.
// `monthly` is the city total per month ({ month: "YYYY-MM", n }).
export function analyseMonths(monthly, currentMonth) {
  const rows = monthly.filter((r) => r.month < currentMonth).sort((a, b) => a.month.localeCompare(b.month));
  if (rows.length < 3) return { ref: null, stableFrom: null, lagging: [], complete: [], compare: null };
  const recent = rows.slice(-12).map((r) => r.n).sort((a, b) => a - b);
  const ref = recent[Math.floor(recent.length / 2)];
  let end = rows.length;
  while (end > 0 && rows[end - 1].n < 0.9 * ref) end--;
  let start = end;
  while (start > 0 && rows[start - 1].n >= 0.85 * ref) start--;
  const complete = rows.slice(start, end).map((r) => r.month);
  const lagging = rows.slice(end).map((r) => r.month);
  const set = new Set(complete);
  const to = complete.at(-1);
  let compare = null;
  if (to) {
    let from = to;
    for (let k = 1; k < 12; k++) {
      const m = addMonths(to, -k);
      if (!set.has(m) || !set.has(addMonths(m, -12))) break;
      from = m;
    }
    if (set.has(addMonths(to, -12))) compare = { from, to, prevFrom: addMonths(from, -12), prevTo: addMonths(to, -12) };
  }
  return { ref, stableFrom: complete[0] ?? null, lagging, complete, compare };
}

async function soql(fetchImpl, params, id = DATASET_ID) {
  const url = `${resource(id)}?${new URLSearchParams(params)}`;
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

// Everything the chapters of the "Now" view need beyond the summary: when, what, who and data
// quality. Windows are whole months: the last 12 complete months, and the 12 before them for trends.
//
// `compare` (from analyseMonths) is the pair of matched windows used for "rising and falling":
// the same calendar months one year apart, both complete. Without it, only the 12-month columns are filled.
export async function fetchLiveDetail(fetchImpl = fetch, compare = null) {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const yearAgo = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1));
  const twoYearsAgo = new Date(Date.UTC(now.getUTCFullYear() - 2, now.getUTCMonth(), 1));
  const lastYear = `date_occ >= '${iso(yearAgo)}' AND date_occ < '${iso(monthStart)}'`;
  const lag = "date_diff_d(date_rptd, date_occ)";
  const isPerson = "victim_type = 'Person'";
  const q = (params, id) => soql(fetchImpl, params, id);

  const [codes, hours, days, report, areaQuality, premises, backfilled, ages, sexes, descents, victimTypes, byOffense] = await Promise.all([
    // Offense categories (NIBRS codes): last 12 months, the 12 before, and how many fall on the 1st.
    q({
      $select: `area_name, nibr_code AS code, sum(case(date_occ >= '${iso(yearAgo)}', 1, true, 0)) AS n, `
        + `sum(case(date_occ >= '${iso(yearAgo)}' AND date_extract_d(date_occ) = 1, 1, true, 0)) AS day1, `
        + (compare
          ? `sum(case(date_occ >= '${monthIso(compare.from)}' AND date_occ < '${monthIso(compare.to, 1)}', 1, true, 0)) AS cur, `
            + `sum(case(date_occ >= '${monthIso(compare.prevFrom)}' AND date_occ < '${monthIso(compare.prevTo, 1)}', 1, true, 0)) AS prev`
          : "0 AS cur, 0 AS prev"),
      $where: `date_occ >= '${iso(twoYearsAgo)}' AND date_occ >= '${NIBRS_START}' AND date_occ < '${iso(monthStart)}'`,
      $group: "area_name, code",
      $limit: "20000",
    }),
    // Weekday x hour. 00:00 and 12:00 are left out: they are mostly default times (see areaQuality).
    q({
      $select: "area_name, date_extract_dow(date_occ) AS dow, substring(time_occ, 1, 2) AS h, count(*) AS n",
      $where: `${lastYear} AND time_occ NOT IN ('0000', '1200')`,
      $group: "area_name, dow, h",
      $limit: "20000",
    }),
    q({
      $select: "area_name, date_extract_d(date_occ) AS d, count(*) AS n",
      $where: lastYear,
      $group: "area_name, d",
      $limit: "5000",
    }),
    // Days from the offense to the report, by category. Medians do not add up, so this one is city-wide.
    q({
      $select: `nibr_code AS code, count(*) AS n, median(${lag}) AS median, avg(${lag}) AS mean`,
      $where: lastYear,
      $group: "code",
      $limit: "1000",
    }),
    q({
      $select: `area_name, count(*) AS n, median(${lag}) AS median_lag, sum(case(${lag} > 30, 1, true, 0)) AS late, `
        + "sum(case(time_occ = '0000', 1, true, 0)) AS t0000, sum(case(time_occ = '0001', 1, true, 0)) AS t0001, "
        + "sum(case(time_occ = '1200', 1, true, 0)) AS t1200, sum(case(time_occ = '1201', 1, true, 0)) AS t1201, "
        + "sum(case(weapon_used_cd IS NOT NULL, 1, true, 0)) AS weapon, "
        + "sum(case(lower(weapon_desc) like '%gun%' OR lower(weapon_desc) like '%firearm%' OR lower(weapon_desc) like '%rifle%', 1, true, 0)) AS firearm",
      $where: lastYear,
      $group: "area_name",
      $limit: "100",
    }),
    q({
      $select: "area_name, premis_desc AS premise, count(*) AS n",
      $where: lastYear,
      $group: "area_name, premise",
      $having: "n >= 20",
      $limit: "20000",
    }),
    // Rows that RMS holds for dates before LAPD switched to it: entered later, so not comparable.
    q({
      $select: "area_name, count(*) AS n, min(date_occ) AS first",
      $where: `date_occ < '${NIBRS_START}'`,
      $group: "area_name",
      $limit: "100",
    }),
    q({ $select: "area_name, vict_age::number AS age, count(*) AS n", $where: `${lastYear} AND ${isPerson}`, $group: "area_name, age", $limit: "10000" }, VICTIMS_ID),
    q({ $select: "area_name, vict_sex AS sex, count(*) AS n", $where: `${lastYear} AND ${isPerson}`, $group: "area_name, sex", $limit: "1000" }, VICTIMS_ID),
    q({ $select: "area_name, vict_descent AS descent, count(*) AS n", $where: `${lastYear} AND ${isPerson}`, $group: "area_name, descent", $limit: "2000" }, VICTIMS_ID),
    q({ $select: "area_name, victim_type AS type, count(*) AS n", $where: lastYear, $group: "area_name, type", $limit: "1000" }, VICTIMS_ID),
    // Victims of the most common offenses, city-wide.
    q({
      $select: "victimofslist AS type, count(*) AS n, sum(case(vict_sex = 'F', 1, true, 0)) AS f, "
        + "sum(case(vict_sex = 'M', 1, true, 0)) AS m, sum(case(vict_age IS NULL, 1, true, 0)) AS no_age, median(vict_age::number) AS median_age",
      $where: `${lastYear} AND ${isPerson}`,
      $group: "type",
      $order: "n DESC",
      $limit: "12",
    }, VICTIMS_ID),
  ]);

  const num = (v) => (v == null ? null : Number(v));
  return {
    fetchedAt: new Date().toISOString(),
    window: { from: iso(yearAgo).slice(0, 10), to: iso(monthStart).slice(0, 10), prevFrom: iso(twoYearsAgo).slice(0, 10) },
    compare,
    codes: codes.map((r) => ({ area: clean(r.area_name), code: clean(r.code), n: +r.n, day1: +r.day1, cur: +r.cur, prev: +r.prev })),
    hours: hours.filter((r) => r.h).map((r) => ({ area: clean(r.area_name), dow: +r.dow, hour: +r.h, n: +r.n })),
    days: days.map((r) => ({ area: clean(r.area_name), day: +r.d, n: +r.n })),
    report: report.map((r) => ({ code: clean(r.code), n: +r.n, median: num(r.median), mean: num(r.mean) })),
    areaQuality: areaQuality.map((r) => ({
      area: clean(r.area_name), n: +r.n, medianLag: num(r.median_lag), late: +r.late,
      t0000: +r.t0000, t0001: +r.t0001, t1200: +r.t1200, t1201: +r.t1201, weapon: +r.weapon, firearm: +r.firearm,
    })),
    premises: premises.map((r) => ({ area: clean(r.area_name), premise: clean(r.premise), n: +r.n })),
    backfilled: backfilled.map((r) => ({ area: clean(r.area_name), n: +r.n, first: r.first ?? null })),
    victims: {
      ages: ages.map((r) => ({ area: clean(r.area_name), age: num(r.age), n: +r.n })),
      sexes: sexes.map((r) => ({ area: clean(r.area_name), sex: clean(r.sex) || "Unknown", n: +r.n })),
      descents: descents.map((r) => ({ area: clean(r.area_name), descent: clean(r.descent) || "Unknown", n: +r.n })),
      types: victimTypes.map((r) => ({ area: clean(r.area_name), type: clean(r.type) || "Unknown", n: +r.n })),
      byOffense: byOffense.map((r) => ({
        type: clean(r.type), n: +r.n, female: +r.f, male: +r.m, noAge: +r.no_age, medianAge: num(r.median_age),
      })),
    },
  };
}
