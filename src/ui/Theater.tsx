import { useEffect, useState } from "react";
import { defsOf, nationName, playerInWar, unitStatus, warSide, type GameState, type War, type Posture } from "../engine";
import { doctrines } from "../engine/fronts";
import { production } from "../engine/industry";
import type { RoomProps, useRooms } from "./CommandRooms";
import { Badge } from "./Operations";

function Plot({game,war}:{game:GameState; war:War}) {
  const defs=defsOf(game);
  const x=250+(war.front??0)*1.88;
  const trace=war.trace??[0];
  return <div className="battle-plot">
    <div className="cmd-row"><b>{defs[war.attackerId].short}</b>
      <span>Day {war.days} · {Math.abs(war.front??0)>=50?"Frontier held":war.battle?.length?"Contact":"No contact"}</span>
      <b>{defs[war.defenderId].short}</b></div>
    <svg viewBox="0 0 500 149" role="img" aria-label={"Front position "+Math.round(war.front??0)+" percent"}>
      <path d={"M0 0H"+x+"l-10 19 17 19-21 25 21 18-7 20H0Z"} fill="#45d4ba21"/>
      <path d={"M500 0H"+x+"l-10 19 17 19-21 25 21 18-7 20H500Z"} fill="#ff896625"/>
      {[62,156,250,344,438].map((v,i)=><g key={v}>
        <path d={"M"+v+" 5v94"} stroke="#aecbe45c" strokeDasharray="3 4"/>
        <text x={v} y="113" textAnchor="middle">{["Capital","Frontier","Border","Frontier","Capital"][i]}</text>
      </g>)}
      {[0,1,2,3,4].map(i=><path key={i} d={"M-10 "+(18+i*13)+"q70 -40 142 0t145 0 118 0 130 0"} stroke="#7aacc628" fill="none"/>)}
      <path d={"M"+x+" 0l-10 19 17 19-21 25 21 18-7 20"} stroke="#e6f5ff" strokeWidth="2.5" fill="none"/>
      {[-1,1].map(sign=><g key={sign} stroke={sign<0?"#78f4dc":"#ffa088"} fill="#11273b">
        <path d={"M"+(250+sign*190)+" 50H"+(x+sign*18)} strokeDasharray="6 4" className={war.battle?.length?"cmd-flow":""}/>
        <path d={"M"+(250+sign*190)+" 40l12 10-12 10-12-10Z"}/>
        {war.battle?.length ? [24,52,78].map((y,i)=><g transform={"translate("+(x+sign*(i===1?36:26))+" "+y+")"} key={y}>
          <rect x="-10" y="-7" width="20" height="14" rx="2"/><path d="M-10-7 10 7M10-7-10 7"/>
        </g>):null}
      </g>)}
      <path d="M15 132H485" stroke="#6886a46b"/>
      <polyline points={trace.map((v,i)=>(485-(trace.length-1-i)*16)+","+(132-v*.14)).join(" ")}
        stroke="#d9b770" strokeWidth="2" fill="none"/>
    </svg>
    <div className="cmd-row"><small>Front · last 30 days</small>
      <strong>{(war.front??0)<0?defs[war.defenderId].short:defs[war.attackerId].short} +{Math.abs(war.front??0).toFixed(1)}%</strong>
      <small>{(war.advance??0)>0?"+":""}{(war.advance??0).toFixed(1)} today</small></div>
    {war.battle?.map(b=><div key={b.location} className="cmd-row">
      <strong>{defs[b.location].short}</strong><small>Attack {b.attack} · {b.attackers} units</small>
      <small>Defense {b.defense} · {b.defenders} units</small>
    </div>)}
  </div>;
}

type TheaterProps = RoomProps & {desk:ReturnType<typeof useRooms>;target:string|null;resolve:(id:string)=>void;launch:(id:string)=>void};
export function Theater({game,act,desk,target,resolve,launch}:TheaterProps) {
  const home=game.player.nationId;
  const active=game.wars.filter(w=>w.active && playerInWar(game,w));
  const war=active.find(w=>w.id===desk.front)??active[0];
  const side=war && warSide(war,home);
  const [picked,setPicked]=useState<string[]>([]);
  const [rival,setRival]=useState<string>();
  const id=war ? (side==="attacker"?war.defenderId:war.attackerId) : rival ?? (target!==home && target ? target : home==="rus"?"usa":"rus");
  const friendly=war ? (side==="attacker"?war.attackerId:war.defenderId) : home;
  useEffect(()=>{setRival(undefined);},[target]);
  const units=game.units.filter(u=>u.ownerId===home && u.type!=="nuclear");
  const selected=units.filter(u=>picked.includes(u.id));
  const plan=war?.posture??"advance";
  const engaged=war ? units.filter(u=>u.engagedIn===war.id).length : 0;
  const supply=production(game);
  const repair=units.filter(u=>!u.engagedIn&&!u.transit&&u.locationId===home&&u.cohesion!==undefined)
    .reduce((sum,u)=>sum+Math.max(0,Math.min(60-u.strength,.18+supply.count.garrison*.22)),0);
  const draw=active.reduce((sum,w)=>sum+units.filter(u=>u.engagedIn===w.id).length*doctrines[w.posture??"advance"].drain,repair);
  const days=draw>supply.output?Math.floor(game.industry.supplies/(draw-supply.output)):null;
  const remaining=(war?.airliftUntil??0)-game.dayIndex;
  const canLift=units.some(u=>u.type==="air"&&!u.transit&&u.strength>=20);
  function dispatch(to:string) {
    const ids=selected.filter(u=>u.locationId!==to && (!u.transit || to===home)).map(u=>u.id);
    if (!ids.length) return;
    act({type:"order_group",unitIds:ids,locationId:to});
    setPicked([]);
  }
  return <>
    <div className="cmd-metrics">
      <div><small>Supply</small><b>{game.industry.supplies.toFixed(1)}</b></div>
      <div><small>Use / day</small><b>{draw.toFixed(1)}</b></div>
      <div><small>Endurance</small><b>{days===null?"Steady":days+"d"}</b></div>
      <div><small>Readiness</small><b>{game.force.readiness.toFixed(0)}%</b></div>
    </div>
    {repair>0 && <small>Home refits use {repair.toFixed(1)} supplies per day. Army bases speed up repairs.</small>}
    {war ? <>
      {active.length>1 && <select aria-label="Active front" value={war.id} onChange={e=>desk.openFront(e.target.value)}>
        {active.map(w=><option key={w.id} value={w.id}>{nationName(game,w.attackerId)} / {nationName(game,w.defenderId)}</option>)}
      </select>}
      <Plot game={game} war={war}/>
      <div className="cmd-row"><b>You fight as {side}</b><small>{engaged} engaged · {war.militaryCasualties} military losses</small></div>
      <div className="cmd-tools">{(Object.keys(doctrines) as Posture[]).map(order=><button key={order}
        aria-pressed={plan===order} title={doctrines[order].detail}
        onClick={()=>act({type:"battle_order",warId:war.id,order})}>
        <b>{doctrines[order].name}</b><small>{doctrines[order].drain} / unit</small>
      </button>)}</div>
      <span className="cmd-note">{doctrines[plan].detail} Only ground units capture land.</span>
      <div className="cmd-row">
        <button onClick={()=>resolve(war.id)}>Peace &amp; conflict</button>
        <button disabled={remaining>0 || !canLift || game.industry.supplies<12 || game.nations[home].treasury<6}
          title="Boost power and restore cohesion for 6 days. Requires a ready air wing."
          onClick={()=>act({type:"battle_order",warId:war.id,order:"airlift"})}>
          {remaining>0?"Airlift · "+remaining+"d":"Airlift · 12 supply + 6 funds"}
        </button>
      </div>
    </> : <>
      <div className="cmd-row"><b>No active front</b><small>Plan a deployment</small></div>
      <select aria-label="Theater country" value={id} onChange={e=>{setRival(e.target.value);}}>
        {Object.values(defsOf(game)).filter(d=>d.id!==home).sort((a,b)=>a.name.localeCompare(b.name)).map(d=>
          <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      <span className="cmd-note">Select formations to station abroad. Moving raises tension. Combat requires a war.</span>
    </>}
    <div className="cmd-row"><b>Formations · {selected.length} selected</b>
      <button onClick={()=>setPicked(picked.length?[]:units.filter(u=>!u.transit && u.locationId===home).map(u=>u.id))}>
        {picked.length?"Clear":"All reserves"}</button></div>
    <div className="unit-rack">{units.map(u=><button key={u.id} aria-pressed={picked.includes(u.id)}
      title={u.name+" · "+unitStatus(game,u)} onClick={()=>setPicked(p=>p.includes(u.id)?p.filter(i=>i!==u.id):[...p,u.id])}>
      <Badge unit={u}/><span>{u.name}<small>{unitStatus(game,u)}</small>
        <small>STR {Math.round(u.strength)} · COH {Math.round(u.cohesion??100)}</small></span>
    </button>)}</div>
    <div className="cmd-row">
      {[...new Set([id,friendly,home])].map(to=><button key={to} disabled={!selected.some(u=>u.locationId!==to && (!u.transit || to===home))}
        onClick={()=>dispatch(to)}>{to===home?"Recall home":"Send to "+nationName(game,to)}</button>)}
    </div>
    <div className="cmd-row">
      <button onClick={()=>desk.focus("works")}>Supply works</button>
      <button onClick={()=>launch(id)}>Strike console</button>
      {!war && <button className="cmd-lever" onClick={()=>act({type:"declare_war",targetId:id})}>
        Present case for war…</button>}
    </div>
  </>;
}
