import { useState } from "react";
import {
  dailyBalance, POLICIES, POLICY_AREAS, reformCost,
  type GameAction, type GameState, type PolicyArea, type PolicyChoice, type Reform,
} from "../engine";
import { Icon } from "./Icon";

function signed(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return rounded > 0 ? "+" + rounded : String(rounded);
}

export function PolicyPreview({ game, reform }: { game: GameState; reform: Reform }) {
  const { area, choice } = reform;
  const policy = POLICIES[area];
  const current = policy.choices[game.nations[game.player.nationId].policies[area]];
  const next = policy.choices[choice];
  const rows: [string, number, number][] = [
    ["Daily balance", dailyBalance(game), dailyBalance(game) + next.balance - current.balance],
    ["Approval target", current.support, next.support],
    ["Economy / 30d", current.economy, next.economy],
    ["Stability / 30d", current.stability, next.stability],
  ];
  return <div className="policy-preview">
    <small>{current.name} → {next.name}</small>
    {rows.map(([label, before, after]) =>
      <div className="policy-row" key={label}>
        <span>{label}</span><span>{signed(before)}</span>
        <strong className={after === before ? "" : after > before ? "positive" : "negative"}>{signed(after)}</strong>
      </div>)}
    <div className="policy-row">
      <span>{policy.riskLabel}</span><span>{current.risk ?? 1}×</span><strong>{next.risk ?? 1}×</strong>
    </div>
    <small className="muted">The multiplier changes how often this story is picked when a crisis occurs.</small>
  </div>;
}

export function PoliciesPanel({ game, act }: { game: GameState; act: (action: GameAction) => void }) {
  const home = game.nations[game.player.nationId];
  const [area, setArea] = useState<PolicyArea>("healthcare");
  const [choice, setChoice] = useState<PolicyChoice>(home.policies[area]);
  const portfolio = POLICIES[area];
  const active = home.policies[area];
  const cost = reformCost(home);
  const cooldown = game.player.cooldowns["policy_" + area];
  const reason = game.legislature.pending ? "Review the pending bill first" :
    cooldown ? `Next reform in ${cooldown} days` :
    cost > game.player.politicalCapital ? "Insufficient political capital" : null;

  return <div className="stack">
    <div className="policy-areas">
      {POLICY_AREAS.map(id => <button key={id} aria-pressed={id === area}
        onClick={() => { setArea(id); setChoice(home.policies[id]); }}>
        <Icon name={id}/>{POLICIES[id].name}
      </button>)}
    </div>
    <p className="section-label">{portfolio.name} · {Math.floor(game.player.politicalCapital)} capital</p>
    <div className="policy-list">
      {portfolio.choices.map((option, index) => <button key={option.name} aria-pressed={index === choice}
        onClick={() => setChoice(index as PolicyChoice)}>
        <strong>{option.name}</strong>
        {active === index && <small>In force</small>}
        {index === choice && <span>{option.detail}</span>}
      </button>)}
    </div>
    {active === choice ? <p className="muted">Choose another model to compare its budget, public support and crisis effects.</p> : <>
      <PolicyPreview game={game} reform={{area, choice}}/>
      <button className="primary" disabled={!!reason}
        onClick={() => act({ type: "propose_policy", reform: { area, choice } })}>
        {reason ?? `Request bill · ${cost} capital`}
      </button>
      <small className="muted">Political capital secures a majority. Sign the bill to enact the change for at least 30 days.</small>
    </>}
  </div>;
}
