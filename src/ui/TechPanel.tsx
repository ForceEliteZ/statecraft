import { theftRisk } from "../engine/exposure";
import {
  nationName,
  TECH_DETAIL,
  TECH_LABEL,
  techIdsFor,
  type GameAction,
  type GameState,
} from "../engine";

export function TechPanel({
  game,
  onAct,
  selectedId,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  selectedId: string | null;
}) {
  const tech = game.tech[game.player.nationId];
  const target = selectedId && selectedId !== game.player.nationId ? selectedId : null;
  const level=game.networks.find(n=>n.ownerId===game.player.nationId && n.targetId===target)?.coverage;
  if (!tech) return <p className="muted">Research bureau is offline.</p>;

  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Technology & R&D</strong>
          <span>{tech.focus ? TECH_LABEL[tech.focus] : "No focus"}</span>
        </header>
        <p className="muted">Major governments advance these programs every day. Focus and funding speed a chosen line.</p>
        <label className="slider">
          <span>Research funding {tech.funding}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={tech.funding}
            onChange={(event) => onAct({ type: "set_tech_funding", value: Number(event.target.value) })}
          />
        </label>
      </article>
      {techIdsFor(game.era).map((techId) => {
        const unlocked = tech.unlocked.includes(techId);
        const progress = tech.progress[techId] ?? 0;
        return (
          <article key={techId} className="card">
            <header>
              <strong>{TECH_LABEL[techId]}</strong>
              <span>{unlocked ? "Fielded" : `${Math.round(progress)}%`}</span>
            </header>
            <p>{TECH_DETAIL[techId]}</p>
            <div className="bar">
              <i style={{ width: `${progress}%` }} />
            </div>
            <div className="row wrap">
              <button
                className={tech.focus === techId ? "active" : ""}
                disabled={unlocked}
                onClick={() => onAct({ type: "set_tech_focus", techId })}
              >
                Focus research
              </button>
              {target && (
                <button
                  title="Copy research progress or unlock a stolen upgrade. Requires 50% coverage."
                  onClick={() => onAct({ type: "steal_blueprints", targetId: target, techId })}
                >
                  Steal from {nationName(game, target)}{level!==undefined && ` · ${Math.round(theftRisk(level,game.tech[target].unlocked.includes(techId))*100)}% discovery risk`}
                </button>
              )}
            </div>
          </article>
        );
      })}
      {!target && <p className="muted">Select a foreign country to steal technology blueprints.</p>}
    </div>
  );
}
