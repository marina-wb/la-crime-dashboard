"""Build the pre-aggregated JSON for the 2020-2023 historical section.

Reproduces the cleaning steps of the course notebook
(Analisis_exploratorio_corregido.ipynb) and writes small aggregates to
public/data/historical.json so the React app never loads the raw CSV.

Usage:
    python scripts/build_historical.py path/to/LA_crimes_2020_2023.csv
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parent.parent / "public" / "data" / "historical.json"

DESCENT_GROUPS = {
    "H": "Hispanic", "W": "White", "B": "Black", "O": "Other", "X": "Unknown",
    "A": "Asian", "C": "Asian", "D": "Asian", "F": "Asian", "J": "Asian",
    "K": "Asian", "L": "Asian", "V": "Asian", "Z": "Asian",
    "G": "Pacific Islander", "P": "Pacific Islander", "S": "Pacific Islander", "U": "Pacific Islander",
    "I": "American Indian",
}
DROP_COLS = [
    "division_number", "crime_code_1", "crime_code_2", "crime_code_3", "crime_code_4",
    "cross_street", "modus_operandi", "location", "latitude", "longitude",
    "reporting_district", "status", "status_description", "part",
    "crime_code", "premise_code", "weapon_code",
]


def clean(path: str) -> tuple[pd.DataFrame, dict]:
    raw = pd.read_csv(path)
    steps = {"raw_rows": len(raw)}
    df = raw.drop_duplicates()
    steps["duplicates_removed"] = len(raw) - len(df)

    df = df.drop(columns=DROP_COLS, errors="ignore")
    df["has_weapon"] = df["weapon_description"].notna().astype(int)
    df["weapon_description"] = df["weapon_description"].fillna("No Weapon")
    df["victim_sex"] = df["victim_sex"].fillna("X").replace("H", "X")
    df["victim_descent"] = df["victim_descent"].fillna("X").replace("-", "X")
    n = len(df)
    df = df.dropna(subset=["premise_description"])
    steps["no_premise_removed"] = n - len(df)

    raw_area_names = df["area_name"].nunique()
    df["area_name"] = (df["area_name"].str.strip().str.title()
                       .replace({"77Th Street": "77th Street", "West La": "West LA"}))
    steps["area_name_variants"] = int(raw_area_names)
    df["victim_descent_group"] = df["victim_descent"].map(DESCENT_GROUPS)

    df["dt_occurred"] = pd.to_datetime(df["date_occurred"], format="%d/%m/%Y")
    parts = df["date_reported"].str.split("&", expand=True)
    df["dt_reported"] = pd.to_datetime(parts[1] + "-" + parts[0] + "-" + parts[2], format="%Y-%m-%d")
    df["crime_year"] = df["dt_occurred"].dt.year
    df["crime_month"] = df["dt_occurred"].dt.month
    df["crime_day"] = df["dt_occurred"].dt.dayofweek
    df["crime_hour"] = df["time_occurred"] // 100
    df["days_to_report"] = (df["dt_reported"] - df["dt_occurred"]).dt.days

    future = df["dt_reported"] > pd.Timestamp("2025-12-31")
    steps["impossible_report_dates"] = int(future.sum())
    df.loc[future, ["dt_reported", "days_to_report"]] = np.nan

    df["victim_age_clean"] = df["victim_age"].where(df["victim_age"] > 0)
    steps["unknown_age"] = int(df["victim_age_clean"].isna().sum())
    df["default_hour"] = df["time_occurred"].isin([1200, 1]).astype(int)
    df["default_date"] = (df["dt_occurred"].dt.day == 1).astype(int)
    steps["clean_rows"] = len(df)
    return df, steps


def rel_slope(counts: pd.Series) -> float:
    """Slope of a linear fit over yearly counts, as % of the yearly mean (notebook 5.2)."""
    counts = counts.reindex([2020, 2021, 2022, 2023], fill_value=0).astype(float)
    slope = np.polyfit(counts.index.astype(int), counts.values, 1)[0]
    return round(float(slope / counts.mean() * 100), 1)


def build(df: pd.DataFrame, steps: dict) -> dict:
    out: dict = {"steps": steps}
    out["meta"] = {
        "rows": len(df),
        "crime_types": int(df["crime_description"].nunique()),
        "areas": int(df["area_name"].nunique()),
        "from": str(df["dt_occurred"].min().date()),
        "to": str(df["dt_occurred"].max().date()),
        "weapon_pct": round(df["has_weapon"].mean() * 100, 1),
    }

    # Yearly + monthly series with 3-month rolling mean and linear trend (notebook 5.1)
    yearly = df.groupby("crime_year").size()
    out["yearly"] = [{"year": int(y), "n": int(v)} for y, v in yearly.items()]
    monthly = df.set_index("dt_occurred").resample("MS").size()
    x = np.arange(len(monthly))
    slope, intercept = np.polyfit(x, monthly.values, 1)
    roll = monthly.rolling(3, center=True).mean()
    out["monthly"] = [
        {"month": d.strftime("%Y-%m"), "n": int(v),
         "roll3": None if np.isnan(r) else round(float(r), 1),
         "trend": round(float(intercept + slope * i), 1)}
        for i, (d, v, r) in enumerate(zip(monthly.index, monthly.values, roll.values))
    ]
    out["monthly_slope"] = {"per_month": round(float(slope), 1),
                            "pct_of_mean": round(float(slope / monthly.mean() * 100), 2)}
    stage = pd.cut(monthly.index, bins=pd.to_datetime(["2019-12-31", "2020-02-29", "2021-06-30", "2021-12-31", "2023-12-31"]),
                   labels=["Pre-COVID", "COVID", "Recovery", "Stable"])
    out["stages"] = [{"stage": str(k), "avg": int(round(v))}
                     for k, v in monthly.groupby(stage, observed=True).mean().items()]

    # Seasonal decomposition, additive, 12-month period (notebook 5.1, statsmodels' seasonal_decompose):
    # trend = centred 2x12 moving average; seasonal = mean of (value - trend) per calendar month, centred on 0.
    trend = monthly.rolling(13, center=True).apply(lambda w: (w[0] / 2 + w[1:-1].sum() + w[-1] / 2) / 12, raw=True)
    detrended = monthly - trend
    seasonal = detrended.groupby(detrended.index.month).mean()
    seasonal = seasonal - seasonal.mean()
    out["decomposition"] = {
        "trend": [{"month": d.strftime("%Y-%m"), "trend": None if np.isnan(t) else round(float(t), 1)} for d, t in trend.items()],
        "seasonal": [{"month": int(m), "value": round(float(v), 1)} for m, v in seasonal.items()],
        "amplitude_pct": round(float((seasonal.max() - seasonal.min()) / monthly.mean() * 100), 1),
    }

    # Crime types with a rising or falling trend: relative slope over yearly counts,
    # only types with at least 30 cases (notebook 5.2, second version)
    counts = df["crime_description"].value_counts()
    valid = counts[counts >= 30].index
    by_year = df[df["crime_description"].isin(valid)].groupby(["crime_description", "crime_year"]).size().unstack(fill_value=0)
    trends = []
    for t, row in by_year.iterrows():
        trends.append({"type": t, "slope_pct": rel_slope(row), "n": int(row.sum()),
                       "by_year": {int(y): int(v) for y, v in row.items()}})
    trends.sort(key=lambda x: -x["slope_pct"])
    out["type_trends"] = {"min_cases": 30, "valid_types": len(valid), "rising": trends[:5], "falling": trends[-5:][::-1],
                          "top10": sorted([x for x in trends if x["type"] in counts.head(10).index], key=lambda x: -x["slope_pct"])}

    # Concentration: Pareto of crime types (notebook 3.2)
    types = df["crime_description"].value_counts()
    cum = types.cumsum() / types.sum() * 100
    out["types_for_80pct"] = int((cum < 80).sum() + 1)
    out["top_types"] = [{"type": t, "n": int(n), "cum_pct": round(float(c), 1)}
                        for (t, n), c in zip(types.head(20).items(), cum.head(20).values)]

    # Hour x weekday heatmap, excluding default hours (notebook 5.3)
    h = df[df["default_hour"] == 0].groupby(["crime_day", "crime_hour"]).size()
    out["heatmap"] = [{"day": int(d), "hour": int(hr), "n": int(v)} for (d, hr), v in h.items()]

    # Month-of-year profile without default dates
    m = df[df["default_date"] == 0].groupby("crime_month").size() / 4
    out["month_profile"] = [{"month": int(k), "avg": round(float(v), 0)} for k, v in m.items()]

    # Areas: counts per year + relative slope (notebook 5.2)
    # area_id is LAPD's numeric division code (column "area"); the map joins on it
    # because area names are spelled differently in the boundary file and the live API.
    areas = []
    for name, g in df.groupby("area_name"):
        by_year = g.groupby("crime_year").size()
        areas.append({"area": name, "area_id": int(g["area"].mode()[0]), "n": int(len(g)), "slope_pct": rel_slope(by_year),
                      "by_year": {int(y): int(v) for y, v in by_year.items()}})
    out["areas"] = sorted(areas, key=lambda a: -a["slope_pct"])

    # Victims (notebook 3.3 and 4.2)
    ages = df["victim_age_clean"].dropna()
    out["victims"] = {
        "median_age": float(ages.median()),
        "pct_18_64": round(float(((ages >= 18) & (ages <= 64)).mean() * 100), 1),
        "age_hist": [{"age": int(a), "n": int(v)} for a, v in ages.astype(int).value_counts().sort_index().items() if a <= 99],
        "sex": [{"sex": k, "n": int(v)} for k, v in df["victim_sex"].value_counts().items()],
        "descent": [{"group": k, "n": int(v)} for k, v in df["victim_descent_group"].value_counts().items()],
    }
    top10 = types.head(10).index
    by_type = []
    for t in top10:
        g = df[df["crime_description"] == t]
        known_sex = g[g["victim_sex"].isin(["M", "F"])]["victim_sex"]
        by_type.append({
            "type": t,
            "median_age": None if g["victim_age_clean"].isna().all() else float(g["victim_age_clean"].median()),
            "pct_female": None if known_sex.empty else round(float((known_sex == "F").mean() * 100), 1),
            "pct_unknown_age": round(float(g["victim_age_clean"].isna().mean() * 100), 1),
        })
    out["victims_by_type"] = by_type

    # Days to report by crime type, median, n >= 100 (notebook 4.4)
    d = (df.groupby("crime_description")["days_to_report"].agg(["median", "mean", "count"]))
    d = d[d["count"] >= 100].sort_values("median", ascending=False)
    out["days_to_report"] = [{"type": t, "median": float(r["median"]), "mean": round(float(r["mean"]), 1), "n": int(r["count"])}
                             for t, r in d.head(15).iterrows()]
    out["days_to_report_overall_median"] = float(df["days_to_report"].median())

    # Data quality: default dates and hours (notebook 2.7)
    dom = df["dt_occurred"].dt.day.value_counts().sort_index()
    out["day_of_month"] = [{"day": int(k), "n": int(v)} for k, v in dom.items()]
    out["day1_vs_rest_pct"] = int(round((dom[1] / dom.drop(1).mean() - 1) * 100))
    is_day1 = df["dt_occurred"].dt.day == 1
    p = is_day1.groupby(df["crime_description"]).agg(pct="mean", n="size").query("n >= 500")
    p = p.sort_values("pct", ascending=False).head(8)
    out["day1_by_type"] = [{"type": t, "pct": round(float(r["pct"] * 100), 1), "n": int(r["n"])} for t, r in p.iterrows()]
    minutes = df["time_occurred"].value_counts()
    out["default_minutes"] = [{"time": f"{t // 100:02d}:{t % 100:02d}", "n": int(minutes.get(t, 0))}
                              for t in [1, 2, 1159, 1200, 1201]]

    out["presentation"] = build_presentation(df, raw_steps=steps, top10=top10)
    return out


def weapon_group(s: str) -> str:
    """Weapon families used in the final presentation (slide 10)."""
    if s == "No Weapon":
        return "None"
    if s.startswith("STRONG-ARM"):
        return "Bodily force"
    if s == "UNKNOWN WEAPON/OTHER WEAPON":
        return "Unknown or other"
    if s == "VERBAL THREAT":
        return "Verbal threat"
    if re.search(r"AIR PISTOL|SIMULATED|TOY|STUN", s):
        return "Other objects"
    if re.search(r"GUN|PISTOL|REVOLVER|RIFLE|FIREARM|SHOTGUN|MAC-|UZI|ASSAULT WEAPON|HECKLER|STARTER", s):
        return "Firearm"
    if re.search(r"KNIFE|CUTTING|MACHETE|DAGGER|SWORD|SWITCH BLADE", s):
        return "Knife or blade"
    return "Other objects"


PREMISE_GROUPS = {
    "STREET": "Street",
    "SINGLE FAMILY DWELLING": "Home",
    "MULTI-UNIT DWELLING (APARTMENT, DUPLEX, ETC)": "Home",
    "PARKING LOT": "Parking lot",
    "SIDEWALK": "Sidewalk",
}


def build_presentation(df: pd.DataFrame, raw_steps: dict, top10) -> dict:
    """Cross-tabs shown in the group's final presentation (slides 6 and 10-16)."""
    raw = pd.read_csv(sys.argv[1]).drop_duplicates()
    cleaning = {
        "missing_sex": int(raw["victim_sex"].isna().sum()),
        # time_occurred is read as a number (1445 = 14:45) for every row
        "numeric_times": raw_steps["clean_rows"],
    }

    armed = df[df["has_weapon"] == 1]["weapon_description"].map(weapon_group).value_counts()
    weapons = [{"group": g, "n": int(n), "pct": round(float(n / armed.sum() * 100), 1)} for g, n in armed.items()]

    clock = df[df["default_hour"] == 0]
    profiles = []
    for t in top10:
        g = df[df["crime_description"] == t]
        place = g["premise_description"].map(PREMISE_GROUPS).value_counts() / len(g) * 100
        weapon = g["weapon_description"].map(weapon_group).replace({"Firearm": "Firearm or knife", "Knife or blade": "Firearm or knife"})
        weapon = weapon.value_counts(normalize=True).mul(100)
        sex = g["victim_sex"].value_counts()
        known = sex.get("M", 0) + sex.get("F", 0)
        ages = g["victim_age_clean"].dropna()
        bands = pd.cut(ages, [0, 17, 24, 34, 44, 54, 64, 200], labels=["0–17", "18–24", "25–34", "35–44", "45–54", "55–64", "65+"])
        c = clock[clock["crime_description"] == t]
        day = c["crime_day"].value_counts(normalize=True).reindex(range(7), fill_value=0).mul(100)
        hour = c["crime_hour"].value_counts(normalize=True).reindex(range(24), fill_value=0).mul(100)
        profiles.append({
            "type": t,
            "n": int(len(g)),
            "place": {k: round(float(place.get(k, 0)), 1) for k in ["Street", "Home", "Parking lot", "Sidewalk"]},
            "weapon": {k: round(float(weapon.get(k, 0)), 1) for k in ["None", "Bodily force", "Firearm or knife"]},
            "pct_female": None if known == 0 else round(float(sex.get("F", 0) / known * 100), 1),
            "pct_male": None if known == 0 else round(float(sex.get("M", 0) / known * 100), 1),
            "pct_sex_unknown": round(float(sex.get("X", 0) / len(g) * 100), 1),
            "median_age": None if ages.empty else float(ages.median()),
            "age_mode_band": None if ages.empty else str(bands.value_counts().idxmax()),
            "by_day": [round(float(v), 1) for v in day.values],
            "by_hour": [round(float(v), 1) for v in hour.values],
        })

    rep = df["days_to_report"].dropna()
    return {
        "type_counts": [int(n) for n in df["crime_description"].value_counts().values],
        "weekday_totals": [int(n) for n in df["crime_day"].value_counts().sort_index().values],
        "hour_totals": [int(n) for n in clock["crime_hour"].value_counts().reindex(range(24), fill_value=0).values],
        "cleaning": cleaning,
        "weapons": weapons,
        "type_profiles": profiles,
        "report": {
            "median": float(rep.median()),
            "mean": round(float(rep.mean()), 1),
            "same_day_pct": round(float((rep == 0).mean() * 100), 1),
            "within_week_pct": round(float((rep <= 7).mean() * 100), 1),
        },
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = build(*clean(sys.argv[1]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1024:.0f} KB)")
