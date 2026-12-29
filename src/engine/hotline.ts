import { clamp } from "./calendar";
import { legalProfileFor } from "./aiDiplomacy";
import { moveUnit } from "./fronts";
import { nationIdeology } from "./ideology";
import { finishWar } from "./military";
import { concludeCeasefireWithTally } from "./peace-conference";
import { adjustRelation, allocId, getRelation, nationName, pushNews } from "./state";
import type {
  DefconLevel,
  GameState,
  HotlineChoice,
  HotlineDecision,
  HotlineDelta,
  HotlineDuel,
  HotlineLine,
  HotlineProposal,
  HotlineProposalKind,
} from "./types";

const HOTLINE_DAYS = 4;
const HOTLINE_COOLDOWN = 18;
const HOTLINE_REPEAT_COOLDOWN = 28;

export const HOTLINE_PROPOSALS: { id: HotlineProposalKind; label: string; detail: string }[] = [
  {
    id: "mutual_stand_down",
    label: "Mutual DEFCON stand-down",
    detail: "Both governments lower strategic alert by one step and pause nuclear readiness.",
  },
  {
    id: "pull_back_formations",
    label: "Pull back formations",
    detail: "Withdraw forward formations from the flashpoint and return them to home soil.",
  },
  {
    id: "ceasefire",
    label: "Immediate ceasefire",
    detail: "Freeze active fighting and stand down crisis alerts on both sides.",
  },
  {
    id: "remove_forward_assets",
    label: "Remove forward missiles and bases",
    detail: "Close forward missile, radar, and expeditionary bases that feed the crisis.",
  },
  {
    id: "verification",
    label: "Verification and intel de-escalation",
    detail: "Open a verification channel, share posture data, and cool covert pressure.",
  },
  {
    id: "lift_sanctions",
    label: "Lift mutual sanctions",
    detail: "Remove reciprocal sanctions and reopen a narrow trade channel.",
  },
  {
    id: "demilitarize_frontier",
    label: "Demilitarize the frontier",
    detail: "Pull combat formations off the shared border and freeze local alerts.",
  },
  {
    id: "red_line",
    label: "Red-line ultimatum",
    detail: "Demand a stand-down under threat of further alert, mobilization, or diplomatic rupture.",
  },
];

export const HOTLINE_COUNTER_TERMS = HOTLINE_PROPOSALS.filter((item) => item.id !== "red_line");

export function hotlineRejectRisk(kind: HotlineProposalKind): {
  defcon: boolean;
  tension: number;
  summary: string;
} {
  if (kind === "red_line") {
    return { defcon: true, tension: 6, summary: "Rejecting this ultimatum can raise DEFCON and world tension." };
  }
  if (kind === "remove_forward_assets" || kind === "ceasefire") {
    return { defcon: true, tension: 4, summary: "A rejection can lift strategic alert and add tension." };
  }
  if (kind === "pull_back_formations" || kind === "demilitarize_frontier") {
    return { defcon: false, tension: 3, summary: "Rejection raises tension without an automatic DEFCON jump." };
  }
  return { defcon: false, tension: 1, summary: "A mild de-escalation offer can be declined with only a small tension rise." };
}

export function rivalForHotline(state: GameState): string {
  const playerId = state.player.nationId;
  if (playerId === "usa") return state.nations.rus ? "rus" : "chn";
  if (playerId === "rus") return "usa";
  if (playerId === "chn") return "usa";
  if (playerId === "gbr" || playerId === "can" || playerId === "deu") return state.nations.rus ? "rus" : "chn";
  return "usa";
}

export function nationDefcon(state: GameState, nationId: string): DefconLevel {
  if (nationId === state.player.nationId) return state.player.defcon;
  return state.nationDefcon[nationId] ?? 5;
}

export function setNationDefcon(state: GameState, nationId: string, level: DefconLevel): void {
  state.nationDefcon[nationId] = level;
  if (nationId === state.player.nationId) state.player.defcon = level;
}

function shiftDefcon(level: DefconLevel, delta: number): DefconLevel {
  return clamp(level + delta, 1, 5) as DefconLevel;
}

function proposalCopy(kind: HotlineProposalKind): { label: string; detail: string } {
  return HOTLINE_PROPOSALS.find((item) => item.id === kind) ?? { label: kind, detail: "" };
}

function makeProposal(state: GameState, kind: HotlineProposalKind, fromId: string, toId: string): HotlineProposal {
  const copy = proposalCopy(kind);
  return {
    id: allocId(state, "offer"),
    kind,
    fromId,
    toId,
    label: copy.label,
    detail: copy.detail,
    terms: termsFor(kind, nationName(state, fromId), nationName(state, toId)),
  };
}

function termsFor(kind: HotlineProposalKind, fromName: string, toName: string): string[] {
  if (kind === "mutual_stand_down") return [`${fromName} lowers DEFCON`, `${toName} lowers DEFCON`, "Nuclear readiness eases"];
  if (kind === "pull_back_formations") return [`${fromName} recalls forward formations`, `${toName} recalls forward formations`];
  if (kind === "ceasefire") return ["Active fighting freezes", "Crisis intensity falls"];
  if (kind === "remove_forward_assets") return ["Forward bases close", "Missile and radar outposts stand down"];
  if (kind === "verification") return ["Inspectors exchange posture data", "Covert pressure cools"];
  if (kind === "lift_sanctions") return ["Mutual sanctions lift", "A narrow trade channel reopens"];
  if (kind === "demilitarize_frontier") return ["Combat formations leave the frontier", "Local alerts freeze"];
  return [`${toName} must reverse its alert`, `${fromName} holds a red line`];
}

function addLine(state: GameState, duel: HotlineDuel, speaker: HotlineLine["speaker"], text: string, deltas: HotlineDelta[] = []): void {
  duel.transcript.unshift({
    id: allocId(state, "hline"),
    speaker,
    text,
    deltas,
  });
  duel.transcript = duel.transcript.slice(0, 16);
  duel.lastExchange = text;
}

export function openHotline(state: GameState, counterpartId?: string, initiatedBy: "player" | "rival" = "player"): string | null {
  if (state.hotline && !state.hotline.settled) return "A hotline duel is already open.";
  if (state.hotline?.settled) state.hotline = null;
  if (state.gameOver) return "The campaign has ended.";
  const rivalId = counterpartId && state.nations[counterpartId] ? counterpartId : rivalForHotline(state);
  if (rivalId === state.player.nationId || !state.nations[rivalId]) return "No counterpart is available.";
  const playerDefcon = state.player.defcon;
  const rivalDefcon = nationDefcon(state, rivalId);
  const rivalName = nationName(state, rivalId);
  state.hotline = {
    id: allocId(state, "hotline"),
    counterpartId: rivalId,
    openedOn: { ...state.date },
    daysLeft: HOTLINE_DAYS,
    stage: 1,
    playerDefcon,
    rivalDefcon,
    lastExchange: `${rivalName} is on the line. Strategic forces are watching the exchange.`,
    initiatedBy,
    transcript: [],
    pendingProposal: null,
    awaitingPlayer: initiatedBy === "rival",
    pickingCounter: false,
    settled: false,
  };
  const duel = state.hotline;
  addLine(
    state,
    duel,
    "system",
    initiatedBy === "rival"
      ? `${rivalName} opens the hotline with a concrete crisis offer.`
      : `Hotline opens with ${rivalName}. Send a concrete proposal.`,
  );
  if (initiatedBy === "rival") {
    const kind = rivalOpeningProposal(state, rivalId);
    duel.pendingProposal = makeProposal(state, kind, rivalId, state.player.nationId);
    addLine(state, duel, "rival", `${rivalName} proposes: ${duel.pendingProposal.label}. ${duel.pendingProposal.detail}`);
    state.player.lastHotlineKinds = [...(state.player.lastHotlineKinds ?? []), kind].slice(-4);
  }
  state.player.lastHotlineDay = state.dayIndex;
  state.paused = true;
  state.pendingAutoPause = initiatedBy === "rival" ? "Hotline call" : "Hotline channel open";
  pushNews(
    state,
    initiatedBy === "rival"
      ? `${rivalName} opens the DEFCON hotline with an off-ramp.`
      : `Hotline opens between ${nationName(state, state.player.nationId)} and ${rivalName}.`,
    "crisis",
    "alert",
  );
  return null;
}

function rivalOpeningProposal(state: GameState, rivalId: string): HotlineProposalKind {
  const recent = state.player.lastHotlineKinds ?? [];
  const war = state.wars.find(
    (item) =>
      item.active &&
      ((item.attackerId === state.player.nationId && item.defenderId === rivalId) ||
        (item.attackerId === rivalId && item.defenderId === state.player.nationId)),
  );
  const sanctioned =
    Boolean(state.sanctions[state.player.nationId]?.includes(rivalId)) ||
    Boolean(state.sanctions[rivalId]?.includes(state.player.nationId));
  const candidates: HotlineProposalKind[] = [];
  if (war) candidates.push("ceasefire", "pull_back_formations", "demilitarize_frontier");
  if (state.bases.some((base) => base.ownerId === rivalId && base.hostId !== rivalId) || state.player.defcon <= 2) {
    candidates.push("remove_forward_assets");
  }
  if (nationDefcon(state, rivalId) <= 3 || state.player.defcon <= 3) candidates.push("mutual_stand_down");
  if (sanctioned) candidates.push("lift_sanctions");
  candidates.push("verification", "pull_back_formations", "mutual_stand_down", "demilitarize_frontier");
  const unused = candidates.filter((kind) => !recent.slice(-2).includes(kind));
  return unused[0] ?? candidates[state.dayIndex % candidates.length] ?? "mutual_stand_down";
}

export function maybeOpenHotline(state: GameState): void {
  if (state.hotline || state.gameOver || state.launch) return;
  const lastKind = state.player.lastHotlineKinds?.at(-1);
  const cooldown = lastKind === "verification" ? HOTLINE_REPEAT_COOLDOWN : HOTLINE_COOLDOWN;
  if (state.dayIndex - (state.player.lastHotlineDay ?? -999) < cooldown) return;
  const rivalId = rivalForHotline(state);
  const rivalAlert = nationDefcon(state, rivalId);
  const missileCrisis = state.crises.some((crisis) => !crisis.resolved && (crisis.templateId === "missile" || crisis.templateId === "nuclear"));
  const standoff = state.standoffs.some(
    (item) => item.active && [item.aggressorId, item.targetId].includes(state.player.nationId) && item.intensity >= 40,
  );
  const tense =
    state.worldTension >= 72 ||
    state.player.defcon <= 3 ||
    rivalAlert <= 3 ||
    missileCrisis ||
    standoff;
  if (!tense) return;
  openHotline(state, rivalId, "rival");
}

export function tickHotline(state: GameState): void {
  const duel = state.hotline;
  if (!duel || state.gameOver) return;
  if (duel.settled) return;
  duel.daysLeft -= 1;
  if (duel.daysLeft > 0) return;
  const deltas = applyEscalation(state, duel, "The hotline closes without a settlement.", "red_line");
  addLine(state, duel, "system", "The hotline closes without a settlement. Strategic alert rises.", deltas);
  pushNews(state, "The hotline closes without a settlement. Strategic alert rises.", "crisis");
  state.hotline = null;
  if (state.autoPause.crises) state.pendingAutoPause = "Hotline expired";
}

export function proposeHotline(state: GameState, kind: HotlineProposalKind): string | null {
  const duel = state.hotline;
  if (!duel) return "No hotline duel is open.";
  if (duel.settled) return "The hotline exchange is already settled.";
  if (duel.awaitingPlayer && duel.pendingProposal && !duel.pickingCounter) return "Answer the incoming proposal first.";
  const proposal = makeProposal(state, kind, state.player.nationId, duel.counterpartId);
  duel.pendingProposal = proposal;
  duel.pickingCounter = false;
  duel.stage += 1;
  addLine(state, duel, "player", `You propose: ${proposal.label}. ${proposal.detail}`);
  const evaluation = evaluateProposal(state, duel, proposal);
  const alreadyCountered = duel.transcript.some((line) => /counters with/i.test(line.text));
  if (evaluation.decision === "accept" || (evaluation.decision === "counter" && alreadyCountered && evaluation.score >= 46)) {
    const deltas = executeProposal(state, duel, proposal, true);
    addLine(state, duel, "rival", `${nationName(state, duel.counterpartId)} accepts. Reciprocal orders go out immediately.`, deltas);
    settleHotline(state, `${nationName(state, duel.counterpartId)} accepts the hotline proposal.`, proposal.kind);
    return null;
  }
  if (evaluation.decision === "counter" && !alreadyCountered) {
    const counter = makeProposal(state, evaluation.counterKind, duel.counterpartId, state.player.nationId);
    duel.pendingProposal = counter;
    duel.awaitingPlayer = true;
    addLine(
      state,
      duel,
      "rival",
      `${nationName(state, duel.counterpartId)} counters with ${counter.label}. ${evaluation.reason}`,
    );
    return null;
  }
  const deltas = applyEscalation(state, duel, evaluation.reason, proposal.kind);
  addLine(state, duel, "rival", `${nationName(state, duel.counterpartId)} rejects the offer. ${evaluation.reason}`, deltas);
  duel.pendingProposal = null;
  duel.awaitingPlayer = false;
  return null;
}

export function respondHotline(state: GameState, decision: HotlineDecision): string | null {
  const duel = state.hotline;
  if (!duel) return "No hotline duel is open.";
  if (duel.settled) return "The hotline exchange is already settled.";
  const proposal = duel.pendingProposal;
  if (!proposal) return "No hotline proposal is waiting.";
  if (decision === "accept") {
    const deltas = executeProposal(state, duel, proposal, proposal.fromId !== state.player.nationId);
    addLine(state, duel, "player", `You accept ${proposal.label}. Both sides carry out the terms.`, deltas);
    settleHotline(state, "Hotline terms are accepted and executed.", proposal.kind);
    return null;
  }
  if (decision === "counter") {
    duel.pickingCounter = true;
    duel.awaitingPlayer = false;
    addLine(state, duel, "player", `You prepare a counter-offer to ${proposal.label}. Choose the terms.`);
    return null;
  }
  const deltas = applyEscalation(state, duel, "The incoming offer is declined.", proposal.kind);
  addLine(state, duel, "player", `You reject ${proposal.label}.`, deltas);
  duel.pendingProposal = null;
  duel.awaitingPlayer = false;
  duel.pickingCounter = false;
  return null;
}

export function closeHotlineChannel(state: GameState): string | null {
  const duel = state.hotline;
  if (!duel) return "No hotline duel is open.";
  if (!duel.settled && duel.transcript.length <= 1) {
    const deltas = applyEscalation(state, duel, "The channel is closed without a proposal.", "red_line");
    addLine(state, duel, "system", "The hotline closes without a settlement. Strategic alert rises.", deltas);
  }
  state.hotline = null;
  state.pendingAutoPause = null;
  return null;
}

export function resolveHotline(state: GameState, choice: HotlineChoice): string | null {
  const mapped: Record<HotlineChoice, HotlineProposalKind | "raise" | "hold"> = {
    reassure: "mutual_stand_down",
    offer_talks: "verification",
    demand: "pull_back_formations",
    raise_alert: "raise",
    threaten: "red_line",
    stand_firm: "hold",
  };
  const next = mapped[choice];
  if (next === "raise") {
    const duel = state.hotline;
    if (!duel) return "No hotline duel is open.";
    const deltas = applyEscalation(state, duel, "You raise readiness.", "red_line");
    addLine(state, duel, "player", "You raise strategic readiness. The other side matches the alert.", deltas);
    return null;
  }
  if (next === "hold") {
    const duel = state.hotline;
    if (!duel) return "No hotline duel is open.";
    addLine(state, duel, "player", "You stand firm and keep the channel open.");
    return null;
  }
  if (state.hotline?.awaitingPlayer) return respondHotline(state, choice === "reassure" || choice === "offer_talks" ? "accept" : "reject");
  return proposeHotline(state, next);
}

export function evaluateProposal(
  state: GameState,
  duel: HotlineDuel,
  proposal: HotlineProposal,
): { decision: "accept" | "counter" | "reject"; counterKind: HotlineProposalKind; reason: string; score: number } {
  const rivalId = duel.counterpartId;
  const playerId = state.player.nationId;
  const rival = state.nations[rivalId];
  const player = state.nations[playerId];
  const profile = legalProfileFor(state, rivalId);
  const ideology = nationIdeology(state, rivalId);
  const relation = getRelation(state, rivalId, playerId);
  let score = 42;
  score += (rival?.warExhaustion ?? 0) * 0.28;
  score -= (player?.warExhaustion ?? 0) * 0.08;
  score += ((player?.military ?? 40) - (rival?.military ?? 40)) * 0.35;
  score += (6 - state.player.defcon) * 4;
  score += (6 - nationDefcon(state, rivalId)) * 3;
  score += relation * 0.12;
  score += profile.mediationWeight * 16;
  score -= profile.militaryEscalation * 14;
  if (profile.doctrine === "neutrality_humanitarian") score += 8;
  if (profile.doctrine === "constitutional_war_powers") score += 4;
  if (profile.doctrine === "autocratic_decree") score -= 6;
  if (ideology === "liberal_democracy") score += 5;
  if (ideology === "military_junta" || ideology === "nationalist_autocracy") score -= 7;
  if (ideology === "communist_state" && proposal.kind === "verification") score -= 4;
  if (proposal.kind === "mutual_stand_down" || proposal.kind === "verification" || proposal.kind === "lift_sanctions") score += 8;
  if (proposal.kind === "demilitarize_frontier") score += 5;
  if (proposal.kind === "ceasefire") score += (rival?.warExhaustion ?? 0) > 40 ? 10 : -2;
  if (proposal.kind === "remove_forward_assets") score -= 4;
  if (proposal.kind === "red_line") score -= 16;
  if (proposal.fromId === rivalId) score += 10;

  const counterKind = counterKindFor(proposal.kind);
  if (score >= 58) {
    return { decision: "accept", counterKind, reason: "The balance of risk favors a reciprocal stand-down.", score };
  }
  if (score >= 38) {
    return {
      decision: "counter",
      counterKind,
      reason: `${nationName(state, rivalId)} will move only on reciprocal terms.`,
      score,
    };
  }
  return {
    decision: "reject",
    counterKind,
    reason: `${legalProfileFor(state, rivalId).label} and the current military balance argue against concession.`,
    score,
  };
}

function counterKindFor(kind: HotlineProposalKind): HotlineProposalKind {
  if (kind === "red_line") return "mutual_stand_down";
  if (kind === "remove_forward_assets") return "verification";
  if (kind === "ceasefire") return "pull_back_formations";
  if (kind === "pull_back_formations") return "mutual_stand_down";
  if (kind === "verification") return "mutual_stand_down";
  if (kind === "lift_sanctions") return "verification";
  if (kind === "demilitarize_frontier") return "pull_back_formations";
  return "verification";
}

function executeProposal(state: GameState, duel: HotlineDuel, proposal: HotlineProposal, reciprocal: boolean): HotlineDelta[] {
  const deltas: HotlineDelta[] = [];
  const playerId = state.player.nationId;
  const rivalId = duel.counterpartId;
  if (proposal.kind === "mutual_stand_down" || proposal.kind === "red_line") {
    deltas.push(...standDown(state, playerId, rivalId, proposal.kind === "red_line" ? 1 : 1));
  }
  if (proposal.kind === "pull_back_formations" || proposal.kind === "ceasefire" || proposal.kind === "demilitarize_frontier") {
    deltas.push(...pullBack(state, playerId, rivalId));
  }
  if (proposal.kind === "ceasefire") {
    deltas.push(...enactCeasefire(state, playerId, rivalId));
  }
  if (proposal.kind === "lift_sanctions") {
    deltas.push(...liftMutualSanctions(state, playerId, rivalId));
  }
  if (proposal.kind === "remove_forward_assets") {
    deltas.push(...removeForwardAssets(state, playerId, rivalId, reciprocal));
    deltas.push(...standDown(state, playerId, rivalId, 1));
  }
  if (proposal.kind === "verification") {
    deltas.push(...verifyPosture(state, playerId, rivalId));
  }
  const farms = Math.max(0, (state.player.hotlineSettlements ?? 0) - (proposal.kind === "verification" ? 0 : 1));
  const relationGain = proposal.kind === "red_line" ? 2 : Math.max(1, 7 - farms);
  const tensionDrop = proposal.kind === "red_line" ? 2 : Math.max(1, 6 - farms * 2);
  const approvalGain = proposal.kind === "red_line" ? -1 : Math.max(0, 2 - farms);
  const relationBefore = getRelation(state, playerId, rivalId);
  adjustRelation(state, playerId, rivalId, relationGain);
  deltas.push({ label: "Relations", value: `${relationBefore} → ${getRelation(state, playerId, rivalId)}` });
  const tensionBefore = Math.round(state.worldTension);
  state.worldTension = clamp(state.worldTension - tensionDrop, 0, 100);
  deltas.push({ label: "World tension", value: `${tensionBefore} → ${Math.round(state.worldTension)}` });
  const home = state.nations[playerId];
  if (home) {
    const approvalBefore = Math.round(home.approval);
    home.approval = clamp(home.approval + approvalGain, 0, 100);
    deltas.push({ label: "Public approval", value: `${approvalBefore} → ${Math.round(home.approval)}` });
  }
  if (farms > 0) {
    deltas.push({ label: "Diminishing returns", value: `Repeat hotline settlements now yield less approval and tension relief` });
  }
  duel.playerDefcon = state.player.defcon;
  duel.rivalDefcon = nationDefcon(state, rivalId);
  return deltas;
}

function standDown(state: GameState, playerId: string, rivalId: string, steps: number): HotlineDelta[] {
  const playerBefore = state.player.defcon;
  const rivalBefore = nationDefcon(state, rivalId);
  setNationDefcon(state, playerId, shiftDefcon(playerBefore, steps));
  setNationDefcon(state, rivalId, shiftDefcon(rivalBefore, steps));
  const player = state.nations[playerId];
  const rival = state.nations[rivalId];
  if (player) player.nuclearReady = clamp(player.nuclearReady - 8, 0, 100);
  if (rival) rival.nuclearReady = clamp(rival.nuclearReady - 8, 0, 100);
  return [
    { label: "Your DEFCON", value: `${playerBefore} → ${state.player.defcon}` },
    { label: `${nationName(state, rivalId)} DEFCON`, value: `${rivalBefore} → ${nationDefcon(state, rivalId)}` },
    { label: "Nuclear readiness", value: "Both arsenals ease" },
  ];
}

function pullBack(state: GameState, playerId: string, rivalId: string): HotlineDelta[] {
  let moved = 0;
  for (const unit of state.units) {
    const owner = unit.ownerId;
    if (owner !== playerId && owner !== rivalId) continue;
    const other = owner === playerId ? rivalId : playerId;
    if (unit.locationId === other || unit.engagedIn) {
      moveUnit(state, unit, unit.homeId);
      delete unit.transit;
      unit.locationId = unit.homeId;
      moved += 1;
    }
  }
  for (const standoff of state.standoffs) {
    if (!standoff.active) continue;
    if ([standoff.aggressorId, standoff.targetId].includes(playerId) && [standoff.aggressorId, standoff.targetId].includes(rivalId)) {
      standoff.intensity = Math.max(8, standoff.intensity - 18);
    }
  }
  return [{ label: "Formations pulled back", value: `${moved} stacks returned home` }];
}

function enactCeasefire(state: GameState, playerId: string, rivalId: string): HotlineDelta[] {
  const war = state.wars.find(
    (item) =>
      item.active &&
      ((item.attackerId === playerId && item.defenderId === rivalId) ||
        (item.attackerId === rivalId && item.defenderId === playerId)),
  );
  if (!war) return [{ label: "Ceasefire", value: "No direct war to freeze" }];
  concludeCeasefireWithTally(state, war);
  if (war.active) finishWar(state, war, "ceasefire");
  return [{ label: "Ceasefire", value: "Direct fighting frozen" }];
}

function removeForwardAssets(state: GameState, playerId: string, rivalId: string, reciprocal: boolean): HotlineDelta[] {
  const before = state.bases.length;
  state.bases = state.bases.filter((base) => {
    const rivalForward = base.ownerId === rivalId && (base.hostId === playerId || base.hostId !== rivalId);
    const playerForward = reciprocal && base.ownerId === playerId && (base.hostId === rivalId || base.hostId !== playerId);
    return !(rivalForward || playerForward);
  });
  const closed = before - state.bases.length;
  const rival = state.nations[rivalId];
  if (rival) rival.nuclearReady = clamp(rival.nuclearReady - 10, 0, 100);
  return [{ label: "Forward bases removed", value: `${closed} sites closed` }];
}

function verifyPosture(state: GameState, playerId: string, rivalId: string): HotlineDelta[] {
  const network = state.networks.find((item) => item.ownerId === playerId && item.targetId === rivalId);
  if (network) network.coverage = clamp(network.coverage + 8, 0, 100);
  const rival = state.nations[rivalId];
  if (rival) rival.nuclearReady = clamp(rival.nuclearReady - 5, 0, 100);
  if (state.sanctions[playerId]?.includes(rivalId) && state.sanctions[rivalId]?.includes(playerId)) {
    state.sanctions[playerId] = state.sanctions[playerId].filter((id) => id !== rivalId);
    state.sanctions[rivalId] = state.sanctions[rivalId].filter((id) => id !== playerId);
    return [
      { label: "Verification", value: "Posture data exchanged" },
      { label: "Sanctions", value: "Mutual sanctions lifted" },
    ];
  }
  return [{ label: "Verification", value: "Posture data exchanged" }];
}

function liftMutualSanctions(state: GameState, playerId: string, rivalId: string): HotlineDelta[] {
  const playerHad = Boolean(state.sanctions[playerId]?.includes(rivalId));
  const rivalHad = Boolean(state.sanctions[rivalId]?.includes(playerId));
  if (state.sanctions[playerId]) state.sanctions[playerId] = state.sanctions[playerId].filter((id) => id !== rivalId);
  if (state.sanctions[rivalId]) state.sanctions[rivalId] = state.sanctions[rivalId].filter((id) => id !== playerId);
  if (!playerHad && !rivalHad) return [{ label: "Sanctions", value: "No mutual sanctions were in force" }];
  return [{ label: "Sanctions", value: "Mutual sanctions lifted" }];
}

function applyEscalation(state: GameState, duel: HotlineDuel, reason: string, kind: HotlineProposalKind = "red_line"): HotlineDelta[] {
  const rivalId = duel.counterpartId;
  const playerBefore = state.player.defcon;
  const rivalBefore = nationDefcon(state, rivalId);
  const risk = hotlineRejectRisk(kind);
  if (risk.defcon) {
    if (state.player.defcon > 1) setNationDefcon(state, state.player.nationId, shiftDefcon(state.player.defcon, -1));
    setNationDefcon(state, rivalId, shiftDefcon(rivalBefore, -1));
  }
  duel.playerDefcon = state.player.defcon;
  duel.rivalDefcon = nationDefcon(state, rivalId);
  const tensionBefore = Math.round(state.worldTension);
  state.worldTension = clamp(state.worldTension + risk.tension, 0, 100);
  adjustRelation(state, state.player.nationId, rivalId, -6);
  const rival = state.nations[rivalId];
  if (rival) {
    rival.military = clamp(rival.military + 2, 0, 100);
    rival.nuclearReady = clamp(rival.nuclearReady + 6, 0, 100);
    rival.intention = "Mobilizing after a failed hotline exchange";
  }
  const formation = state.units.find((unit) => unit.ownerId === rivalId && unit.type === "ground" && unit.locationId === rivalId);
  if (formation) formation.strength = Math.min(100, formation.strength + 6);
  state.un.reputation[state.player.nationId] = clamp((state.un.reputation[state.player.nationId] ?? 50) - 2, 0, 100);
  return [
    { label: "Your DEFCON", value: `${playerBefore} → ${state.player.defcon}` },
    { label: `${nationName(state, rivalId)} DEFCON`, value: `${rivalBefore} → ${nationDefcon(state, rivalId)}` },
    { label: "World tension", value: `${tensionBefore} → ${Math.round(state.worldTension)}` },
    { label: "Rival posture", value: "Mobilization and nuclear readiness rise" },
    { label: "UN reputation", value: "-2" },
    { label: "Cause", value: reason },
    { label: "Escalation", value: risk.summary },
  ];
}

function settleHotline(state: GameState, headline: string, kind?: HotlineProposalKind): void {
  pushNews(state, headline, "major");
  if (state.hotline) {
    state.hotline.settled = true;
    state.hotline.pendingProposal = null;
    state.hotline.awaitingPlayer = false;
    state.hotline.pickingCounter = false;
    state.player.hotlineSettlements = (state.player.hotlineSettlements ?? 0) + 1;
    if (kind) {
      state.player.lastHotlineKinds = [...(state.player.lastHotlineKinds ?? []), kind].slice(-4);
    }
  }
  state.pendingAutoPause = null;
}

export const HOTLINE_CHOICES: { id: HotlineChoice; label: string; detail: string }[] = [
  { id: "reassure", label: "Reassure", detail: "Lower the temperature and invite a reciprocal stand-down." },
  { id: "offer_talks", label: "Offer talks", detail: "Keep the channel open and move the crisis to staff negotiations." },
  { id: "demand", label: "Demand stand-down", detail: "Insist the other side reverse its alert posture." },
  { id: "raise_alert", label: "Raise alert", detail: "Match brinkmanship by lifting your own readiness." },
  { id: "threaten", label: "Threaten consequences", detail: "Warn of military or nuclear response if the crisis continues." },
  { id: "stand_firm", label: "Stand firm", detail: "Refuse concessions and wait out the other leadership." },
];
