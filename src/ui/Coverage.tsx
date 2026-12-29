import type { GameState } from "../engine";

export function Coverage({game}:{game:GameState}) {
  const reports = game.coverage ?? [];
  if (!reports.length) return null;
  return <section className="card press-review" aria-label="Press review">
    <header><strong>Press review</strong><span>Day {reports[0].day}</span></header>
    {reports.map((r,i) => {
      const headlines = <>
        <p><b>National</b> {r.domestic}</p>
        <p><b>World</b> {r.world}</p>
      </>;
      return i === 0 ? <div key="lead"><strong>{r.subject}</strong>{headlines}</div> :
        <details key={i}><summary>Day {r.day} · {r.subject}</summary>{headlines}</details>;
    })}
  </section>;
}
