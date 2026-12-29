import { useEffect, useRef, useState, type CSSProperties, type ComponentProps } from "react";
import { defsOf, getRelation, networkFor, travelDays, type GameState } from "../engine";
import { Icon } from "./Icon";

export type MapAction = "talk"|"establish"|"signals"|"budget"|"works"|"forces"|"war"|"dispatch"|"dossier"|"zoom"|"brief"|"government";
export interface Wheel { id:string; x:number; y:number }
type Choice = [MapAction,ComponentProps<typeof Icon>["name"],string,string,boolean?];

export function CountryWheel({game,spot,close,run}:{game:GameState;spot:Wheel;close:()=>void;run:(key:MapAction,id:string)=>void}) {
  const [detail,show]=useState<string|null>(null);
  const ref=useRef<HTMLDivElement>(null);
  const home=game.player.nationId, id=spot.id;
  const defs=defsOf(game);
  const network=networkFor(game,home,id);
  const relation=getRelation(game,home,id);
  const unit=game.units.find(u=>u.ownerId===home && !u.transit && u.locationId===home && u.type==="ground" && u.strength>=16);
  const agency=defs[home].agencies.find(a=>a.role==="foreign_intel");
  const choices:Choice[]=id===home ? [
    ["brief","crises","Briefing","Polling & pledges"],
    ["works","energy","Build","National works"],
    ["forces","military","Forces","Choose formations"],
    ["budget","domestic","Budget","Taxes & spending"],
    ["government","government","Rule","Government"],
    ["zoom","focus","Focus","Center camera"],
  ] : [
    ["dossier","agencies","Dossier","Full report"],
    ["talk","diplomacy","Talks","Improve relations +8 · costs 4 capital",game.player.politicalCapital<4||relation>=100],
    network || !agency ? ["signals","intel","Signals","Inspect network"] :
      ["establish","intel",agency.short,"Open network · costs 4 treasury",game.nations[home].treasury<4],
    ["dispatch","military","Send 1",unit?"Ground division · +1 tension · "+travelDays(game,unit,id)+"d":"No home divisions",!unit],
    ["war","focus","War room","Plan deployments"],
    ["zoom","borders","Focus","Center camera"],
  ];
  useEffect(()=>{
    const anchor=document.activeElement as HTMLElement|null;
    const outside=(e:PointerEvent)=>{ if(!ref.current?.contains(e.target as Node)) close(); };
    const escape=(e:KeyboardEvent)=>{ if(e.key==="Escape"){e.stopPropagation();close();anchor?.focus({preventScroll:true});} };
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("keydown",escape);
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});
    return ()=>{document.removeEventListener("pointerdown",outside,true);document.removeEventListener("keydown",escape);};
  },[]);
  return <div role="group" aria-label={defs[id].name+" commands"} ref={ref}
    className="country-wheel" style={{"--cx":spot.x+"px","--cy":spot.y+"px"} as CSSProperties}>
    <svg className="orbit" viewBox="0 0 280 280" aria-hidden="true">
      <circle cx="140" cy="140" r="109" strokeWidth="54" stroke="#0d2132" fill="none"/>
      <circle cx="140" cy="140" r="77" fill="#0b1928" stroke="#92ffeb66"/>
      <circle cx="140" cy="140" r="69" strokeDasharray="1 5" strokeWidth="3" stroke="#9ac8cb88" fill="none"/>
      {choices.map(([key],i)=><path key={key} d="M140 58V5" transform={"rotate("+(i*60+30)+" 140 140)"} stroke="#85d4d744"/>)}
    </svg>
    <button className="wheel-core" aria-label="Close country commands" onClick={close}>
      <b>{defs[id].short}</b>{detail ? <small>{detail}</small> : <><small>{id===home?"Home":(relation>0?"+":"")+relation+" relations"}</small>
      <small>{id===home?"Day "+game.dayIndex:Math.floor(network?.coverage??0)+"% intel"}</small></>}<span>×</span>
    </button>
    {choices.map(([key,icon,name,hint,disabled],i)=>
      <button key={key} className="wheel-petal" aria-label={name+" · "+hint} disabled={disabled}
        style={{left:(50+38*Math.sin(i*Math.PI/3))+"%",top:(50-38*Math.cos(i*Math.PI/3))+"%"}}
        onPointerEnter={e=>{if(e.pointerType==="mouse") show(hint);}} onPointerLeave={()=>show(null)}
        onFocus={()=>show(hint)} onBlur={()=>show(null)}
        onClick={()=>{run(key,id);close();}}>
        <Icon name={icon}/><b>{name}</b>
        {key==="talk" && <small>−4 capital</small>}
        {key==="dispatch" && unit && <small>{travelDays(game,unit,id)}d · +1</small>}
        {key==="establish" && <small>−4 funds</small>}
      </button>)}
  </div>;
}
