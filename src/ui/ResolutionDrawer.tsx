import { canDispatch, reliefTeams } from "../engine/relief";
import type { Relief } from "../engine";
import { Icon } from "./Icon";
import { FrontLine } from "./Operations";
import { useState, type ReactNode } from "react";
import {
  RESOLUTION_LABEL,
  activeUnModifiers,
  isPermanentMember,
  legalProfileFor,
  nationName,
  playerInWar,
  warSide,
  type Crisis,
  type GameAction,
  type GameState,
  type StatEffects,
  type Standoff,
  type UnResolutionKind,
  type War,
} from "../engine";

export type ResolutionTarget =
  | { kind: "crisis"; id: string }
  | { kind: "war"; id: string }
  | { kind: "standoff"; id: string };

export function ResolutionDrawer({
  game,
  target,
  onAct,
  onClose,
  onLaunch,
  onDeploy,
  onFront,
  selectedId,
}: {
  game: GameState;
  target: ResolutionTarget;
  onAct: (action: GameAction) => void;
  onClose: () => void;
  onLaunch: (targetId: string) => void;
  onFront: (id:string)=>void;
  onDeploy: (locationId: string) => void;
  selectedId: string | null;
}) {
  if (target.kind === "crisis") {
    const crisis = game.crises.find((item) => item.id === target.id && !item.resolved);
    if (!crisis) return null;
    return (
      <CrisisResolution key={crisis.id}
        game={game}
        crisis={crisis}
        onAct={onAct}
        onClose={onClose}
        onLaunch={onLaunch}
        selectedId={selectedId}
      />
    );
  }
  if (target.kind === "standoff") {
    const standoff = game.standoffs.find((item) => item.id === target.id && item.active);
    if (!standoff) return null;
    return <StandoffResolution game={game} standoff={standoff} onAct={onAct} onClose={onClose} onLaunch={onLaunch} />;
  }
  const war = game.wars.find((item) => item.id === target.id && item.active);
  if (!war) return null;
  return <WarResolution game={game} war={war} onAct={onAct} onClose={onClose} onLaunch={onLaunch} onDeploy={onDeploy} onFront={onFront} />;
}

function CrisisResolution({
  game,
  crisis,
  onAct,
  onClose,
  onLaunch,
  selectedId,
}: {
  game: GameState;
  crisis: Crisis;
  onAct: (action: GameAction) => void;
  onClose: () => void;
  onLaunch: (targetId: string) => void;
  selectedId: string | null;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [choice, setChoice] = useState(crisis.options[0]?.id);
  const [relief,dispatch] = useState<Relief>();
  const short = relief && game.industry.supplies < reliefTeams[relief].cost;
  const selected = crisis.options.find(o => o.id === choice);
  const funds = game.nations[game.player.nationId].treasury;
  const blocked = selected?.treasuryCost && funds < selected.treasuryCost ? "Insufficient treasury"
    : selected?.capitalCost && game.player.politicalCapital < selected.capitalCost ? "Insufficient political capital" : null;
  const counterpart = crisis.counterpartId ?? (crisis.scope === "international" && selectedId && selectedId !== game.player.nationId ? selectedId : null);
  const modifiers = counterpart ? activeUnModifiers(game, counterpart) : activeUnModifiers(game, crisis.nationId);
  const profile = legalProfileFor(game, game.player.nationId);

  return (
    <div className="modal-backdrop">
      <div className="modal resolution-drawer">
        <header className="resolution-head">
          <div>
            <p className="eyebrow">
              {crisis.playerFacing ? "Needs decision" : "World crisis"} · {crisis.scope} · {crisis.daysLeft} days left
            </p>
            <h2>{crisis.title}</h2>
            <p className="muted">
              {nationName(game, crisis.nationId)}
              {crisis.counterpartId ? ` · counterpart ${nationName(game, crisis.counterpartId)}` : ""}
            </p>
          </div>
          <div className="status-stack">
            <span className={`status-chip severity-${crisis.severity}`}>Severity {crisis.severity}</span>
            <span className="status-chip">{crisis.playerFacing ? "Your decision" : "Foreign watch"}</span>
          </div>
        </header>
        <p>{crisis.body}</p>
        <IntensityBar label="Crisis pressure" value={crisis.severity * 18} />
        {modifiers.length > 0 && (
          <div className="modifier-row">
            {modifiers.map((note) => (
              <span key={note} className="status-chip un">
                {note}
              </span>
            ))}
          </div>
        )}
        {canDispatch(crisis) && <section className="dispatch-board" aria-label="Emergency dispatch">
          <div className="cmd-row"><b>Emergency dispatch</b>
            <span>{game.industry.supplies.toFixed(1)} reserve supplies</span></div>
          <small>Choose one extra team or leave supplies for the front. Your response below sends the order.</small>
          <div className="dispatch-map">
            <svg viewBox="0 0 300 106" preserveAspectRatio="none" aria-hidden="true">
              <path d="M-5 50Q60 110 130 50T310 45" stroke="#285b84" strokeWidth="12" fill="none"/>
              {[50,150,250].map((x,i)=><path key={x} d={"M150 92 L150 64 H"+x+"V25"} fill="none"
                stroke={relief===Object.keys(reliefTeams)[i]?"#8effdf":"#6389a5"} strokeWidth="2" strokeDasharray="5 3"
                className={relief===Object.keys(reliefTeams)[i]?"cmd-flow":""}/>)}
            </svg>
            {(Object.keys(reliefTeams) as Relief[]).map(id=>{
              const team=reliefTeams[id];
              return <button key={id} aria-pressed={relief===id} disabled={id!==relief && game.industry.supplies<team.cost}
                onClick={()=>dispatch(id===relief?undefined:id)}>
                <Icon name={id==="clinic"?"healthcare":id==="shelter"?"government":"labor"}/>
                <strong>{team.name}</strong><small>−{team.cost} · {team.bonus}</small>
              </button>;
            })}
            <span>{short?"Shortfall · deselect team":relief?"Reserve after dispatch · "+(game.industry.supplies-reliefTeams[relief].cost).toFixed(1):"Reserve depot"}</span>
          </div>
        </section>}
        {crisis.playerFacing && crisis.civilian && <section className="civil-responses">
          {crisis.options.map(option => {
            const cost = option.treasuryCost && funds < option.treasuryCost ? "Insufficient treasury"
              : option.capitalCost && game.player.politicalCapital < option.capitalCost ? "Insufficient capital" : null;
            return <button key={option.id} disabled={!!cost || !!short}
              onClick={() => onAct({type:"resolve_crisis",crisisId:crisis.id,optionId:option.id,relief})}>
              <strong>{option.label}</strong>
              <small>{option.detail}</small>
              <span className="impacts">
                {preview(option.effects,option.treasuryCost,option.capitalCost).map(({label,value}) =>
                  <span key={label} className={["Consolidation","Press control"].includes(label) ? "" :
                    (["Tension","Exhaustion"].includes(label) ? -value : value) > 0 ? "positive" : "negative"}>
                    {label} {value > 0 ? "+" : ""}{value}
                  </span>)}
              </span>
              <b>{cost ?? "Choose response →"}</b>
            </button>;
          })}
        </section>}
        {crisis.playerFacing && !crisis.civilian && selected && <>
          <div className="response-choices">
            {crisis.options.map(option =>
              <button key={option.id} aria-pressed={choice === option.id}
                className={option.warTargetId || option.strikeTargetId ? "danger" : ""}
                onClick={() => setChoice(option.id)}>
                {option.label}
              </button>
            )}
          </div>
          <div className="package response" key={selected.id}>
            <strong>{selected.detail}</strong>
            <div className="impacts">
              {preview(selected.effects, selected.treasuryCost, selected.capitalCost).map(({label, value}) =>
                <span key={label} className={(["Tension", "Exhaustion"].includes(label) ? -value : value) > 0 ? "positive" : "negative"}>
                  {label} {value > 0 ? "+" : ""}{value}
                </span>
              )}
            </div>
            <button className={selected.warTargetId || selected.strikeTargetId ? "danger" : "primary"}
              disabled={!!blocked}
              onClick={() => onAct({type: "resolve_crisis", crisisId: crisis.id, optionId: selected.id})}>
              {blocked ?? (selected.warTargetId ? "Confirm declaration of war" : selected.strikeTargetId ? "Review strike order" : "Approve response")}
            </button>
          </div>
        </>}
        {!crisis.playerFacing && <p className="muted">The government of {nationName(game, crisis.nationId)} will choose its response.</p>}
        {confirm && <div className="confirm-flash">{confirm}</div>}
        {counterpart && <details>
          <summary>Diplomatic options and legal advice</summary>
          <div className="stack">
            <p className="muted">{profile.label} · {profile.constraints[0]}</p>
            <UnCrisisActions game={game} targetId={counterpart} crisisId={crisis.id} onAct={onAct} onConfirm={setConfirm} />
            {!crisis.civilian && counterpart !== game.player.nationId &&
              <button className="danger" onClick={() => onLaunch(counterpart)}>
                Open separate launch order for {nationName(game, counterpart)}
              </button>}
          </div>
        </details>}
        <button className="ghost" onClick={onClose}>
          Close — decision stays open
        </button>
      </div>
    </div>
  );
}

function WarResolution({
  game,
  war,
  onAct,
  onClose,
  onLaunch,
  onDeploy,
  onFront,
}: {
  game: GameState;
  war: War;
  onAct: (action: GameAction) => void;
  onClose: () => void;
  onLaunch: (targetId: string) => void;
  onFront: (id:string)=>void;
  onDeploy: (locationId: string) => void;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const mine = playerInWar(game, war);
  const side = warSide(war, game.player.nationId);
  const other = side === "attacker" ? war.defenderId : side === "defender" ? war.attackerId : war.attackerId;
  const player = game.nations[game.player.nationId];
  const modifiers = [...activeUnModifiers(game, war.attackerId), ...activeUnModifiers(game, war.defenderId)];
  const profile = legalProfileFor(game, game.player.nationId);
  const capital = game.player.politicalCapital;
  const treasury = player?.treasury ?? 0;

  function act(action: GameAction, note: string) {
    onAct(action);
    if(action.type!=="intervene_war") setConfirm(note);
  }

  return (
    <div className="modal-backdrop">
      <div className="modal resolution-drawer">
        <header className="resolution-head">
          <div>
            <p className="eyebrow">{mine ? "Active conflict" : "World news · active conflict"} · day {war.days}</p>
            <h2>
              {nationName(game, war.attackerId)} vs {nationName(game, war.defenderId)}
            </h2>
            <p className="muted">
              Theater {nationName(game, war.theaterId)}
              {side ? ` · you fight as ${side}` : " · you are not a principal"}
            </p>
          </div>
          <div className="status-stack">
            <span className="status-chip war">War</span>
            <span className="status-chip">Intensity {Math.round(war.intensity)}</span>
          </div>
        </header>
        <FrontLine game={game} war={war}/>
        {mine && <button className="primary" onClick={()=>onFront(war.id)}>Open tactical war room →</button>}
        {mine && <div className="row wrap">
          <button className="primary" onClick={() => onDeploy(other)}>Send forces to {nationName(game, other)}</button>
          <button onClick={() => onDeploy(side === "attacker" ? war.attackerId : war.defenderId)}>Reinforce our side</button>
        </div>}
        {modifiers.length > 0 && (
          <div className="modifier-row">
            {[...new Set(modifiers)].map((note) => (
              <span key={note} className="status-chip un">
                {note}
              </span>
            ))}
          </div>
        )}
        <p className="muted">
          Legal line: {profile.label}. {profile.constraints[0]}
        </p>
        {confirm && <div className="confirm-flash">{confirm}</div>}

        <ActionGroup title="Diplomatic & UN">
          {mine ? (
            <>
              <ActionButton
                title="Open peace conference"
                detail="Spend war score to annex territory, install a puppet, demilitarize, demand reparations, or take white peace."
                onClick={() => act({ type: "open_peace_conference", warId: war.id }, "Peace conference opened.")}
              />
              <ActionButton
                title="Negotiated settlement"
                detail="Opens the peace conference. Costs 5 political capital."
                disabled={capital < 5}
                disabledReason="Need 5 political capital to table peace terms."
                onClick={() => act({ type: "negotiate_peace", warId: war.id }, "Peace conference opened.")}
              />
              <ActionButton
                title="Diplomatic de-escalation"
                detail="Lowers war intensity and world tension. Costs 4 political capital. The war stays open."
                disabled={capital < 4}
                disabledReason="Need 4 political capital to de-escalate."
                onClick={() => act({ type: "deescalate_war", warId: war.id }, "De-escalation channel opened.")}
              />
            </>
          ) : (
            <p className="muted">You are not a party. Use the UN or enter the war from the military group.</p>
          )}
          <UnWarActions game={game} war={war} onAct={onAct} onConfirm={setConfirm} />
        </ActionGroup>

        <ActionGroup title="National Agency">
          {mine ? (
            <ActionButton
              title="Domestic policy response"
              detail="Spends 8 treasury to raise approval and stability by 2."
              disabled={treasury < 8}
              disabledReason="Need 8 treasury for wartime domestic measures."
              onClick={() => act({ type: "domestic_war_response", warId: war.id }, "Domestic wartime measures enacted.")}
            />
          ) : (
            <p className="muted">National agencies stay on the home front unless you enter the war.</p>
          )}
        </ActionGroup>

        <ActionGroup title="Sanctions & Economic">
          <ActionButton
            title={`Sanction ${nationName(game, other)}`}
            detail="Unilateral sanctions. Relations and the target economy fall."
            disabled={other === game.player.nationId}
            disabledReason="No foreign belligerent selected."
            onClick={() => act({ type: "diplomacy", targetId: other, move: "sanction" }, `Sanctions imposed on ${nationName(game, other)}.`)}
          />
          <ActionButton
            title={`Condemn ${nationName(game, war.attackerId)}`}
            detail="Formal condemnation. Relations fall and tension ticks up."
            onClick={() =>
              act({ type: "diplomacy", targetId: war.attackerId, move: "condemn" }, `Formal condemnation of ${nationName(game, war.attackerId)}.`)
            }
          />
        </ActionGroup>

        <ActionGroup title="Military / Ceasefire">
          {mine ? (
            <>
              <ActionButton
                title="Propose ceasefire"
                detail="The other side must be exhausted or relations must be less hostile."
                onClick={() => act({ type: "ceasefire", warId: war.id }, "Ceasefire proposal sent.")}
              />
              <ActionButton
                danger
                title="Launch strike"
                detail={`Opens the launch console against ${nationName(game, other)}.`}
                onClick={() => onLaunch(other)}
              />
            </>
          ) : (
            <>
              <ActionButton
                danger
                title={`Intervene / Enter War for ${nationName(game, war.defenderId)}`}
                detail="Join the defender, shift alliances, and raise world tension."
                onClick={() => act({ type: "intervene_war", warId: war.id, side: "defender" }, `Entered the war for ${nationName(game, war.defenderId)}.`)}
              />
              <ActionButton
                danger
                title={`Intervene / Enter War for ${nationName(game, war.attackerId)}`}
                detail="Join the attacker, shift alliances, and raise world tension."
                onClick={() => act({ type: "intervene_war", warId: war.id, side: "attacker" }, `Entered the war for ${nationName(game, war.attackerId)}.`)}
              />
            </>
          )}
        </ActionGroup>

        <button className="ghost" onClick={onClose}>
          Close — conflict stays open
        </button>
      </div>
    </div>
  );
}

function StandoffResolution({
  game,
  standoff,
  onAct,
  onClose,
  onLaunch,
}: {
  game: GameState;
  standoff: Standoff;
  onAct: (action: GameAction) => void;
  onClose: () => void;
  onLaunch: (targetId: string) => void;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const playerId = game.player.nationId;
  const principal = standoff.aggressorId === playerId || standoff.targetId === playerId;
  const other = standoff.aggressorId === playerId ? standoff.targetId : standoff.aggressorId;
  const modifiers = [...activeUnModifiers(game, standoff.aggressorId), ...activeUnModifiers(game, standoff.targetId)];
  const profile = legalProfileFor(game, playerId);

  function act(action: GameAction, note: string) {
    onAct(action);
    if(action.type!=="intervene_standoff") setConfirm(note);
  }

  return (
    <div className="modal-backdrop">
      <div className="modal resolution-drawer">
        <header className="resolution-head">
          <div>
            <p className="eyebrow">{standoff.cause ?? "Hostile standoff"} · day {standoff.days}</p>
            <h2>
              {nationName(game, standoff.aggressorId)} vs {nationName(game, standoff.targetId)}
            </h2>
            <p className="muted">
              {principal ? "Your government is a principal in this standoff." : "You are not a principal. Diplomacy and the UN remain open."}
            </p>
          </div>
          <div className="status-stack">
            <span className="status-chip war">Standoff</span>
            <span className="status-chip">Intensity {Math.round(standoff.intensity)}</span>
          </div>
        </header>
        <IntensityBar label="Standoff intensity" value={standoff.intensity} />
        {modifiers.length > 0 && (
          <div className="modifier-row">
            {[...new Set(modifiers)].map((note) => (
              <span key={note} className="status-chip un">
                {note}
              </span>
            ))}
          </div>
        )}
        <p className="muted">
          Legal line: {profile.label}. {profile.constraints[0]}
        </p>
        {confirm && <div className="confirm-flash">{confirm}</div>}

        <ActionGroup title="Diplomatic & UN">
          <UnCrisisActions
            game={game}
            targetId={standoff.aggressorId === playerId ? standoff.targetId : standoff.aggressorId}
            standoffId={standoff.id}
            onAct={onAct}
            onConfirm={setConfirm}
          />
        </ActionGroup>

        <ActionGroup title="National Agency">
          <p className="muted">No dedicated agency deployment is queued for this standoff. Use diplomacy, sanctions, or the UN.</p>
        </ActionGroup>

        <ActionGroup title="Sanctions & Economic">
          <ActionButton
            title={`Sanction ${nationName(game, standoff.aggressorId)}`}
            detail="Unilateral sanctions against the government applying pressure."
            disabled={standoff.aggressorId === playerId}
            disabledReason="You cannot sanction your own government."
            onClick={() =>
              act(
                { type: "diplomacy", targetId: standoff.aggressorId, move: "sanction" },
                `Sanctions imposed on ${nationName(game, standoff.aggressorId)}.`,
              )
            }
          />
          <ActionButton
            title={`Condemn ${nationName(game, standoff.aggressorId)}`}
            detail="Formal condemnation of the standoff aggressor."
            disabled={standoff.aggressorId === playerId}
            disabledReason="You cannot condemn your own government from this drawer."
            onClick={() =>
              act(
                { type: "diplomacy", targetId: standoff.aggressorId, move: "condemn" },
                `Formal condemnation of ${nationName(game, standoff.aggressorId)}.`,
              )
            }
          />
        </ActionGroup>

        <ActionGroup title="Military / Ceasefire">
          {!principal ? (
            <>
              <ActionButton
                danger
                title={`Intervene / Enter War to defend ${nationName(game, standoff.targetId)}`}
                detail="Turns the standoff into a war and joins the defender."
                onClick={() =>
                  act(
                    { type: "intervene_standoff", standoffId: standoff.id, side: "target" },
                    `Entered the war to defend ${nationName(game, standoff.targetId)}.`,
                  )
                }
              />
              <ActionButton
                danger
                title={`Intervene / Enter War to back ${nationName(game, standoff.aggressorId)}`}
                detail="Turns the standoff into a war and joins the aggressor."
                onClick={() =>
                  act(
                    { type: "intervene_standoff", standoffId: standoff.id, side: "aggressor" },
                    `Entered the war to back ${nationName(game, standoff.aggressorId)}.`,
                  )
                }
              />
            </>
          ) : (
            <ActionButton
              danger
              title="Launch strike"
              detail={`Opens the launch console against ${nationName(game, other)}.`}
              onClick={() => onLaunch(other)}
            />
          )}
        </ActionGroup>

        <button className="ghost" onClick={onClose}>
          Close — standoff stays open
        </button>
      </div>
    </div>
  );
}

function UnWarActions({
  game,
  war,
  onAct,
  onConfirm,
}: {
  game: GameState;
  war: War;
  onAct: (action: GameAction) => void;
  onConfirm: (note: string) => void;
}) {
  const targetId = war.attackerId === game.player.nationId ? war.defenderId : war.attackerId;
  return <UnCrisisActions game={game} targetId={targetId} warId={war.id} onAct={onAct} onConfirm={onConfirm} />;
}

function UnCrisisActions({
  game,
  targetId,
  warId,
  standoffId,
  crisisId,
  onAct,
  onConfirm,
}: {
  game: GameState;
  targetId: string;
  warId?: string;
  standoffId?: string;
  crisisId?: string;
  onAct: (action: GameAction) => void;
  onConfirm: (note: string) => void;
}) {
  const kinds: UnResolutionKind[] = warId || standoffId
    ? ["ceasefire", "peacekeeping", "sanctions_package", "arms_embargo", "condemnation"]
    : ["condemnation", "sanctions_package", "arms_embargo", "peacekeeping"];
  const open = game.un.resolutions.find((item) => item.status === "open" && item.targetId === targetId);
  return (
    <div className="option-list">
      {kinds.map((kind) => (
        <ActionButton
          key={kind}
          title={RESOLUTION_LABEL[kind]}
          detail={`Table this draft against ${nationName(game, targetId)}. Costs 6 political capital.`}
          disabled={game.player.politicalCapital < 6 || Boolean(open)}
          disabledReason={
            open
              ? "A matching Council draft is already open. Vote, lobby, or wait."
              : "Need 6 political capital to table a UN resolution."
          }
          onClick={() => {
            onAct({ type: "propose_un_resolution", kind, targetId, warId, standoffId });
            onConfirm(`UN draft tabled: ${RESOLUTION_LABEL[kind]}.`);
          }}
        />
      ))}
      {open?.pendingPlayerVote && (
        <div className="row wrap">
          <button onClick={() => onAct({ type: "vote_un_resolution", resolutionId: open.id, vote: "for" })}>Vote for</button>
          <button onClick={() => onAct({ type: "vote_un_resolution", resolutionId: open.id, vote: "against" })}>Vote against</button>
          <button onClick={() => onAct({ type: "vote_un_resolution", resolutionId: open.id, vote: "abstain" })}>Abstain</button>
          {isPermanentMember(game, game.player.nationId) && (
            <button className="danger" onClick={() => onAct({ type: "vote_un_resolution", resolutionId: open.id, vote: "veto" })}>
              Cast veto
            </button>
          )}
        </div>
      )}
      {crisisId && <p className="muted">UN tools stay available even if the crisis clock is still running.</p>}
    </div>
  );
}

function ActionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="action-group">
      <p className="section-label">{title}</p>
      <div className="option-list">{children}</div>
    </section>
  );
}

function ActionButton({
  title,
  detail,
  onClick,
  disabled,
  disabledReason,
  danger,
}: {
  title: string;
  detail: string;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
  danger?: boolean;
}) {
  return (
    <div className="action-wrap">
      <button className={danger ? "danger" : ""} disabled={disabled} onClick={onClick} title={disabled ? disabledReason : detail}>
        <strong>{title}</strong>
        <span>{detail}</span>
      </button>
      {disabled && disabledReason && <p className="disabled-reason">{disabledReason}</p>}
    </div>
  );
}

function IntensityBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="intensity-block">
      <div className="intensity-label">
        <span>{label}</span>
        <strong>{Math.round(value)}</strong>
      </div>
      <div className="bar intensity-bar">
        <i style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

function preview(effects: StatEffects, treasuryCost?: number, capitalCost?: number) {
  const entries: [string, number | undefined][] = [
    ["Approval", effects.approval],
    ["Relations", effects.relationDelta],
    ["Military", effects.military],
    ["Liberties", effects.civilLiberties],
    ["Press control", effects.pressControl],
    ["Consolidation", effects.authoritarian],
    ["Courts", effects.judiciary],
    ["Parliament", effects.parliament],
    ["Independence", effects.institutionalIndependence],
    ["Stability", effects.stability],
    ["Economy", effects.economy],
    ["Legislature", effects.legislativeSupport],
    ["Exhaustion", effects.warExhaustion],
    ["Treasury", effects.treasury ?? (treasuryCost ? -treasuryCost : undefined)],
    ["Tension", effects.worldTension],
    ["Capital", effects.politicalCapital ?? (capitalCost ? -capitalCost : undefined)],
  ];
  return entries.flatMap(([label, value]) => value ? [{label, value}] : []);
}
