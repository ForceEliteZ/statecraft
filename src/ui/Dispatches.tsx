import { useEffect, useRef, useState, type ReactNode } from "react";
import { nationName, type GameAction, type GameState, type Grounds, type Mandate } from "../engine";
import { storyView, storyConflict } from "../engine/stories";
import { divisionText, forecast, grounds, type Intent } from "../engine/warPowers";
import { plotBlock } from "../engine/plots";
import "./dispatches.css";

type Props = {game:GameState;act:(a:GameAction)=>void};

function Sheet({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog aria-label={title} ref={ref} className="dispatch-sheet"
    onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();close();}}>
    <button aria-label="Close briefing" className="sheet-close" onClick={close}>×</button>
    {children}
  </dialog>;
}

const labels:Record<string,string>={worldTension:"Tension",politicalCapital:"Capital",legislativeSupport:"Support",
  institutionalIndependence:"Independence",civilLiberties:"Liberties",authoritarian:"Authority"};

export function StoryDesk({game,act,close}:Props & {close:()=>void}) {
  const d=game.chronicle.active!;
  const view=storyView(game,d);
  const [index,setIndex]=useState(0);
  const selected=view.options[index];
  const aftermath=d.phase==="consequence";
  return <Sheet title="Executive briefing" close={close}>
    <div className="dispatch-layout">
      <div className="wire-story">
        <small>{game.era==="coldwar"?"Cold War":"21st century"} · {view.category}</small>
        <h2>{view.title}</h2>
        <svg viewBox="0 0 320 66" aria-hidden="true">
          <path d="M0 45H320M0 26H320" stroke="currentColor" opacity=".18"/>
          {Array.from({length:80},(_,i)=>{
            const h=3+Math.pow(Math.sin(i*d.story*.31),4)*23*Math.sin(i/25);
            return <path key={i} d={"M"+(i*4)+" "+(33-h)+"v"+h*2} stroke="currentColor" strokeWidth="2"/>;
          })}
        </svg>
        <strong>{view.agencies}</strong>
        <p>{view.body}</p>
        {"prior" in view && view.prior && <aside>
          <b>Previously · {view.origin}</b><p>{view.prior.label}</p>
          {d.setback ? d.fallout??view.prior.risk : "The initial response held. Capital +3."}
        </aside>}
        <small>{nationName(game,d.country)} · {d.due-game.dayIndex} days left · Intel {game.chronicle.intel}</small>
      </div>
      <div className="wire-options">
        <small>{aftermath?"02 / Final orders":d.phase==="world"?"Foreign response":"01 / Cabinet options"}</small>
        {view.options.map((o,i)=><button key={i} aria-pressed={i===index} onClick={()=>setIndex(i)}>
          <small>{String.fromCharCode(65+i)} · {o.approach}</small>
          <b>{o.label}</b>
          <span>{Object.entries(o.effects).map(([key,value])=>
            <em key={key}>{labels[key]??key} {Number(value)>0?"+":""}{value}</em>)}</span>
          {o.risk && <small>{o.risk}</small>}
        </button>)}
        <button className="primary" onClick={()=>act({type:"choose_story",id:d.id,choice:index})}>
          {storyConflict(game,d.id,index)?"Review war powers":"Authorize "+String.fromCharCode(65+index)+" · "+selected.approach}</button>
        <small>Deferring past the deadline costs 3 approval and 2 legislative support.</small>
      </div>
    </div>
  </Sheet>;
}

function Chamber({label,yes}:{label:string;yes:number}) {
  const dots=[12,16,20,24,28].flatMap((count,row)=>Array.from({length:count},(_,i)=>{
    const angle=Math.PI*(.018+.964*i/(count-1)),r=38+row*14;
    return {x:105-r*Math.cos(angle),y:101-r*Math.sin(angle),angle};
  })).sort((a,b)=>a.angle-b.angle);
  return <div className="assembly">
    <svg viewBox="0 0 210 110" aria-label={label+" forecast "+yes+"%"} role="img">
      {dots.map((s,i)=><circle key={i} cx={s.x} cy={s.y} r="4.1" fill={i<yes?"#82efcd":"#985969"}/>)}
      <text x="105" y="96" textAnchor="middle" fill="white" fontSize="20">{yes}%</text>
    </svg><b>{label}</b>
  </div>;
}

export function WarVote({game,intent,submit,close}:{game:GameState;intent:Intent;submit:(m:Mandate)=>void;close:()=>void}) {
  const reasons=grounds(game,intent);
  const [basis,select]=useState<Grounds>(reasons[0].id);
  const [lobby,setLobby]=useState(false);
  const f=forecast(game,intent,{basis,lobby});
  return <Sheet title="War powers" close={close}>
    <div className="dispatch-layout">
      <div className="wire-story">
        <small>{f.chamber} · War powers</small>
        <h2>{intent.kind} against {nationName(game,intent.target)}</h2>
        {intent.ally && <p>Supporting {nationName(game,intent.ally)}</p>}
        {f.council ? <p>The executive may issue a decree without a vote. Bypassing debate costs 4 stability.</p> : <>
          <div className="seat-row">
            <Chamber label={f.senate===undefined?f.chamber:"House"} yes={f.house}/>
            {f.senate!==undefined && <Chamber label="Senate" yes={f.senate}/>}
          </div>
          <p>Forecast ±6 points. {f.senate===undefined?"A majority is required.":"Both chambers must exceed 50%."} Rejection costs 3 legislative support and blocks another vote for 14 days.</p>
        </>}
      </div>
      <div className="wire-options">
        <small>Grounds for action</small>
        {reasons.map(r=><button key={r.id} aria-pressed={r.id===basis} onClick={()=>select(r.id)}>
          <b>{r.label}</b><small>{r.detail}</small>
        </button>)}
        {!f.council && <button aria-pressed={lobby} disabled={game.player.politicalCapital<14} onClick={()=>setLobby(!lobby)}>
          Rally support · 14 capital <small>+18 points · Paid even if defeated</small>
        </button>}
        <button className="danger" disabled={!!f.blocked} onClick={()=>submit({basis,lobby})}>
          {f.council?"Issue decree":"Call vote"} · {intent.kind==="First strike"?"Release strike":"Enter war"} if approved
        </button>
        {f.blocked && <small>{f.blocked}</small>}
        <button className="ghost" onClick={close}>Withdraw motion</button>
      </div>
    </div>
  </Sheet>;
}

export function RecordBook({game:g}:{game:GameState}) {
  const c=g.chronicle;
  return <details className="record-book">
    <summary>Campaign record · {c.history.length} dispatches · {c.votes.length} motions</summary>
    <p>Intel {c.intel} / 100 · Better intelligence reduces the risk of story setbacks.</p>
    {c.votes.map((v,i)=><p key={i}>Day {v.day} · {nationName(g,v.target)} · {v.reason}<br/>{divisionText(v)}</p>)}
    {c.history.map((line,i)=><p key={i}>{line}</p>)}
  </details>;
}

export function SpecialOrder({game:g,act,id}:Props & {id:string}) {
  const [confirm,setConfirm]=useState("");
  const c=g.chronicle,plot=c.plot;
  const block=plotBlock(g,id);
  return <section className="sealed-order">
    <small>Restricted · Leadership</small>
    {plot ? <>
      <b>{nationName(g,plot.target)} · {plot.phase==="ordered"?"Order pending":"Inquiry underway"} · {plot.due-g.dayIndex}d</b>
      {plot.phase==="ordered" && <button onClick={()=>act({type:"withdraw_plot"})}>Withdraw order · No refund</button>}
    </>:<>
      <b>Attempt assassination · {nationName(g,id)}</b>
      <small>22 capital · 24 treasury · 5 days to withdraw. A successor takes office in 25% of attempts. Nine days later an inquiry has a 65% chance to expose your government, even on failure.</small>
      {confirm===id && <p>Exposure costs 14 approval, 8 stability and 16 legislative support. Expect sanctions and international condemnation.</p>}
      <button disabled={!!block} className="danger" onClick={()=>{
        if(confirm!==id) setConfirm(id);
        else {setConfirm("");act({type:"leadership_plot",targetId:id});}
      }}>{block??(confirm===id?"Confirm sealed order":"Review assassination order")}</button>
      {confirm===id && <button onClick={()=>setConfirm("")}>Cancel</button>}
    </>}
    {c.lastReport && <small>{c.lastReport}</small>}
  </section>;
}
