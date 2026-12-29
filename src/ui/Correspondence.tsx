import { useState } from "react";
import { nationName, playerInWar, replyBlock, requestText, warSide, type GameAction, type GameState } from "../engine";
import { Icon } from "./Icon";
import { FrontLine } from "./Operations";

interface Props { game: GameState; act: (action: GameAction) => void }

export function Incoming({ game, act, expand }: Props & {expand?:()=>void}) {
  const r = game.foreignOffice.pending;
  const [confirm, setConfirm] = useState("");
  if (!r) return null;
  const message = requestText(game,r);
  const war = r.warId && game.wars.find(w => w.id === r.warId && w.active);
  return <article className={expand?"cable radio-call":"cable card"}>
    <header><strong><Icon name="diplomacy"/> {nationName(game,r.from)}</strong><span>{r.due-game.dayIndex}d left</span></header>
    {expand ? <button onClick={expand} className="message-detail">
      <b>{message.title} ↗</b> {message.body}
    </button> : <>
      <h2>{message.title}</h2>
      <p>{message.body}</p>
      {war && <FrontLine game={game} war={war}/>}
    </>}
    {(["accept","limited","decline"] as const).map(reply => {
      const blocked = replyBlock(game,r,reply);
      const joining = reply === "accept" && r.kind === "war";
      return <button key={reply} disabled={!!blocked}
        className={joining ? "danger" : reply === "accept" ? "primary" : reply === "decline" ? "ghost" : ""}
        onClick={() => {
          if (joining && confirm !== r.id) setConfirm(r.id);
          else act({type:"reply", id:r.id, reply});
        }}>
        {joining && confirm === r.id ? "Confirm war entry" : message[reply]}
        {blocked && <small> · {blocked}</small>}
      </button>;
    })}
    {!expand && <small>Full support improves relations by 9, limited support by 4. No reply costs 3.</small>}
  </article>;
}

export function Support({game,act,target}: Props & {target: string}) {
  const cooldown = game.player.cooldowns["assistance-" + target];
  const blocked = !!cooldown || game.player.politicalCapital < 4;
  return <div className="stack">
    <p className="section-label">Request assistance</p>
    <small>{cooldown ? "Next request in " + cooldown + " days." : "Each request costs 4 political capital. A reply depends on relations, resources and alliances."}</small>
    <div className="segments">
      <button disabled={blocked} onClick={() => act({type:"ask_support",targetId:target,kind:"loan"})}>Borrow 15<br/><small>Repay 17 in 45d</small></button>
      <button disabled={blocked} onClick={() => act({type:"ask_support",targetId:target,kind:"equipment"})}>Military aid<br/><small>Strength +4</small></button>
    </div>
    {game.wars.filter(w => w.active && playerInWar(game,w) && !warSide(w,target)).map(w =>
      <button key={w.id} disabled={blocked} onClick={() => act({type:"ask_support",kind:"war",warId:w.id,targetId:target})}>
        Request intervention against {nationName(game,warSide(w,game.player.nationId) === "attacker" ? w.defenderId : w.attackerId)}
      </button>)}
    {game.foreignOffice.loans.map((l,i) => <div className="card slim" key={i}>
      <strong>{nationName(game,l.borrower)} owes {nationName(game,l.lender)} {l.amount}</strong>
      <small>Due in {l.due-game.dayIndex} days</small>
    </div>)}
    {game.foreignOffice.record.length > 0 && <p className="section-label">Recent exchanges</p>}
    {game.foreignOffice.record.map((line,i) => <small key={i} className="muted">{line}</small>)}
  </div>;
}
