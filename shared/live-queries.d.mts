export interface LiveSummary {
  fetchedAt: string;
  datasetId: string;
  latest: string | null;
  window: { from: string; to: string };
  monthly: { month: string; n: number; partial: boolean }[];
  topTypes: { type: string; n: number }[];
  areas: { area: string; n: number }[];
  crimeAgainst: { against: string; n: number }[];
  defaultTimes: { time_occ: string; n: number }[];
}
export const DATASET_ID: string;
export const DATASET_URL: string;
export const NIBRS_START: string;
export function fetchLiveSummary(fetchImpl?: typeof fetch): Promise<LiveSummary>;
