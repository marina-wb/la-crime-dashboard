import { useQuery } from "@tanstack/react-query";
import { fetchLiveSummary, type LiveSummary } from "../../shared/live-queries.mjs";
import type { AreaShapes, Historical } from "../types";

const dataUrl = (file: string) => `${import.meta.env.BASE_URL}data/${file}`;

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(dataUrl(file));
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res.json();
}

export function useHistorical() {
  return useQuery({ queryKey: ["historical"], queryFn: () => getJson<Historical>("historical.json") });
}

// Outlines of the 21 LAPD areas, built by scripts/build_area_shapes.py.
export function useAreaShapes() {
  return useQuery({ queryKey: ["area-shapes"], queryFn: () => getJson<AreaShapes>("lapd-areas.geojson"), staleTime: Infinity });
}

export type LiveResult = LiveSummary & { source: "live" | "snapshot" };

// Ask the city's API first; if it is slow or down, fall back to the daily snapshot.
async function loadLive(): Promise<LiveResult> {
  const timeout = (ms: number) => new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
  try {
    const live = await Promise.race([fetchLiveSummary(fetch), timeout(12000)]);
    return { ...live, source: "live" };
  } catch (err) {
    console.warn("Live API unavailable, using snapshot:", err);
    const snap = await getJson<LiveSummary>("live-snapshot.json");
    if (!Array.isArray(snap.monthly) || !Array.isArray(snap.types)) throw new Error("Snapshot has an old format");
    return { ...snap, source: "snapshot" };
  }
}

export function useLive() {
  return useQuery({ queryKey: ["live"], queryFn: loadLive, retry: 0 });
}
