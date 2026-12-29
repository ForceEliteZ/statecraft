import { SpecialOrder } from "./Dispatches";
import { useEffect, useState } from "react";
import { defsOf, nationName, type CovertOp, type Exposure } from "../engine";
import { exposureRisk } from "../engine/exposure";
import type { RoomProps } from "./CommandRooms";

const ops: [CovertOp,string,number][] = [["steal_intel","Collect files",35],["influence","Influence",50],["sabotage","Sabotage",60]];

function CaseFile({game,act,file:c}:RoomProps & {file:Exposure}) {
  const home=game.player.nationId, days=c.day+12-game.dayIndex;
  const defs=defsOf(game);
  const answer=(response:NonNullable<Exposure["response"]>)=>act({type:"respond_exposure",id:c.id,response});
  return <div className="cmd-case">
    <div className="cmd-row"><b>{defs[c.actor].short} → {defs[c.target].short}</b>
      <small>Day {c.day} · {c.response??(days>0?days+"d left":"Closed")}</small></div>
    <strong>{c.activity} · attributed</strong>
    <div className="cmd-row"><small>{c.critics.length} condemnations</small>
      <small>{c.sanctions.length} new sanctions</small></div>
    <div className="coalition">{c.critics.map(id=><span key={id} data-sanction={c.sanctions.includes(id)}
      title={nationName(game,id)}>{defs[id].short}{c.sanctions.includes(id)?" · Sanctions":""}</span>)}</div>
    {!c.response && days>0 && <div className="cmd-row">{c.actor===home ? <>
      <button onClick={()=>answer("recall")}>Close network · relations +6</button>
      <button onClick={()=>answer("deny")}>Deny · tension +2</button>
    </> : <>
      <button onClick={()=>answer("condemn")}>{c.target===home?"Condemn & expel":"Condemn"} · relations −7</button>
      <button disabled={game.player.politicalCapital<3} onClick={()=>answer("mediate")}>Private talks · 3 capital</button>
    </>}</div>}
  </div>;
}

export function Signals({game,act,target}:RoomProps & {target:string|null}) {
  const home=game.player.nationId,defs=defsOf(game);
  const [selected,select]=useState<string>();
  useEffect(()=>{select(undefined);},[target]);
  const [caseId,setCase]=useState<string>();
  const latest=game.exposures[0];
  useEffect(()=>{
    if (latest && (latest.actor===home || latest.target===home)) setCase(latest.id);
  },[latest?.id,home]);
  const networks=game.networks.filter(n=>n.ownerId===home);
  const id=selected ?? (target && target!==home?target:networks[0]?.targetId??(home==="rus"?"usa":"rus"));
  const network=networks.find(n=>n.targetId===id);
  const level=network?.coverage??0, risk=exposureRisk(level);
  const agencies=defs[home].agencies.filter(a=>["foreign_intel","signals","military"].includes(a.role));
  const wait=game.player.cooldowns["operation_"+id];
  const incident=game.exposures.find(c=>c.id===caseId)??game.exposures[0];
  return <>
    <div className="cmd-row"><b>Exposure desk</b><small>{game.exposures.length} reports</small></div>
    {incident ? <>
      {game.exposures.length>1 && <select aria-label="Exposed operation" value={incident.id} onChange={e=>setCase(e.target.value)}>
        {game.exposures.map(c=><option key={c.id} value={c.id}>{c.day} · {defs[c.actor].short} → {defs[c.target].short} · {c.activity}</option>)}
      </select>}
      <CaseFile game={game} act={act} file={incident}/>
    </>:<small>No confirmed cases. Governments can condemn exposed operations or impose sanctions.</small>}
    <div className="cmd-row"><b>Network coverage</b><small>{networks.length} stations</small></div>
    <select aria-label="Signals country" value={id} onChange={e=>select(e.target.value)}>
      {Object.values(defs).filter(d=>d.id!==home).sort((a,b)=>a.name.localeCompare(b.name)).map(d=>
        <option key={d.id} value={d.id}>{d.name}</option>)}
    </select>
    <div className="signals-scope">
      <svg viewBox="0 0 220 172" role="img" aria-label={"Coverage "+Math.floor(level)+" percent"}>
        {[32,51,69,80].map(r=><circle key={r} cx="110" cy="86" r={r} stroke="currentColor" strokeOpacity=".27" fill="none"/>)}
        <path d="M17 86h186M110 6v160" stroke="currentColor" opacity=".2"/>
        <g className="scope-sweep">
          <path d="M110 86V6A80 80 0 0 0 53 30Z" fill="currentColor" opacity=".14"/>
          <path d="M110 86V6" stroke="currentColor"/>
        </g>
        <circle cx="110" cy="86" r="69" fill="none" stroke="currentColor" strokeWidth="4" pathLength="100"
          strokeDasharray={level+" 100"} transform="rotate(-90 110 86)"/>
        <circle cx="110" cy="86" r="31" fill="#0a2330"/>
        <text x="110" y="92" fill="currentColor" textAnchor="middle" fontSize="21">{Math.floor(level)}%</text>
      </svg>
      <div><small>Discovery risk</small><strong>{network?Math.round(risk*100)+"%":"—"}</strong>
        <small>{wait?"Recovery · "+wait+"d":network?"Per operation":"No station"}</small></div>
    </div>
    <div className="cmd-row">{agencies.map(a=><button key={a.id} aria-pressed={network?.agencyId===a.id}
      disabled={network?.agencyId===a.id || (!network && game.nations[home].treasury<4)}
      onClick={()=>act({type:"assign_network",targetId:id,agencyId:a.id})}>
      {network?a.short:"Establish "+a.short+" · 4"}
    </button>)}</div>
    <div className="cmd-tools ops">{ops.map(([op,name,threshold])=>
      <button key={op} disabled={level<threshold||!!wait} onClick={()=>act({type:"covert_op",targetId:id,op})}>
        <b>{name}</b><small>{threshold}% required</small></button>)}</div>
    <SpecialOrder game={game} act={act} id={id}/>
    <div className="cmd-row">{networks.map(n=><button key={n.id} aria-pressed={n.targetId===id}
      onClick={()=>select(n.targetId)}>{defs[n.targetId].short} {Math.floor(n.coverage)}%</button>)}</div>
  </>;
}
