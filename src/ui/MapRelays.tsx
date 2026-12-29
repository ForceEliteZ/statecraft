import { memo } from "react";
import { defsOf, type GameState, type MapMode } from "../engine";
import { projection } from "./atlas";
import { routePath } from "./dispatch";

const waters: [number,number,string][]=[
  [-141,3,"Pacific"],[-28,15,"Atlantic"],[81,-22,"Indian"],[162,12,"Pacific"],
];

export const Ocean=memo(function Ocean({outline}:{outline:string}) {
  return <g pointerEvents="none">
    <defs>
      <radialGradient id="depth" cx=".48" cy=".4" r=".67">
        <stop stopColor="#1d4b62"/>
        <stop offset=".78" stopColor="#102e46"/>
        <stop offset="1" stopColor="#091d30"/>
      </radialGradient>
    </defs>
    <path d={outline} fill="url(#depth)" stroke="#68ceea40" strokeWidth=".8"/>
    {waters.map(([lon,lat,name])=>{
      const [x,y]=projection([lon,lat])!;
      return <text className="water-label" key={lon} x={x} y={y} textAnchor="middle">{name}</text>;
    })}
  </g>;
});

export function MapRelays({game,mode,selected}:{game:GameState;mode:MapMode;selected:string|null}) {
  const defs=defsOf(game), home=game.player.nationId;
  const links:[string,string,string][]=[];
  if(mode==="intel") {
    for(const n of game.networks) if(n.ownerId===home && n.coverage>0) links.push([home,n.targetId,"#8af7e0"]);
  } else if(mode==="relations") {
    for(const p of game.pacts) if([p.a,p.b].some(id=>id===home || id===selected))
      links.push([p.a,p.b,p.kind==="alliance"?"#86f5dc":"#ffdf98"]);
  } else if(mode==="political" || mode==="crises") {
    for(const s of game.standoffs) if(s.active) links.push([s.aggressorId,s.targetId,"#ffba72"]);
  }
  return <g pointerEvents="none" className="relays">
    {links.map(([from,to,color])=>{
      const a=defs[from],b=defs[to];
      if(!a || !b) return null;
      const [x,y]=projection([a.lon,a.lat])!, [tx,ty]=projection([b.lon,b.lat])!;
      return <path key={from+"-"+to} d={routePath({x,y},{x:tx,y:ty})} stroke={color}
        strokeDasharray="3 6" fill="none" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/>;
    })}
  </g>;
}
