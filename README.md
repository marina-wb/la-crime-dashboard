# LA Crime Explorer

An interactive dashboard on crime in Los Angeles, built from an exploratory data analysis of LAPD records
(2020–2023) and extended with the city's live data since 2024.

**Live site:** https://marina-wb.github.io/la-crime-dashboard/

## What it shows

Two views, each fitting one screen without scrolling (on phones and short windows they stack and scroll).

**Now** (`#/`), the default view: LAPD's current data, live from the city's API. It opens on the dataset
(how many offenses, the period since the March 2024 NIBRS switch, the 21 areas, and offense types, plus offenses per year),
then the same questions as the study. Click an area on the map in “Where it happens” to filter the later chapters.

**2020–2023 study** (`#/study/<chapter>`): the course analysis, as seven chapters you move through with the
chapter list or the ← → keys. The first chapter matches Now: the size of the cleaned sample.
1. The dataset: rows kept after cleaning, the 2020–2023 span, 21 areas, crime types, and crimes per year
2. How crime evolved: the COVID dip, the 2021 recovery and the 2022–2023 plateau
3. Where it happens: area map (growth, totals, density) linked to the growth-by-area chart
4. When it happens: weekday × hour heatmap and the monthly profile
5. What crimes: 16 of 131 types make up 80% of cases; how long each takes to be reported
6. Who the victims are: age distribution and victim profile by crime type
7. What the data gets wrong: the 1st of the month and 12:00 as default values (14.7% of identity thefts are
   dated on the 1st, against ~3.3% expected)

In March 2024 LAPD moved to the FBI's NIBRS standard and ended the old series. NIBRS counts offenses rather than
incidents, so the two periods live in separate views and never share an axis.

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
- **Live data:** four server-side aggregations, each split by area, so filtering by area happens in the browser
  without new API calls. The browser asks the city's API first; if it fails or takes more than 12 s, the app falls back to a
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
