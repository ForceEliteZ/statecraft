import { airDefenseBonus, rangeError } from "./bases";
import { gridDegraded, radarDegraded } from "./black-ops";
import { nationDefMap } from "./data/nations";
import { declareWar } from "./military";
import { techInterceptModifier } from "./tech-espionage";
import { chance, randInt } from "./rng";
import { adjustRelation, applyEffects, allocId, nationName, pushNews } from "./state";
import type {
  GameState,
  LaunchSequence,
  StrikeFlight,
  StrikeKind,
  StrikeTargetClass,
  StrikeVariant,
} from "./types";

const AIR_VARIANTS: StrikeVariant[] = ["tactical_airstrike", "strategic_bomber", "air_superiority", "sead"];
const MISSILE_VARIANTS: StrikeVariant[] = ["cruise", "theater_ballistic"];
const NUCLEAR_VARIANTS: StrikeVariant[] = ["tactical", "icbm"];

export function isNuclearPower(state: GameState, nationId: string): boolean {
  const ready = state.nations[nationId]?.nuclearReady ?? 0;
  if (ready >= 20) return true;
  const def = nationDefMap(state.era)[nationId];
  return Boolean(def?.nuclear) && ready > 0;
}

export function variantsFor(kind: StrikeKind): StrikeVariant[] {
  if (kind === "air") return AIR_VARIANTS;
  if (kind === "missile") return MISSILE_VARIANTS;
  return NUCLEAR_VARIANTS;
}

export function strikeVisualProgress(
  strike: Pick<StrikeFlight, "status" | "progress" | "durationDays">,
  dayFrac: number,
): number {
  if (strike.status !== "inbound") return 1;
  const step = 1 / Math.max(1, strike.durationDays);
  const frac = Math.max(0, Math.min(1, dayFrac));
  if (strike.progress <= 0) return Math.min(1, step * frac);
  return Math.min(1, strike.progress + step * frac);
}

export function flightDuration(kind: StrikeKind, variant: StrikeVariant): number {
  if (kind === "air") return variant === "strategic_bomber" ? 2 : 1;
  if (kind === "missile") return variant === "cruise" ? 2 : 1;
  return variant === "icbm" ? 1 : 1;
}

export function interceptionChance(
  state: GameState,
  strike: Pick<StrikeFlight, "kind" | "variant" | "targetId" | "targetClass"> & { attackerId?: string },
): number {
  const target = state.nations[strike.targetId];
  const military = target?.military ?? 30;
  const defenses = state.units.filter((unit) => !unit.transit && unit.ownerId === strike.targetId && unit.locationId === strike.targetId);
  const airCover = defenses.filter((unit) => unit.type === "air").length * 0.03;
  const navalCover = defenses.filter((unit) => unit.type === "naval").length * 0.015;
  let chanceValue = 0.08 + military / 400 + airCover + navalCover + airDefenseBonus(state, strike.targetId);
  if (radarDegraded(state, strike.targetId)) chanceValue -= 0.16;
  if (strike.attackerId) {
    chanceValue += techInterceptModifier(state, strike.attackerId, strike.targetId, strike.kind);
  }
  if (strike.targetClass === "air_defense") chanceValue -= 0.04;
  if (strike.kind === "air") chanceValue += strike.variant === "sead" || strike.variant === "air_superiority" ? -0.04 : 0.06;
  if (strike.kind === "missile") chanceValue += strike.variant === "cruise" ? 0.04 : -0.02;
  if (strike.kind === "nuclear") {
    const abm = isNuclearPower(state, strike.targetId) ? 0.1 : 0.02;
    chanceValue = strike.variant === "icbm" ? 0.05 + abm + military / 800 : 0.08 + abm;
    chanceValue += airDefenseBonus(state, strike.targetId) * 0.5;
    if (radarDegraded(state, strike.targetId)) chanceValue -= 0.08;
    if (strike.attackerId) {
      chanceValue += techInterceptModifier(state, strike.attackerId, strike.targetId, strike.kind);
    }
  }
  return Math.max(0.02, Math.min(0.72, chanceValue));
}

function defaultVariant(kind: StrikeKind): StrikeVariant {
  if (kind === "air") return "tactical_airstrike";
  if (kind === "missile") return "cruise";
  return "tactical";
}

function makeKeys(state: GameState): { keyA: string; keyB: string } {
  return {
    keyA: String(randInt(state, 1000, 9999)),
    keyB: String(randInt(state, 1000, 9999)),
  };
}

export function beginLaunch(state: GameState, targetId: string, retaliation = false): string | null {
  if (!state.nations[targetId]) return "Unknown target.";
  if (targetId === state.player.nationId) return "Select a foreign target.";
  if (state.launch && state.launch.phase !== "committed" && state.launch.phase !== "aborted") {
    return "A launch sequence is already open.";
  }
  if (retaliation && state.retaliationPending?.attackerId !== targetId) return "No matching retaliation order.";
  const keys = makeKeys(state);
  state.launch = {
    phase: "configure",
    kind: retaliation ? "nuclear" : "missile",
    variant: retaliation ? "icbm" : "cruise",
    targetId,
    targetClass: "bases",
    salvo: 1,
    keyA: keys.keyA,
    keyB: keys.keyB,
    keysAccepted: false,
    targetConfirmed: false,
    abortWindowOpen: false,
    retaliation,
  };
  state.paused = true;
  state.pendingAutoPause = "Launch authorization";
  pushNews(
    state,
    retaliation
      ? `Retaliatory launch authority requested against ${nationName(state, targetId)}.`
      : `Launch console opened for ${nationName(state, targetId)}.`,
    "major",
  );
  return null;
}

export function setLaunchDraft(
  state: GameState,
  draft: {
    kind: StrikeKind;
    variant: StrikeVariant;
    targetId: string;
    targetClass: StrikeTargetClass;
    salvo: number;
  },
): string | null {
  const launch = state.launch;
  if (!launch || launch.phase !== "configure") return "Launch draft is locked.";
  if (!state.nations[draft.targetId] || draft.targetId === state.player.nationId) return "Invalid target.";
  if (launch.response && (draft.targetId !== launch.targetId || draft.kind !== launch.kind)) {
    return "Abort this order to choose a different crisis response.";
  }
  if (launch.retaliation && (draft.targetId !== launch.targetId || draft.kind !== "nuclear")) return "Retaliation order is locked.";
  if (!Number.isFinite(draft.salvo)) return "Invalid salvo size.";
  if (!variantsFor(draft.kind).includes(draft.variant)) return "That weapon does not match the order type.";
  if (draft.kind === "nuclear" && !isNuclearPower(state, state.player.nationId)) {
    return "This government has no nuclear release authority.";
  }
  const reach = rangeError(state, state.player.nationId, draft.targetId, draft.kind, draft.variant);
  if (reach) return reach;
  launch.kind = draft.kind;
  launch.variant = draft.variant;
  launch.targetId = draft.targetId;
  launch.targetClass = draft.targetClass;
  launch.salvo = Math.max(1, Math.min(draft.kind === "nuclear" ? 2 : 6, Math.round(draft.salvo)));
  return null;
}

export function advanceLaunch(state: GameState): string | null {
  const launch = state.launch;
  if (!launch) return "No launch sequence is open.";
  if (launch.phase === "configure") {
    const error = launchBlock(state, launch);
    if (error) return error;
    if (launch.kind === "nuclear") {
      launch.phase = "defcon_check";
      return null;
    }
    launch.phase = "confirm";
    return null;
  }
  if (launch.phase === "defcon_check") {
    if (state.player.defcon > 2) return "Strategic release requires DEFCON 2 or DEFCON 1.";
    launch.phase = "two_key";
    return null;
  }
  if (launch.phase === "two_key") {
    if (!launch.keysAccepted) return "Both launch keys must be confirmed.";
    launch.phase = "target_confirm";
    return null;
  }
  if (launch.phase === "target_confirm") {
    if (!launch.targetConfirmed) return "Target confirmation is required.";
    launch.phase = "abort_window";
    launch.abortWindowOpen = true;
    pushNews(state, "Abort window open. Final launch commit is held.", "crisis");
    return null;
  }
  return "This step cannot be advanced.";
}

export function raiseLaunchReadiness(state: GameState): string | null {
  if (!state.launch || state.launch.phase !== "defcon_check") return "Readiness check is not active.";
  if (state.player.defcon <= 2) return "Readiness already confirmed.";
  state.player.defcon = 2;
  const nation = state.nations[state.player.nationId];
  if (nation) nation.nuclearReady = Math.max(nation.nuclearReady, 64);
  state.worldTension = Math.min(100, state.worldTension + 6);
  pushNews(state, "Strategic forces raised to DEFCON 2 for launch authorization.", "crisis");
  return null;
}

export function submitLaunchKeys(state: GameState, keyA: string, keyB: string): string | null {
  const launch = state.launch;
  if (!launch || launch.phase !== "two_key") return "Two-key confirmation is not active.";
  if (keyA.trim() !== launch.keyA || keyB.trim() !== launch.keyB) return "Launch keys do not match.";
  launch.keysAccepted = true;
  pushNews(state, "Two-key release confirmed.", "major");
  return null;
}

export function confirmLaunchTarget(state: GameState): string | null {
  const launch = state.launch;
  if (!launch || launch.phase !== "target_confirm") return "Target confirmation is not active.";
  launch.targetConfirmed = true;
  return null;
}

export function closeAbortWindow(state: GameState): string | null {
  const launch = state.launch;
  if (!launch || launch.phase !== "abort_window") return "No abort window is open.";
  launch.abortWindowOpen = false;
  return null;
}

export function abortLaunch(state: GameState): string | null {
  if (!state.launch) return "No launch sequence is open.";
  state.launch.phase = "aborted";
  state.launch.abortWindowOpen = false;
  pushNews(state, "Launch sequence aborted.", "major");
  state.launch = null;
  return null;
}

export function launchCost(launch: LaunchSequence): number {
  if (launch.kind === "air") return 5 * launch.salvo;
  if (launch.kind === "missile") return 7 * launch.salvo;
  return 12 * launch.salvo;
}

export function reviseLaunch(state: GameState): string | null {
  const launch = state.launch;
  if (!launch || launch.phase === "configure") return "No order to revise.";
  Object.assign(launch, makeKeys(state), {
    phase: "configure", keysAccepted: false, targetConfirmed: false, abortWindowOpen: false,
  });
  return null;
}

export function launchBlock(state: GameState, launch: LaunchSequence): string | null {
  const nation = state.nations[state.player.nationId];
  if (!nation || !state.nations[launch.targetId] || launch.targetId === nation.id) return "Select a foreign target.";
  if (!variantsFor(launch.kind).includes(launch.variant)) return "Invalid order type.";
  if (nation.treasury < launchCost(launch)) return "Insufficient treasury for this strike package.";
  if (launch.kind === "air" && !state.units.some(u => u.ownerId === nation.id && u.type === "air")) {
    return "No air wing is available for a sortie.";
  }
  if (launch.kind === "nuclear" && (!isNuclearPower(state, nation.id) ||
      (state.player.defcon <= 2 && nation.nuclearReady < 20))) return "Strategic forces are not ready.";
  return rangeError(state, nation.id, launch.targetId, launch.kind, launch.variant);
}

export function commitLaunch(state: GameState): string | null {
  const launch = state.launch;
  if (!launch) return "No launch sequence is open.";
  if (launch.kind === "nuclear") {
    if (launch.phase !== "abort_window") return "Nuclear release is not at final commit.";
    if (launch.abortWindowOpen) return "Abort window is still open.";
    if (state.player.defcon > 2) return "Strategic release requires DEFCON 2 or DEFCON 1.";
  } else if (launch.phase !== "confirm") {
    return "Conventional orders must be confirmed before launch.";
  }

  if (launch.kind === "nuclear" && (!launch.keysAccepted || !launch.targetConfirmed)) return "Authorization is incomplete.";
  const error = launchBlock(state, launch);
  if (error) return error;
  const nation = state.nations[state.player.nationId];
  if (launch.response) {
    const { crisisId, optionId } = launch.response;
    const crisis = state.crises.find(c => c.id === crisisId && c.playerFacing && !c.resolved);
    const option = crisis?.options.find(o => o.id === optionId);
    if (!crisis || !option || option.strikeTargetId !== launch.targetId || option.strikeKind !== launch.kind) {
      return "The crisis response is no longer available. Abort this order.";
    }
    applyEffects(state, nation.id, option.effects, true);
    crisis.resolved = true;
    state.player.crisesResolved++;
    pushNews(state, `Resolved: ${crisis.title} — ${option.label}.`, "major", "alert");
  }
  nation.treasury -= launchCost(launch);
  const flight = launchFlight(state, {
    attackerId: nation.id,
    targetId: launch.targetId,
    kind: launch.kind,
    variant: launch.variant,
    targetClass: launch.targetClass,
    salvo: launch.salvo,
    retaliation: launch.retaliation,
  });
  launch.phase = "committed";
  state.launch = null;
  if (launch.retaliation) state.retaliationPending = null;
  pushNews(
    state,
    `${labelFor(flight)} launched toward ${nationName(state, flight.targetId)}.`,
    flight.kind === "nuclear" ? "crisis" : "major",
  );
  if (state.autoPause.wars) state.pendingAutoPause = "Strike launched";
  return null;
}

export function launchFlight(
  state: GameState,
  order: {
    attackerId: string;
    targetId: string;
    kind: StrikeKind;
    variant: StrikeVariant;
    targetClass: StrikeTargetClass;
    salvo: number;
    retaliation?: boolean;
  },
): StrikeFlight {
  const flight: StrikeFlight = {
    id: allocId(state, "strike"),
    attackerId: order.attackerId,
    targetId: order.targetId,
    kind: order.kind,
    variant: order.variant,
    targetClass: order.targetClass,
    salvo: order.salvo,
    progress: 0,
    durationDays: flightDuration(order.kind, order.variant),
    status: "inbound",
    retaliation: Boolean(order.retaliation),
    bda: null,
  };
  state.strikes.unshift(flight);
  return flight;
}

export function tickStrikes(state: GameState): void {
  // Retaliation can prepend flights during arrival. Advance only today's original flights.
  for (const strike of [...state.strikes]) {
    if (strike.status !== "inbound") continue;
    strike.progress = Math.min(1, strike.progress + 1 / strike.durationDays);
    if (strike.progress < 1) continue;
    strike.arrivalDay = state.dayIndex;
    resolveArrival(state, strike);
    if (state.gameOver) return;
  }
  state.strikes = state.strikes.filter(s => s.status === "inbound" || (s.arrivalDay ?? -99) >= state.dayIndex - 2);
}

function resolveArrival(state: GameState, strike: StrikeFlight): void {
  const intercepted = chance(state, interceptionChance(state, strike));
  if (intercepted) {
    strike.status = "intercepted";
    strike.bda = {
      intercepted: true,
      military: 0,
      economy: 0,
      stability: 0,
      summary: `${labelFor(strike)} intercepted by ${nationName(state, strike.targetId)} defenses.`,
    };
    pushNews(state, strike.bda.summary, "major");
    if (strike.attackerId === state.player.nationId || strike.targetId === state.player.nationId) {
      state.pendingAutoPause = "Strike intercepted";
    }
    return;
  }

  strike.status = "impacted";
  applyImpact(state, strike);
}

function applyImpact(state: GameState, strike: StrikeFlight): void {
  const target = state.nations[strike.targetId];
  const attacker = state.nations[strike.attackerId];
  if (!target || !attacker) return;

  const scale = strike.salvo * (strike.kind === "nuclear" ? (strike.variant === "icbm" ? 9 : 6) : strike.kind === "missile" ? 2.2 : 1.6);
  const militaryHit = strike.targetClass === "frontline" || strike.targetClass === "bases" ? scale * 1.3 : scale * 0.7;
  const economyHit = (strike.targetClass === "infrastructure" ? scale * 1.2 : scale * 0.45) * (gridDegraded(state, strike.targetId) ? 1.25 : 1);
  const stabilityHit = strike.kind === "nuclear" ? scale * 0.9 : scale * 0.35;
  const defenseHit = strike.targetClass === "air_defense" ? scale : scale * 0.25;

  target.military = clamp(target.military - militaryHit - defenseHit * 0.3);
  target.economy = clamp(target.economy - economyHit);
  target.stability = clamp(target.stability - stabilityHit);
  target.warExhaustion = clamp(target.warExhaustion + (strike.kind === "nuclear" ? 12 : 3));

  for (const unit of state.units) {
    if (unit.transit || unit.ownerId !== strike.targetId || unit.locationId !== strike.targetId) continue;
    const loss = strike.kind === "nuclear" ? 18 : strike.targetClass === "frontline" || strike.targetClass === "bases" ? 8 : 3;
    unit.strength = Math.max(5, unit.strength - loss * Math.min(2, strike.salvo));
  }

  strike.bda = {
    intercepted: false,
    military: Math.round(militaryHit),
    economy: Math.round(economyHit),
    stability: Math.round(stabilityHit),
    summary: `${labelFor(strike)} hit ${nationName(state, strike.targetId)} ${labelTarget(strike.targetClass)}.`,
  };

  const alreadyAtWar = state.wars.some(
    (war) =>
      war.active &&
      ((war.attackerId === strike.attackerId && war.defenderId === strike.targetId) ||
        (war.attackerId === strike.targetId && war.defenderId === strike.attackerId) ||
        ((war.attackerAllies ?? []).includes(strike.attackerId) && war.defenderId === strike.targetId) ||
        ((war.defenderAllies ?? []).includes(strike.attackerId) && war.attackerId === strike.targetId)),
  );
  if (!alreadyAtWar) {
    const war=declareWar(state, strike.attackerId, strike.targetId);
    if(war && strike.justification) war.justification=strike.justification;
  }

  applyDiplomaticFallout(state, strike);
  pushNews(state, strike.bda.summary, "crisis");

  if (strike.attackerId === state.player.nationId || strike.targetId === state.player.nationId) {
    state.pendingAutoPause = strike.kind === "nuclear" ? "Nuclear impact" : "Strike impact";
  }

  if (strike.kind === "nuclear") {
    handleNuclearEscalation(state, strike);
  } else {
    maybeConventionalCounterstrike(state, strike);
  }
}

function applyDiplomaticFallout(state: GameState, strike: StrikeFlight): void {
  const tensionSpike = strike.kind === "nuclear" ? 22 : strike.kind === "missile" ? 7 : 4;
  state.worldTension = clamp(state.worldTension + tensionSpike + strike.salvo);
  adjustRelation(state, strike.attackerId, strike.targetId, strike.kind === "nuclear" ? -40 : -16);

  for (const nationId of Object.keys(state.nations)) {
    if (nationId === strike.attackerId || nationId === strike.targetId) continue;
    adjustRelation(state, nationId, strike.attackerId, strike.kind === "nuclear" ? -8 : -2);
    if (strike.kind !== "air" && chance(state, strike.kind === "nuclear" ? 0.45 : 0.12)) {
      state.sanctions[nationId] ??= [];
      if (!state.sanctions[nationId].includes(strike.attackerId)) {
        state.sanctions[nationId].push(strike.attackerId);
      }
    }
  }

  const player = state.nations[state.player.nationId];
  if (!player) return;
  if (strike.attackerId === state.player.nationId) {
    if (strike.kind === "nuclear") {
      player.approval = clamp(player.approval - 10);
      player.stability = clamp(player.stability - 6);
      player.legislativeSupport = clamp(player.legislativeSupport - 6);
    } else {
      player.approval = clamp(player.approval + (strike.status === "impacted" ? 1 : -1));
      player.stability = clamp(player.stability - 1);
    }
  }
  if (strike.targetId === state.player.nationId) {
    player.approval = clamp(player.approval - (strike.kind === "nuclear" ? 8 : 3));
    player.stability = clamp(player.stability - (strike.kind === "nuclear" ? 10 : 3));
  }
}

function handleNuclearEscalation(state: GameState, strike: StrikeFlight): void {
  state.worldTension = Math.max(state.worldTension, 94);
  if (strike.attackerId === state.player.nationId || strike.targetId === state.player.nationId) {
    state.player.defcon = 1;
  }

  if (strike.retaliation && isNuclearPower(state, strike.attackerId) && isNuclearPower(state, strike.targetId)) {
    endMad(state);
    return;
  }

  if (!isNuclearPower(state, strike.targetId)) {
    pushNews(state, `${nationName(state, strike.targetId)} has no nuclear retaliatory force.`, "crisis");
    return;
  }

  pushNews(
    state,
    `DEFCON 1: ${nationName(state, strike.targetId)} nuclear forces are preparing a retaliatory launch.`,
    "crisis",
  );

  if (strike.targetId === state.player.nationId) {
    state.retaliationPending = { attackerId: strike.attackerId, strikeId: strike.id };
    state.pendingAutoPause = "Nuclear retaliation decision";
    state.paused = true;
    return;
  }

  // AI nuclear powers answer a nuclear strike with a strategic retaliatory launch.
  launchFlight(state, {
    attackerId: strike.targetId,
    targetId: strike.attackerId,
    kind: "nuclear",
    variant: "icbm",
    targetClass: "bases",
    salvo: 1,
    retaliation: true,
  });
  pushNews(
    state,
    `${nationName(state, strike.targetId)} commits a retaliatory ICBM launch against ${nationName(state, strike.attackerId)}.`,
    "crisis",
  );
}

function maybeConventionalCounterstrike(state: GameState, strike: StrikeFlight): void {
  if (strike.retaliation) return;
  const defender = state.nations[strike.targetId];
  if (!defender || defender.military < 34) return;
  if (strike.targetId === state.player.nationId) {
    pushNews(state, "War room: hostile strike detected. Counter-strike options are available.", "crisis");
    return;
  }
  if (!chance(state, 0.4)) return;
  launchFlight(state, {
    attackerId: strike.targetId,
    targetId: strike.attackerId,
    kind: "missile",
    variant: "cruise",
    targetClass: "bases",
    salvo: 1,
    retaliation: true,
  });
  pushNews(
    state,
    `${nationName(state, strike.targetId)} launches a conventional counter-strike.`,
    "crisis",
  );
}

export function declineRetaliation(state: GameState): string | null {
  if (!state.retaliationPending) return "No retaliation decision is pending.";
  const player = state.nations[state.player.nationId];
  if (player) {
    player.approval = clamp(player.approval - 6);
    player.stability = clamp(player.stability - 4);
  }
  pushNews(state, "Retaliatory launch withheld. Strategic deterrence is damaged.", "crisis");
  state.retaliationPending = null;
  return null;
}

function endMad(state: GameState): void {
  state.gameOver = {
    kind: "nuclear",
    title: "Mutual assured destruction",
    summary: [
      "A retaliatory strategic exchange followed the first nuclear impact.",
      `World tension ${Math.round(state.worldTension)}`,
      `Days in office: ${state.dayIndex}`,
    ],
  };
  state.paused = true;
  state.pendingAutoPause = "Mutual assured destruction";
  pushNews(state, "Strategic retaliation completed a mutually destructive exchange.", "crisis");
}

export function labelFor(strike: Pick<StrikeFlight, "kind" | "variant">): string {
  const labels: Record<string, string> = {
    tactical_airstrike: "Tactical airstrike",
    strategic_bomber: "Strategic bomber wing",
    air_superiority: "Air superiority sortie",
    sead: "SEAD sortie",
    cruise: "Cruise missile salvo",
    theater_ballistic: "Theater ballistic salvo",
    tactical: "Tactical nuclear strike",
    icbm: "Strategic ICBM launch",
  };
  return labels[strike.variant] ?? strike.kind;
}

function labelTarget(target: StrikeTargetClass): string {
  if (target === "bases") return "military bases";
  if (target === "air_defense") return "air defenses";
  if (target === "infrastructure") return "infrastructure";
  return "frontline forces";
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function defaultLaunchVariant(kind: StrikeKind): StrikeVariant {
  return defaultVariant(kind);
}
