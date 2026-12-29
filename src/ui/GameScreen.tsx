import { StoryDesk, WarVote, RecordBook } from "./Dispatches";
import { divisionText, warIntent, type Intent } from "../engine/warPowers";
import { storyView } from "../engine/stories";
import { CommandDock, CommandRooms, useRooms } from "./CommandRooms";
import { exposureRisk } from "../engine/exposure";
import { Briefing } from "./Briefing";
import { Coverage } from "./Coverage";
import { Inquiry } from "./Inquiry";
import { Incoming, Support } from "./Correspondence";
import { PoliciesPanel } from "./PoliciesPanel";
import { BillDesk } from "./BillDesk";
import { BudgetWheel } from "./BudgetWheel";
import { Icon } from "./Icon";
import { useAlerts } from "./sound";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  applyAction,
  commandMenuKind,
  commandMenuLabel,
  decisionsFor,
  defsOf,
  formatDate,
  getNationDefs,
  getRelation,
  ideologyLabel,
  isNuclearPower,
  nationIdeology,
  nationName,
  occupationOutlook,
  playerInWar,
  tensionStatus,
  playerPuppets,
  playerTruceWith,
  puppetTributeValue,
  tickDay,
  unitStatus,
  type CovertOp,
  type DiplomacyMove,
  type GameAction,
  type GameState,
  type MapMode,
  type PowerMove,
  type Speed,
  type UnitType,
} from "../engine";
import { BasesPanel } from "./BasesPanel";
import { BlackOpsPanel } from "./BlackOpsPanel";
import { CabinetPanel } from "./CabinetPanel";
import { CommandMenu } from "./CommandMenu";
import { CountryDossier } from "./CountryDossier";
import { FocusTreePanel } from "./FocusTreePanel";
import { GovernmentPanel } from "./GovernmentPanel";
import { HotlineDuel } from "./HotlineDuel";
import { LaunchConsole } from "./LaunchConsole";
import { ModernizationPanel } from "./ModernizationPanel";
import { PeaceConferenceModal } from "./PeaceConferenceModal";
import { PostWarTallyModal } from "./PostWarTallyModal";
import { RebellionModal } from "./RebellionModal";
import { ResolutionDrawer, type ResolutionTarget } from "./ResolutionDrawer";
import { TechPanel } from "./TechPanel";
import { UnPanel } from "./UnPanel";
import { WorldMap } from "./WorldMap";

type Panel = "bills" | "crises" | "un" | "domestic" | "agencies" | "military" | "intel" | "diplomacy" | "power" | "government" | "cabinet" | "focus";

const PANELS: { id: Panel; label: string; hint: string }[] = [
  { id: "crises", label: "Situation", hint: "Open crises and wars. A red number means something needs your decision." },
  { id: "bills", label: "Bills", hint: "Review proposed legislation and recent decisions." },
  { id: "un", label: "UN", hint: "Security Council drafts, vetoes, peacekeeping, and General Assembly lobbying." },
  { id: "domestic", label: "Domestic", hint: "Set the budget, tax rate, and national policies." },
  { id: "agencies", label: "Agencies", hint: "National agencies that can be sent to resolve a crisis." },
  { id: "military", label: "Military", hint: "Readiness, units, bases, spending, wars, and the launch console." },
  { id: "intel", label: "Intel", hint: "Spy networks, technology theft, false flags, cyber, and economic warfare." },
  { id: "diplomacy", label: "Diplomacy", hint: "Improve relations, sanction, ally, or issue an ultimatum." },
  { id: "government", label: "Government", hint: "Steer regime type and watch ideological world reactions." },
  { id: "cabinet", label: "Cabinet", hint: "Minister competence, loyalty, and coup risk." },
  { id: "focus", label: "Focus", hint: "Multi-week national focuses that unlock laws, buffs, or regime paths." },
  { id: "power", label: "Power", hint: "Institutions, elections, and emergency authority." },
];

const ROLE_HINT: Record<string, string> = {
  foreign_intel: "Runs foreign spy networks and covert collection.",
  domestic_intel: "Watches internal threats and counterintelligence.",
  signals: "Intercepts communications and technical intelligence.",
  civil: "Responds to disasters, unrest, and civil emergencies.",
  military: "Commands forces, deployments, and strike support.",
  finance: "Manages treasury pressure and economic stabilization.",
  diplomacy: "Handles talks, ceasefires, and foreign channels.",
};

const SPEED_MS: Record<Speed, number> = { 1: 900, 2: 520, 3: 300, 4: 170, 5: 95 };

export function GameScreen({
  game,
  onChange,
  onExit,
  onRestart,
}: {
  game: GameState;
  onChange: (game: GameState) => void;
  onExit: () => void;
  onRestart: () => void;
}) {
  const sound = useAlerts(game);
  const desk = useRooms();
  const latest = game.exposures[0];
  const involved = latest && [latest.actor,latest.target].includes(game.player.nationId);
  const exposureId = involved ? latest.id : null;
  const seenExposure = useRef(exposureId);
  useEffect(()=>{
    if (exposureId && exposureId!==seenExposure.current) {
      desk.focus("signals");
      setShowDossier(false);
    }
    seenExposure.current=exposureId;
  },[exposureId]);
  const [showDossier, setShowDossier] = useState(false);
  const bill = game.legislature.pending;
  const debate = game.legislature.proposal;
  const request = game.foreignOffice.pending;
  const inquiry = game.leadership.active;
  const [motion,setMotion]=useState<{action:GameAction; intent:Intent}|null>(null);
  const [reading,read]=useState(false);
  const dispatch=game.chronicle.active;
  const dispatchTitle=dispatch && storyView(game,dispatch).title;
  const [panel, setPanel] = useState<Panel>("crises");
  const [mode, setMode] = useState<MapMode>("political");
  const [orders, setOrders] = useState<string[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(game.player.nationId);
  const [fallbackName, setFallbackName] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [collapsed, setCollapsed] = useState(true);
  const seenCrisis = useRef<string | null>(null);
  const seenWar = useRef<string | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(Boolean(game.launch));
  const [resolution, setResolution] = useState<ResolutionTarget | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [resolvedNote, setResolvedNote] = useState<string | null>(null);
  const [rebellionId, setRebellionId] = useState<string | null>(null);
  const [militaryTab, setMilitaryTab] = useState<"forces" | "bases" | "spending">("forces");
  const [intelTab, setIntelTab] = useState<"networks" | "tech" | "blackops">("networks");
  const [commandOpen, setCommandOpen] = useState(false);
  const seenHotline = useRef<string | null>(null);

  const player = game.nations[game.player.nationId];
  const defs = defsOf(game);
  const openPlayerCrises = game.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved);
  const activeCrisis = openPlayerCrises[0] ?? null;

  const clock = useRef({ fraction: 0 });
  const currentGame = useRef(game);
  useLayoutEffect(() => { currentGame.current = game; }, [game]);
  const running = !game.paused && !game.gameOver && !game.launch;
  const urgentDecision = Boolean(
    game.peaceConference ||
    game.postWarTally ||
    game.hotline ||
    resolution ||
    rebellionId ||
    game.launch,
  );
  useEffect(() => {
    if (!urgentDecision) return;
    for (const id of desk.stack) {
      if (!desk.minimized.includes(id)) desk.hide(id);
    }
  }, [urgentDecision]);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = 0;
    function resetTime() { last = performance.now(); }
    function step(now: number) {
      frame = requestAnimationFrame(step);
      const current = currentGame.current;
      const elapsed = Math.max(0, Math.min(now - last, 200));
      last = now;
      if (document.hidden || current.paused || current.gameOver || current.launch) return;
      // Preserve partial days through commands, speed changes and pauses.
      const timer = clock.current;
      timer.fraction += elapsed / SPEED_MS[current.speed];
      if (timer.fraction < 1) return;
      timer.fraction = Math.min(0.99, timer.fraction - 1);
      const next = tickDay(current);
      if (next.pendingAutoPause) {
        if(next.chronicle.active && next.pendingAutoPause===storyView(next,next.chronicle.active).title) {
          onChange({...next,paused:true});
          read(true);
          return;
        }
        onChange({ ...next, paused: true });
        if (next.pendingAutoPause === "Leadership inquiry") {
          setPanel("crises");
          setCollapsed(false);
          setShowDossier(false);
          return;
        }
        if (next.pendingAutoPause === "Diplomatic request") {
          setPanel("diplomacy");
          setCollapsed(false);
          setShowDossier(false);
          return;
        }
        if (next.pendingAutoPause === next.legislature.pending?.title + " Bill") {
          setPanel("bills");
          setCollapsed(false);
          setShowDossier(false);
          return;
        }
        const crisis = next.crises.find((item) => item.playerFacing && !item.resolved);
        if (crisis && next.autoPause.crises) setResolution({ kind: "crisis", id: crisis.id });
        const war = next.wars.find((item) => item.active && playerInWar(next, item));
        const strikeBusy = next.strikes.some((strike) => strike.status === "inbound" || Boolean(strike.bda));
        const rebellion = next.rebellions.find((item) => item.active);
        if (next.peaceConference || next.postWarTally) {
          setResolution(null);
        } else if (!crisis && rebellion) {
          setRebellionId(rebellion.id);
        } else if (!crisis && war && !strikeBusy && !next.hotline) {
          setResolution({ kind: "war", id: war.id });
        }
        if (!crisis && !war && !rebellion && next.un.resolutions.some((item) => item.pendingPlayerVote)) openPanel("un");
      } else {
        onChange(next);
      }
    }
    document.addEventListener("visibilitychange", resetTime);
    frame = requestAnimationFrame(step);
    return () => {
      document.removeEventListener("visibilitychange", resetTime);
      cancelAnimationFrame(frame);
    };
  }, [running, onChange]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      if (game.launch || game.gameOver || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === "Escape") {
        if (desk.active && !resolution && !commandOpen) {
          desk.hide(desk.active);
          return;
        }
        setCommandOpen(false);
        setShowDossier(false);
        setResolution(null);
      }
      if (event.code === "Space") {
        if (target?.closest(".cmd-frame,.cmd-dock,.country-wheel")) return;
        event.preventDefault();
        onChange({ ...game, paused: !game.paused, pendingAutoPause: null });
      }
      if (["1", "2", "3", "4", "5"].includes(event.key)) {
        onChange({ ...game, speed: Number(event.key) as Speed });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game, onChange, desk, resolution, commandOpen]);

  const activeCrisisId = activeCrisis?.id ?? null;
  useEffect(() => {
    if (activeCrisisId && seenCrisis.current !== activeCrisisId) {
      seenCrisis.current = activeCrisisId;
      if (game.autoPause.crises) setResolution({ kind: "crisis", id: activeCrisisId });
    }
  }, [activeCrisisId, game.autoPause.crises]);

  const playerWarId =
    game.wars.find((war) => war.active && playerInWar(game, war))?.id ?? null;
  const strikeWatch = game.strikes.some((strike) => strike.status === "inbound" || Boolean(strike.bda));
  useEffect(() => {
    if (playerWarId && seenWar.current !== playerWarId) {
      seenWar.current = playerWarId;
      if (game.autoPause.wars && !strikeWatch && !game.launch) setResolution({ kind: "war", id: playerWarId });
    }
  }, [playerWarId, strikeWatch, game.launch, game.autoPause.wars]);

  useEffect(() => {
    if (!toast) return;
    const handle = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(handle);
  }, [toast]);

  function act(action: GameAction) {
    const intent=warIntent(game,action);
    if(intent && !action.mandate) {
      setMotion({action,intent});
      if(!game.paused) onChange({...game,paused:true});
      return;
    }
    const result = applyAction(game, action);
    if (result.error) setToast(result.error);
    else {
      if (action.type === "dismiss_post_war_tally") {
        setResolvedNote(null);
        onChange({ ...result.state, pendingAutoPause: null });
        return;
      }
      onChange(result.state);
      if (intent && action.mandate) {
        const vote=result.state.chronicle.votes[0];
        setResolvedNote(divisionText(vote));
        if(!vote.passed) {
          if(action.type==="choose_story") read(false);
          if(action.type==="commit_launch") setConsoleOpen(false);
          return;
        }
      }
      if(action.type==="choose_story") {
        read(false);
        setResolvedNote(result.state.chronicle.history[0]);
      }
      if (action.type === "declare_war") {
        const current=result.state.wars.find(w=>w.active && w.attackerId===game.player.nationId && w.defenderId===action.targetId);
        if (current) { seenWar.current=current.id; setResolution(null); setShowDossier(false); desk.openFront(current.id); }
      }
      if (action.type === "covert_op" && result.state.exposures[0]?.id===game.exposures[0]?.id) {
        setResolvedNote(action.op==="counterintel" ? "Counterintelligence sweep complete." : "Operation complete · no public attribution.");
      }
      if (action.type==="diplomacy" && action.move==="improve") {
        const relations=getRelation(result.state,game.player.nationId,action.targetId);
        setResolvedNote(nationName(game,action.targetId)+" · Talks opened · Relations "+relations+" · −4 capital");
      }
      if (action.type==="assign_network") setResolvedNote("Intelligence station active · "+nationName(game,action.targetId));
      if (action.type === "order_group") {
        setResolvedNote(action.unitIds.length + (action.unitIds.length===1?" formation":" formations") + " assigned to " + nationName(game,action.locationId) + (game.paused ? ". Resume time to move." : "."));
      }
      if (action.type === "ask_support" || action.type === "reply") {
        setResolvedNote(result.state.foreignOffice.record[0]);
        if (action.type === "reply" && action.reply === "accept" && request?.warId) {
          setResolution({kind:"war",id:request.warId});
        }
      }
      if (action.type === "propose_policy") {
        setPanel("bills");
        setCollapsed(false);
      }
      if (action.type === "decide_bill") {
        setResolvedNote(`${bill?.title} Bill ${action.decision}.`);
      }
      if (action.type === "commit_launch") {
        setShowDossier(false);
        setResolution(null);
        setResolvedNote("Order released. Resume the clock to follow the flight.");
      }
      if (action.type === "abort_launch" && game.launch?.response) {
        setResolution({ kind: "crisis", id: game.launch.response.crisisId });
      }
      if (action.type === "resolve_crisis") {
        const crisis = game.crises.find((item) => item.id === action.crisisId);
        if (crisis?.region) { setPanel("crises"); setCollapsed(false); setShowDossier(false); }
        if (!result.state.launch) setResolvedNote(crisis ? `Resolved: ${crisis.title}` : "Crisis resolved");
        setResolution(null);
        if (result.state.launch) setConsoleOpen(true);
      }
      if (action.type === "intervene_war" || action.type === "intervene_standoff") {
        const war = result.state.wars.find((item) => item.active && playerInWar(result.state, item));
        if (war) setResolution({ kind: "war", id: war.id });
      }
      if (action.type === "negotiate_peace" || action.type === "open_peace_conference") {
        setResolution(null);
        desk.hide("war");
      }
      if (action.type === "confirm_peace_conference" || action.type === "ceasefire") {
        setResolvedNote("War concluded. Review the public opinion tally.");
        setResolution(null);
      }
      if (action.type === "respond_rebellion") {
        setRebellionId(null);
        setResolvedNote("Rebellion response applied.");
      }
      if (action.type === "issue_decree") setResolvedNote("Order issued.");
      if (action.type === "reshuffle_cabinet") setResolvedNote("Cabinet reshuffle completed.");
      if (action.type === "start_focus") setResolvedNote("National focus underway.");
      if (action.type === "begin_ideology_transition") setResolvedNote("Regime transition started.");
      if (action.type === "hotline_choice") setResolvedNote("Hotline exchange recorded.");
      if (action.type === "propose_un_resolution") setResolvedNote("UN resolution tabled.");
      if (action.type === "vote_un_resolution") setResolvedNote(action.vote === "veto" ? "Veto cast in the Security Council." : "Council vote recorded.");
      if (action.type === "lobby_un") setResolvedNote("Permanent member lobbied.");
      if (action.type === "rally_un_assembly") setResolvedNote("General Assembly rally underway.");
      if (action.type === "deescalate_war") setResolvedNote("Diplomatic de-escalation recorded.");
      if (action.type === "domestic_war_response") setResolvedNote("Domestic wartime measures enacted.");
      if (action.type === "diplomacy" && (action.move === "sanction" || action.move === "condemn")) {
        setResolvedNote(action.move === "sanction" ? "Sanctions imposed." : "Formal condemnation issued.");
      }
    }
  }

  function readDispatch() {
    read(true);
    if(!game.paused) onChange({...game,paused:true});
  }

  function deployTo(locationId: string) {
    setResolution(null);
    setShowDossier(false);
    setSelectedId(locationId);
    setOrders([]);
  }

  const ticker = useMemo(
    () => game.news.filter((item) => item.channel !== "alert").slice(0, 12),
    [game.news],
  );
  const playerCrises = game.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved);
  const playerWars = game.wars.filter((war) => war.active && playerInWar(game, war));
  const playerRebellions = game.rebellions.filter((item) => item.active);
  const decisionCount =
    (dispatch?1:0) + playerCrises.length +
    playerWars.length +
    playerRebellions.length +
    (game.retaliationPending ? 1 : 0) +
    (game.player.removal ? 1 : 0) +
    (game.peaceConference ? 1 : 0) +
    (game.hotline ? 1 : 0) +
    (game.player.coupRisk >= 55 ? 1 : 0) +
    (game.un.resolutions.some((item) => item.pendingPlayerVote) ? 1 : 0);
  const unPending = game.un.resolutions.filter((item) => item.pendingPlayerVote).length;
  const menuKind = commandMenuKind(game);

  const launchPhase = game.launch?.phase ?? null;
  useEffect(() => {
    if (launchPhase) setConsoleOpen(true);
  }, [launchPhase]);

  useEffect(() => {
    if (!resolvedNote) return;
    const timeout = window.setTimeout(() => setResolvedNote(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [resolvedNote]);

  const hotlineId = game.hotline?.id ?? null;
  useEffect(() => {
    if (hotlineId && seenHotline.current !== hotlineId) {
      seenHotline.current = hotlineId;
      setCommandOpen(false);
    }
  }, [hotlineId]);

  function openLaunch(targetId: string, retaliation = false) {
    const result = applyAction(game, { type: "begin_launch", targetId, retaliation });
    if (result.error) setToast(result.error);
    else {
      onChange(result.state);
      setConsoleOpen(true);
    }
  }

  function openPanel(id: Panel) {
    setPanel(id);
    setCollapsed(false);
    setShowDossier(false);
    if (id === "military") setMilitaryTab("forces");
    requestAnimationFrame(() => {
      panelRef.current?.querySelector(".panel-body")?.scrollTo(0,0);
      if (window.matchMedia("(max-width: 850px)").matches) panelRef.current?.scrollIntoView({block:"start"});
    });
  }

  return (
    <div className="game-shell">
      <header className="topbar">
        <div className="brand-block">
          <svg className="state-seal" viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor"/>
            <circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" strokeDasharray="1 3"/>
            <path d="M24 4 29 19 44 24 29 29 24 44 19 29 4 24 19 19Z" fill="currentColor"/>
            <path d="M24 13 28 24 24 35 20 24Z" fill="#113342"/>
          </svg>
          <strong>Statecraft</strong>
          <span>{defs[game.player.nationId]?.name}</span>
          <span className="muted">{game.chronicle.argentinaOutcome==="restored"?"Nazi dictatorship · Alternate history":ideologyLabel(nationIdeology(game, game.player.nationId))}</span>
        </div>
        <div className="clock-block">
          <span className="date">{formatDate(game.date)}</span>
          <button
            className="pause" disabled={Boolean(game.launch)}
            title="Pause or resume the clock. Space does the same."
            onClick={() => onChange({ ...game, paused: !game.paused, pendingAutoPause: null })}
          >
            {game.paused ? "▶  Resume" : "Ⅱ  Pause"}
          </button>
          <div className="speeds">
            {([1, 2, 3, 4, 5] as Speed[]).map((speed) => (
              <button
                key={speed}
                aria-pressed={game.speed === speed}
                title={`Run the clock at ${speed} day${speed === 1 ? "" : "s"} pace. Key ${speed} does the same.`}
                onClick={() => onChange({ ...game, speed })}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>
        <div className="metrics">
          <Metric onClick={() => openPanel("crises")} label="Approval" value={player?.approval ?? 0} warn={(player?.approval ?? 0) < 30} hint="Public support. Below 30% starts removal from office." />
          <Metric onClick={() => openPanel("government")} label="Stability" value={player?.stability ?? 0} hint="Domestic order. Low stability makes crises more likely." />
          <Metric onClick={() => openPanel("domestic")} label="Economy" value={player?.economy ?? 0} hint="National economic health. Funds the treasury over time." />
          <Metric onClick={() => openPanel("domestic")} label="Treasury" value={player?.treasury ?? 0} raw hint="Cash available for policy, agencies, and strikes." />
          <Metric onClick={() => openPanel("diplomacy")} label="Tension" value={game.worldTension} warn={game.worldTension > 75} hint="Global crisis pressure. High tension raises war and nuclear risk." />
          <Metric onClick={() => openPanel("military")} label="DEFCON" value={game.player.defcon} raw hint="Strategic readiness. 1 is maximum alert. Nuclear release needs 2 or 1." />
        </div>
        <div className="top-actions">
          <button
            className={menuKind === "dictator_decree" ? "command-trigger decree" : "command-trigger"}
            title={
              menuKind === "dictator_decree"
                ? "Issue decrees that bypass institutional checks."
                : "Issue executive orders subject to legislative and judicial review."
            }
            onClick={() => setCommandOpen(true)}
          >
            {commandMenuLabel(menuKind)}
          </button>
          <details className="settings"><summary>Auto-pause</summary><div>
          <label>
            <input
              type="checkbox"
              title="Pause the clock when a serious crisis needs a decision."
              checked={game.autoPause.crises}
              onChange={(event) =>
                onChange({ ...game, autoPause: { ...game.autoPause, crises: event.target.checked } })
              }
            />
            Pause on crises
          </label>
          <label>
            <input
              type="checkbox"
              title="Pause the clock when a war involving your government starts."
              checked={game.autoPause.wars}
              onChange={(event) => onChange({ ...game, autoPause: { ...game.autoPause, wars: event.target.checked } })}
            />
            Pause on wars
          </label>
          <label>
            <input
              type="checkbox"
              title="Pause the clock on election day."
              checked={game.autoPause.elections}
              onChange={(event) =>
                onChange({ ...game, autoPause: { ...game.autoPause, elections: event.target.checked } })
              }
            />
            Pause on elections
          </label>
          <label><input type="checkbox" checked={game.autoPause.bills} onChange={event =>
            onChange({ ...game, autoPause: { ...game.autoPause, bills: event.target.checked } })}/>Pause on bills</label>
          <label><input type="checkbox" checked={!!game.autoPause.diplomacy}
            onChange={e => onChange({...game,autoPause:{...game.autoPause,diplomacy:e.target.checked}})}/>Pause on diplomatic requests</label>
          </div></details>
          <button aria-label={sound.enabled ? "Mute alerts" : "Enable alerts"} title={sound.enabled ? "Mute alerts" : "Enable alerts"} onClick={sound.toggle}>
            <Icon name={sound.enabled ? "on" : "off"}/>
          </button>
          <button onClick={() => setGuideOpen(!guideOpen)} aria-label="How to play">?</button>
          <button className="ghost" onClick={onExit}>
            Menu
          </button>
        </div>
      </header>

      {resolvedNote && (
        <div role="status" className="action-receipt">
          {resolvedNote}
          <button aria-label="Dismiss update" onClick={() => setResolvedNote(null)}>×</button>
        </div>
      )}
      <div className="priority-strip">
      {dispatch && <div className="banner story-alert">
        <strong>{dispatchTitle}</strong>
        <button onClick={readDispatch} disabled={!!game.launch}>
          Read dispatch · {dispatch.due-game.dayIndex}d</button>
      </div>}
      {game.chronicle.plot && <div className="banner">
        {nationName(game,game.chronicle.plot.target)} · {game.chronicle.plot.phase==="ordered"?"Sealed order":"Inquiry"} · {game.chronicle.plot.due-game.dayIndex}d
        <button onClick={()=>desk.focus("signals")}>Open Signals</button>
      </div>}
      {inquiry && (collapsed || panel !== "crises") && <div className="banner danger">
        <span>{nationName(game,inquiry.victim)} · {inquiry.fatal ? "Assassination" : "Attempt on the leader"} · {inquiry.due-game.dayIndex}d</span>
        <button onClick={() => {
          setPanel("crises"); setCollapsed(false); setShowDossier(false);
          requestAnimationFrame(() => panelRef.current?.scrollIntoView({block:"nearest"}));
        }}>Open inquiry</button>
      </div>}
      {request && (collapsed || (panel !== "diplomacy" && panel !== "crises")) &&
        <Incoming key={request.id} game={game} act={act} expand={()=>openPanel("diplomacy")}/>}
      {!bill && debate && !debate.stance && (collapsed || panel !== "bills") && <div className="banner bill-alert">
        <span>{debate.chamber} · <strong>{debate.title}</strong> · Vote in {Math.max(0, debate.deadline - game.dayIndex)}d</span>
        <button onClick={() => openPanel("bills")}>Lobby vote →</button>
      </div>}
      {bill && <div className="banner bill-alert">
        <span>{bill.chamber} · <strong>{bill.title} Bill</strong> · {bill.deadline - game.dayIndex} days to act</span>
        <button onClick={() => {
          setPanel("bills");
          setCollapsed(false);
          setShowDossier(false);
          requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "nearest" }));
        }}>Review bill →</button>
      </div>}
      {guideOpen && (
        <div className="guide-strip">
          <strong>How to play</strong>
          <span>Space pauses. Keys 1–5 set speed. A red number marks a tab that needs a decision. Click a red alert pill or map marker to resolve a crisis or war. Click land for a command wheel. Drag your formation badge to deploy the stack, or click it to split the group. Drop on water to cancel. Crossed swords open a front. Keep approval at 30% or higher and win the next election.</span>
          <button onClick={() => setGuideOpen(false)}>Dismiss</button>
        </div>
      )}
      {(playerCrises.length > 0 || playerWars.length > 0 || playerRebellions.length > 0 || game.peaceConference) && (
        <div className="alert-rail">
          <span className="alert-label">Needs decision</span>

          {playerCrises.map((crisis) => (
            <button key={crisis.id} className="alert-pill" onClick={() => setResolution({ kind: "crisis", id: crisis.id })}>
              {crisis.title}
            </button>
          ))}
          {playerWars.map((war) => (
            <button key={war.id} className="alert-pill war" onClick={() => setResolution({ kind: "war", id: war.id })}>
              {nationName(game, war.attackerId)} vs {nationName(game, war.defenderId)} · {Math.floor(Math.abs(war.front ?? 0))}% advance
            </button>
          ))}
          {playerRebellions.map((rebellion) => (
            <button key={rebellion.id} className="alert-pill rebellion" onClick={() => setRebellionId(rebellion.id)}>
              Rebellion: {nationName(game, rebellion.nationId)}
            </button>
          ))}
        </div>
      )}
      {game.paused && !game.gameOver && (
        <div className="banner" role="status">
          Paused: {game.pendingAutoPause && game.pendingAutoPause !== dispatchTitle && game.pendingAutoPause !== bill?.title + " Bill"
            ? game.pendingAutoPause
            : game.peaceConference
              ? "Peace conference"
              : game.postWarTally
                ? "Post-war public opinion tally"
                : game.hotline
                  ? "Hotline call"
                  : game.launch
                    ? "Launch authorization"
                    : game.foreignOffice.pending
                      ? "Diplomatic request"
                      : "Clock paused"}
          {game.pendingAutoPause && <button onClick={() => onChange({ ...game, pendingAutoPause: null })}>Dismiss</button>}
        </div>
      )}
      {tensionStatus(game) && (
        <div className="banner danger" role="status">
          {tensionStatus(game)}
        </div>
      )}
      {game.launch && !consoleOpen && (
        <div className="banner">
          Launch authorization is still open.
          <button onClick={() => setConsoleOpen(true)}>Return to console</button>
        </div>
      )}
      {game.strikes.some((strike) => strike.status === "inbound") && (
        <div className="banner danger">
          Inbound or outgoing strike tracks are live. Pause holds the trajectories.
        </div>
      )}
      {game.retaliationPending && !game.launch?.retaliation && (
        <div className="banner danger">
          Nuclear retaliation decision: authorize a response or withhold the launch.
          <span className="row">
            <button onClick={() => openLaunch(game.retaliationPending!.attackerId, true)}>Authorize retaliation</button>
            <button onClick={() => act({ type: "decline_retaliation" })}>Withhold</button>
          </span>
        </div>
      )}
      {game.player.removal && (
        <div className="banner danger">
          {game.player.removal.label}: {game.player.removal.daysLeft} days to recover approval or consolidate control.
        </div>
      )}
      {game.player.ideologyTransition && (
        <div className="banner">
          Regime transition to {ideologyLabel(game.player.ideologyTransition.target)}: {game.player.ideologyTransition.daysLeft} days remaining.
        </div>
      )}
      {game.player.coupRisk >= 55 && (
        <div className="banner danger">
          Cabinet loyalty is thin. Coup risk {Math.round(game.player.coupRisk)}.
          <button onClick={() => openPanel("cabinet")}>Open cabinet</button>
        </div>
      )}

      </div>
          <div className="command-layout">
          <nav className="tabs" aria-label="Departments">
            {PANELS.map((item) => (
              <button
                key={item.id}
                className={!collapsed && panel === item.id ? "active" : ""}
                title={item.hint}
                aria-pressed={!collapsed && panel === item.id}
                onClick={() => {
                  setCollapsed(item.id === panel && !collapsed);
                  setPanel(item.id);
                  if (window.matchMedia("(max-width: 850px)").matches) {
                    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "start" }));
                  }
                  setShowDossier(false);
                }}
              >
                <Icon name={item.id}/>{item.label}
                {item.id === "diplomacy" && request && <b className="badge">1</b>}
                {item.id === "bills" && (bill || debate) && <b className="badge">1</b>}
                {item.id === "crises" && decisionCount > 0 && <b className="badge">{decisionCount}</b>}
                {item.id === "un" && unPending > 0 && <b className="badge">{unPending}</b>}
              </button>
            ))}
          </nav>
      <div className={collapsed ? "main-grid collapsed" : "main-grid"}>
        <aside ref={panelRef} className="left-panel">
          <header className="panel-title">
            <h2>{panel === "crises" ? "Situation room" : panel === "bills" ? "Legislation" : PANELS.find(p => p.id === panel)?.label}</h2>
            <button className="ghost" aria-label="Collapse panel" onClick={() => setCollapsed(true)}>‹</button>
          </header>
          <div className="panel-body" key={panel}>
            {panel === "crises" && inquiry && <Inquiry game={game} act={act}/>}
            {!collapsed && (panel === "crises" || panel === "diplomacy") && request && <Incoming key={request.id} game={game} act={act}/>}
            {(panel === "crises" || panel === "bills") && <RecordBook game={game}/>}
            {panel === "bills" && <BillDesk game={game} act={act}/>}
            {panel === "crises" && <Coverage game={game}/>}
            {panel === "crises" && <Briefing game={game} act={act} open={openPanel}/>}
            {panel === "crises" && (
              <CrisesPanel game={game} onOpen={setResolution} onAct={act} onOpenRebellion={setRebellionId} />
            )}
            {panel === "un" && <UnPanel game={game} selectedId={selectedId} onAct={act} />}
            {panel === "domestic" && <DomesticPanel game={game} onAct={act} onChange={onChange} />}
            {panel === "agencies" && <AgenciesPanel game={game} onAct={act} />}
            {panel === "military" && (
              <div className="stack">
                <div className="subtabs">
                  {(
                    [
                      ["forces", "Forces"],
                      ["bases", "Bases"],
                      ["spending", "Spending"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} className={militaryTab === id ? "active" : ""} onClick={() => setMilitaryTab(id)}>
                      {label}
                    </button>
                  ))}
                </div>
                {militaryTab === "forces" && (
                  <MilitaryPanel
                    game={game}
                    onAct={act}
                    selectedId={selectedId}
                    onLaunch={openLaunch}
                    onOpenRebellion={setRebellionId}
                  />
                )}
                {militaryTab === "bases" && <BasesPanel game={game} onAct={act} selectedId={selectedId} />}
                {militaryTab === "spending" && <ModernizationPanel game={game} onAct={act} />}
              </div>
            )}
            {panel === "intel" && (
              <div className="stack">
                <div className="subtabs">
                  {(
                    [
                      ["networks", "Networks"],
                      ["tech", "Technology"],
                      ["blackops", "Black Ops"],
                    ] as const
                  ).map(([id, label]) => (
                    <button key={id} className={intelTab === id ? "active" : ""} onClick={() => setIntelTab(id)}>
                      {label}
                    </button>
                  ))}
                </div>
                {intelTab === "networks" && <IntelPanel game={game} onAct={act} selectedId={selectedId} />}
                {intelTab === "tech" && <TechPanel game={game} onAct={act} selectedId={selectedId} />}
                {intelTab === "blackops" && <BlackOpsPanel game={game} onAct={act} selectedId={selectedId} />}
              </div>
            )}
            {panel === "diplomacy" && <DiplomacyPanel game={game} onAct={act} selectedId={selectedId} select={id => {setSelectedId(id);setShowDossier(false);}} />}
            {panel === "government" && <GovernmentPanel game={game} onAct={act} />}
            {panel === "cabinet" && <CabinetPanel game={game} onAct={act} />}
            {panel === "focus" && <FocusTreePanel game={game} onAct={act} />}
            {panel === "power" && <PowerPanel game={game} onAct={act} />}
          </div>
        </aside>

        <section className="map-stage">
          <CommandDock game={game} rooms={desk}/>
          <div className="map-modes">
            {(
              [
                ["political", "Blocs"],
                ["crises", "Conflicts"],
                ["intel", "Intel"],
                ["relations", "Relations"],
                ["occupation", "Occupation"],
              ] as [MapMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                className={mode === id ? "active" : ""}
                title={
                  id === "political"
                    ? "Color countries by alliance bloc."
                    : id === "crises"
                      ? "Highlight countries with open crises or wars."
                      : id === "intel"
                        ? "Show how much intelligence coverage you have."
                        : id === "relations"
                          ? "Color countries by relations with your government."
                          : "Show occupied territories by local popularity and resistance."
                }
                onClick={() => setMode(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="dossier-toggle" onClick={() => setShowDossier(!showDossier)}>
            {showDossier ? "Close dossier" : (selectedId ? defs[selectedId]?.short : fallbackName) + " dossier →"}
          </button>
          <WorldMap
            game={game}
            mode={mode}
            selectedId={selectedId}
            clock={clock.current}
            orders={orders}
            choose={ids => { setOrders(ids); setShowDossier(false); }}
            order={(ids, locationId, direct) => {
              act({type:"order_group", unitIds:ids, locationId});
              setSelectedId(locationId);
              setOrders(direct ? null : []);
              setShowDossier(false);
            }}
            onMapAction={(key,id)=>{
              const home=game.player.nationId;
              setSelectedId(id);
              setShowDossier(false);
              if (key==="brief") openPanel("crises");
              if (key==="government") openPanel("government");
              if (key==="budget") openPanel("domestic");
              if (key==="works" || key==="signals") desk.focus(key);
              if (key==="war") {
                const front=playerWars.find(w=>[w.attackerId,w.defenderId,w.theaterId].includes(id));
                if(front) desk.openFront(front.id);
                else desk.focus("war");
              }
              if (key==="talk") act({type:"diplomacy",targetId:id,move:"improve"});
              if (key==="establish") {
                const agent=defs[home].agencies.find(a=>a.role==="foreign_intel");
                if (agent) act({type:"assign_network",targetId:id,agencyId:agent.id});
              }
              if (key==="dispatch") {
                const u=game.units.find(u=>u.ownerId===home && u.type==="ground" && u.locationId===home && !u.transit && u.strength>=16);
                if(u) act({type:"order_group",unitIds:[u.id],locationId:id});
              }
            }}
            openWar={war => playerInWar(game,war) ? desk.openFront(war.id) : setResolution({ kind: "war", id: war.id })}
            onSelect={(nationId, name) => {
              setSelectedId(nationId);
              setShowDossier(true);
              setFallbackName(nationId ? null : name ?? null);
            }}
            onDispatch={readDispatch}
            onPeaceDistrict={(territoryId) => act({ type: "toggle_peace_district", territoryId })}
            onAlert={(nationId) => {
              setSelectedId(nationId);
              setShowDossier(false);
              const crisis =
                playerCrises.find((item) => item.nationId === nationId) ??
                game.crises.find((item) => item.nationId === nationId && !item.resolved);
              if (crisis) {
                setResolution({ kind: "crisis", id: crisis.id });
                return;
              }
              const war =
                playerWars.find((item) => item.attackerId === nationId || item.defenderId === nationId || item.theaterId === nationId) ??
                game.wars.find(
                  (item) =>
                    item.active &&
                    (item.attackerId === nationId || item.defenderId === nationId || item.theaterId === nationId),
                );
              if (war) {
                setResolution({ kind: "war", id: war.id });
                return;
              }
              const rebellion = game.rebellions.find((item) => item.active && item.nationId === nationId);
              if (rebellion) {
                setRebellionId(rebellion.id);
                return;
              }
              const standoff = game.standoffs.find(
                (item) => item.active && (item.aggressorId === nationId || item.targetId === nationId),
              );
              if (standoff) setResolution({ kind: "standoff", id: standoff.id });
            }}
          />
        </section>

        {showDossier && <aside className="right-panel">
          <button className="close-panel" onClick={() => setShowDossier(false)} aria-label="Close country dossier">×</button>
          <CountryDossier key={selectedId ?? fallbackName} game={game} selectedId={selectedId} fallbackName={fallbackName} onAct={act} onLaunch={openLaunch} />
        </aside>}
      </div>

      </div>
      <CommandRooms game={game} act={act} desk={desk} target={selectedId}
        resolve={id=>setResolution({kind:"war",id})} launch={openLaunch}/>
      <footer className="ticker">
        <span>WORLD NEWS</span>
        <div className="ticker-track">
          {ticker.map((item) => (
            <em key={item.id} className={item.tone}>
              {formatDate(item.date)} — {item.headline}
            </em>
          ))}
        </div>
      </footer>

      {game.peaceConference && !game.gameOver && <PeaceConferenceModal game={game} onAct={act} />}
      {game.postWarTally && !game.peaceConference && !game.gameOver && <PostWarTallyModal game={game} onAct={act} />}
      {rebellionId && !game.peaceConference && !game.postWarTally && !game.gameOver && (() => {
        const rebellion = game.rebellions.find((item) => item.id === rebellionId && item.active);
        if (!rebellion) return null;
        return <RebellionModal game={game} rebellion={rebellion} onAct={act} onClose={() => setRebellionId(null)} />;
      })()}

      {resolution && !game.launch && !game.gameOver && !game.peaceConference && !game.postWarTally && (
        <ResolutionDrawer
          game={game}
          target={resolution}
          selectedId={selectedId}
          onAct={act}
          onClose={() => setResolution(null)}
          onLaunch={(targetId) => {
            setResolution(null);
            openLaunch(targetId);
          }}
          onFront={id=>{setResolution(null);desk.openFront(id);}}
          onDeploy={deployTo}
        />
      )}

      {commandOpen && !game.hotline && !game.launch && (
        <CommandMenu game={game} selectedId={selectedId} onAct={act} onClose={() => setCommandOpen(false)} />
      )}

      {game.hotline && !game.gameOver && <HotlineDuel game={game} onAct={act} />}

      {game.launch && !game.gameOver && (
        <LaunchConsole visible={consoleOpen}
          game={game}
          onAct={act}
          onClose={() => setConsoleOpen(false)}
        />
      )}

      {dispatch && reading && !game.gameOver && !game.launch &&
        <StoryDesk key={dispatch.id} game={game} act={act} close={()=>read(false)}/>}
      {motion && !game.gameOver && <WarVote game={game} intent={motion.intent} close={()=>setMotion(null)}
        submit={mandate=>{setMotion(null);act({...motion.action,mandate});}}/>}
      {game.gameOver && (
        <div className="modal-backdrop">
          <div className="modal">
            <p className="eyebrow">Campaign ended</p>
            <h2>{game.gameOver.title}</h2>
            <ul>
              {game.gameOver.summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <button className="primary" onClick={onRestart}>
              New campaign
            </button>
          </div>
        </div>
      )}

      {toast && <div role="alert" className="toast">{toast}</div>}
    </div>
  );
}

function Metric({ onClick, label, value, warn, raw, hint }: { onClick: () => void; label: string; value: number; warn?: boolean; raw?: boolean; hint?: string }) {
  return (
    <button onClick={onClick} className={warn ? "metric warn" : "metric"} title={hint}>
      <span>{label}</span>
      <strong>{raw ? Math.round(value) : `${Math.round(value)}%`}</strong>
      {!raw && <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />}
    </button>
  );
}

function CrisesPanel({
  game,
  onOpen,
  onAct,
  onOpenRebellion,
}: {
  game: GameState;
  onOpen: (target: ResolutionTarget) => void;
  onAct: (action: GameAction) => void;
  onOpenRebellion: (rebellionId: string) => void;
}) {
  const playerCrises = game.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved);
  const worldCrises = game.crises.filter((crisis) => !crisis.playerFacing && !crisis.resolved);
  const playerWars = game.wars.filter((war) => war.active && playerInWar(game, war));
  const worldWars = game.wars.filter((war) => war.active && !playerInWar(game, war));
  const worldStandoffs = game.standoffs.filter(standoff => standoff.active);
  const playerRebellions = game.rebellions.filter((item) => item.active);
  const needsDecision = playerCrises.length + playerWars.length + playerRebellions.length;
  if (needsDecision === 0 && worldCrises.length === 0 && worldWars.length === 0 && worldStandoffs.length === 0) {
    return (
      <p className="muted">
        {game.paused
          ? "No crises or conflicts need a decision. The clock is paused. Explore the map and set opening policy."
          : "No crises or conflicts need a decision. The clock is running."}
      </p>
    );
  }
  return (
    <div className="stack">
      {needsDecision > 0 && <p className="section-label">Needs decision ({needsDecision})</p>}
      {playerRebellions.map((rebellion) => (
        <article key={rebellion.id} className="card decision-card">
          <header>
            <strong>Rebellion in {nationName(game, rebellion.nationId)}</strong>
            <span>Needs decision · {rebellion.days}d</span>
          </header>
          <p>Occupied territory is in revolt. Deploy a garrison, fund reconstruction, or negotiate concessions.</p>
          <button className="primary" onClick={() => onOpenRebellion(rebellion.id)}>
            Open rebellion response
          </button>
        </article>
      ))}
      {playerWars.map((war) => (
        <button key={war.id} className="situation-row" onClick={() => onOpen({kind:"war",id:war.id})}>
          <strong>{nationName(game,war.attackerId)} vs {nationName(game,war.defenderId)}</strong>
          <span>Day {war.days} · {war.front ? nationName(game,war.front>0 ? war.attackerId : war.defenderId)+" advancing "+ Math.round(Math.abs(war.front))+"%" : "Front holding"} →</span>
        </button>
      ))}
      {playerCrises.map((crisis) => (
        <article key={crisis.id} className="card decision-card">
          <header>
            <strong>{crisis.title}</strong>
            <span>Needs decision · {crisis.daysLeft}d</span>
          </header>
          <p>{crisis.body}</p>
          <button className="primary" title="Open the crisis resolution drawer." onClick={() => onOpen({ kind: "crisis", id: crisis.id })}>
            Open crisis resolution
          </button>
        </article>
      ))}
      {(worldWars.length > 0 || worldCrises.length > 0 || worldStandoffs.length > 0) && <p className="section-label">World conflicts</p>}
      {worldWars.map((war) => (
        <article key={war.id} className="card slim world-card">
          <button className="situation-row" onClick={() => onOpen({ kind: "war", id: war.id })}>
            <strong>{nationName(game, war.attackerId)} vs {nationName(game, war.defenderId)}</strong>
            <span>Day {war.days} · {Math.round(Math.abs(war.front ?? 0))}% advance →</span>
          </button>
          <details><summary>Join this war</summary><div className="row wrap">
            <button className="danger" onClick={() => onAct({ type: "intervene_war", warId: war.id, side: "defender" })}>
              Intervene / Enter War for {nationName(game, war.defenderId)}
            </button>
            <button className="danger" onClick={() => onAct({ type: "intervene_war", warId: war.id, side: "attacker" })}>
              Intervene / Enter War for {nationName(game, war.attackerId)}
            </button>
          </div></details>
        </article>
      ))}
      {worldStandoffs.map((standoff) => (
        <article key={standoff.id} className="card slim world-card">
          <p className="section-label">{standoff.cause ?? "Hostile standoff"} · Day {standoff.days}</p>
          <strong>{nationName(game, standoff.aggressorId)} vs {nationName(game, standoff.targetId)}</strong>
          <div className="intensity-label">Pressure <span>{Math.round(standoff.intensity)}%</span></div>
          <div className="bar intensity-bar"><i style={{ width: standoff.intensity + "%" }}/></div>
          <button onClick={() => onOpen({ kind: "standoff", id: standoff.id })}>Review standoff →</button>
        </article>
      ))}
      {worldCrises.map((crisis) => (
        <button key={crisis.id} className="situation-row" onClick={() => onOpen({kind:"crisis",id:crisis.id})}>
          <strong>{crisis.title}</strong><span>{nationName(game,crisis.nationId)} · {crisis.daysLeft}d →</span>
        </button>
      ))}
    </div>
  );
}

function DomesticPanel({
  game,
  onAct,
  onChange,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  onChange: (game: GameState) => void;
}) {
  const decisions = decisionsFor(game.era, game.player.nationId);
  const [page, setPage] = useState<"Budget" | "Policies" | "Decisions">("Budget");
  return (
    <div className="stack">
      <div className="subtabs">
        {(["Budget", "Policies", "Decisions"] as const).map(label =>
          <button key={label} aria-pressed={page === label} onClick={() => setPage(label)}>{label}</button>)}
      </div>
      {page === "Budget" && <BudgetWheel game={game} act={onAct}/>}
      {page === "Policies" && <PoliciesPanel game={game} act={onAct}/>}
      {page === "Decisions" && decisions.map((decision) => {
        const cool = game.player.cooldowns[decision.id] ?? 0;
        return (
          <article key={decision.id} className="card">
            <header>
              <strong>{decision.title}</strong>
              <span>{cool > 0 ? `${cool}d` : decision.category}</span>
            </header>
            <p>{decision.detail}</p>
            <button disabled={cool > 0} onClick={() => onAct({ type: "enact_decision", decisionId: decision.id })}>
              Enact
            </button>
          </article>
        );
      })}
      <button className="ghost" onClick={() => onChange({ ...game, paused: true })}>
        Hold the clock
      </button>
    </div>
  );
}

function AgenciesPanel({ game, onAct }: { game: GameState; onAct: (action: GameAction) => void }) {
  const agencies = defsOf(game)[game.player.nationId]?.agencies ?? [];
  const open = game.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved);
  return (
    <div className="stack">
      {agencies.map((agency) => (
        <article key={agency.id} className="card" title={`${agency.name}. ${ROLE_HINT[agency.role] ?? "National agency."}`}>
          <header>
            <strong>{agency.short}</strong>
            <span>{agency.role.replace("_", " ")}</span>
          </header>
          <p>{agency.name}</p>
          <p className="muted">{ROLE_HINT[agency.role] ?? "National agency."}</p>
          {open.flatMap((crisis) =>
            crisis.options
              .filter((option) => option.agencyId === agency.id)
              .map((option) => (
                <button
                  key={`${crisis.id}-${option.id}`}
                  onClick={() => onAct({ type: "resolve_crisis", crisisId: crisis.id, optionId: option.id })}
                >
                  {crisis.title}: {option.label}
                </button>
              )),
          )}
        </article>
      ))}
    </div>
  );
}

function MilitaryPanel({
  game,
  onAct,
  selectedId,
  onLaunch,
  onOpenRebellion,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  selectedId: string | null;
  onLaunch: (targetId: string) => void;
  onOpenRebellion: (rebellionId: string) => void;
}) {
  const units = game.units.filter((unit) => unit.ownerId === game.player.nationId);
  const wars = game.wars.filter((war) => war.active && playerInWar(game, war));
  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Strategic readiness</strong>
          <span>DEFCON {game.player.defcon}</span>
        </header>
        <div className="row">
          {([1, 2, 3, 4, 5] as const).map((level) => (
            <button
              key={level}
              className={game.player.defcon === level ? "active" : ""}
              title={`Set strategic readiness to DEFCON ${level}. 1 is maximum alert.`}
              onClick={() => onAct({ type: "set_defcon", defcon: level })}
            >
              {level}
            </button>
          ))}
        </div>
        <div className="row wrap">
          {(["ground", "naval", "air", "nuclear"] as UnitType[]).map((type) => (
            <button
              key={type}
              disabled={type === "nuclear" && !isNuclearPower(game, game.player.nationId)}
              title={
                type === "nuclear" && !isNuclearPower(game, game.player.nationId)
                  ? "A nuclear arsenal is required before strategic forces can be recruited."
                  : `Recruit a new ${type} unit. This spends treasury.`
              }
              onClick={() => onAct({ type: "recruit_unit", unitType: type })}
            >
              Recruit {type}
            </button>
          ))}
        </div>
        <button
          className="danger"
          disabled={!selectedId || selectedId === game.player.nationId}
          title="Open the strike authorization console against the selected country."
          onClick={() => selectedId && onLaunch(selectedId)}
        >
          Open launch console
        </button>
        <button
          title="Open a DEFCON hotline duel with the principal rival. High tension or a raised alert makes this more likely to matter."
          onClick={() => onAct({ type: "open_hotline" })}
        >
          Open DEFCON hotline
        </button>
        {selectedId && selectedId !== game.player.nationId && (
          <button
            className="danger"
            disabled={playerTruceWith(game, selectedId)}
            title={
              playerTruceWith(game, selectedId)
                ? "A truce is still in force."
                : "Review the grounds for war and seek authorization."
            }
            onClick={() => onAct({ type: "declare_war", targetId: selectedId })}
          >
            {playerTruceWith(game, selectedId)
              ? `Truce with ${nationName(game, selectedId)}`
              : `Present case against ${nationName(game, selectedId)}`}
          </button>
        )}
      </article>
      {game.occupations.filter((item) => item.occupierId === game.player.nationId).map((occupation) => (
        <article key={occupation.id} className="card">
          <header>
            <strong>{nationName(game, occupation.nationId)} occupation</strong>
            <span>Popularity {Math.round(occupation.popularity)}</span>
          </header>
          <p>Resistance {Math.round(occupation.resistance)} · Garrison {Math.round(occupation.garrison)}</p>
          <p className="muted">{occupationOutlook(occupation)}</p>
          {game.rebellions
            .filter((item) => item.active && item.occupationId === occupation.id)
            .map((rebellion) => (
              <button key={rebellion.id} className="danger" onClick={() => onOpenRebellion(rebellion.id)}>
                Respond to rebellion
              </button>
            ))}
        </article>
      ))}
      {wars.map((war) => (
        <article key={war.id} className="card">
          <header>
            <strong>
              War: {nationName(game, war.attackerId)} vs {nationName(game, war.defenderId)}
            </strong>
            <span>{war.days}d</span>
          </header>
          <button title="Open the peace conference for this war." onClick={() => onAct({ type: "open_peace_conference", warId: war.id })}>
            Open peace conference
          </button>
          <button title="Propose a ceasefire. The other side must be exhausted or relations must be less hostile." onClick={() => onAct({ type: "ceasefire", warId: war.id })}>
            Propose ceasefire
          </button>
        </article>
      ))}
      {units.map((unit) => (
        <article key={unit.id} className="card">
          <header>
            <strong>{unit.name}</strong>
            <span>
              {unit.type} · {Math.round(unit.strength)}
            </span>
          </header>
          <p>{unitStatus(game, unit)}</p>
          <div className="row">
            <button
              disabled={!selectedId || !!unit.transit || selectedId === unit.locationId}
              onClick={() => selectedId && onAct({ type: "deploy_unit", unitId: unit.id, locationId: selectedId })}
            >
              Deploy to selection
            </button>
            <button disabled={unit.locationId === unit.homeId} onClick={() => onAct({ type: "recall_unit", unitId: unit.id })}>Recall</button>
          </div>
        </article>
      ))}
    </div>
  );
}

function IntelPanel({
  game,
  onAct,
  selectedId,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  selectedId: string | null;
}) {
  const agencies = (defsOf(game)[game.player.nationId]?.agencies ?? []).filter(
    (agency) => agency.role === "foreign_intel" || agency.role === "signals" || agency.role === "military",
  );
  const networks = game.networks.filter((network) => network.ownerId === game.player.nationId);
  const target = selectedId && selectedId !== game.player.nationId ? selectedId : null;
  const level = networks.find(n=>n.targetId===target)?.coverage;
  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Foreign networks</strong>
          <span>{networks.length} active</span>
        </header>
        {target ? (
          <>
            <p>Target: {nationName(game, target)}</p>
            {level!==undefined && <small>Discovery risk · {Math.round(exposureRisk(level)*100)}% per foreign operation</small>}
            <div className="row wrap">
              {agencies.map((agency) => (
                <button key={agency.id} onClick={() => onAct({ type: "assign_network", targetId: target, agencyId: agency.id })}>
                  Assign {agency.short}
                </button>
              ))}
            </div>
            <div className="row wrap">
              {(["steal_intel", "sabotage", "influence", "counterintel"] as CovertOp[]).map((op) => (
                <button key={op} onClick={() => onAct({ type: "covert_op", targetId: target, op })}>
                  {op.replace("_", " ")}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="muted">Select a foreign country on the map to assign a network.</p>
        )}
        <button onClick={() => onAct({ type: "covert_op", targetId: game.player.nationId, op: "counterintel" })}>
          Run counterintelligence
        </button>
      </article>
      {networks.map((network) => (
        <article key={network.id} className="card">
          <header>
            <strong>{nationName(game, network.targetId)}</strong>
            <span>{Math.round(network.coverage)}%</span>
          </header>
          <div className="bar">
            <i style={{ width: `${network.coverage}%` }} />
          </div>
        </article>
      ))}
    </div>
  );
}

function DiplomacyPanel({
  select,
  game,
  onAct,
  selectedId,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
  selectedId: string | null;
  select: (id: string) => void;
}) {
  const nations = getNationDefs(game.era).filter((nation) => nation.id !== game.player.nationId);
  const target = selectedId && selectedId !== game.player.nationId ? selectedId : nations[0]?.id;
  if (!target) return <p className="muted">No foreign counterparts.</p>;
  const relation = getRelation(game, game.player.nationId, target);
  const moves: DiplomacyMove[] = [
    "improve",
    "praise",
    "insult",
    "condemn",
    "sanction",
    "lift_sanction",
    "non_aggression",
    "alliance",
    "break_alliance",
    "ultimatum",
  ];
  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>{nationName(game, target)}</strong>
          <span>Relation {relation}</span>
        </header>
        <select aria-label="Diplomatic counterpart" value={target} onChange={event => select(event.target.value)}>
          {nations.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
        {playerPuppets(game).length > 0 && (
          <article className="card">
            <header><strong>Client states</strong><span>{playerPuppets(game).length}</span></header>
            {playerPuppets(game).map((record) => {
              const tribute = puppetTributeValue(game, record.nationId);
              return (
                <div key={record.nationId} className="stack">
                  <button onClick={() => select(record.nationId)}>
                    {nationName(game, record.nationId)} · loyalty {Math.round(record.loyalty)} · {tribute.treasury.toFixed(1)} tribute
                  </button>
                  <div className="row wrap">
                    <button onClick={() => onAct({ type: "puppet_action", targetId: record.nationId, action: "call_to_arms" })}>Call to arms</button>
                    <button onClick={() => onAct({ type: "puppet_action", targetId: record.nationId, action: "invest_loyalty" })}>Invest</button>
                    <button onClick={() => onAct({ type: "puppet_action", targetId: record.nationId, action: "release" })}>Release</button>
                  </div>
                </div>
              );
            })}
          </article>
        )}
        <div className="row wrap">
          {moves.map((move) => (
            <button
              key={move}
              title={
                move === "improve"
                  ? "Spend political capital to improve relations."
                  : move === "sanction"
                    ? "Impose sanctions. Relations and the target economy fall."
                    : move === "lift_sanction"
                      ? "Lift existing sanctions."
                      : move === "alliance"
                        ? "Formalize an alliance if relations are strong enough."
                        : move === "break_alliance"
                          ? "Break a close alignment."
                          : "Issue an ultimatum and raise world tension."
              }
              onClick={() => onAct({ type: "diplomacy", targetId: target, move })}
            >
              {move.replace("_", " ")}
            </button>
          ))}
        </div>
      </article>
      <Support game={game} act={onAct} target={target}/>
    </div>
  );
}

function PowerPanel({ game, onAct }: { game: GameState; onAct: (action: GameAction) => void }) {
  const nation = game.nations[game.player.nationId];
  const moves: { id: PowerMove; label: string; detail: string }[] = [
    { id: "emergency_decree", label: "Emergency decree", detail: "Expand executive authority and trade away checks." },
    { id: "weaken_courts", label: "Weaken the courts", detail: "Reduce judicial independence." },
    { id: "weaken_parliament", label: "Weaken the legislature", detail: "Cut the chamber's ability to remove you." },
    { id: "state_media", label: "Direct state media", detail: "Increase narrative control and lower civil liberties." },
    { id: "suspend_elections", label: "Suspend elections", detail: "Requires authoritarian consolidation of 40 or more." },
    { id: "restore_elections", label: "Restore elections", detail: "Reopen the electoral calendar." },
    {
      id: "consolidate_regime",
      label: game.player.nationId === "deu" ? "Nationalist emergency regime" : "Consolidate dictatorship",
      detail: "A hard institutional break. Requires consolidation of 55 or more.",
    },
  ];
  return (
    <div className="stack">
      <article className="card">
        <header>
          <strong>Institutions and mandate</strong>
          <span>{formatDate(game.player.nextElection)}</span>
        </header>
        <p>Approval {Math.round(nation?.approval ?? 0)} · Elite support {Math.round(nation?.legislativeSupport ?? 0)}</p>
        <p>Checks {Math.round(nation?.institutionalIndependence ?? 0)} · Courts {Math.round(game.player.judiciary)}</p>
        <p>Consolidation {Math.round(game.player.authoritarian)} · Press control {Math.round(game.player.pressControl)}</p>
        <p>{game.player.electionsSuspended ? "Elections suspended" : "Next contest scheduled"}</p>
        {game.player.removal && <p className="warn-text">{game.player.removal.label} is underway.</p>}
      </article>
      {moves.map((move) => (
        <article key={move.id} className="card">
          <header>
            <strong>{move.label}</strong>
          </header>
          <p>{move.detail}</p>
          <button onClick={() => onAct({ type: "power", move: move.id })}>Execute</button>
        </article>
      ))}
    </div>
  );
}
