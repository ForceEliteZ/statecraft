import { Districts } from "./Operations";
import {
  POLICY_AREAS,
  POLICIES,
  countryDossier,
  defsOf,
  getRelation,
  ideologyLabel,
  intelLevelLabel,
  isNuclearPower,
  nationIdeology,
  nationName,
  occupationSummary,
  playerInWar,
  playerPuppets,
  playerTruceWith,
  puppetRecord,
  puppetTributeValue,
  visibleIntel,
  type DiplomacyMove,
  type GameAction,
  type GameState,
} from "../engine";

const DIPLOMACY_ACTIONS: { move: DiplomacyMove; label: string; hint: string }[] = [
  { move: "insult", label: "Diplomatic insult", hint: "Lower relations, provoke the target's rivals, and rally nationalist approval." },
  { move: "condemn", label: "Formal condemnation", hint: "Issue a formal condemnation. Relations fall and tension ticks up." },
  { move: "praise", label: "Diplomatic praise", hint: "Publicly praise this government and improve relations." },
  { move: "improve", label: "Improve relations", hint: "Spend political capital to open a constructive channel." },
  { move: "non_aggression", label: "Non-aggression pact", hint: "Sign a pact if relations are at least 10." },
  { move: "alliance", label: "Formal alliance", hint: "Formalize an alliance if relations are at least 40." },
  { move: "break_non_aggression", label: "Break non-aggression pact", hint: "Withdraw from an existing non-aggression pact." },
  { move: "break_alliance", label: "Break alliance", hint: "Break a formal alliance or close alignment." },
  { move: "sanction", label: "Sanctions", hint: "Impose sanctions. Relations and the target economy fall." },
  { move: "ultimatum", label: "Ultimatum", hint: "Issue an ultimatum and raise world tension." },
];

export function CountryDossier({
  game,
  selectedId,
  fallbackName,
  onAct,
  onLaunch,
}: {
  game: GameState;
  selectedId: string | null;
  fallbackName: string | null;
  onAct: (action: GameAction) => void;
  onLaunch: (targetId: string) => void;
}) {
  if (!selectedId) {
    return (
      <div className="dossier country-dossier">
        <p className="eyebrow">Country dossier</p>
        <h2>{fallbackName ?? "No country selected"}</h2>
        <p className="muted">This territory is outside the active crisis simulation.</p>
      </div>
    );
  }

  const def = defsOf(game)[selectedId];
  const nation = game.nations[selectedId];
  const intel = visibleIntel(game, selectedId);
  if (!def || !nation) return null;
  const self = selectedId === game.player.nationId;
  const dossier = countryDossier(game, selectedId);
  const foreignAgency =
    defsOf(game)[game.player.nationId]?.agencies.find((agency) => agency.role === "foreign_intel")?.id ?? "";

  return (
    <div className="dossier country-dossier">
      <p className="eyebrow">{def.region} · Country dossier</p>
      <h2>{def.name}</h2>
      <p>
        {def.government} · {def.bloc}
      </p>
      <p>{ideologyLabel(nationIdeology(game, selectedId))}</p>
      <Districts game={game} id={selectedId}/>
      <p>Capital {def.capital}</p>
      <p className="muted">
        {dossier.doctrine.label}. {dossier.doctrine.constraints[0]}
      </p>
      {dossier.unModifiers.length > 0 && <p>{dossier.unModifiers.join(" · ")}</p>}
      <p className={isNuclearPower(game, selectedId) ? "nuke-badge" : "muted"}>
        {isNuclearPower(game, selectedId)
          ? `Nuclear arsenal · readiness ${Math.round(nation.nuclearReady)}`
          : "No nuclear arsenal"}
      </p>
      <details>
        <summary>National policies</summary>
        <dl>{POLICY_AREAS.map(area =>
          <div key={area}><dt>{POLICIES[area].name}</dt>
            <dd>{POLICIES[area].choices[nation.policies[area]].name}</dd>
          </div>)}</dl>
      </details>
      <dl>
        <div>
          <dt>Intel coverage</dt>
          <dd>
            {Math.round(intel.coverage)}% · {intelLevelLabel(intel.coverage, self)}
          </dd>
        </div>
        <div>
          <dt>Stability</dt>
          <dd>{intel.stability == null ? "Unknown" : Math.round(intel.stability)}</dd>
        </div>
        <div>
          <dt>Economy</dt>
          <dd>{intel.economy == null ? "Unknown" : Math.round(intel.economy)}</dd>
        </div>
        <div>
          <dt>Military</dt>
          <dd>{intel.military == null ? "Unknown" : Math.round(intel.military)}</dd>
        </div>
        <div>
          <dt>Approval</dt>
          <dd>{intel.approval == null ? "Unknown" : Math.round(intel.approval)}</dd>
        </div>
        <div>
          <dt>Intention</dt>
          <dd>{intel.intention ?? "Unknown"}</dd>
        </div>
        <div>
          <dt>Relation</dt>
          <dd>{self ? "Self" : getRelation(game, game.player.nationId, selectedId)}</dd>
        </div>
        {!self && (
          <div>
            <dt>Pacts</dt>
            <dd>{dossier.alliance ? "Alliance" : dossier.nonAggression ? "Non-aggression" : "None"}</dd>
          </div>
        )}
      </dl>
      {(() => {
        const summary = occupationSummary(game, selectedId);
        if (summary.popularity == null && summary.status === "sovereign") return null;
        return (
          <p>
            Sovereignty: {summary.status} · owner {nationName(game, summary.ownerId)}
            {summary.popularity != null
              ? ` · popularity ${Math.round(summary.popularity)} · resistance ${Math.round(summary.resistance ?? 0)}`
              : ""}
          </p>
        );
      })()}
      {(() => {
        const record = puppetRecord(game, selectedId);
        const overlordPuppets = self ? playerPuppets(game) : [];
        if (!record && overlordPuppets.length === 0) return null;
        if (record) {
          const tribute = puppetTributeValue(game, selectedId);
          const yours = record.overlordId === game.player.nationId;
          return (
            <section className="dossier-section puppet-panel">
              <p className="section-label">Client state</p>
              <p>
                Overlord {nationName(game, record.overlordId)} · loyalty {Math.round(record.loyalty)} · autonomy {Math.round(record.autonomy)}
              </p>
              <div className="bar"><i style={{ width: `${Math.round(record.loyalty)}%` }} /></div>
              <p className="muted">
                Daily tribute {tribute.treasury.toFixed(1)} treasury · {tribute.supplies.toFixed(1)} supplies · independence pressure {Math.round(record.independencePressure)}
              </p>
              {yours && (
                <div className="stack">
                  <button onClick={() => onAct({ type: "puppet_action", targetId: selectedId, action: "call_to_arms" })}>Call to arms</button>
                  <button onClick={() => onAct({ type: "puppet_action", targetId: selectedId, action: "extract_tribute" })}>Extract tribute</button>
                  <button onClick={() => onAct({ type: "puppet_action", targetId: selectedId, action: "tighten_control" })}>Tighten control</button>
                  <button onClick={() => onAct({ type: "puppet_action", targetId: selectedId, action: "invest_loyalty" })}>Invest to raise loyalty</button>
                  <button className="danger" onClick={() => onAct({ type: "puppet_action", targetId: selectedId, action: "release" })}>Release puppet</button>
                </div>
              )}
            </section>
          );
        }
        return (
          <section className="dossier-section puppet-panel">
            <p className="section-label">Client states</p>
            {overlordPuppets.map((item) => (
              <p key={item.nationId}>
                {nationName(game, item.nationId)} · loyalty {Math.round(item.loyalty)} · autonomy {Math.round(item.autonomy)}
              </p>
            ))}
          </section>
        );
      })()}

      <section className="dossier-section">
        <p className="section-label">Ongoing conflicts & military status</p>
        {!dossier.covered && (
          <div className="fog-card">
            <span className="fog-badge">Fog of War</span>
            <p>Military dispositions, rivals, and live operations stay hidden until coverage reaches 45%.</p>
            {dossier.hiddenWars && <p className="muted">Open-source reporting confirms this country is in a public conflict.</p>}
            {!self && (
              <button
                className="primary"
                title="Deploy a foreign intelligence network to lift the fog of war."
                onClick={() => onAct({ type: "assign_network", targetId: selectedId, agencyId: foreignAgency })}
              >
                Deploy intelligence network
              </button>
            )}
          </div>
        )}
        <div className="stack">
          {dossier.covered && dossier.readiness && (
            <dl>
              <div>
                <dt>Readiness</dt>
                <dd>{Math.round(dossier.readiness.military)}</dd>
              </div>
              <div>
                <dt>War exhaustion</dt>
                <dd>{Math.round(dossier.readiness.warExhaustion)}</dd>
              </div>
              <div>
                <dt>Formations</dt>
                <dd>
                  {dossier.readiness.units} · {dossier.readiness.deployedAway} abroad
                </dd>
              </div>
            </dl>
          )}
          {dossier.covered && dossier.rivals.length > 0 && (
            <p>
              Rivals: {dossier.rivals.map((rival) => `${rival.name} (${rival.relation})`).join(", ")}
            </p>
          )}
          {dossier.covered && dossier.operations.length === 0 && dossier.wars.length === 0 && dossier.standoffs.length === 0 && (
            <p className="muted">No live conflicts or foreign operations on the current board.</p>
          )}
          {dossier.covered &&
            dossier.operations.map((line) => (
              <p key={line}>{line}</p>
            ))}
          {dossier.wars.map((war) => (
            <article key={war.id} className="card slim">
              <header>
                <strong>
                  {nationName(game, war.attackerId)} vs {nationName(game, war.defenderId)}
                </strong>
                <span>Day {war.days}</span>
              </header>
              {!playerInWar(game, war) && war.attackerId !== game.player.nationId && war.defenderId !== game.player.nationId && (
                <div className="row wrap">
                  <button
                    className="danger"
                    onClick={() => onAct({ type: "intervene_war", warId: war.id, side: "defender" })}
                  >
                    Intervene / Enter War for {nationName(game, war.defenderId)}
                  </button>
                  <button
                    className="danger"
                    onClick={() => onAct({ type: "intervene_war", warId: war.id, side: "attacker" })}
                  >
                    Intervene / Enter War for {nationName(game, war.attackerId)}
                  </button>
                </div>
              )}
            </article>
          ))}
          {dossier.standoffs.map((standoff) => (
            <article key={standoff.id} className="card slim">
              <header>
                <strong>
                  Standoff: {nationName(game, standoff.aggressorId)} vs {nationName(game, standoff.targetId)}
                </strong>
                  <span>Intensity {Math.round(standoff.intensity)}</span>
              </header>
              {standoff.aggressorId !== game.player.nationId && standoff.targetId !== game.player.nationId && (
                <div className="row wrap">
                  <button
                    className="danger"
                    onClick={() => onAct({ type: "intervene_standoff", standoffId: standoff.id, side: "target" })}
                  >
                    Intervene / Enter War to defend {nationName(game, standoff.targetId)}
                  </button>
                  <button
                    className="danger"
                    onClick={() => onAct({ type: "intervene_standoff", standoffId: standoff.id, side: "aggressor" })}
                  >
                    Intervene / Enter War to back {nationName(game, standoff.aggressorId)}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {dossier.recentActs.length > 0 && (
        <section className="dossier-section">
          <p className="section-label">Recent diplomatic responses</p>
          {dossier.recentActs.map((act) => (
            <p key={act.id}>{act.summary}</p>
          ))}
        </section>
      )}

      {!self && (
        <section className="dossier-section">
          <p className="section-label">Diplomatic actions</p>
          <div className="stack">
            {DIPLOMACY_ACTIONS.map((item) => (
              <button
                key={item.move}
                title={item.hint}
                onClick={() => onAct({ type: "diplomacy", targetId: selectedId, move: item.move })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {!self && (
        <section className="dossier-section">
          <p className="section-label">Direct war controls</p>
          <div className="stack">
            <button
              className="danger"
              disabled={playerTruceWith(game, selectedId)}
              title={
                playerTruceWith(game, selectedId)
                  ? "A truce is still in force."
                  : "Review grounds for war and seek authorization."
              }
              onClick={() => onAct({ type: "declare_war", targetId: selectedId })}
            >
              {playerTruceWith(game, selectedId) ? `Truce with ${def.short}` : `Present case against ${def.short}`}
            </button>
            <button className="danger" title="Open the launch console against this country." onClick={() => onLaunch(selectedId)}>
              Target for strike
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
