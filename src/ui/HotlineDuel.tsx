import { DefconLights } from "./CommandDisplay";
import { Icon } from "./Icon";
import { HOTLINE_COUNTER_TERMS, HOTLINE_PROPOSALS, hotlineRejectRisk, nationDefcon, nationName, type GameAction, type GameState } from "../engine";

export function HotlineDuel({
  game,
  onAct,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
}) {
  const duel = game.hotline;
  if (!duel) return null;
  const rivalDefcon = nationDefcon(game, duel.counterpartId);
  return (
    <div className="modal-backdrop">
      <div className="modal hotline-duel" role="dialog" aria-label="DEFCON hotline">
        <header className="console-heading">
          <h2><Icon name="phone"/> DEFCON hotline</h2>
          <span className="eyebrow">
            {duel.settled ? "Settled" : duel.initiatedBy === "rival" ? "Incoming call" : "Open channel"} · {duel.daysLeft}d left
          </span>
          <button className="ghost" onClick={() => onAct({ type: "close_hotline" })}>
            {duel.settled ? "Close channel" : "Leave channel"}
          </button>
        </header>
        <div className="hotline-link">
          <div>
            <strong>{nationName(game, game.player.nationId)}</strong>
            <DefconLights level={game.player.defcon}/>
          </div>
          <svg aria-hidden="true" viewBox="0 0 72 50">
            <path d="M0 25h12l5-8 6 15 5-25 6 35 7-28 5 20 7-14 5 5h14"
              fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
          </svg>
          <div>
            <strong>{nationName(game, duel.counterpartId)}</strong>
            <DefconLights level={rivalDefcon}/>
          </div>
        </div>
        <p role="status">{duel.lastExchange}</p>
        {duel.pendingProposal && !duel.settled && (
          <article className="card slim hotline-offer">
            <header>
              <strong>{duel.pendingProposal.label}</strong>
              <span>{nationName(game, duel.pendingProposal.fromId)}</span>
            </header>
            <p>{duel.pendingProposal.detail}</p>
            <ul>
              {duel.pendingProposal.terms.map((term) => <li key={term}>{term}</li>)}
            </ul>
            {duel.awaitingPlayer && (
              <>
                <p className="muted">{hotlineRejectRisk(duel.pendingProposal.kind).summary}</p>
                <div className="row wrap">
                  <button className="primary" onClick={() => onAct({ type: "hotline_respond", decision: "accept" })}>
                    Accept terms
                  </button>
                  <button onClick={() => onAct({ type: "hotline_respond", decision: "counter" })}>
                    Counter-offer
                  </button>
                  <button className="danger" onClick={() => onAct({ type: "hotline_respond", decision: "reject" })}>
                    Reject{hotlineRejectRisk(duel.pendingProposal.kind).defcon ? " · may raise DEFCON" : ""}
                  </button>
                </div>
              </>
            )}
          </article>
        )}
        {duel.pickingCounter && !duel.settled && (
          <>
            <p className="section-label">Choose counter-offer terms</p>
            <div className="option-list">
              {HOTLINE_COUNTER_TERMS.map((proposal) => (
                <button key={proposal.id} onClick={() => onAct({ type: "hotline_propose", kind: proposal.id })}>
                  <strong>{proposal.label}</strong>
                  <span>{proposal.detail}</span>
                  <span className="muted">{hotlineRejectRisk(proposal.id).summary}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {!duel.awaitingPlayer && !duel.pickingCounter && !duel.settled && (
          <div className="option-list">
            {HOTLINE_PROPOSALS.map((proposal) => (
              <button key={proposal.id} onClick={() => onAct({ type: "hotline_propose", kind: proposal.id })}>
                <strong>{proposal.label}</strong>
                <span>{proposal.detail}</span>
                <span className="muted">{hotlineRejectRisk(proposal.id).summary}</span>
              </button>
            ))}
          </div>
        )}
        <div className="hotline-transcript">
          <p className="section-label">Transcript and state changes</p>
          {duel.transcript.map((line) => (
            <article key={line.id} className={"hotline-line " + line.speaker}>
              <strong>{line.speaker === "player" ? "You" : line.speaker === "rival" ? nationName(game, duel.counterpartId) : "Channel"}</strong>
              <p>{line.text}</p>
              {line.deltas.length > 0 && (
                <dl>
                  {line.deltas.map((delta) => (
                    <div key={delta.label + delta.value}>
                      <dt>{delta.label}</dt>
                      <dd>{delta.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
