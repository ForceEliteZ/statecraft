import { commandMenuKind, commandMenuLabel, decreesFor, nationName, type GameAction, type GameState } from "../engine";

export function CommandMenu({
  game,
  selectedId,
  onAct,
  onClose,
}: {
  game: GameState;
  selectedId: string | null;
  onAct: (action: GameAction) => void;
  onClose: () => void;
}) {
  const kind = commandMenuKind(game);
  const decrees = decreesFor(game);
  const target = selectedId && selectedId !== game.player.nationId ? selectedId : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal command-menu" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">{kind === "dictator_decree" ? "Unchecked executive power" : "Constitutional command"}</p>
            <h2>{commandMenuLabel(kind)}</h2>
          </div>
          <button className="ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="muted">
          {kind === "dictator_decree"
            ? "Decrees bypass legislative and judicial checks. Security chiefs with thin loyalty can still move against the palace."
            : "Orders remain subject to legislative authorization, judicial narrowing, and the approval cost of a public fight."}
        </p>
        {target ? (
          <p>Diplomatic target: {nationName(game, target)}</p>
        ) : (
          <p className="muted">Select a foreign country on the map before issuing an ultimatum or threat.</p>
        )}
        <div className="stack">
          {decrees.map((decree) => {
            const cool = game.player.cooldowns[decree.id] ?? 0;
            return (
              <article key={decree.id} className="card">
                <header>
                  <strong>{decree.title}</strong>
                  <span>{cool > 0 ? `${cool}d` : decree.category}</span>
                </header>
                <p>{decree.detail}</p>
                <p className="muted">
                  Capital {decree.capitalCost}
                  {decree.treasuryCost ? ` · Treasury ${decree.treasuryCost}` : ""}
                </p>
                <button
                  className={kind === "dictator_decree" ? "danger" : "primary"}
                  disabled={cool > 0 || Boolean(decree.requiresTarget && !target)}
                  onClick={() => onAct({ type: "issue_decree", decreeId: decree.id, targetId: target ?? undefined })}
                >
                  Issue
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
