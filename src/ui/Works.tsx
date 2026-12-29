import { useState } from "react";
import type { Facility } from "../engine";
import { adjacent, facilities, production, siteName } from "../engine/industry";
import type { RoomProps } from "./CommandRooms";

const tints = {grid:"#69e4ed",civil:"#8ff0b5",arms:"#ffad88",garrison:"#bfafff"};
function Structure({kind}:{kind:Facility}) {
  return <svg viewBox="0 0 80 60" aria-hidden="true" style={{color:tints[kind]}}>
    <path d="M5 44 38 30 76 43 42 59Z" fill="#03101b" opacity=".65"/>
    {kind==="grid" ? <g stroke="currentColor" strokeWidth="2" fill="none" strokeLinejoin="round">
      <path d="M25 50 39 6 54 50 30 34H49L25 50M33 27 45 17M46 27 34 17M22 17H57M16 28H64M22 17v6m35-6v6M16 28v6m48-6v6"/>
      <path d="M2 25Q10 30 22 19M57 19Q69 30 79 24" opacity=".7"/>
    </g> : <g fill="currentColor" stroke="#0b2131" strokeLinejoin="round" strokeWidth="1.3">
      {kind!=="garrison" && <path d="M48 32V6l9-2v28m-23 0V11l8-2v23"/>}
      <path d="M10 23 37 13 69 25 41 37Z"/>
      <path d="M10 23v18l31 13V37Z" fillOpacity=".68"/>
      <path d="M41 37v17l28-12V25Z" fillOpacity=".43"/>
      <path d="M15 30v7m7-4v7m7-4v7m7-4v7m10-6 18-8m-18 13 18-8" strokeWidth="3"/>
      {kind==="arms" && <path d="M26 25 40 19 52 24 38 30Z" fill="#562d29"/>}
      {kind==="garrison" && <path d="M36 23V2l17 4-17 6" stroke="currentColor"/>}
    </g>}
  </svg>;
}

export function Works({game,act}:RoomProps) {
  const [tool,setTool]=useState<Facility>("civil");
  const [site,select]=useState<number>();
  const [remove,setRemove]=useState(false);
  const plan=game.industry, p=production(game), funds=game.nations[game.player.nationId].treasury;
  const selected = site===undefined ? null : plan.sites[site];
  const q=plan.queue.find(item=>item.site===site);
  const spec=facilities[tool];
  const message=site===undefined ? "Pick a building, then tap an empty lot to start work." :
    q ? siteName(site)+" · "+facilities[q.kind].name+" under construction" :
    selected ? siteName(site)+" · "+facilities[selected].name+(p.offline.includes(site)?" · No power":" · Online") :
    funds<spec.cost ? "Not enough treasury." : "All four project slots are reserved.";
  function place(i:number) {
    select(i); setRemove(false);
    if (!plan.sites[i] && !plan.queue.some(x=>x.site===i) && funds>=spec.cost && plan.queue.length<4)
      act({type:"construct",kind:tool,site:i});
  }
  return <>
    <div className="cmd-metrics">
      <div><small>Treasury</small><b>{funds.toFixed(1)}</b></div>
      <div><small>Grid load</small><b>{p.links.length} / {p.capacity}</b></div>
      <div><small>Daily net</small><b>{p.income>=0?"+":""}{p.income.toFixed(1)}</b></div>
      <div><small>Supply / day</small><b>+{p.output.toFixed(1)}</b></div>
    </div>
    <div className="cmd-tools">{(Object.keys(facilities) as Facility[]).map(k=>
      <button key={k} aria-pressed={tool===k} onClick={()=>{setTool(k);select(undefined);setRemove(false);}}>
        <Structure kind={k}/><b>{facilities[k].name}</b>
        <small>{facilities[k].cost} funds · {facilities[k].work}d</small>
      </button>)}</div>
    <span className="cmd-note">{spec.effect}</span>
    <div className="works-field">
      <svg preserveAspectRatio="none" viewBox="0 0 500 300" aria-hidden="true">
        {p.links.map(({from,to})=><line key={to} x1={50+from%5*100} x2={50+to%5*100}
          y1={50+Math.floor(from/5)*100} y2={50+Math.floor(to/5)*100}/>)}
      </svg>
      {plan.sites.map((k,i)=>{
        const job=plan.queue.find(j=>j.site===i);
        const wired=plan.sites.some((v,n)=>v==="grid" && adjacent(i,n));
        const label=job?"Building "+facilities[job.kind].name:k?facilities[k].name:"Empty";
        return <button key={i} data-live={wired} data-queued={!!job} aria-pressed={site===i}
          aria-label={siteName(i)+" · "+label} title={label} onClick={()=>place(i)}>
          <small>{siteName(i)}</small>
          {job||k ? <Structure kind={job?.kind ?? k!}/> : <span>+</span>}
          {p.offline.includes(i) && <em>Offline</em>}
          {job && <em>{Math.ceil(job.remaining/p.speed)}d</em>}
        </button>;
      })}
    </div>
    <div className="cmd-note" role="status">{message}</div>
    {site!==undefined && selected && !q && <div className="cmd-row">
      {(selected==="civil" || selected==="arms") && <button onClick={()=>act({type:"project",order:"convert",site})}>
        Convert to {selected==="civil"?"arms":"civil"} · 6</button>}
      <button onClick={()=>{if (!remove) setRemove(true); else {act({type:"project",site,order:"remove"});select(undefined);}}}>
        {remove?"Confirm demolition":"Clear site"}</button>
    </div>}
    <div className="cmd-row"><b>Power priority</b>
      {(["civil","arms"] as const).map(order=><button key={order} aria-pressed={plan.priority===order}
        onClick={()=>act({type:"industrial_order",order})}>{order==="civil"?"Civil":"Military"}</button>)}</div>
    <div className="cmd-row"><b>Work queue · {plan.queue.length}/4</b><small>One crew · ×{p.speed.toFixed(1)}</small></div>
    {plan.queue.map((j,i)=><div className="cmd-row job-line" key={j.site}>
      <strong>{siteName(j.site)} · {facilities[j.kind].name}</strong>
      <small>{Math.ceil(j.remaining/p.speed)}d work</small>
      {i>0 && <button onClick={()=>act({type:"project",site:j.site,order:"first"})}>Move first</button>}
      <button onClick={()=>{select(undefined);act({type:"project",order:"cancel",site:j.site});}}>Cancel +{Math.floor(j.cost/2)}</button>
    </div>)}
    <button className="cmd-lever" disabled={p.overtime||!plan.queue.length||game.player.politicalCapital<6||game.nations[game.player.nationId].stability<10}
      onClick={()=>act({type:"industrial_order",order:"overtime"})}>
      {p.overtime ? "Emergency shifts · "+(plan.overtimeUntil-game.dayIndex)+"d" : "Double shifts · 10 days · −6 capital · −4 stability"}
    </button>
  </>;
}
