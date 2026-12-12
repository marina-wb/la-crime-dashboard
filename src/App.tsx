import { HistoricalSection } from "./components/HistoricalSection";
import { LiveSection } from "./components/LiveSection";
import { useHistorical } from "./lib/data";

export default function App() {
  const { data, isError } = useHistorical();

  return (
    <main className="page viz-root">
      <header className="hero">
        <p className="eyebrow">Exploratory data analysis</p>
        <h1>Crime in Los Angeles</h1>
        <p className="lede">
          What four years of LAPD records (2020–2023) say about when, where and to whom crime happens, what the data
          gets wrong, and what the city's live data shows today.
        </p>
      </header>

      <section aria-labelledby="hist">
        <h2 id="hist" className="part-title">2020–2023: the analysis</h2>
        {isError && <p className="status">Could not load the historical data.</p>}
        {data && <HistoricalSection d={data} />}
      </section>

      <section aria-labelledby="live">
        <h2 id="live" className="part-title">Since 2024: live LAPD data</h2>
        <p className="lede lede--small">
          In March 2024 LAPD moved to the FBI's NIBRS standard and stopped the series analysed above. The new data counts
          offenses differently, so it starts a new baseline instead of extending the old one.
        </p>
        <LiveSection />
      </section>

      <footer className="footer">
        <p>
          Historical data: a course sample of LAPD "Crime Data from 2020 to Present" ({data ? data.steps.raw_rows.toLocaleString("en-US") : "…"} rows),
          cleaned as described in the project notebook (duplicates, default ages, impossible report dates, area names).
          Live data: LAPD NIBRS Offenses via the Socrata API.
        </p>
      </footer>
    </main>
  );
}
