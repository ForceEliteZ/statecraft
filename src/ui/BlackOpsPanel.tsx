import { flagRisk, technicalRisk } from "../engine/exposure";
import {
  casusBelliAgainst,
  CYBER_LABEL,
  ECONOMIC_LABEL,
  INCIDENT_LABEL,
  nationName,
  technicalOpsFor,
  technicalOpsReady,
  type EconomicMove,
  type EmbargoCommodity,
  type FalseFlagIncident,
  type GameAction,
  type GameState,
} from "../engine";

const INCIDENTS: FalseFlagIncident[] = ["border_clash", "embassy_attack", "maritime_incident", "infrastructure_blast"];
const ECONOMIC_MOVES: EconomicMove[] = ["sanctions_package", "embargo_energy", "embargo_semiconductor", "embargo_grain"];
const COMMODITIES: EmbargoCommodity[] = ["energy", "semiconductor", "grain"];

export function BlackOpsPanel({
  game,
  onAct,
  selectedId,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  selectedId: string | null;
}) {
  const target = selectedId && selectedId !== game.player.nationId ? selectedId : null;
  const level=game.networks.find(n=>n.ownerId===game.player.nationId && n.targetId===target)?.coverage;
  const foreignWars = game.wars.filter(
    (war) => war.active && war.attackerId !== game.player.nationId && war.defenderId !== game.player.nationId,
  );
  const casus = game.blackOps.casusBelli;

  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>False-flag planner</strong>
          <span>{casus ? `${casus.daysLeft}d casus belli` : "No casus belli"}</span>
        </header>
        <p className="muted">
          Stage an incident attributed to a rival to manufacture a casus belli and swing domestic approval toward war.
          Exposure is a diplomatic scandal.
        </p>
        {target ? (
          <>
            <p>Attribute to {nationName(game, target)} · {level===undefined?'No network':Math.round(flagRisk(level)*100)+'% discovery risk'}</p>
            <div className="row wrap">
              {INCIDENTS.map((incident) => (
                <button key={incident} onClick={() => onAct({ type: "plan_false_flag", attributedId: target, incident })}>
                  {INCIDENT_LABEL[incident]}
                </button>
              ))}
            </div>
            {casusBelliAgainst(game, target) && (
              <p className="warn-text">Casus belli is live against {nationName(game, target)}.</p>
            )}
          </>
        ) : (
          <p className="muted">Select a rival country to open the planner.</p>
        )}
      </article>

      <article className="card">
        <header>
          <strong>{game.era === "modern" ? "Cyberwarfare" : "SIGINT, jamming & sabotage"}</strong>
          <span>{game.era === "modern" ? "21st Century" : "Cold War"}</span>
        </header>
        <p className="muted">
          {game.era === "modern"
            ? "Degrade enemy radar or the power grid immediately before missile or aircraft strikes."
            : "Wiretap, jam radar, or sabotage infrastructure before a strike. Offensive cyber packages are not available in 1962."}
        </p>
        {target ? (
          <div className="row wrap">
            {level!==undefined && <small>{Math.round(technicalRisk(level)*100)}% discovery risk</small>}
            {technicalOpsFor(game.era).map((op) => {
              const unlock = technicalOpsReady(game);
              const coverageBlock = level === undefined || level < 30 ? "Coverage must reach 30%" : null;
              const treasuryBlock = game.nations[game.player.nationId].treasury < 7 ? "Insufficient treasury" : null;
              const blocked = unlock.reason ?? coverageBlock ?? treasuryBlock;
              return (
              <button key={op} disabled={Boolean(blocked)} title={blocked ?? CYBER_LABEL[op]}
                onClick={() => onAct({ type: "cyber_op", targetId: target, op })}>
                {CYBER_LABEL[op]}
                {blocked ? ` · ${blocked}` : ""}
              </button>
              );
            })}
          </div>
        ) : (
          <p className="muted">Select a foreign target.</p>
        )}
        {game.blackOps.cyber.map((window) => (
          <p key={window.id}>
            {CYBER_LABEL[window.op]} vs {nationName(game, window.targetId)} · {window.daysLeft}d
          </p>
        ))}
      </article>

      <article className="card">
        <header>
          <strong>Economic warfare</strong>
        </header>
        <p className="muted">Sanctions packages and energy, semiconductor, or grain embargoes grind a rival economy.</p>
        {target ? (
          <>
            <div className="row wrap">
              {ECONOMIC_MOVES.map((move) => (
                <button key={move} onClick={() => onAct({ type: "economic_warfare", targetId: target, move })}>
                  {ECONOMIC_LABEL[move]}
                </button>
              ))}
            </div>
            <div className="row wrap">
              {COMMODITIES.map((commodity) => (
                <button key={commodity} onClick={() => onAct({ type: "lift_embargo", targetId: target, commodity })}>
                  Lift {commodity}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="muted">Select a foreign country for sanctions or embargoes.</p>
        )}
        {game.blackOps.embargoes
          .filter((item) => item.fromId === game.player.nationId)
          .map((item) => (
            <p key={`${item.targetId}-${item.commodity}`}>
              Embargo: {item.commodity} → {nationName(game, item.targetId)}
            </p>
          ))}
      </article>

      <article className="card">
        <header>
          <strong>Proxy conflicts</strong>
          <span>{game.blackOps.proxies.length} funded</span>
        </header>
        <p className="muted">Fund a faction inside an AI war. Daily stipends keep the favored side in the field.</p>
        {foreignWars.length === 0 && <p className="muted">No foreign wars are open for proxy funding.</p>}
        {foreignWars.map((war) => {
          const funded = game.blackOps.proxies.find((item) => item.warId === war.id);
          return (
            <div key={war.id} className="stack">
              <p>
                {nationName(game, war.attackerId)} vs {nationName(game, war.defenderId)}
                {funded ? ` · backing ${nationName(game, funded.sideId)}` : ""}
              </p>
              <div className="row wrap">
                <button onClick={() => onAct({ type: "fund_proxy", warId: war.id, sideId: war.attackerId })}>
                  Fund {nationName(game, war.attackerId)}
                </button>
                <button onClick={() => onAct({ type: "fund_proxy", warId: war.id, sideId: war.defenderId })}>
                  Fund {nationName(game, war.defenderId)}
                </button>
                <button onClick={() => onAct({ type: "halt_proxy", warId: war.id })}>Halt funding</button>
              </div>
            </div>
          );
        })}
      </article>
    </div>
  );
}
