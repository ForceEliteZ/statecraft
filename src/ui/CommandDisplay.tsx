import { memo } from "react";
import { defsOf, flightDuration, labelFor, launchCost, nationIdForIso, type Era, type GameState, type NationDef, type StrikeKind } from "../engine";
import { countries, grid, HEIGHT, projection, WIDTH, worldPaths } from "./atlas";

const shapes: Record<StrikeKind, string> = {
  air: "M21 3 19 9l-4 4 1 8-2 1-4-6-4 3-1 3-3-3 3-1 3-5-6-4 1-2 8 1 4-4z",
  missile: "M8 12q3-8 13-9-1 10-9 13zM8 12l-5 1 3-5 5-1m1 9-1 5 5-3 1-5M3 21l5-5m-1 6 3-3",
  nuclear: "M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0m2-1 6-2a10 10 0 0 0-5-6l-3 6m-6 2L2 9a10 10 0 0 1 5-6l3 6m0 7-3 5a10 10 0 0 0 10 0l-3-5",
};

export function DefconLights({ level }: { level: number }) {
  return <div className="defcon-lights" aria-label={"DEFCON " + level} role="img">
    <span>DEFCON</span>
    {[5,4,3,2,1].map(n => <b key={n} data-lit={n === level}>{n}</b>)}
  </div>;
}

export function DeliveryIcon({ kind }: { kind: StrikeKind }) {
  return <svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true">
    <path d={shapes[kind]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/>
  </svg>;
}

const Route = memo(function Route({ from, to, era, kind }: {
  from: NationDef; to: NationDef; era: Era; kind: StrikeKind;
}) {
  const [ax, ay] = projection([from.lon, from.lat])!;
  const [bx, by] = projection([to.lon, to.lat])!;
  const zoom = Math.min(8, 398 / Math.max(1, Math.abs(ax - bx)), 154 / Math.max(1, Math.abs(ay - by)));
  const x = 260 - zoom * (ax + bx) / 2;
  const y = 161 - zoom * (ay + by) / 2;
  const x1 = ax * zoom + x, x2 = bx * zoom + x;
  const y1 = ay * zoom + y, y2 = by * zoom + y;
  const track = `M${x1},${y1} Q${260 + (y1 - y2) * .25},${kind === "air" ? 112 : 48} ${x2},${y2}`;
  const paths = worldPaths();
  return <svg className="route" viewBox="0 0 520 300" role="img" aria-label={`Order preview from ${from.name} to ${to.name}`}>
    <g transform={`translate(${x} ${y}) scale(${zoom})`}>
      {countries.map(c => {
        const id = nationIdForIso(era, c.iso);
        return <path key={c.key} d={paths[c.key]} vectorEffect="non-scaling-stroke"
          fill={id === from.id ? "#21605f" : id === to.id ? "#794547" : "#183a47"}
          stroke="#61939d" strokeOpacity=".64" strokeWidth=".7"/>;
      })}
      <path d={grid} fill="none" stroke="#80d4cf" strokeWidth=".5" vectorEffect="non-scaling-stroke" opacity=".24"/>
      <rect width={WIDTH} height={HEIGHT} fill="none" stroke="#669998" opacity=".18"/>
    </g>
    <g fill="none" stroke="#97e1de" opacity=".26">
      {[42, 80, 118].map(r => <circle key={r} cx={x2} cy={y2} r={r}/>)}
      <path d={`M0 ${y2}h520M${x2} 0v300`} strokeDasharray="2 5"/>
    </g>
    <path d={track} stroke="#061519" strokeWidth="5" fill="none"/>
    <path d={track} className="route-line" fill="none"/>
    <g transform={`translate(${x1} ${y1})`}>
      <circle r="9" stroke="#87ffe1" fill="#07232c" strokeWidth="2"/>
      <circle r="4" fill="#87ffe1"/>
    </g>
    <g transform={`translate(${x2} ${y2})`} stroke="#ffab91" strokeWidth="2" fill="none">
      <circle r="13"/><circle r="4" fill="#ffab91"/>
      <path d="M-22 0h14m16 0h14M0-22v14m0 16v14"/>
    </g>
    <path d="M13 36V13h23m448 0h23v23M13 264v23h23m448 0h23v-23" fill="none" stroke="#bdf8e9" strokeWidth="2"/>
  </svg>;
});

export function CommandDisplay({ game, objective, blocked }: { game: GameState; objective: string; blocked: boolean }) {
  const launch = game.launch!;
  const defs = defsOf(game);
  const from = defs[game.player.nationId];
  const to = defs[launch.targetId];
  const nuclear = launch.kind === "nuclear";
  const checks: [string, boolean][] = [
    ["Package", !blocked],
    ["Readiness", !nuclear || game.player.defcon <= 2],
  ];
  if (nuclear) checks.push(["Dual key", launch.keysAccepted], ["Target", launch.targetConfirmed]);
  return <section className="command-display" data-kind={launch.kind}>
    <div className="route-monitor">
      <div className="display-caption"><span>● {from.name}</span><span>{to.name} ⊕</span></div>
      <Route from={from} to={to} era={game.era} kind={launch.kind}/>
      <div className="display-caption"><span>Route preview</span><span>{flightDuration(launch.kind, launch.variant)}d flight</span></div>
    </div>
    <div className="mission-readout">
      <DeliveryIcon kind={launch.kind}/>
      <div><strong>{labelFor(launch)} × {launch.salvo}</strong><p>{objective}</p></div>
      <div><small>Cost</small><strong>{launchCost(launch)} / {Math.floor(game.nations[from.id].treasury)}</strong></div>
    </div>
    <div className="indicator-bank">
      {checks.map(([label, ok]) => <span key={label} data-ready={ok}>
        <i/>{label}<b>{ok ? "Ready" : "Hold"}</b>
      </span>)}
    </div>
  </section>;
}
