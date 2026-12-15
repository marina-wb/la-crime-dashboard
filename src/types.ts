import type { MultiPolygon, Polygon } from "geojson";

export interface Historical {
  steps: Record<string, number>;
  meta: { rows: number; crime_types: number; areas: number; from: string; to: string; weapon_pct: number };
  yearly: { year: number; n: number }[];
  monthly: { month: string; n: number; roll3: number | null; trend: number }[];
  monthly_slope: { per_month: number; pct_of_mean: number };
  stages: { stage: string; avg: number }[];
  types_for_80pct: number;
  top_types: { type: string; n: number; cum_pct: number }[];
  heatmap: { day: number; hour: number; n: number }[];
  month_profile: { month: number; avg: number }[];
  areas: { area: string; area_id: number; n: number; slope_pct: number; by_year: Record<string, number> }[];
  victims: {
    median_age: number;
    pct_18_64: number;
    age_hist: { age: number; n: number }[];
    sex: { sex: string; n: number }[];
    descent: { group: string; n: number }[];
  };
  victims_by_type: { type: string; median_age: number | null; pct_female: number | null; pct_unknown_age: number }[];
  days_to_report: { type: string; median: number; mean: number; n: number }[];
  days_to_report_overall_median: number;
  day_of_month: { day: number; n: number }[];
  day1_vs_rest_pct: number;
  day1_by_type: { type: string; pct: number; n: number }[];
  default_minutes: { time: string; n: number }[];
  decomposition: {
    trend: { month: string; trend: number | null }[];
    seasonal: { month: number; value: number }[];
    amplitude_pct: number;
  };
  type_trends: {
    min_cases: number;
    valid_types: number;
    rising: TypeTrend[];
    falling: TypeTrend[];
    top10: TypeTrend[];
  };
  presentation: Presentation;
}

// Cross-tabs from the group's final presentation (scripts/build_historical.py, build_presentation).
export interface Presentation {
  cleaning: { missing_sex: number; numeric_times: number };
  weapons: { group: string; n: number; pct: number }[];
  type_profiles: TypeProfile[];
  report: { median: number; mean: number; same_day_pct: number; within_week_pct: number };
  type_counts: number[];
  weekday_totals: number[];
  hour_totals: number[];
}

export interface TypeProfile {
  type: string;
  n: number;
  place: Record<"Street" | "Home" | "Parking lot" | "Sidewalk", number>;
  weapon: Record<"None" | "Bodily force" | "Firearm or knife", number>;
  pct_female: number | null;
  pct_male: number | null;
  pct_sex_unknown: number;
  median_age: number | null;
  age_mode_band: string | null;
  by_day: number[];
  by_hour: number[];
}

export interface TypeTrend { type: string; slope_pct: number; n: number; by_year: Record<string, number> }

export interface AreaShapes {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    properties: { area_id: number; name: string; sq_mi: number };
    geometry: Polygon | MultiPolygon;
  }[];
}
