import {
  dailyForceCost,
  FUNDING_LABEL,
  type ForceInvestment,
  type FundingTier,
  type GameAction,
  type GameState,
} from "../engine";

const INVESTMENTS: { field: ForceInvestment; label: string; key: "readinessSpend" | "recruitmentSpend" | "airDefenseSpend" | "modernizationSpend" }[] = [
  { field: "readiness", label: "Force readiness", key: "readinessSpend" },
  { field: "recruitment", label: "Recruitment capacity", key: "recruitmentSpend" },
  { field: "airDefense", label: "Air-defense effectiveness", key: "airDefenseSpend" },
  { field: "modernization", label: "Force modernization", key: "modernizationSpend" },
];

export function ModernizationPanel({
  game,
  onAct,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
}) {
  const force = game.force;
  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Military spending</strong>
          <span>{dailyForceCost(game)} / day</span>
        </header>
        <p className="muted">Funding tiers and investment lines draw from the treasury and grow combat power over time.</p>
        <div className="row wrap">
          {([1, 2, 3, 4, 5] as FundingTier[]).map((tier) => (
            <button
              key={tier}
              className={force.fundingTier === tier ? "active" : ""}
              title={`Set the defense funding tier to ${FUNDING_LABEL[tier]}.`}
              onClick={() => onAct({ type: "set_funding_tier", tier })}
            >
              {FUNDING_LABEL[tier]}
            </button>
          ))}
        </div>
        <p>
          Readiness {Math.round(force.readiness)} · Recruitment {Math.round(force.recruitmentCapacity)} · Air defense{" "}
          {Math.round(force.airDefense)}
        </p>
      </article>
      <article className="card">
        <header>
          <strong>Modernization investments</strong>
        </header>
        {INVESTMENTS.map((item) => (
          <label key={item.field} className="slider">
            <span>
              {item.label} {force[item.key]}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={force[item.key]}
              onChange={(event) =>
                onAct({ type: "set_force_investment", field: item.field, value: Number(event.target.value) })
              }
            />
          </label>
        ))}
      </article>
    </div>
  );
}
