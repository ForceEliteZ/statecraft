import {
  RESOLUTION_LABEL,
  activeUnModifiers,
  coldWarCouncilNote,
  councilMembers,
  doctrineLabel,
  isCouncilMember,
  isPermanentMember,
  legalProfileFor,
  nationName,
  openResolutions,
  permanentMembers,
  voteTally,
  type GameAction,
  type GameState,
  type UnResolution,
  type UnResolutionKind,
  type UnVoteChoice,
} from "../engine";

const KINDS: UnResolutionKind[] = [
  "sanctions_package",
  "ceasefire",
  "peacekeeping",
  "arms_embargo",
  "condemnation",
];

export function UnPanel({
  game,
  selectedId,
  onAct,
}: {
  game: GameState;
  selectedId: string | null;
  onAct: (action: GameAction) => void;
}) {
  const playerId = game.player.nationId;
  const profile = legalProfileFor(game, playerId);
  const p5 = permanentMembers(game.era).filter((id) => game.nations[id]);
  const council = councilMembers(game);
  const target = selectedId && selectedId !== playerId ? selectedId : defaultTarget(game);
  const note = coldWarCouncilNote(game.era);
  const open = openResolutions(game);
  const recent = uniqueRecent(game.un.resolutions.filter((item) => item.status !== "open")).slice(0, 4);
  const onCouncil = isCouncilMember(game, playerId);
  const p5Player = isPermanentMember(game, playerId);

  return (
    <div className="stack un-panel">
      <article className="card un-hero">
        <header>
          <strong>United Nations</strong>
          <span>GA sentiment {Math.round(game.un.gaSentiment)}</span>
        </header>
        <p>
          Security Council: five permanent members hold the veto. Nine votes pass a draft unless a permanent member
          blocks it.
        </p>
        {note && <p className="muted">{note}</p>}
        <p className="muted">
          Your seat:{" "}
          {p5Player
            ? "Permanent member with veto"
            : onCouncil
              ? "Elected Council member"
              : "General Assembly member. This government is not a permanent member and cannot veto; lobby P5 allies and rally Assembly votes."}
        </p>
        <p className="muted">
          Domestic doctrine: {doctrineLabel(profile.doctrine)}. {profile.constraints[0]}
        </p>
        <div className="un-seats">
          {p5.map((id) => (
            <span key={id} className="seat p5" title="Permanent member with veto power">
              {nationName(game, id)} · P5
            </span>
          ))}
          {game.un.electedIds.map((id) => (
            <span key={id} className="seat" title="Rotating elected member">
              {nationName(game, id)}
            </span>
          ))}
        </div>
      </article>

      <article className="card">
        <header>
          <strong>Table a resolution</strong>
          <span>Cost 6 capital</span>
        </header>
        {target ? (
          <>
            <p>
              Target: {nationName(game, target)}
              {activeUnModifiers(game, target).length > 0 ? ` · ${activeUnModifiers(game, target).join(" · ")}` : ""}
            </p>
            <p className="muted">Select another country on the map to change the target.</p>
            <div className="option-list">
              {KINDS.map((kind) => (
                <button
                  key={kind}
                  disabled={game.player.politicalCapital < 6}
                  title={
                    game.player.politicalCapital < 6
                      ? "Need 6 political capital to table a draft."
                      : `Table ${RESOLUTION_LABEL[kind]} against ${nationName(game, target)}.`
                  }
                  onClick={() => onAct({ type: "propose_un_resolution", kind, targetId: target })}
                >
                  <strong>{RESOLUTION_LABEL[kind]}</strong>
                  <span>{effectPreview(kind)}</span>
                </button>
              ))}
            </div>
            {game.player.politicalCapital < 6 && (
              <p className="disabled-reason">Need 6 political capital to table a Security Council draft.</p>
            )}
          </>
        ) : (
          <p className="muted">Select a foreign country on the map to table a resolution.</p>
        )}
      </article>

      {game.un.peacekeeping.length > 0 && (
        <article className="card">
          <header>
            <strong>Peacekeeping missions</strong>
            <span>{game.un.peacekeeping.length} active</span>
          </header>
          {game.un.peacekeeping.map((mission) => (
            <p key={mission.id}>
              {nationName(game, mission.targetId)} · {mission.daysLeft} days remaining · lowers conflict intensity
            </p>
          ))}
        </article>
      )}

      <p className="section-label">Open drafts {open.length > 0 ? `(${open.length})` : ""}</p>
      {open.length === 0 && <p className="muted">No resolution is currently before the Council.</p>}
      {open.map((resolution) => (
        <ResolutionCard
          key={resolution.id}
          game={game}
          resolution={resolution}
          onAct={onAct}
          canVote={onCouncil}
          canVeto={p5Player}
        />
      ))}

      {recent.length > 0 && <p className="section-label">Recent Council decisions</p>}
      {recent.map((resolution) => (
        <ResolutionCard key={resolution.id} game={game} resolution={resolution} onAct={onAct} canVote={false} canVeto={false} />
      ))}

      <p className="muted">Council roll: {council.map((id) => nationName(game, id)).join(", ")}</p>
    </div>
  );
}

function ResolutionCard({
  game,
  resolution,
  onAct,
  canVote,
  canVeto,
}: {
  game: GameState;
  resolution: UnResolution;
  onAct: (action: GameAction) => void;
  canVote: boolean;
  canVeto: boolean;
}) {
  const tally = voteTally(resolution);
  const playerId = game.player.nationId;
  const alreadyVoted = resolution.votes.some((vote) => vote.nationId === playerId);
  return (
    <article className={`card un-resolution ${resolution.status}`}>
      <header>
        <strong>{resolution.title}</strong>
        <span>
          {resolution.status}
          {resolution.pendingPlayerVote ? " · your vote" : ""}
        </span>
      </header>
      <p>{resolution.body}</p>
      <div className="vote-tally">
        <span className="for">For {tally.for}</span>
        <span className="against">Against {tally.against}</span>
        <span className="abstain">Abstain {tally.abstain}</span>
        <span className="veto">Veto {tally.veto}</span>
      </div>
      <p className="muted">
        General Assembly {resolution.gaFor}–{resolution.gaAgainst}–{resolution.gaAbstain} · {resolution.daysLeft}d left
      </p>
      <div className="vote-list">
        {resolution.votes.map((vote) => (
          <p key={vote.nationId}>
            <strong>
              {nationName(game, vote.nationId)}
              {vote.permanent ? " · P5" : ""}
            </strong>{" "}
            {vote.vote.toUpperCase()} — {vote.rationale}
          </p>
        ))}
        {resolution.pendingPlayerVote && <p className="warn-text">Your Council vote is still outstanding.</p>}
      </div>
      {resolution.status === "open" && canVote && (resolution.pendingPlayerVote || !alreadyVoted) && (
        <div className="row wrap">
          {(["for", "against", "abstain"] as UnVoteChoice[]).map((vote) => (
            <button key={vote} onClick={() => onAct({ type: "vote_un_resolution", resolutionId: resolution.id, vote })}>
              Vote {vote}
            </button>
          ))}
          {canVeto && (
            <button
              className="danger"
              title="A veto blocks the resolution even if nine members vote for it. Reputation and relations suffer."
              onClick={() => onAct({ type: "vote_un_resolution", resolutionId: resolution.id, vote: "veto" })}
            >
              Cast veto
            </button>
          )}
        </div>
      )}
      {resolution.status === "open" && (
        <div className="stack">
          <p className="muted">Lobby a permanent member or rally General Assembly votes. Canada and Germany work this way.</p>
          <div className="row wrap">
            {game.un.permanentIds
              .filter((id) => id !== playerId)
              .map((id) => (
                <button
                  key={id}
                  disabled={game.player.politicalCapital < 4}
                  title={
                    game.player.politicalCapital < 4
                      ? "Need 4 political capital to lobby a permanent member."
                      : `Lobby ${nationName(game, id)} on this draft.`
                  }
                  onClick={() => onAct({ type: "lobby_un", resolutionId: resolution.id, p5Id: id })}
                >
                  Lobby {nationName(game, id)}
                </button>
              ))}
            <button
              disabled={game.player.politicalCapital < 3}
              title={
                game.player.politicalCapital < 3
                  ? "Need 3 political capital to rally the Assembly."
                  : "Rally General Assembly sentiment and swing elected members."
              }
              onClick={() => onAct({ type: "rally_un_assembly", resolutionId: resolution.id })}
            >
              Rally General Assembly
            </button>
          </div>
        </div>
      )}
      {resolution.status === "vetoed" && (
        <p className="warn-text">Vetoed by {resolution.vetoedBy.map((id) => nationName(game, id)).join(", ")}.</p>
      )}
    </article>
  );
}

function uniqueRecent(resolutions: UnResolution[]): UnResolution[] {
  const seen = new Set<string>();
  const unique: UnResolution[] = [];
  for (const resolution of resolutions) {
    const key = `${resolution.kind}:${resolution.targetId}:${resolution.status}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(resolution);
  }
  return unique;
}

function defaultTarget(game: GameState): string | null {
  const war = game.wars.find((item) => item.active);
  if (war) return war.attackerId === game.player.nationId ? war.defenderId : war.attackerId;
  const standoff = game.standoffs.find((item) => item.active);
  if (standoff) return standoff.aggressorId === game.player.nationId ? standoff.targetId : standoff.aggressorId;
  return Object.keys(game.nations).find((id) => id !== game.player.nationId) ?? null;
}

function effectPreview(kind: UnResolutionKind): string {
  if (kind === "sanctions_package") return "If adopted, UN sanctions hit the target economy and align yes-voters.";
  if (kind === "ceasefire") return "If adopted, war intensity falls and a tired front may close.";
  if (kind === "peacekeeping") return "If adopted, a UN mission lowers war and standoff intensity for 24 days.";
  if (kind === "arms_embargo") return "If adopted, the target's military recovery is throttled.";
  return "If adopted, the target loses approval and the sponsor's case is put on the record.";
}
