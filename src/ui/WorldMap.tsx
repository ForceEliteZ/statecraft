import { useEffect, useMemo, useRef, useState } from "react";
import { CountryWheel, type MapAction, type Wheel } from "./CountryWheel";
import { MapRelays, Ocean } from "./MapRelays";
import { useDispatch } from "./useDispatch";
import { ForceDock, MilitaryLayer } from "./Operations";
import { useCamera } from "./useCamera";
import { countries, districtRadius, grid, HEIGHT, outline, projection, WIDTH, worldPaths } from "./atlas";
import { conferenceEnemyId, getNationDefs, getRelation, hoverBrief, labelFor, fieldController, nationHasRebellion, nationIdForIso, occupationSummary, peacePreviewOwners, playerInWar, selectedPeaceDistricts, type War, strikeVisualProgress, type GameState, type MapMode, type StrikeFlight } from "../engine";

type Projection = typeof projection;
const LEGEND: Record<MapMode, [string, string][]> = {
  political: [["Western", "#528cbb"], ["Eastern", "#b9606c"], ["Independent", "#bd9564"], ["Neutral", "#458d87"]],
  relations: [["Friendly", "#247a52"], ["Neutral", "#3a4854"], ["Hostile", "#b94454"]],
  crises: [["War", "#d35460"], ["Crisis", "#f0d48a"], ["Revolt", "#ff9a4a"]],
  intel: [["Low coverage", "#1c4840"], ["High coverage", "#cc2c28"]],
  occupation: [["Popular", "#1c4840"], ["Resistance", "#cc2c28"]],
};

function blocColor(bloc: string): string {
  if (bloc === "NATO" || bloc === "Western aligned") return "#528cbb";
  if (bloc === "Warsaw Pact" || bloc === "Warsaw aligned" || bloc === "Communist aligned") return "#b9606c";
  if (bloc === "Independent communist") return "#bd9564";
  if (bloc === "Non-Aligned" || bloc === "Neutral") return "#458d87";
  return "#47617b";
}

function heat(value: number): string {
  const t = Math.max(0, Math.min(1, value / 100));
  const r = Math.round(28 + t * 176);
  const g = Math.round(72 - t * 28);
  const b = Math.round(64 - t * 24);
  return `rgb(${r},${g},${b})`;
}

function relationColor(value: number): string {
  if (value >= 40) return "#247a52";
  if (value >= 10) return "#2f6a52";
  if (value <= -40) return "#b94454";
  if (value <= -10) return "#7a4334";
  return "#3a4854";
}

export function WorldMap({
  game,
  mode,
  selectedId,
  onSelect, orders, choose, order, openWar, onMapAction,
  onAlert, onDispatch, onPeaceDistrict,
  clock,
}: {
  game: GameState;
  mode: MapMode;
  selectedId: string | null;
  orders: string[] | null;
  choose: (ids: string[] | null) => void;
  order: (ids:string[],target:string,direct?:boolean)=>void;
  openWar: (war: War) => void;
  onMapAction: (key:MapAction|"select", id:string)=>void;
  onSelect: (nationId: string | null, fallbackName?: string) => void;
  onAlert?: (nationId: string) => void;
  onDispatch:()=>void;
  onPeaceDistrict?: (territoryId: string) => void;
  clock: { fraction: number };
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [hoverName, setHoverName] = useState<string | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const camera = useCamera();
  const { view } = camera;
  const [expanded, setExpanded] = useState(false);
  const [wheel,setWheel]=useState<Wheel|null>(null);
  const drag=useDispatch(game,(ids,id)=>order(ids,id,true),clearHover);
  function quick(id:string|null,name:string,e:React.MouseEvent<SVGElement>) {
    if(!id || orders?.length) return select(id,name);
    if(orders) choose(null);
    clearHover();
    const rect=camera.ref.current!.parentElement!.getBoundingClientRect();
    const box=e.currentTarget.getBoundingClientRect();
    setWheel({id,x:(e.detail ? e.clientX : box.x+box.width/2)-rect.left,
      y:(e.detail ? e.clientY : box.y+box.height/2)-rect.top});
    onMapAction("select",id);
  }
  useEffect(()=>{setWheel(null);},[game.pendingAutoPause,game.launch,expanded,mode]);
  useEffect(() => {
    if (game.pendingAutoPause) setExpanded(false);
  }, [game.pendingAutoPause]);
  useEffect(() => {
    function exit(e: KeyboardEvent) { if (e.key === "Escape" && !wheel) setExpanded(false); }
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [wheel]);
  const defs = getNationDefs(game.era);
  const defById = useMemo(() => Object.fromEntries(defs.map(n => [n.id, n])), [defs]);
  const shapes = useMemo(() => {
    const paths = worldPaths();
    return countries.map(c => ({ ...c, d: paths[c.key], id: nationIdForIso(game.era, c.iso) }));
  }, [game.era]);
  function select(id: string | null, name?: string) {
    clearHover();
    setWheel(null);
    if (orders && id) {
      const ready = game.units.filter(u => orders.includes(u.id) && u.locationId !== id &&
        (!u.transit || id === u.homeId));
      if (ready.length) {
        order(ready.map(u => u.id), id);
        return;
      }
      choose(null);
    }
    setExpanded(false);
    onSelect(id, name);
  }
  function locate(id: string) {
    const def = defById[id];
    const point = def && projection([def.lon, def.lat]);
    if (point) camera.focus(point[0], point[1]);
  }
  function clearHover() {
    setHoverName(null);
    setHoverId(null);
  }

  const previewOwners = game.peaceConference ? peacePreviewOwners(game) : null;
  const conferenceEnemy = conferenceEnemyId(game);
  const selectedDistricts = game.peaceConference ? selectedPeaceDistricts(game.peaceConference) : [];
  function districtHolder(nationId: string, kind: "frontier" | "core"): string {
    if (previewOwners) return previewOwners[nationId + "-" + kind] ?? fieldController(game, nationId, kind);
    return fieldController(game, nationId, kind);
  }
  function fillFor(nationId: string | null): string {
    if (!nationId || !game.nations[nationId]) return "#344e64";
    const controller = districtHolder(nationId, "core");
    const annexedByPlayer = controller === game.player.nationId && nationId !== game.player.nationId;
    const puppet = game.sovereignty[nationId]?.status === "puppet" || Boolean(game.puppets[nationId]);
    if (mode === "occupation") {
      const summary = occupationSummary(game, nationId);
      const occupiedByPlayer = annexedByPlayer || game.occupations.some((item) => item.nationId === nationId && item.occupierId === game.player.nationId);
      if (nationId === game.player.nationId && !occupiedByPlayer) return "#2b3944";
      if (summary.popularity == null) return occupiedByPlayer ? "#a88848" : puppet ? "#6d5a88" : "#2b3944";
      return heat(100 - summary.popularity);
    }
    if (annexedByPlayer) return "#c6a15b";
    if (puppet && mode === "political") return "#7a6496";
    if (mode === "political") {
      if (controller !== nationId) return "#8a7340";
      return blocColor(defById[nationId]?.bloc ?? "");
    }
    if (mode === "crises") {
      const crisis = game.crises.find((item) => item.nationId === nationId && !item.resolved);
      const war = game.wars.some(
        (item) => item.active && (item.attackerId === nationId || item.defenderId === nationId),
      );
      if (nationHasRebellion(game, nationId)) return "#b85a28";
      if (war) return "#d35460";
      if (crisis) return heat(40 + crisis.severity * 12);
      return "#22303a";
    }
    if (mode === "intel") {
      if (nationId === game.player.nationId) return "#c6a15b";
      const coverage =
        game.networks.find((network) => network.ownerId === game.player.nationId && network.targetId === nationId)
          ?.coverage ?? 0;
      return heat(coverage);
    }
    if (nationId === game.player.nationId) return "#c6a15b";
    return relationColor(getRelation(game, game.player.nationId, nationId));
  }

  return (
    <div className={"map-wrap" + (expanded ? " expanded" : "") + (orders ? " ordering" : "")}>
      <svg
        ref={camera.ref}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="world-map"
        aria-label="World map. Use plus and minus to zoom, arrows to pan and zero to reset."
        tabIndex={0}
        {...camera.events}
        {...drag.events}
        onClickCapture={e=>{
          if(e.detail && drag.suppress()) e.stopPropagation();
          else if (!(e.target as Element).closest("[data-formation]")) camera.events.onClickCapture(e);
        }}
        onWheel={()=>setWheel(null)}
        onPointerMove={event => {
          if (camera.pan(event) || event.pointerType === "touch") return clearHover();
          const b = event.currentTarget.getBoundingClientRect();
          const x = Math.max(0, Math.min(b.width - 216, event.clientX - b.left + 16));
          const y = Math.max(0, Math.min(b.height - 124, event.clientY - b.top + 16));
          if (tip.current) tip.current.style.transform = `translate(${x}px,${y}px)`;
        }}
        onPointerLeave={clearHover}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <Ocean outline={outline}/>
          <path d={grid} stroke="#a1cdee" strokeOpacity=".15" fill="none" vectorEffect="non-scaling-stroke" />
          {shapes.map(({ key, name, id, d }) => {
            const selected = id && id === selectedId;
            const frontier = id && districtHolder(id, "frontier");
            const core = id && districtHolder(id, "core");
            const conferenceTarget = Boolean(id && conferenceEnemy === id);
            const partial = Boolean(id && ((frontier && frontier !== core) || conferenceTarget));
            const def = id && defById[id];
            const capital = def && projection([def.lon,def.lat]);
            const area = partial ? districtRadius(key) : 0;
            const controlColor = (holder: string | null) => holder === game.player.nationId ? "#c6a15b" : "#d16668";
            const base = fillFor(id);
            const frontierSelected = Boolean(id && selectedDistricts.includes(id + "-frontier"));
            const coreSelected = Boolean(id && selectedDistricts.includes(id + "-core"));
            const occupationMode = mode === "occupation";
            const frontierFill = occupationMode
              ? (frontier && frontier !== id ? (frontier === game.player.nationId ? "#a88848" : "#d16668") : base)
              : frontier && frontier !== id ? controlColor(frontier) : (id && frontier === game.player.nationId && id !== game.player.nationId ? "#c6a15b" : base);
            return <g key={key}><path d={d} fill={frontierFill}
              vectorEffect="non-scaling-stroke"
              stroke={frontierSelected || selected || partial ? "#ffe29f" : "#11253a"}
              strokeWidth={frontierSelected ? 2.4 : selected ? 1.9 : partial ? 1.1 : 0.65}
              strokeDasharray={partial && !selected && !frontierSelected ? "3 2" : undefined}
              data-country={id??undefined} data-district={id ? id + "-frontier" : undefined} data-selected={selected?"true":undefined}
              className={"country" + (frontierSelected ? " district-claimed" : "")}
              onMouseEnter={() => {
                setHoverId(id);
                setHoverName(defById[id ?? ""]?.name ?? name);
              }}
              onMouseLeave={clearHover}
              onClick={e => {
                if (conferenceTarget && id && onPeaceDistrict) {
                  e.stopPropagation();
                  onPeaceDistrict(id + "-frontier");
                  return;
                }
                quick(id, name,e);
              }}
            />
            {partial && capital && <g pointerEvents={conferenceTarget ? "auto" : "none"}>
              <clipPath id={"district-" + key}><path d={d}/></clipPath>
              <circle cx={capital[0]} cy={capital[1]} r={area} clipPath={"url(#district-" + key + ")"}
                fill={coreSelected ? "#f3bf65" : core === id ? base : occupationMode ? (core === game.player.nationId ? "#a88848" : "#d16668") : controlColor(core)}
                stroke={coreSelected ? "#fff4c8" : "#ffe2a6"} strokeWidth={coreSelected ? 2.2 : 1}
                vectorEffect="non-scaling-stroke" strokeDasharray="4 2"
                data-district={id ? id + "-core" : undefined}
                className={coreSelected ? "district-claimed" : undefined}
                onClick={e => {
                  if (conferenceTarget && id && onPeaceDistrict) {
                    e.stopPropagation();
                    onPeaceDistrict(id + "-core");
                  }
                }}/>
            </g>}</g>;
          })}
          <MapRelays game={game} mode={mode} selected={selectedId}/>
          {defs.map((nation) => {
            const point = projection([nation.lon, nation.lat]);
            if (!point || !game.nations[nation.id]) return null;
            const playerCrisis = game.crises.some(
              (item) => item.nationId === nation.id && !item.resolved && item.playerFacing,
            );
            const foreignCrisis = game.crises.some(
              (item) => item.nationId === nation.id && !item.resolved && !item.playerFacing,
            );
            const playerWar = game.wars.some(
              (item) =>
                item.active &&
                playerInWar(game, item) &&
                (item.attackerId === nation.id || item.defenderId === nation.id || item.theaterId === nation.id),
            );
            const foreignWar = game.wars.some(
              (item) =>
                item.active &&
                item.attackerId !== game.player.nationId &&
                item.defenderId !== game.player.nationId &&
                (item.attackerId === nation.id || item.defenderId === nation.id || item.theaterId === nation.id),
            );
            const rebellion = nationHasRebellion(game, nation.id);
            const standoff = game.standoffs.some(s => s.active && [s.aggressorId, s.targetId].includes(nation.id));
            const alert = playerCrisis || foreignCrisis || playerWar || foreignWar || rebellion || standoff;
            return (
              <g
                key={nation.id}
                transform={`translate(${point[0]} ${point[1]}) scale(${1 / Math.pow(view.k, 0.86)})`}
                className="marker" data-country={nation.id}
                role="button" tabIndex={0} aria-label={nation.name+(alert ? " · Open event" : " · Commands")}
                onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.dispatchEvent(new MouseEvent("click",{bubbles:true}));}}
                onMouseEnter={() => { setHoverId(nation.id); setHoverName(nation.name); }}
                onMouseLeave={clearHover}
                onClick={(event) => {
                  event.stopPropagation();
                  if (alert && !orders && onAlert) {
                    setExpanded(false);
                    clearHover();
                    onAlert(nation.id);
                  } else quick(nation.id,nation.name,event);
                }}
              >
                <circle r="7" fill="transparent" />
                {alert && <circle className="map-ping" r="9" fill="none" stroke={playerWar||foreignWar?"#ff836f":"#ffd889"}/>}
                {standoff && <circle r="9" className="standoff-ring" />}
                {nation.id === game.player.nationId && <circle r="8" className="home-ring" />}
                {game.puppets[nation.id] && <circle r="12" className="puppet-ring" />}
                {rebellion && <circle r="13" className="rebellion-ring" />}
                {(playerWar || playerCrisis) && <circle r="11" className={playerWar ? "war-ring" : "player-crisis-ring"} />}
                {(foreignWar || foreignCrisis) && !playerWar && !playerCrisis && (
                  <circle r="7" className={foreignWar ? "war-ring" : "crisis-ring"} />
                )}
                <circle
                  r={selectedId === nation.id ? 4.2 : 3.1}
                  fill={nation.id === game.player.nationId ? "#f0d48a" : "#d7e2ea"}
                />
                {(view.k > 2.8 || nation.id === selectedId || nation.id===game.player.nationId ||
                  ["usa","can","bra","rus","chn","ind","aus","zaf","arg","jpn"].includes(nation.id)) && (
                  <text className="map-label" textAnchor="middle" y="17">{nation.short}</text>
                )}
              </g>
            );
          })}
          <BaseMarkers zoom={view.k} game={game} projection={projection} defs={defById} />
          <MilitaryLayer game={game} zoom={view.k} clock={clock} pick={units => {
            clearHover();
            choose(units.map(u => u.id));
          }} openWar={war => { setExpanded(false); openWar(war); }}/>
          {!orders && !game.launch && game.chronicle.active && (()=>{
            const d=game.chronicle.active;
            const site=defById[d.country];
            const point=site && projection([site.lon,site.lat]);
            if(!point) return null;
            function open() {clearHover();setExpanded(false);onDispatch();}
            return <g role="button" aria-label={"Dispatch from "+site.name} tabIndex={0} className="dispatch-pin"
              data-country={site.id} onClick={open}
              onKeyDown={e=>{
                if(e.key==="Enter" || e.key===" ") {e.preventDefault();e.stopPropagation();}
              }}
              onKeyUp={e=>{
                if(e.key==="Enter" || e.key===" ") {e.preventDefault();e.stopPropagation();open();}
              }}
              transform={`translate(${point[0]} ${point[1]}) scale(${1/Math.pow(view.k,.85)}) translate(-21 -29)`}>
              <title>Read dispatch · {d.due-game.dayIndex}d left</title>
              <path d="M21 29 12 10" stroke="#8dfade" pointerEvents="none"/>
              <rect width="24" height="19" rx="5" fill="#83ecd3" stroke="#032d35"/>
              <path d="M4 5h16v10H4zM4 5l8 6 8-6" fill="none" stroke="#093c46" strokeWidth="1.4"/>
            </g>;
          })()}
          {drag.overlay}
          <StrikeTracks game={game} projection={projection} defs={defById} clock={clock} />
        </g>
      </svg>
      {drag.caption}
      {!orders && !wheel && game.dayIndex<10 && <div className="map-hint">
        <b>Click land</b> for commands <i/> <b>Drag a unit</b> to deploy
      </div>}
      {wheel && <CountryWheel key={wheel.id} game={game} spot={wheel} close={()=>setWheel(null)}
        run={(key,id)=>{
          if (key==="zoom") return locate(id);
          if (key==="forces") return choose([]);
          if (key==="dossier") return select(id);
          if (key!=="talk" && key!=="establish" && key!=="dispatch") setExpanded(false);
          onMapAction(key,id);
        }}/>}
      <div ref={tip} className={hoverName && !wheel ? "map-tooltip visible" : "map-tooltip"}>
        {hoverName && <MapTooltip game={game} nationId={hoverId} fallbackName={hoverName} />}
      </div>
      <div className="map-search">
        <select aria-label="Find a nation" value={selectedId ?? ""} onChange={e => {
          select(e.target.value);
          if (!orders?.length) locate(e.target.value);
        }}>
          <option disabled value="">Find a nation</option>
          {[...defs].sort((a,b) => a.name.localeCompare(b.name)).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
        <button onClick={() => locate(selectedId ?? game.player.nationId)} title="Center on selection" aria-label="Center on selection">◎</button>
        <button onClick={() => setExpanded(!expanded)} title={expanded ? "Exit full map" : "Expand map"} aria-label={expanded ? "Exit full map" : "Expand map"}>{expanded ? "↙" : "⛶"}</button>
        <button className="force-switch" aria-pressed={!!orders} onClick={() => choose(orders ? null : [])}>Forces</button>
      </div>
      {orders && <ForceDock game={game} target={selectedId} chosen={orders} choose={choose}
        order={(ids, id) => order(ids,id)} close={() => choose(null)} locate={locate}/>}
      <div className="map-tools">
        <button aria-label="Zoom in" onClick={() => camera.zoom(1.45)} disabled={view.k >= 12}>+</button>
        <button aria-label="Reset map" title="Fit world" onClick={camera.reset}>{Math.round(view.k * 100)}%</button>
        <button aria-label="Zoom out" onClick={() => camera.zoom(1 / 1.45)} disabled={view.k <= 1}>−</button>
      </div>
      <StrikeHud game={game} clock={clock} />
      <div className="map-legend">
        {LEGEND[mode].map(([label, color]) => <span key={label}><i style={{ background: color }} />{label}</span>)}
      </div>
    </div>
  );
}

// Only flight overlays animate between simulation ticks.
function useFlightProgress(game: GameState, clock: { fraction: number }) {
  const [, update] = useState(0);
  const running = !game.paused && game.strikes.some(s => s.status === "inbound");
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    function render() {
      update(clock.fraction);
      frame = requestAnimationFrame(render);
    }
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [running, clock]);
  return clock.fraction;
}

function BaseMarkers({
  zoom,
  game,
  projection,
  defs,
}: {
  zoom: number;
  game: GameState;
  projection: Projection;
  defs: Record<string, { lon: number; lat: number; name: string }>;
}) {
  const viewScale = Math.pow(zoom, 0.86);
  const grouped = new Map<string, typeof game.bases>();
  for (const base of game.bases) {
    const list = grouped.get(base.hostId) ?? [];
    list.push(base);
    grouped.set(base.hostId, list);
  }
  return (
    <g className="base-layer">
      {[...grouped.entries()].map(([hostId, bases]) => {
        const host = defs[hostId];
        if (!host) return null;
        const point = projection([host.lon, host.lat]);
        if (!point) return null;
        return (
          <g key={hostId} transform={`translate(${point[0]} ${point[1]}) scale(${1 / viewScale}) translate(8 8)`}>
            {bases.slice(0, 4).map((base, index) => {
              const x = (index % 2) * 7;
              const y = Math.floor(index / 2) * 7;
              const fill = !base.operational
                ? "#6b7280"
                : base.ownerId === game.player.nationId
                  ? "#f0d48a"
                  : "#8fd0ff";
              if (base.kind === "naval") {
                return <rect key={base.id} x={x - 2.4} y={y - 2.4} width="4.8" height="4.8" fill={fill} opacity={0.95} />;
              }
              if (base.kind === "missile_radar") {
                return (
                  <polygon
                    key={base.id}
                    points={`${x},${y - 3.2} ${x + 3},${y + 2.4} ${x - 3},${y + 2.4}`}
                    fill={fill}
                    opacity={0.95}
                  />
                );
              }
              return <circle key={base.id} cx={x} cy={y} r="2.5" fill={fill} opacity={0.95} />;
            })}
          </g>
        );
      })}
    </g>
  );
}

function MapTooltip({
  game,
  nationId,
  fallbackName,
}: {
  game: GameState;
  nationId: string | null;
  fallbackName: string;
}) {
  const brief = hoverBrief(game, nationId, fallbackName);
  return (
    <>
      <strong>{brief.name}</strong>
      <span>{brief.bloc}</span>
      <span>Relation: {brief.relation}</span>
      <span>Intel: {brief.intel}</span>
    </>
  );
}

function StrikeTracks({
  game,
  projection,
  defs,
  clock,
}: {
  game: GameState;
  projection: Projection;
  defs: Record<string, { lon: number; lat: number; name: string }>;
  clock: { fraction: number };
}) {
  const dayFrac = useFlightProgress(game, clock);
  return (
    <g className="strike-layer">
      {game.strikes.map((strike) => {
        const from = defs[strike.attackerId];
        const to = defs[strike.targetId];
        if (!from || !to) return null;
        const points = routePoints(projection, from, to, arcHeight(strike));
        if (points.length < 2) return null;
        const shown = strikeVisualProgress(strike, dayFrac);
        const head = pointAlong(points, shown);
        const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${point[0]} ${point[1]}`).join(" ");
        const color = strike.kind === "nuclear" ? "#ff6b4a" : strike.kind === "missile" ? "#f0d48a" : "#8fd0ff";
        return (
          <g key={strike.id}>
            <path d={path} fill="none" stroke={color} strokeWidth={strike.kind === "nuclear" ? 2.6 : 2} strokeDasharray={strike.kind === "air" ? "4 3" : undefined} opacity={0.95} />
            {strike.status === "inbound" && head && (
              <g transform={`translate(${head[0]} ${head[1]})`}>
                <circle r="3.4" fill={color} />
                <text y="-7" textAnchor="middle" className="strike-label">
                  {Math.max(0, Math.ceil((1 - shown) * strike.durationDays))}d
                </text>
              </g>
            )}
            {strike.status !== "inbound" && (
              <g transform={`translate(${points[points.length - 1][0]} ${points[points.length - 1][1]})`}>
                <circle r="8" className={strike.status === "impacted" ? "impact-flash" : "intercept-flash"} />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

function StrikeHud({ game, clock }: { game: GameState; clock: { fraction: number } }) {
  const dayFrac = useFlightProgress(game, clock);
  const inbound = game.strikes.filter((strike) => strike.status === "inbound");
  const latest = game.strikes.find((strike) => strike.bda);
  if (inbound.length === 0 && !latest?.bda) return null;
  return (
    <div className="strike-hud">
      {inbound.slice(0, 3).map((strike) => (
        <div key={strike.id}>
          {labelFor(strike)} → {strike.targetId.toUpperCase()} · {Math.round(strikeVisualProgress(strike, dayFrac) * 100)}%
        </div>
      ))}
      {latest?.bda && <div className="bda">{latest.bda.summary}</div>}
    </div>
  );
}

function arcHeight(strike: StrikeFlight): number {
  if (strike.variant === "icbm" || strike.variant === "theater_ballistic") return 78;
  if (strike.kind === "missile" || strike.variant === "tactical") return 42;
  return 22;
}

function routePoints(
  projection: Projection,
  from: { lon: number; lat: number },
  to: { lon: number; lat: number },
  arc: number,
): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i <= 36; i += 1) {
    const t = i / 36;
    const lon = from.lon + (to.lon - from.lon) * t;
    const lat = from.lat + (to.lat - from.lat) * t;
    const projected = projection([lon, lat]);
    if (!projected) continue;
    points.push([projected[0], projected[1] - Math.sin(Math.PI * t) * arc]);
  }
  return points;
}

function pointAlong(points: [number, number][], progress: number): [number, number] | null {
  if (points.length === 0) return null;
  const scaled = Math.max(0, Math.min(1, progress)) * (points.length - 1);
  const index = Math.floor(scaled);
  const next = points[Math.min(points.length - 1, index + 1)] ?? points[index];
  const current = points[index] ?? points[0];
  if (!current || !next) return null;
  const local = scaled - index;
  return [current[0] + (next[0] - current[0]) * local, current[1] + (next[1] - current[1]) * local];
}
