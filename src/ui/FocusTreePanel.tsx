import {
  activeFocusTitle,
  focusStatus,
  focusStatusLabel,
  focusTreeFor,
  focusWeeksLabel,
  prerequisiteTitles,
  type FocusNode,
  type GameAction,
  type GameState,
} from "../engine";

export function FocusTreePanel({ game, onAct }: { game: GameState; onAct: (action: GameAction) => void }) {
  const tree = focusTreeFor(game.era, game.player.nationId);
  const branches = [...new Set(tree.map((node) => node.branch))];
  const active = activeFocusTitle(game);

  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>National focus</strong>
          <span>{active ? `${game.player.focus.daysRemaining}d` : "Idle"}</span>
        </header>
        <p>
          {active
            ? `Underway: ${active}. The agenda completes after the remaining days elapse.`
            : "Choose a multi-week agenda. Completing a focus unlocks laws, buffs, or a regime path."}
        </p>
        {active && (
          <button onClick={() => onAct({ type: "cancel_focus" })}>Cancel current focus</button>
        )}
      </article>
      {branches.map((branch) => (
        <div key={branch} className="stack">
          <p className="section-label">{branch}</p>
          {tree
            .filter((node) => node.branch === branch)
            .map((node) => (
              <FocusCard key={node.id} game={game} node={node} onAct={onAct} />
            ))}
        </div>
      ))}
    </div>
  );
}

function FocusCard({
  game,
  node,
  onAct,
}: {
  game: GameState;
  node: FocusNode;
  onAct: (action: GameAction) => void;
}) {
  const status = focusStatus(game, node);
  const label = focusStatusLabel(game, node);
  return (
    <article className={`card focus-card ${status}`}>
      <header>
        <strong>{node.title}</strong>
        <span>
          {label} · {focusWeeksLabel(node)}
        </span>
      </header>
      <p>{node.detail}</p>
      {node.prerequisites.length > 0 && <p className="muted">Requires {prerequisiteTitles(game, node).join(", ")}</p>}
      <button disabled={status !== "available"} onClick={() => onAct({ type: "start_focus", focusId: node.id })}>
        {status === "available" ? "Begin focus" : status === "active" ? "In progress" : label}
      </button>
    </article>
  );
}
