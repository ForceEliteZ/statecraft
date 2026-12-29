import {
  BASE_BUILD_COST,
  baseKindLabel,
  basingReason,
  deterrenceScore,
  nationName,
  type BaseKind,
  type GameAction,
  type GameState,
} from "../engine";

const KINDS: BaseKind[] = ["air", "naval", "missile_radar"];

export function BasesPanel({
  game,
  onAct,
  selectedId,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  selectedId: string | null;
}) {
  const hostId = selectedId ?? game.player.nationId;
  const bases = game.bases.filter((base) => base.ownerId === game.player.nationId);
  const hostBases = bases.filter((base) => base.hostId === hostId);

  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Military bases</strong>
          <span>Deterrence {Math.round(deterrenceScore(game, game.player.nationId))}</span>
        </header>
        <p>
          Host: {nationName(game, hostId)} · {basingReason(game, game.player.nationId, hostId)}
        </p>
        <p className="muted">
          Air bases, naval stations, and missile/radar outposts extend strike range, raise deterrence, and thicken local
          interception. Select a country on the map to change the host.
        </p>
        <div className="row wrap">
          {KINDS.map((kind) => (
            <button
              key={kind}
              title={`Build a ${baseKindLabel(kind)} for ${BASE_BUILD_COST[kind]} treasury.`}
              onClick={() => onAct({ type: "build_base", hostId, kind })}
            >
              Build {baseKindLabel(kind)} · {BASE_BUILD_COST[kind]}
            </button>
          ))}
        </div>
      </article>
      {hostBases.length === 0 && <p className="muted">No national bases on this host yet.</p>}
      {bases.map((base) => (
        <article key={base.id} className="card">
          <header>
            <strong>{base.name}</strong>
            <span>
              {base.operational ? "Operational" : "Offline"} · {Math.round(base.readiness)}
            </span>
          </header>
          <p>
            {baseKindLabel(base.kind)} in {nationName(game, base.hostId)}
          </p>
          <div className="bar">
            <i style={{ width: `${base.readiness}%` }} />
          </div>
          <button title="Close this base and end its maintenance cost." onClick={() => onAct({ type: "close_base", baseId: base.id })}>
            Close base
          </button>
        </article>
      ))}
    </div>
  );
}
