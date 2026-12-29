import { useEffect, useRef } from "react";
import {
  defsOf, fieldController, nationName, occupationOutlook, peacePreviewOwners, playerInWar, travelDays, unitStatus, warSide,
  type GameState, type MilitaryUnit, type War,
} from "../engine";
import { routePath, routePoint } from "./dispatch";
import { projection } from "./atlas";

const insignia = {
  ground: "M2 5h20v14H2ZM2 5l20 14M22 5 2 19",
  naval: "M2 13l10-4 10 4-4 6H6ZM7 11V6h10v5m-5-5V2M3 22h18",
  air: "M12 2l2 8 8 4v2l-9-1v5l2 2H9l2-2v-5l-9 1v-2l8-4Z",
  nuclear: "M5 19 19 5M3 10l7-7h11v11l-7 7H3Z",
};
export function Badge({ unit }: { unit: MilitaryUnit }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
    <path d={insignia[unit.type]} stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinejoin="round"/>
  </svg>;
}

export function FrontLine({ game, war }: { game: GameState; war: War }) {
  const front = war.front ?? 0;
  const defs = defsOf(game);
  const side = warSide(war, game.player.nationId);
  const direction = front < 0 ? war.defenderId : war.attackerId;
  const fighting = game.units.filter(u => u.engagedIn === war.id && u.ownerId === game.player.nationId);
  const caption = Math.abs(front) >= 50 ? "Frontier captured" : Math.abs(front) > 0 ? "Frontier contested" : "No territory taken";
  return <section className="front-line">
    <header><b>{defs[war.attackerId].short}</b><span>{caption}</span><b>{defs[war.defenderId].short}</b></header>
    <div className="front-track"><i style={{left: (100 + front) / 2 + "%"}}/></div>
    <small>{front !== 0 && defs[direction].short + " · " + Math.floor(Math.abs(front)) + "% toward the capital · "}
      {side ? fighting.length + " of your formations engaged" : "Foreign conflict"}</small>
    <small>Ground forces take the frontier at 50% and force surrender at 100%. Air and naval units provide support.</small>
  </section>;
}

export function Districts({ game, id }: { game: GameState; id: string }) {
  const preview = game.peaceConference ? peacePreviewOwners(game) : null;
  return <div className="districts">{(["frontier","core"] as const).map(kind => {
    const holder = preview?.[id + "-" + kind] ?? fieldController(game, id, kind);
    const claimed = Boolean(game.peaceConference && holder === game.player.nationId && game.territoryOwners[id + "-" + kind] !== game.player.nationId);
    return <div key={kind} data-held={holder !== id} data-claimed={claimed || undefined}>
      <small>{kind === "core" ? "Capital" : "Frontier"}</small>
      <strong>{nationName(game, holder)}</strong>
      {claimed && <small>Treaty preview</small>}
      {!claimed && game.territoryOwners[id + "-" + kind] !== holder && <small>Military control</small>}
      {(() => {
        const occupation = game.occupations.find((item) => item.territoryId === id + "-" + kind && item.occupierId === game.player.nationId);
        return occupation ? <small>{occupationOutlook(occupation)}</small> : null;
      })()}
    </div>;
  })}</div>;
}

// Animate only moving counters, independently of the world geometry.
function Column({ game, units, scale, clock, onPick }: {
  game: GameState; units: MilitaryUnit[]; scale: number; clock: {fraction: number}; onPick: () => void;
}) {
  const u = units[0];
  const trip = u.transit;
  const defs = defsOf(game);
  const to = defs[u.locationId];
  const from = defs[trip?.from ?? u.locationId];
  const [sx,sy] = projection([from.lon,from.lat])!;
  const [ex,ey] = projection([to.lon,to.lat])!;
  const ref = useRef<SVGGElement>(null);
  const start = {x:sx,y:sy}, end = {x:ex,y:ey};
  const f = trip ? 1 - trip.left / trip.days : 1;
  const pos=routePoint(start,end,f);
  const running = !!trip && !game.paused;
  const duration = trip?.days ?? 1;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    function animate() {
      const p = Math.min(1, f + clock.fraction / duration);
      const at=routePoint({x:sx,y:sy},{x:ex,y:ey},p);
      ref.current?.setAttribute("transform", "translate(" + at.x + " " + at.y + ")");
      frame = requestAnimationFrame(animate);
    }
    animate();
    return () => cancelAnimationFrame(frame);
  }, [clock, running, f, duration, sx, sy, ex, ey]);
  const battle = units.some(v => v.engagedIn);
  return <>
    {trip && <path d={routePath(start,end)} className="march-line" vectorEffect="non-scaling-stroke"/>}
    <g ref={ref} transform={`translate(${pos.x} ${pos.y})`}>
      <g transform={`scale(${scale}) translate(${trip ? -20 : 9} ${trip ? -10 : -26})`} role="button" tabIndex={0}
        data-formation={trip ? undefined : JSON.stringify(units.map(unit=>unit.id))}
        data-from={u.locationId} data-country={trip?undefined:u.locationId}
        aria-label={units.length + " formations · " + unitStatus(game, u)}
        onClick={onPick} onKeyDown={e => { if (e.key === "Enter") onPick(); }}
        className={"formation " + (battle ? "battle" : trip ? "moving" : "")}>
        <title>{!trip && "Drag to deploy · Click to split · "}{units.map(i => i.name + " · " + unitStatus(game,i)).join("\n")}</title>
        <rect width="43" height="21" rx="6"/>
        <path d="M4 18H39" stroke="currentColor" opacity=".2" strokeWidth="2"/>
        <path d={"M4 18h"+(35*units.reduce((n,v)=>n+(v.cohesion??100),0)/units.length/100)} stroke="currentColor" strokeWidth="2"/>
        <g transform="translate(3 2) scale(.7)"><Badge unit={u}/></g>
        <text x="30" y="14" textAnchor="middle">{trip ? trip.left + "d" : units.length}</text>
      </g>
    </g>
  </>;
}

export function MilitaryLayer({ game, zoom, clock, pick, openWar }: {
  game: GameState; zoom: number; clock: { fraction: number };
  pick: (units: MilitaryUnit[]) => void; openWar: (war: War) => void;
}) {
  const defs = defsOf(game);
  const groups = new Map<string, MilitaryUnit[]>();
  for (const u of game.units) {
    if (u.ownerId !== game.player.nationId || u.type === "nuclear") continue;
    const key = [u.locationId, u.transit?.from, u.transit?.days, u.transit?.left].join("/");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(u);
  }
  const scale = 1 / Math.pow(zoom,.9);
  return <>
    {game.wars.filter(w => w.active).map(w => {
      const a = defs[w.attackerId], b = defs[w.defenderId];
      const [x1,y1] = projection([a.lon,a.lat])!, [x2,y2] = projection([b.lon,b.lat])!;
      const front = w.front ?? 0;
      const p = .5 + front / 250;
      const label = a.short + " vs " + b.short;
      return <g key={w.id} className={playerInWar(game,w) ? "battle-link own" : "battle-link"}>
        <path d={`M${x1} ${y1}L${x2} ${y2}`} vectorEffect="non-scaling-stroke"/>
        <g role="button" tabIndex={0} aria-label={"Inspect front · " + label}
          onClick={() => openWar(w)} onKeyDown={e => { if (e.key === "Enter") openWar(w); }}
          transform={`translate(${x1+(x2-x1)*p} ${y1+(y2-y1)*p}) scale(${scale})`}>
          <title>{label} · {Math.floor(Math.abs(front))}%</title>
          <circle r="10"/><path d="M-5-5 5 5M5-5-5 5M-6 2l4 4m8-4-4 4"/>
        </g>
      </g>;
    })}
    {Array.from(groups, ([key, units]) => <Column key={key} game={game} units={units} scale={scale}
      clock={clock} onPick={() => pick(units)}/>)}
  </>;
}

export function ForceDock({ game, target, chosen, choose, order, close, locate }: {
  game: GameState; target: string | null; chosen: string[]; choose: (ids: string[]) => void;
  order: (ids: string[], to: string) => void; close: () => void; locate: (id: string) => void;
}) {
  const home = game.player.nationId;
  const units = game.units.filter(u => u.ownerId === home && u.type !== "nuclear");
  const selection = units.filter(u => chosen.includes(u.id));
  const ready = units.filter(u => !u.transit && u.locationId === home && u.type === "ground");
  const movable = selection.filter(u => !u.transit && u.locationId !== target);
  const away = selection.filter(u => u.locationId !== home);
  const war = game.wars.find(w => w.active && playerInWar(game,w) && (w.attackerId === target || w.defenderId === target));
  return <div className="force-dock">
    <header>
      <b>{selection.length && selection.every(u => u.transit) ? "In transit" : selection.length ? selection.length + " selected · Click a country to send" : "Choose formations"}</b>
      <button disabled={!ready.length} onClick={() => choose(ready.map(u => u.id))}>All home divisions</button>
      <button onClick={close} aria-label="Close force orders">×</button>
    </header>
    <div className="force-strip">{units.map(u => <button key={u.id} data-battle={!!u.engagedIn}
      aria-pressed={chosen.includes(u.id)} onClick={() => choose(chosen.includes(u.id) ? chosen.filter(id => id !== u.id) : [...chosen,u.id])}>
      <Badge unit={u}/><strong>{u.name} · {Math.round(u.strength)}</strong><small>{unitStatus(game,u)}</small>
    </button>)}</div>
    <footer>
      <button className="primary" disabled={!target || !movable.length}
        onClick={() => target && order(movable.map(u => u.id), target)}>
        {target ? "Send to " + nationName(game,target) : "Pick a country"}
        {target && !!movable.length && " · " + Math.max(...movable.map(u => travelDays(game,u,target))) + "d"}
      </button>
      <button disabled={!away.length} onClick={() => order(away.map(u => u.id), home)}>Recall</button>
      <button disabled={!selection.length} onClick={() => locate(selection[0].locationId)}>Locate</button>
    </footer>
    {war && <small>{Math.floor(Math.abs(war.front ?? 0))}% advance · {nationName(game, (war.front ?? 0) < 0 ? war.defenderId : war.attackerId)} · {game.units.filter(u => u.engagedIn === war.id && u.ownerId === home).length} fighting</small>}
  </div>;
}
