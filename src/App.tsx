import { useEffect, useState } from "react";
import { DATASET_URL, VICTIMS_URL } from "../shared/live-queries.mjs";
import { useHistorical, useLive } from "./lib/data";
import { LIVE_CHAPTERS, LiveView, type LiveChapterId } from "./views/LiveView";
import { CHAPTERS, StudyView, type ChapterId } from "./views/StudyView";

// Two views, one screen per chapter. The hash keeps them linkable:
// #/ and #/now/<chapter> (live data), #/study/<chapter> (2020–2023).
type Route = { view: "live"; chapter: LiveChapterId } | { view: "study"; chapter: ChapterId };

function parse(hash: string): Route {
  const [, view, chapter] = hash.replace(/^#/, "").split("/");
  if (view === "study") {
    const c = CHAPTERS.find((x) => x.id === chapter)?.id ?? CHAPTERS[0].id;
    return { view: "study", chapter: c };
  }
  const c = LIVE_CHAPTERS.find((x) => x.id === chapter)?.id ?? "dataset";
  return { view: "live", chapter: c };
}
const toHash = (r: Route) => (r.view === "live" ? (r.chapter === "dataset" ? "#/" : `#/now/${r.chapter}`) : `#/study/${r.chapter}`);

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const navigate = (r: Route) => {
    if (toHash(r) !== window.location.hash) window.location.hash = toHash(r);
    setRoute(r);
  };

  const historical = useHistorical();

  return (
    <div className="app viz-root">
      <header className="topbar">
        <div className="brand">
          <span className="brand__name">LA Crime</span>
          <span className="brand__tag">LAPD records, explored</span>
        </div>
        <nav className="tabs" aria-label="Views">
          <a href="#/" className="tabs__tab" aria-current={route.view === "live" ? "page" : undefined}
            onClick={(e) => { e.preventDefault(); navigate({ view: "live", chapter: route.view === "live" ? route.chapter : "dataset" }); }}>
            Now
          </a>
          <a href="#/study/dataset" className="tabs__tab" aria-current={route.view === "study" ? "page" : undefined}
            onClick={(e) => { e.preventDefault(); navigate({ view: "study", chapter: route.view === "study" ? route.chapter : "dataset" }); }}>
            2020–2023 study
          </a>
        </nav>
        <div className="topbar__right">
          {route.view === "live" ? <LiveBadge /> : <span className="badge">Course sample · {historical.data ? historical.data.meta.rows.toLocaleString("en-US") : "…"} crimes</span>}
          <About rows={historical.data?.steps.raw_rows} />
        </div>
      </header>

      <main className="view">
        {route.view === "live" && <LiveView chapter={route.chapter} onChapter={(c) => navigate({ view: "live", chapter: c })} />}
        {route.view === "study" && (
          historical.isError ? <p className="status view-status">Could not load the historical data.</p>
            : historical.data ? <StudyView d={historical.data} chapter={route.chapter} onChapter={(c) => navigate({ view: "study", chapter: c })} />
            : <p className="status view-status">Loading…</p>
        )}
      </main>
    </div>
  );
}

function LiveBadge() {
  const { data } = useLive();
  if (!data) return null;
  const updated = new Date(data.fetchedAt).toLocaleDateString("en-US", { dateStyle: "medium" });
  return (
    <a className="badge" href={DATASET_URL} target="_blank" rel="noreferrer" title="Open the dataset on data.lacity.org">
      <span className={`dot ${data.source === "live" ? "dot--live" : ""}`} aria-hidden />
      {data.source === "live" ? "Live" : `Snapshot, ${updated}`}
      {data.latest && <> · latest {new Date(data.latest).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</>}
    </a>
  );
}

function About({ rows }: { rows?: number }) {
  return (
    <details className="about">
      <summary aria-label="About the data">?</summary>
      <div className="about__panel">
        <p><b>Now</b> shows LAPD's current data, queried live from data.lacity.org (<a href={DATASET_URL} target="_blank" rel="noreferrer">offenses</a> and <a href={VICTIMS_URL} target="_blank" rel="noreferrer">victims</a>, with a daily snapshot as backup), in the same chapters as the study. Since March 2024 LAPD follows the FBI's NIBRS standard, which counts offenses rather than incidents, so these numbers start a new baseline. Trends use complete months only.</p>
        <p><b>2020–2023 study</b> is the exploratory analysis from a course project: a sample of LAPD "Crime Data from 2020 to Present" ({rows ? rows.toLocaleString("en-US") : "…"} rows), cleaned for duplicates, default ages, impossible report dates and 105 spellings of 21 area names.</p>
        <p>Use ← and → to move between chapters.</p>
      </div>
    </details>
  );
}
