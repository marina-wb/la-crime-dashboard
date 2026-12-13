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
export const DATASET_ID: string;
export const DATASET_URL: string;
export const NIBRS_START: string;
export function fetchLiveSummary(fetchImpl?: typeof fetch): Promise<LiveSummary>;
