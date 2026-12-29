import { addPact, breakPacts, hasPact } from "./pacts";
import { rivalsOf } from "./conflicts";
import { isAllianceFrozen } from "./ideology";
import { adjustRelation, getRelation, nationName, pushNews } from "./state";
import type { DiplomacyMove, GameState } from "./types";

function cooldownKey(move: DiplomacyMove, targetId: string): string {
  return `diplo-${move}-${targetId}`;
}

function takeCooldown(state: GameState, move: DiplomacyMove, targetId: string, days: number): string | null {
  const key = cooldownKey(move, targetId);
  if ((state.player.cooldowns[key] ?? 0) > 0) return "That diplomatic action is still cooling down.";
  state.player.cooldowns[key] = days;
  return null;
}

export function runDiplomacy(state: GameState, targetId: string, move: DiplomacyMove): string | null {
  const playerId = state.player.nationId;
  if (targetId === playerId || !state.nations[targetId]) return "Invalid target.";
  const player = state.nations[playerId];
  if (!player) return "Nation missing.";

  if (move === "improve") {
    if (state.player.politicalCapital < 4) return "Insufficient political capital.";
    state.player.politicalCapital -= 4;
    adjustRelation(state, playerId, targetId, 8);
    pushNews(state, `${nationName(state, playerId)} opens a diplomatic channel with ${nationName(state, targetId)}.`, "info");
    return null;
  }
  if (move === "sanction") {
    state.sanctions[playerId] ??= [];
    if (state.sanctions[playerId].includes(targetId)) return "Sanctions already in force.";
    state.sanctions[playerId].push(targetId);
    adjustRelation(state, playerId, targetId, -12);
    const target = state.nations[targetId];
    if (target) target.economy = Math.max(0, target.economy - 2);
    state.worldTension = Math.min(100, state.worldTension + 2);
    player.approval = Math.min(100, player.approval + 1);
    pushNews(state, `${nationName(state, playerId)} sanctions ${nationName(state, targetId)}.`, "major");
    return null;
  }
  if (move === "lift_sanction") {
    const list = state.sanctions[playerId] ?? [];
    if (!list.includes(targetId)) return "No sanctions to lift.";
    state.sanctions[playerId] = list.filter((id) => id !== targetId);
    adjustRelation(state, playerId, targetId, 6);
    pushNews(state, `${nationName(state, playerId)} lifts sanctions on ${nationName(state, targetId)}.`, "info");
    return null;
  }
  if (move === "alliance") {
    if (isAllianceFrozen(state, playerId, targetId)) return "Alliance channels are frozen after the regime break.";
    if (getRelation(state, playerId, targetId) < 40) return "Relations are too weak for an alliance.";
    if (state.player.politicalCapital < 8) return "Insufficient political capital.";
    if (hasPact(state, playerId, targetId, "alliance")) return "An alliance is already in force.";
    state.player.politicalCapital -= 8;
    addPact(state, playerId, targetId, "alliance");
    adjustRelation(state, playerId, targetId, 12);
    pushNews(state, `${nationName(state, playerId)} formalizes an alliance with ${nationName(state, targetId)}.`, "major");
    return null;
  }
  if (move === "break_alliance") {
    if (!hasPact(state, playerId, targetId, "alliance") && getRelation(state, playerId, targetId) < 50) {
      return "No close alignment to break.";
    }
    breakPacts(state, playerId, targetId, "alliance");
    adjustRelation(state, playerId, targetId, -18);
    state.worldTension = Math.min(100, state.worldTension + 2);
    pushNews(state, `${nationName(state, playerId)} breaks alignment with ${nationName(state, targetId)}.`, "major");
    return null;
  }
  if (move === "ultimatum") {
    adjustRelation(state, playerId, targetId, -10);
    state.worldTension = Math.min(100, state.worldTension + 5);
    player.approval = Math.min(100, player.approval + 1);
    pushNews(state, `${nationName(state, playerId)} issues an ultimatum to ${nationName(state, targetId)}.`, "crisis");
    return null;
  }
  if (move === "insult") {
    const cooled = takeCooldown(state, move, targetId, 8);
    if (cooled) return cooled;
    adjustRelation(state, playerId, targetId, -16);
    const target = state.nations[targetId];
    if (target) {
      target.intention = "Prepare coercive diplomacy";
      target.approval = Math.max(0, target.approval - 1);
    }
    for (const rivalId of rivalsOf(state, targetId).slice(0, 3)) {
      if (rivalId === playerId) continue;
      adjustRelation(state, rivalId, targetId, -4);
      adjustRelation(state, playerId, rivalId, 3);
    }
    player.approval = Math.min(100, player.approval + 2);
    player.legislativeSupport = Math.min(100, player.legislativeSupport + 1);
    state.worldTension = Math.min(100, state.worldTension + 3);
    pushNews(
      state,
      `${nationName(state, playerId)} issues a diplomatic insult against ${nationName(state, targetId)}.`,
      "major",
    );
    return null;
  }
  if (move === "condemn") {
    const cooled = takeCooldown(state, move, targetId, 6);
    if (cooled) return cooled;
    adjustRelation(state, playerId, targetId, -8);
    state.worldTension = Math.min(100, state.worldTension + 1);
    player.approval = Math.min(100, player.approval + 1);
    pushNews(
      state,
      `${nationName(state, playerId)} formally condemns ${nationName(state, targetId)}.`,
      "major",
    );
    return null;
  }
  if (move === "praise") {
    const cooled = takeCooldown(state, move, targetId, 6);
    if (cooled) return cooled;
    adjustRelation(state, playerId, targetId, 7);
    if (state.player.politicalCapital < 100) state.player.politicalCapital += 1;
    pushNews(state, `${nationName(state, playerId)} publicly praises ${nationName(state, targetId)}.`, "info");
    return null;
  }
  if (move === "non_aggression") {
    if (getRelation(state, playerId, targetId) < 10) return "Relations are too weak for a non-aggression pact.";
    if (state.player.politicalCapital < 5) return "Insufficient political capital.";
    if (hasPact(state, playerId, targetId, "non_aggression") || hasPact(state, playerId, targetId, "alliance")) {
      return "A security pact is already in force.";
    }
    state.player.politicalCapital -= 5;
    addPact(state, playerId, targetId, "non_aggression");
    adjustRelation(state, playerId, targetId, 6);
    pushNews(
      state,
      `${nationName(state, playerId)} signs a non-aggression pact with ${nationName(state, targetId)}.`,
      "major",
    );
    return null;
  }
  if (move === "break_non_aggression") {
    if (!hasPact(state, playerId, targetId, "non_aggression")) return "No non-aggression pact to break.";
    breakPacts(state, playerId, targetId, "non_aggression");
    adjustRelation(state, playerId, targetId, -10);
    state.worldTension = Math.min(100, state.worldTension + 2);
    pushNews(
      state,
      `${nationName(state, playerId)} withdraws from a non-aggression pact with ${nationName(state, targetId)}.`,
      "major",
    );
    return null;
  }
  return "Unknown diplomatic move.";
}
