import { useState } from "react";
import { formatDate, type GameState, type GameAction } from "../engine";
import { pollDrivers, pollingTarget } from "../engine/politics";
import { goals, pledgeTarget, promise, reading } from "../engine/pledges";
import { institution } from "../engine/institutions";

type Props = { game:GameState; act:(a:GameAction)=>void; open:(id:"focus"|"domestic"|"government")=>void };

export function Briefing({game,act,open}:Props) {
  const [cursor,setCursor] = useState<number>();
  const {player,pledge,dayIndex:day} = game;
  const value = game.nations[player.nationId].approval;
  const series = [...(game.polling ?? []),{day,value}];
  const drivers = pollDrivers(game).sort((a,b) => Math.abs(b[1])-Math.abs(a[1]));
  const target = pollingTarget(drivers);
  const low = Math.min(...series.map(p=>p.value),target) - 2;
  const high = Math.max(...series.map(p=>p.value),target) + 2;
  const y = (n:number) => 70 - (n-low)*64/(high-low);
  const x = (i:number) => 306 - (series.length-1-i)*10;
  const i = cursor === undefined ? series.length-1 : Math.min(cursor,series.length-1);
  const selected = series[i];
  const delta = value-series[0].value;
  return <article className="agenda briefing">
    <header><span>Approval · Day {selected.day}</span>
      <strong>{selected.value.toFixed(1)}%</strong>
      <small>{series.length > 1 ? (delta > 0 ? "+" : "") + delta.toFixed(1) + " / " + (series.length-1) + "d" : "Opening poll"}</small>
    </header>
    <svg viewBox="0 0 312 76" role="img" aria-label={"Approval history, now " + value.toFixed(1) + "%"}
      onPointerLeave={()=>setCursor(undefined)}
      onPointerMove={e=>{
        const box=e.currentTarget.getBoundingClientRect();
        const offset=Math.round((306-(e.clientX-box.left)*312/box.width)/10);
        setCursor(Math.max(0,series.length-1-offset));
      }}>
      {[6,38,70].map(n=><path key={n} d={"M6 "+n+"h300"} stroke="#90b7d329"/>)}
      <path d={"M6 "+y(target)+"h300"} stroke="#f6bd70" strokeDasharray="3 4"/>
      <polyline points={series.map((p,j)=>x(j)+","+y(p.value)).join(" ")} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
      <circle cx={x(i)} cy={y(selected.value)} r="4" fill="currentColor"/>
    </svg>
    <details>
      <summary>Polling outlook {target.toFixed(1)}% · Why?</summary>
      <p>Approval moves about 4.5% of the gap daily, plus noise. Decisions can move it immediately.</p>
      <div className="driver"><span>Base</span>34</div>
      {drivers.filter(([,n])=>Math.abs(n)>=.05).map(([name,n])=><div className="driver" key={name}>
        <span>{name}</span><b className={n>0?"positive":"negative"}>{n>0?"+":""}{n.toFixed(1)}</b>
      </div>)}
    </details>
    <button className="brief-pressure" onClick={()=>open("government")}>{institution(game).name} · {player.pressure ?? 25}/100 →</button>
    {pledge ? <div>
      <strong>{promise(pledge.goal,pledge.target)}</strong>
      <p>Now {reading(game,pledge.goal).toFixed(1)} · {pledge.due-day} days left</p>
      <div className="bar"><i style={{width:(60-pledge.due+day)/.6+"%"}}/></div>
    </div> : <details>
      <summary>Make a 60-day pledge</summary>
      <p>Meet the target on day {day+60} to gain 3 approval and 8 capital. A miss costs 3 approval and 6 capital.</p>
      <div className="roll-call">{goals.map(goal=><button key={goal} onClick={()=>act({type:"pledge",goal})}>
        {promise(goal,pledgeTarget(game,goal))}
      </button>)}</div>
    </details>}
    {game.lastPledge && <small>{game.lastPledge}</small>}
    <small>Next election · {player.electionsSuspended ? "Suspended" : formatDate(player.nextElection)}</small>
    <div className="roll-call"><button onClick={()=>open("focus")}>National focus</button><button onClick={()=>open("domestic")}>Budget</button></div>
  </article>;
}
