import { averageCompetence, averageLoyalty, securityLoyalty, type CabinetPost, type GameAction, type GameState } from "../engine";

export function CabinetPanel({ game, onAct }: { game: GameState; onAct: (action: GameAction) => void }) {
  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Cabinet and security council</strong>
          <span>Coup risk {Math.round(game.player.coupRisk)}</span>
        </header>
        <p>
          Defense and intelligence loyalty decide whether authoritarian decrees consolidate power or invite a
          counter-coup.
        </p>
        <p className="muted">
          Average competence {Math.round(averageCompetence(game))} · Average loyalty {Math.round(averageLoyalty(game))} ·
          Security loyalty {Math.round(securityLoyalty(game))}
        </p>
        {game.player.coupRisk >= 55 && <p className="warn-text">Coup risk is elevated. Reshuffle disloyal chiefs or ease the pressure.</p>}
      </article>
      {game.player.cabinet.map((member) => (
        <article key={member.id} className="card">
          <header>
            <strong>{member.title}</strong>
            <span>{member.post}</span>
          </header>
          <p>
            Competence {Math.round(member.competence)} · Loyalty {Math.round(member.loyalty)}
          </p>
          <div className="bar">
            <i style={{ width: `${member.loyalty}%` }} />
          </div>
          <button onClick={() => onAct({ type: "reshuffle_cabinet", post: member.post as CabinetPost })}>
            Reshuffle {member.post}
          </button>
        </article>
      ))}
    </div>
  );
}
