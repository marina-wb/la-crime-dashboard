import { useEffect, useState } from "react";
import { DATASET_URL, VICTIMS_URL } from "../shared/live-queries.mjs";
import { useHistorical, useLive } from "./lib/data";
import { LIVE_CHAPTERS, LiveView, type LiveChapterId } from "./views/LiveView";
import { PROJECT_CHAPTERS, ProjectView, type ProjectChapterId } from "./views/ProjectView";
import { CHAPTERS, StudyView, type ChapterId } from "./views/StudyView";

// Three views, one screen per chapter. The hash keeps them linkable:
// #/ and #/now/<chapter> (live data), #/study/<chapter> (2020–2023), #/project/<chapter> (the course presentation).
type Route =
  | { view: "live"; chapter: LiveChapterId }
  | { view: "study"; chapter: ChapterId }
  | { view: "project"; chapter: ProjectChapterId };

function parse(hash: string): Route {
  const [, view, chapter] = hash.replace(/^#/, "").split("/");
  if (view === "study") {
    const c = CHAPTERS.find((x) => x.id === chapter)?.id ?? CHAPTERS[0].id;
    return { view: "study", chapter: c };
  }
  if (view === "project") {
    const c = PROJECT_CHAPTERS.find((x) => x.id === chapter)?.id ?? PROJECT_CHAPTERS[0].id;
    return { view: "project", chapter: c };
  }
  const c = LIVE_CHAPTERS.find((x) => x.id === chapter)?.id ?? "dataset";
  return { view: "live", chapter: c };
}
const toHash = (r: Route) => (r.view === "live" ? (r.chapter === "dataset" ? "#/" : `#/now/${r.chapter}`) : `#/${r.view}/${r.chapter}`);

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
          <a href="#/project/cover" className="tabs__tab" aria-current={route.view === "project" ? "page" : undefined}
            onClick={(e) => { e.preventDefault(); navigate({ view: "project", chapter: route.view === "project" ? route.chapter : "cover" }); }}>
            Project
          </a>
        </nav>
        <div className="topbar__right">
          {route.view === "live" ? <LiveBadge /> : <span className="badge">Course sample · {historical.data ? historical.data.meta.rows.toLocaleString("en-US") : "…"} crimes</span>}
          <About steps={historical.data?.steps} />
        </div>
      </header>

      <main className="view">
        {route.view === "live" && <LiveView chapter={route.chapter} onChapter={(c) => navigate({ view: "live", chapter: c })} />}
        {route.view !== "live" && (
          historical.isError ? <p className="status view-status">Could not load the historical data.</p>
            : historical.data ? (route.view === "study"
              ? <StudyView d={historical.data} chapter={route.chapter} onChapter={(c) => navigate({ view: "study", chapter: c })} />
              : <ProjectView d={historical.data} chapter={route.chapter} onChapter={(c) => navigate({ view: "project", chapter: c })} />)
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

function About({ steps }: { steps?: Record<string, number> }) {
  const { data } = useLive();
  const latest = data?.latest ? new Date(data.latest).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;
  const saved = data ? new Date(data.fetchedAt).toLocaleDateString("en-US", { dateStyle: "medium" }) : null;
  const n = (key: string) => steps?.[key]?.toLocaleString("en-US");
  return (
    <details className="about">
      <summary aria-label="About the data">?</summary>
      <div className="about__panel">
        <p><b>Now</b> {data?.source === "snapshot" ? <>is a snapshot saved {saved}</> : <>is queried live from data.lacity.org</>} (<a href={DATASET_URL} target="_blank" rel="noreferrer">offenses</a> and <a href={VICTIMS_URL} target="_blank" rel="noreferrer">victims</a>, with a daily snapshot as backup).{latest && <> Latest record {latest}.</>} These are NIBRS offenses, counted since March 2024 rather than incidents, so these numbers start a new baseline. The chapters ask the same questions as the study. Trends use complete months only.</p>
        <p><b>2020–2023 study</b> is the exploratory analysis from a course project: a sample of LAPD "Crime Data from 2020 to Present". {n("raw_rows") ? <>{n("raw_rows")} rows in the source file, {n("clean_rows")} kept. Cleaning dropped {n("duplicates_removed")} duplicates and {n("no_premise_removed")} rows without a premise, collapsed {n("area_name_variants")} area-name spellings, and set aside default ages and impossible report dates.</> : "…"}</p>
        <p><b>Project</b> is the group's final presentation of that study, rebuilt as interactive screens.</p>
        <p>Use ← and → to move between chapters.</p>
      </div>
    </details>
  );
}
