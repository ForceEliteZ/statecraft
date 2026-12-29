import { PLAYER_CRISIS_GRACE_DAYS } from "./crises";
import { nationIdeology } from "./ideology";
import { declareWar } from "./military";
import { addPact, alliesOf, breakPacts } from "./pacts";
import { chance, pick, randInt } from "./rng";
import { adjustRelation, allocId, defsOf, getRelation, nationName, pushNews } from "./state";
import type { GameState, Standoff, War } from "./types";
import { closeStandoffsForWar, ensureWarSides, isWarParty, playerInWar, warSide } from "./warSides";

export { closeStandoffsForWar, ensureWarSides, isWarParty, playerInWar, warSide };

export const MILITARY_INTEL_THRESHOLD = 45;
export const STANDOFF_RELATION = -38;

export function warsForNation(state: GameState, nationId: string): War[] {
  return state.wars.filter((war) => war.active && isWarParty(war, nationId));
}

export function standoffsForNation(state: GameState, nationId: string): Standoff[] {
  return state.standoffs.filter(
    (standoff) => standoff.active && (standoff.aggressorId === nationId || standoff.targetId === nationId),
  );
}

export function rivalsOf(state: GameState, nationId: string): string[] {
  return Object.keys(state.nations)
    .filter((id) => id !== nationId && getRelation(state, nationId, id) <= -25)
    .sort((a, b) => getRelation(state, nationId, a) - getRelation(state, nationId, b));
}

export function militaryReadiness(state: GameState, nationId: string): {
  military: number;
  warExhaustion: number;
  units: number;
  deployedAway: number;
  nuclearReady: number;
} {
  const nation = state.nations[nationId];
  const units = state.units.filter((unit) => unit.ownerId === nationId);
  return {
    military: nation?.military ?? 0,
    warExhaustion: nation?.warExhaustion ?? 0,
    units: units.length,
    deployedAway: units.filter((unit) => unit.locationId !== nationId).length,
    nuclearReady: nation?.nuclearReady ?? 0,
  };
}

export function activeOperations(state: GameState, nationId: string): string[] {
  const ops: string[] = [];
  for (const war of warsForNation(state, nationId)) {
    ops.push(`War: ${nationName(state, war.attackerId)} vs ${nationName(state, war.defenderId)}`);
  }
  for (const standoff of standoffsForNation(state, nationId)) {
    ops.push(
      `Standoff: ${nationName(state, standoff.aggressorId)} pressure on ${nationName(state, standoff.targetId)}`,
    );
  }
  for (const strike of state.strikes) {
    if (strike.status !== "inbound") continue;
    if (strike.attackerId === nationId) ops.push(`Outbound ${strike.kind} strike toward ${nationName(state, strike.targetId)}`);
    if (strike.targetId === nationId) ops.push(`Inbound ${strike.kind} strike from ${nationName(state, strike.attackerId)}`);
  }
  const deployed = state.units.filter((unit) => unit.ownerId === nationId && unit.locationId !== nationId);
  if (deployed.length > 0) ops.push(`${deployed.length} formation${deployed.length === 1 ? "" : "s"} deployed abroad`);
  return ops;
}

export function openStandoff(state: GameState, aggressorId: string, targetId: string, intensity = 40): Standoff | null {
  if (aggressorId === targetId) return null;
  if (!state.nations[aggressorId] || !state.nations[targetId]) return null;
  const existing = state.standoffs.find(
    (item) =>
      item.active &&
      ((item.aggressorId === aggressorId && item.targetId === targetId) ||
        (item.aggressorId === targetId && item.targetId === aggressorId)),
  );
  if (existing) return existing;
  if (state.wars.some((war) => war.active && isWarParty(war, aggressorId) && isWarParty(war, targetId))) return null;
  const standoff: Standoff = {
    id: allocId(state, "standoff"),
    aggressorId,
    targetId,
    intensity,
    days: 0,
    active: true,
  };
  state.standoffs.unshift(standoff);
  return standoff;
}

export function seedOpeningStandoffs(state: GameState): void {
  if (state.era === "coldwar" && state.nations.kor && state.nations.prk) {
    openStandoff(state, "prk", "kor", 52);
  }
  if (state.era === "modern" && state.nations.rus && state.nations.ukr) {
    openStandoff(state, "rus", "ukr", 58);
  }
}

// Autonomous wars go through a visible standoff. Player orders are handled separately.
function canEscalate(state: GameState, aggressorId: string, targetId: string) {
  const attacker = state.nations[aggressorId];
  const defender = state.nations[targetId];
  if (!attacker || !defender || attacker.stability < 30 || attacker.military < 25 || defender.military < 16) return false;
  if (attacker.warExhaustion > 55 || defender.warExhaustion > 75) return false;
  return !state.wars.some(w => w.active &&
    [w.attackerId, w.defenderId].some(id => id === aggressorId || id === targetId));
}

export function tickStandoffs(state: GameState): void {
  for (const standoff of state.standoffs) {
    if (!standoff.active) continue;
    standoff.days += 1;
    const relation = getRelation(state, standoff.aggressorId, standoff.targetId);
    standoff.intensity = Math.max(8, Math.min(100, standoff.intensity + (relation < -50 ? 0.45 : 0.12)));
    // Periodic talks can defuse a confrontation before it turns into a war.
    if (standoff.cause && standoff.days % 14 === 0) {
      const talks = chance(state, 0.58 - state.worldTension / 400);
      standoff.intensity = Math.min(100, standoff.intensity + (talks ? -18 : 6));
      if (talks) adjustRelation(state, standoff.aggressorId, standoff.targetId, 4);
    }
    if (relation > -20 || standoff.intensity < 16) {
      standoff.active = false;
      continue;
    }
    const atWar = state.wars.some(
      (war) => war.active && isWarParty(war, standoff.aggressorId) && isWarParty(war, standoff.targetId),
    );
    if (atWar) {
      standoff.active = false;
      continue;
    }
    if (
      standoff.aggressorId !== state.player.nationId &&
      state.dayIndex >= PLAYER_CRISIS_GRACE_DAYS &&
      standoff.intensity >= 78 &&
      state.worldTension >= 68 &&
      standoff.days > 8
    ) {
      const defs = defsOf(state);
      const source = defs[standoff.aggressorId];
      const regional = source.region === defs[standoff.targetId].region;
      if ((!standoff.cause || regional || source.major) && canEscalate(state, standoff.aggressorId, standoff.targetId)) {
        declareWar(state, standoff.aggressorId, standoff.targetId);
      }
      // Exhaustion or a standing truce leaves the confrontation diplomatic.
      standoff.active = false;
    }
  }
  state.standoffs = state.standoffs.filter(item => item.active);
}

function ideologyFriction(state: GameState, a: string, b: string): number {
  const left = nationIdeology(state, a);
  const right = nationIdeology(state, b);
  if (left === right) return 0;
  const democratic = new Set(["liberal_democracy"]);
  if (democratic.has(left) !== democratic.has(right)) return 0.18;
  return 0.08;
}

export function maybeOpenAiStandoff(state: GameState, nationId: string): void {
  if (nationId === state.player.nationId) return;
  if (state.dayIndex < PLAYER_CRISIS_GRACE_DAYS) return;
  const rivals = rivalsOf(state, nationId).filter((id) => getRelation(state, nationId, id) <= STANDOFF_RELATION);
  if (rivals.length === 0) return;
  if (state.standoffs.filter(item => item.active).length >= 10 || standoffsForNation(state, nationId).length >= 2) return;
  const available = rivals.filter(id => standoffsForNation(state, id).length < 2 &&
    !standoffsForNation(state, id).some(s => s.aggressorId === nationId || s.targetId === nationId));
  if (!available.length) return;
  const defs = defsOf(state);
  const local = available.filter(id => defs[id].region === defs[nationId].region);
  const targetId = pick(state, (local.length ? local : available).slice(0, 5));
  if (!targetId) return;
  const relation = getRelation(state, nationId, targetId);
  const pressure =
    0.22 +
    Math.max(0, -relation - 38) / 180 +
    state.worldTension / 280 +
    ideologyFriction(state, nationId, targetId) +
    ((state.nations[nationId]?.intention ?? "").includes("coercive") ? 0.12 : 0);
  if (!chance(state, Math.min(0.24, pressure * 0.32))) return;
  const opened = openStandoff(state, nationId, targetId, randInt(state, 26, 49));
  if (opened) {
    opened.cause = pick(state, [
      "Diplomatic expulsions", "Disputed airspace", "Seized cargo", "A broken arms agreement",
      state.era === "modern" ? "Satellite interference" : "A downed reconnaissance plane",
      state.era === "modern" ? "A payment network outage" : "Radio jamming",
    ]);
    pushNews(
      state,
      `${nationName(state, nationId)} and ${nationName(state, targetId)} enter a standoff over ${opened.cause.toLowerCase()}.`,
      "major",
    );
  }
}

function joinSide(war: War, nationId: string, side: "attacker" | "defender"): void {
  ensureWarSides(war);
  war.attackerAllies = war.attackerAllies.filter((id) => id !== nationId);
  war.defenderAllies = war.defenderAllies.filter((id) => id !== nationId);
  if (side === "attacker" && war.attackerId !== nationId && war.defenderId !== nationId) {
    war.attackerAllies.push(nationId);
  }
  if (side === "defender" && war.attackerId !== nationId && war.defenderId !== nationId) {
    war.defenderAllies.push(nationId);
  }
}

function applyInterventionFallout(
  state: GameState,
  allyId: string,
  opponentId: string,
): void {
  const playerId = state.player.nationId;
  breakPacts(state, playerId, opponentId);
  addPact(state, playerId, allyId, "alliance");
  adjustRelation(state, playerId, allyId, 14);
  adjustRelation(state, playerId, opponentId, -22);
  for (const rival of alliesOf(state, opponentId)) {
    if (rival !== playerId) adjustRelation(state, playerId, rival, -6);
  }
  state.worldTension = Math.min(100, state.worldTension + 8);
  const player = state.nations[playerId];
  if (player) player.approval = Math.min(100, player.approval + 1);
}

export function interveneInWar(state: GameState, warId: string, side: "attacker" | "defender"): string | null {
  const war = state.wars.find((item) => item.id === warId && item.active);
  if (!war) return "No active conflict.";
  ensureWarSides(war);
  const playerId = state.player.nationId;
  if (war.attackerId === playerId || war.defenderId === playerId) return "You are already a principal in this war.";
  const current = warSide(war, playerId);
  if (current === side) return "You are already fighting on that side.";
  if (current && current !== side) return "You are already fighting on the other side.";
  const allyId = side === "attacker" ? war.attackerId : war.defenderId;
  const opponentId = side === "attacker" ? war.defenderId : war.attackerId;
  joinSide(war, playerId, side);
  applyInterventionFallout(state, allyId, opponentId);
  pushNews(
    state,
    `${nationName(state, playerId)} enters the war on the side of ${nationName(state, allyId)} against ${nationName(state, opponentId)}.`,
    "crisis",
    "alert",
  );
  if (state.autoPause.wars) state.pendingAutoPause = "War intervention";
  return null;
}

export function interveneInStandoff(
  state: GameState,
  standoffId: string,
  side: "aggressor" | "target",
): string | null {
  const standoff = state.standoffs.find((item) => item.id === standoffId && item.active);
  if (!standoff) return "No active standoff.";
  const playerId = state.player.nationId;
  if (standoff.aggressorId === playerId || standoff.targetId === playerId) {
    return "You are already a principal in this standoff.";
  }
  const war =
    state.wars.find(
      (item) =>
        item.active &&
        ((item.attackerId === standoff.aggressorId && item.defenderId === standoff.targetId) ||
          (item.attackerId === standoff.targetId && item.defenderId === standoff.aggressorId)),
    ) ?? declareWar(state, standoff.aggressorId, standoff.targetId);
  if (!war) return "The standoff could not be turned into a war.";
  standoff.active = false;
  const warSideChoice = war.attackerId === (side === "aggressor" ? standoff.aggressorId : standoff.targetId)
    ? "attacker"
    : "defender";
  return interveneInWar(state, war.id, warSideChoice);
}
