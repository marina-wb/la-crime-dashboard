// Every row is per LAPD area; the app sums them for the whole city.
export interface LiveSummary {
  fetchedAt: string;
  datasetId: string;
  latest: string | null;
  window: { from: string; to: string };
  currentMonth: string;
  monthly: { area: string; month: string; n: number }[];
  types: { area: string; type: string; n: number }[];
  against: { area: string; against: string; n: number }[];
}
export interface CompareWindow { from: string; to: string; prevFrom: string; prevTo: string } // "YYYY-MM", inclusive
export interface MonthAnalysis {
  ref: number | null; // typical month: median of the last 12
  stableFrom: string | null;
  lagging: string[]; // last months still filling in
  complete: string[]; // trustworthy months, in order
  compare: CompareWindow | null;
}
export function analyseMonths(monthly: { month: string; n: number }[], currentMonth: string): MonthAnalysis;
type ByArea<T> = ({ area: string } & T)[];
export interface LiveDetail {
  fetchedAt: string;
  window: { from: string; to: string; prevFrom: string };
  compare: CompareWindow | null;
  // n and day1: last 12 months. cur and prev: the matched windows in `compare`.
  codes: ByArea<{ code: string; n: number; day1: number; cur: number; prev: number }>;
  hours: ByArea<{ dow: number; hour: number; n: number }>; // dow: 0 = Sunday
  days: ByArea<{ day: number; n: number }>;
  report: { code: string; n: number; median: number | null; mean: number | null }[];
  areaQuality: ByArea<{ n: number; medianLag: number | null; late: number; t0000: number; t0001: number; t1200: number; t1201: number; weapon: number; firearm: number }>;
  premises: ByArea<{ premise: string; n: number }>;
  backfilled: ByArea<{ n: number; first: string | null }>;
  victims: {
    ages: ByArea<{ age: number | null; n: number }>;
    sexes: ByArea<{ sex: string; n: number }>;
    descents: ByArea<{ descent: string; n: number }>;
    types: ByArea<{ type: string; n: number }>;
    byOffense: { type: string; n: number; female: number; male: number; noAge: number; medianAge: number | null }[];
  };
}
export const DATASET_ID: string;
export const VICTIMS_ID: string;
export const VICTIMS_URL: string;
export const DATASET_URL: string;
export const NIBRS_START: string;
export function fetchLiveSummary(fetchImpl?: typeof fetch): Promise<LiveSummary>;
export function fetchLiveDetail(fetchImpl?: typeof fetch, compare?: CompareWindow | null): Promise<LiveDetail>;
