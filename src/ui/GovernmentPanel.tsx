import { institution, pressureChange, TRAITS } from "../engine/institutions";
import { Impacts } from "./BillDesk";
import { useState } from "react";
import {
  IDEOLOGIES,
  ideologyLabel,
  ideologyTransitionBlock,
  nationIdeology,
  type GameAction,
  type GameState,
  type Ideology,
} from "../engine";

export function GovernmentPanel({ game, onAct }: { game: GameState; onAct: (action: GameAction) => void }) {
  const profile = institution(game);
  const pressure = game.player.pressure ?? 25;
  const drift = pressureChange(game);
  const current = nationIdeology(game, game.player.nationId);
  const transition = game.player.ideologyTransition;
  const [choice,setChoice] = useState<Ideology>(current);
  const blocked = ideologyTransitionBlock(game, choice);
  const wait = game.player.cooldowns.mandate;

  return (
    <div className="stack">
      <article className="card">
        <header><strong>{profile.name}</strong><span>{pressure} / 100</span></header>
        <div className="bar"><i style={{width:pressure+"%",background:pressure>=60?"#ff9a84":"var(--accent)"}}/></div>
        <p>Review in {30-game.dayIndex%30}d · {drift > 0 ? "+" : ""}{drift} projected</p>
        <p>{profile.cause} {profile.strained ? "· active +9" : "· inactive"}</p>
        <small>Every 30 days −5, each war +2 (up to 8), tension at 65+ adds 6. Sign −4, reject or lapse +6, failed vote +7.</small>
        <p>At 30 or below <Impacts effects={profile.dividend}/></p>
        <p>At 60 or above <Impacts effects={profile.penalty}/></p>
        <button disabled={!!game.player.cooldowns.consult || game.player.politicalCapital < 7 || pressure === 0}
          onClick={() => onAct({type:"consult"})}>{profile.action} · {game.player.cooldowns.consult ? game.player.cooldowns.consult+"d" : "7 capital · −20 pressure"}</button>
        <p className="muted">{TRAITS[current][2]} · event weights ×1.5 / ×0.6</p>
      </article>
      <article className="card">
        <header>
          <strong>Government mode</strong>
          <span>{game.chronicle.argentinaOutcome==="restored"?"Nazi dictatorship · Alternate history":ideologyLabel(current)}</span>
        </header>
        <p>
          Steer the regime through institutional and geopolitical change. Transitions take 21 days and trigger
          worldwide reactions from allies and rivals.
        </p>
        <p className="muted">
          Consolidation {Math.round(game.player.authoritarian)} · Checks{" "}
          {Math.round(game.nations[game.player.nationId]?.institutionalIndependence ?? 0)}
        </p>
        {game.leadership.successors[game.player.nationId] > 0 &&
          <strong>Successor administration · {game.leadership.successors[game.player.nationId]} leadership changes</strong>}
        {transition && (
          <>
            <p className="warn-text">
              Transition to {ideologyLabel(transition.target)}: {transition.daysLeft} days remaining.
            </p>
            <button onClick={() => onAct({ type: "cancel_ideology_transition" })}>Halt transition</button>
          </>
        )}
      </article>
      {game.leadership.history.length > 0 && <details>
        <summary>Leadership inquiries</summary>
        {game.leadership.history.map(line => <p key={line}>{line}</p>)}
      </details>}
      <p className="section-label">Institutional agenda · 8 capital</p>
      <div className="option-list">
        {([
          ["continuity","Keep the current system","Stability +5 · Legislative support +5"],
          ["oversight","Independent appointments","Consolidation −12 · Independence +8 · Stability −3"],
          ["executive","Executive appointments","Consolidation +12 · Independence −8 · Stability −3"],
        ] as const).map(([plan,title,detail]) => <button key={plan}
          disabled={!!wait || !!transition || game.player.politicalCapital < 8}
          onClick={() => onAct({type:"mandate",plan})}>
          <strong>{title}</strong><span>{detail}</span>
        </button>)}
      </div>
      <small className="muted">{wait ? "Next agenda in " + wait + " days" : "Choose one agenda every 30 days. A democratic government needs 18 consolidation to change its system."}</small>
      <p className="section-label">Choose a political path</p>
      <div className="policy-list">
        {IDEOLOGIES.map(id => <button key={id} aria-pressed={choice === id} onClick={() => setChoice(id)}>
          <strong>{ideologyLabel(id)}</strong>{current === id && <small>In force</small>}
          {choice === id && <span>{detailFor(id)}</span>}
        </button>)}
      </div>
      {choice !== current && <button className="primary" disabled={!!blocked}
        onClick={() => onAct({type:"begin_ideology_transition",ideology:choice})}>
        {blocked ?? "Begin transition · 12 capital · 21 days"}
      </button>}
    </div>
  );
}

function detailFor(ideology: Ideology): string {
  switch (ideology) {
    case "liberal_democracy":
      return "Restore competitive elections, independent courts, and a free press. Democratic partners reopen frozen channels.";
    case "authoritarian_republic":
      return "Keep a republican facade while concentrating appointment power and emergency authority.";
    case "nationalist_autocracy":
      return "Recast the state around a nationalist executive, managed media, and a harder foreign line.";
    case "communist_state":
      return "Install a party-state chain of command over ministries, industry, and the security services.";
    case "military_junta":
      return "Place the security council above civilian ministries and govern through the high command.";
  }
}
