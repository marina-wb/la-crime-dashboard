import { useEffect, type ReactNode } from "react";

function Arrow({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d={dir === "left" ? "M11.5 4.5 L6.5 9 L11.5 13.5" : "M6.5 4.5 L11.5 9 L6.5 13.5"} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export interface Chapter {
  lead: ReactNode;
  stats: ReactNode;
  panels: ReactNode;
  layout?: "one" | "two" | "stack" | "top-two" | "dataset" | "cover";
}

interface Props<Id extends string> {
  chapters: readonly { id: Id; title: string; group?: string }[];
  current: Id;
  href: (id: Id) => string;
  onChapter: (id: Id) => void;
  chapter: Chapter;
  scope?: ReactNode; // area filter, kept with the chapter list
  ask?: boolean; // show the "Talk to the data" card in the reading column (default true)
}

// Side navigation, a reading column, and the charts. ← and → move between chapters, like slides.
export function ChapterShell<Id extends string>({ chapters, current, href, onChapter, chapter, scope, ask = true }: Props<Id>) {
  const index = chapters.findIndex((c) => c.id === current);
  const go = (delta: number) => onChapter(chapters[(index + delta + chapters.length) % chapters.length].id);
  // The dataset and cover screens have no reading column.
  const dataset = chapter.layout === "dataset" || chapter.layout === "cover";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select") || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={`study${dataset ? "" : " study--brief"}${chapters.some((c) => c.group) ? " study--grouped" : ""}${ask ? "" : " study--no-ask"}`}>
      <aside className="study__side">
        <nav aria-label="Chapters">
          <ol className="chapters">
            {chapters.map((ch, i) => (
              <li key={ch.id}>
                {ch.group && ch.group !== chapters[i - 1]?.group && <span className="chapters__group">{ch.group}</span>}
                <a href={href(ch.id)} aria-current={ch.id === current ? "step" : undefined} onClick={(e) => { e.preventDefault(); onChapter(ch.id); }}>
                  <span className="chapters__n">{i + 1}</span>{ch.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        {scope}
        <div className="study__pager">
          <button className="pager-btn" onClick={() => go(-1)} aria-label="Previous chapter"><Arrow dir="left" /></button>
          <button className="pager-btn" onClick={() => go(1)} aria-label="Next chapter"><Arrow dir="right" /></button>
        </div>
      </aside>
      {!dataset && (
        <aside className="study__brief" key={`brief-${current}`}>
          <section className="brief">
            <p>{chapter.lead}</p>
          </section>
          {chapter.stats && <div className="stats stat-cards">{chapter.stats}</div>}
          {ask && <section className="ask" aria-label="Talk to the data">
            <header className="ask__head">
              <h3>Talk to the data</h3>
              <span className="ask__status">In progress</span>
            </header>
            <p className="ask__msg">Questions about these records aren’t available yet. This conversation is still being built.</p>
            <form className="ask__form" onSubmit={(e) => e.preventDefault()}>
              <input disabled placeholder="Ask a question about these records" aria-label="Ask a question about these records" />
            </form>
          </section>}
        </aside>
      )}
      <div className={`study__panels study__panels--${chapter.layout ?? "two"}`} key={`panels-${current}`}>{chapter.panels}</div>
    </div>
  );
}
