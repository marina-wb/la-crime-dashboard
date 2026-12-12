# LA Crime Explorer

An interactive dashboard on crime in Los Angeles, built from an exploratory data analysis of LAPD records
(2020–2023) and extended with the city's live data since 2024.

**Live site:** https://marina-wb.github.io/la-crime-dashboard/

## What it shows

**2020–2023, the analysis** (pre-aggregated from the cleaned dataset)
- Monthly trend: the COVID dip, the 2021 recovery and the 2022–2023 plateau
- A map of the 21 LAPD areas, colored by growth, total crimes, crimes per square mile or the last 12 months of
  live data, linked to the growth-by-area chart
- The weekday × hour pattern
- Concentration of crime types (16 of 131 types make up 80% of cases)
- Victim profile by crime type and how long each crime takes to be reported
- A data-quality finding: the 1st of the month and 12:00 are used as default values when the real date or time
  is unknown (14.7% of identity thefts are dated on the 1st, against ~3.3% expected)

**Since 2024, live data.** In March 2024 LAPD moved to the FBI's NIBRS standard and ended the old series.
The dashboard queries the new [LAPD NIBRS Offenses dataset](https://data.lacity.org/d/k7nn-b2ep) directly from the
browser through the Socrata SODA API, with all aggregation done server-side. NIBRS counts offenses rather than
incidents, so the two periods are shown side by side, never on the same axis.

## How it works

```
LA_crimes_2020_2023.csv ──► scripts/build_historical.py ──► public/data/historical.json ─┐
                             (cleaning from the notebook)                                 ├─► React app
data.lacity.org (SODA) ────► shared/live-queries.mjs ──────► live call in the browser ───┘
                              └─ daily GitHub Action ───────► live-snapshot.json (fallback)
```

- **Stack:** Vite, React 19, TypeScript, TanStack Query, Recharts, d3-geo (SVG map, no tile server)
- **Historical data:** `scripts/build_historical.py` reproduces the notebook's cleaning (duplicates, unknown ages,
  impossible report dates, 105 spellings of 21 area names) and writes ~18 KB of aggregates, so the browser never
  downloads the 48 MB CSV.
- **Area map:** `scripts/build_area_shapes.py` simplifies the LAPD division outlines (from
  [maptimeLA/lapd_divisions](https://github.com/maptimeLA/lapd_divisions), originally City of LA data) into a 33 KB
  `public/data/lapd-areas.geojson`. The map joins on LAPD's numeric area code, not on names; 98% of geolocated crimes
  fall inside the outline of the area LAPD assigned them to.
- **Live data:** the browser asks the city's API first; if it fails or takes more than 12 s, the app falls back to a
  snapshot that a GitHub Action refreshes every day.
- **Hosting:** GitHub Pages, deployed by `.github/workflows/deploy.yml` on every push and once a day.

## Run locally

```bash
npm install
npm run data:historical -- path/to/LA_crimes_2020_2023.csv   # only if you change the cleaning
python scripts/build_area_shapes.py path/to/lapd-divisions.geojson  # only to rebuild the map outlines
npm run data:live                                             # optional: saves a local snapshot
npm run dev
```

## Credits

Based on a group project for the *Análisis exploratorio de datos* course (MUDAB, Barcelona School of Management – UPF).
Data: Los Angeles Police Department via [data.lacity.org](https://data.lacity.org).
