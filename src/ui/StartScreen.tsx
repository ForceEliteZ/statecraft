import { memo, useState } from "react";
import { geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { formatDate, getNationDefs, nationIdForIso, nationName, PLAYABLE_IDS, type Era, type GameState, type NationDef, type PlayableId } from "../engine";
import { countries } from "./atlas";

const Globe = memo(function Globe({ nation, era }: { nation: NationDef; era: Era }) {
  const projection = geoOrthographic().translate([220, 220]).scale(196).rotate([-nation.lon + 14, -nation.lat + 6]);
  const draw = geoPath(projection);
  const [x, y] = projection([nation.lon, nation.lat])!;
  return (
    <svg key={nation.id} viewBox="0 0 440 440" className="globe" aria-hidden="true">
      <defs>
        <radialGradient id="water" cx=".32" cy=".25" r=".8">
          <stop stopColor="#23597e"/><stop offset="1" stopColor="#07182f"/>
        </radialGradient>
        <radialGradient id="shade" cx=".33" cy=".28" r=".75">
          <stop offset=".42" stopColor="#0b1528" stopOpacity="0"/>
          <stop offset=".93" stopColor="#020a18" stopOpacity=".62"/>
          <stop offset="1" stopColor="#6bd9f8" stopOpacity=".28"/>
        </radialGradient>
      </defs>
      <circle cx="220" cy="220" r="216" fill="none" stroke="#adf6ff" strokeOpacity=".28" strokeWidth="5" strokeDasharray="1 10.31"/>
      <circle cx="220" cy="220" r="196" fill="url(#water)" stroke="#8bd1ef"/>
      {countries.map(c => <path key={c.key} d={draw(c.shape) ?? ""}
        fill={nationIdForIso(era, c.iso) === nation.id ? "#77f2d4" : "#48799b"} stroke="#142e4a" strokeWidth=".55"/>)}
      <path d={draw(geoGraticule10()) ?? ""} fill="none" stroke="#b8e5ff" strokeOpacity=".19" strokeWidth=".7"/>
      <circle cx="220" cy="220" r="196" fill="url(#shade)"/>
      <g transform={`translate(${x} ${y})`}>
        <circle r="15" fill="none" stroke="#fff" className="beacon"/>
        <circle r="5" fill="white" stroke="#0e414a" strokeWidth="2"/>
        <path d="M5 -4 L37 -36 H65" fill="none" stroke="white"/>
        <text x="38" y="-43" className="capital">{nation.capital}</text>
      </g>
    </svg>
  );
});

export function StartScreen({ saved, onStart, onContinue }: {
  saved: GameState | null;
  onStart: (era: Era, nationId: PlayableId) => void;
  onContinue: () => void;
}) {
  const [era, setEra] = useState<Era>("coldwar");
  const [nationId, setNationId] = useState<PlayableId>("usa");
  const [confirm, setConfirm] = useState(false);
  const nations = getNationDefs(era);
  const selected = nations.find(n => n.id === nationId)!;
  const resume = saved && !saved.gameOver;
  return <main className="start-shell">
    <div className="start-card">
      <section className="setup">
        <p className="eyebrow"><span className="compass">✧</span> Geopolitical simulation</p>
        <h1>Statecraft</h1>
        <p className="lede">Lead a nation. Keep public trust as the world changes around you.</p>
        <h3>Choose an era</h3>
        <div className="era-row">
          {(["coldwar", "modern"] as const).map(id =>
            <button key={id} aria-pressed={id === era} className={id === era ? "era active" : "era"} onClick={() => setEra(id)}>
              <strong>{id === "coldwar" ? "Cold War" : "21st Century"}</strong>
              <span>{id === "coldwar" ? "1 October 1962" : "6 January 2026"}</span>
            </button>)}
        </div>
        <h3>Choose your government</h3>
        <div className="nation-grid">
          {PLAYABLE_IDS.map(id => {
            const nation = nations.find(n => n.id === id)!;
            return <button key={id} aria-pressed={id === nationId}
              className={id === nationId ? "nation-pick active" : "nation-pick"} onClick={() => setNationId(id)}>
              <strong>{nation.name}</strong><span>{nation.capital}</span>
            </button>;
          })}
        </div>
        {confirm && <p role="alert">Starting a new campaign replaces your saved game.</p>}
        <div className="start-actions">
          <button className="primary" onClick={() => resume && !confirm ? setConfirm(true) : onStart(era, nationId)}>
            {confirm ? "Replace save and begin" : "Begin campaign"} <span>→</span>
          </button>
          {confirm && <button onClick={() => setConfirm(false)}>Cancel</button>}
        </div>
        {resume && <button className="resume-game" onClick={onContinue}>Continue · {nationName(saved, saved.player.nationId)} · {formatDate(saved.date)}</button>}
        <small className="hint">Space to pause or resume · 1–5 for speed · Autosaves on this device</small>
      </section>
      <section className="preview">
        <div className="row"><span>{selected.region}</span><span>{selected.bloc}</span></div>
        <Globe nation={selected} era={era}/>
        <div className="briefing" key={era + nationId}>
          <p className="eyebrow">{selected.government}</p>
          <h2>{selected.name}</h2>
          <p>{selected.agencies.map(a => a.short).join("  ·  ")}</p>
          <div className="starting-stats">
            {(["approval", "stability", "economy"] as const).map(key =>
              <div key={key}><span>{key}</span><strong>{selected.start[key]}%</strong>
                <div className="bar"><i style={{ width: selected.start[key] + "%" }}/></div>
              </div>)}
          </div>
        </div>
      </section>
    </div>
  </main>;
}
