import { justificationLabel, tallyHeadline, territoryById, type GameAction, type GameState } from "../engine";

export function PostWarTallyModal({
  game,
  onAct,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
}) {
  const tally = game.postWarTally;
  if (!tally) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal postwar-tally">
        <div className="modal-scroll">
        <p className="eyebrow">Post-war public opinion tally</p>
        <h2>{tallyHeadline(game, tally)}</h2>
        <p>
          Outcome: {tally.outcome}. Justification: {justificationLabel(tally.justification)}. Duration {tally.durationDays}{" "}
          days.
        </p>
        <dl className="tally-stats">
          <div>
            <dt>Military casualties</dt>
            <dd>{tally.militaryCasualties.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Civilian casualties</dt>
            <dd>{tally.civilianCasualties.toLocaleString()}</dd>
          </div>
          <div>
            <dt>War exhaustion</dt>
            <dd>{Math.round(tally.warExhaustion)}</dd>
          </div>
          <div>
            <dt>Territories gained</dt>
            <dd>{tally.territoriesGained.length}</dd>
          </div>
          <div>
            <dt>Territories lost</dt>
            <dd>{tally.territoriesLost.length}</dd>
          </div>
        </dl>
        {(tally.territoriesGained.length > 0 || tally.territoriesLost.length > 0) && (
          <p className="muted">
            {tally.territoriesGained
              .map((id) => territoryById(game.era, id)?.name ?? id)
              .concat(tally.territoriesLost.map((id) => `lost ${territoryById(game.era, id)?.name ?? id}`))
              .join(" · ")}
          </p>
        )}
        <div className="stack">
          {tally.lines.map((line) => (
            <article key={line.id} className="card">
              <header>
                <strong>{line.label}</strong>
                <span>
                  Approval {formatDelta(line.approvalDelta)} · Stability {formatDelta(line.stabilityDelta)}
                </span>
              </header>
              <p>{line.detail}</p>
            </article>
          ))}
        </div>
        <article className="card tally-net">
          <header>
            <strong>Net change applied to live ratings</strong>
          </header>
          <p>
            Approval {Math.round(tally.approvalBefore)} → {Math.round(tally.approvalAfter)} (
            {formatDelta(tally.netApproval)})
          </p>
          <p>
            Stability {Math.round(tally.stabilityBefore)} → {Math.round(tally.stabilityAfter)} (
            {formatDelta(tally.netStability)})
          </p>
        </article>
        </div>
        <button className="primary" onClick={() => onAct({ type: "dismiss_post_war_tally" })}>
          Accept the tally
        </button>
      </div>
    </div>
  );
}

function formatDelta(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}
