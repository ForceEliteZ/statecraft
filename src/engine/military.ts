import { advanceFront, moveUnit, tickMovements, withdrawForces } from "./fronts";
import { consumeRecruitment, recruitmentGate } from "./modernization";
import { classifyJustification } from "./postwar-tally";
import { closeStandoffsForWar, isWarParty, warSide } from "./warSides";
import { breakPacts } from "./pacts";
import { chance } from "./rng";
import { adjustRelation, allocId, getRelation, nationName, pushNews } from "./state";
import { puppetBlocksWar } from "./puppets";
import type { GameState, UnitType, War } from "./types";

const RECRUIT_COST: Record<UnitType, number> = {
  ground: 16,
  naval: 22,
  air: 18,
  nuclear: 40,
};

export function deployUnit(state: GameState, unitId: string, locationId: string): string | null {
  const unit = state.units.find((item) => item.id === unitId);
  if (!unit) return "Unit not found.";
  if (unit.ownerId !== state.player.nationId) return "You can only deploy your own units.";
  if (!state.nations[locationId]) return "Unknown theater.";
  if (unit.locationId === locationId) return "Already assigned there.";
  if (unit.transit && locationId !== unit.homeId) return "Recall this unit before changing orders.";
  moveUnit(state, unit, locationId);
  if (locationId !== unit.homeId) {
    state.worldTension = Math.min(100, state.worldTension + (unit.type === "nuclear" ? 3 : 1));
    pushNews(
      state,
      `${unit.name} deploys to ${nationName(state, locationId)}.`,
      locationId === unit.homeId ? "info" : "major",
    );
  } else {
    pushNews(state, `${unit.name} returns to home stations.`, "info");
  }
  return null;
}

export function recallUnit(state: GameState, unitId: string): string | null {
  const unit = state.units.find((item) => item.id === unitId);
  if (!unit) return "Unit not found.";
  if (unit.ownerId !== state.player.nationId) return "You can only recall your own units.";
  if (unit.locationId !== unit.homeId) moveUnit(state, unit, unit.homeId);
  return null;
}

export function recruitUnit(state: GameState, unitType: UnitType): string | null {
  const nation = state.nations[state.player.nationId];
  if (!nation) return "Nation missing.";
  const gate = recruitmentGate(state, unitType);
  if (gate) return gate;
  const cost = RECRUIT_COST[unitType];
  if (nation.treasury < cost) return "Insufficient treasury.";
  if (unitType === "nuclear" && nation.nuclearReady <= 0) {
    return "Strategic nuclear recruitment requires a nuclear arsenal.";
  }
  nation.treasury -= cost;
  const count = state.units.filter((unit) => unit.ownerId === nation.id && unit.type === unitType).length + 1;
  const labels: Record<UnitType, string> = {
    ground: "Division",
    naval: "Strike Group",
    air: "Air Wing",
    nuclear: "Strategic Command",
  };
  state.units.push({
    id: allocId(state, "unit"),
    ownerId: nation.id,
    type: unitType,
    name: `${nation.id.toUpperCase()} ${labels[unitType]} ${count}`,
    strength: 58,
    locationId: nation.id,
    homeId: nation.id,
  });
  nation.military = Math.min(100, nation.military + 2);
  consumeRecruitment(state, unitType);
  pushNews(state, `New ${labels[unitType].toLowerCase()} enters service.`, "info");
  return null;
}

export function setDefcon(state: GameState, defcon: 1 | 2 | 3 | 4 | 5): string | null {
  state.player.defcon = defcon;
  state.nationDefcon[state.player.nationId] = defcon;
  const nation = state.nations[state.player.nationId];
  if (nation) nation.nuclearReady = Math.min(100, Math.max(nation.nuclearReady, (6 - defcon) * 16));
  state.worldTension = Math.min(100, Math.max(0, state.worldTension + (5 - defcon) * 1.5 - 1));
  pushNews(state, `Strategic readiness set to DEFCON ${defcon}.`, defcon <= 2 ? "crisis" : "major");
  if (defcon === 1) {
    state.worldTension = Math.min(100, state.worldTension + 6);
  }
  return null;
}

export function declareWar(state: GameState, attackerId: string, defenderId: string): War | null {
  if (attackerId === defenderId) return null;
  if (!state.nations[attackerId] || !state.nations[defenderId]) return null;
  if (puppetBlocksWar(state, attackerId, defenderId)) return null;
  const existing = state.wars.find(
    (war) =>
      war.active &&
      ((war.attackerId === attackerId && war.defenderId === defenderId) ||
        (war.attackerId === defenderId && war.defenderId === attackerId)),
  );
  if (existing) return existing;
  const truce = state.wars.find(
    (war) =>
      !war.active &&
      (war.truceUntilDay ?? 0) > state.dayIndex &&
      ((war.attackerId === attackerId && war.defenderId === defenderId) ||
        (war.attackerId === defenderId && war.defenderId === attackerId)),
  );
  if (truce) return null;
  const war: War = {
    id: allocId(state, "war"),
    attackerId,
    defenderId,
    theaterId: defenderId,
    intensity: 40,
    days: 0,
    active: true,
    justification: classifyJustification(state, attackerId, defenderId),
    playerInitiated: attackerId === state.player.nationId,
    militaryCasualties: 0,
    civilianCasualties: 0,
    playerMilitaryCasualties: 0,
    playerCivilianCasualties: 0,
    playerCombatDays: 0,
    truceUntilDay: 0,
    attackerAllies: [],
    defenderAllies: [],
  };
  state.wars.unshift(war);
  breakPacts(state, attackerId, defenderId);
  closeStandoffsForWar(state, attackerId, defenderId);
  state.worldTension = Math.min(100, state.worldTension + 10);
  pushNews(
    state,
    `${nationName(state, attackerId)} declares war on ${nationName(state, defenderId)}.`,
    "crisis",
    attackerId === state.player.nationId || defenderId === state.player.nationId ? "alert" : "world",
  );
  if (state.autoPause.wars && (attackerId === state.player.nationId || defenderId === state.player.nationId)) {
    state.pendingAutoPause = "War declaration";
  }
  maybeHonorAlliances(state, war);
  return war;
}

export function negotiatePeace(state: GameState, warId: string): string | null {
  const war = state.wars.find((item) => item.id === warId);
  if (!war || !war.active) return "No active conflict.";
  const player = state.player.nationId;
  if (!isWarParty(war, player)) return "You are not a party to this conflict.";
  if (state.player.politicalCapital < 5) return "Insufficient political capital.";
  state.player.politicalCapital -= 5;
  return null;
}

export function deescalateWar(state: GameState, warId: string): string | null {
  const war = state.wars.find((item) => item.id === warId);
  if (!war || !war.active) return "No active conflict.";
  const player = state.player.nationId;
  if (!isWarParty(war, player)) return "You are not a party to this conflict.";
  if (state.player.politicalCapital < 4) return "Insufficient political capital.";
  const side = warSide(war, player);
  const other = side === "attacker" ? war.defenderId : war.attackerId;
  state.player.politicalCapital -= 4;
  adjustRelation(state, player, other, 8);
  war.intensity = Math.max(10, war.intensity - 12);
  state.worldTension = Math.max(0, state.worldTension - 3);
  pushNews(state, `Diplomatic de-escalation with ${nationName(state, other)}.`, "major", "alert");
  return null;
}

export function domesticWarResponse(state: GameState, warId: string): string | null {
  const war = state.wars.find((item) => item.id === warId);
  if (!war || !war.active) return "No active conflict.";
  const nation = state.nations[state.player.nationId];
  if (!nation) return "Nation missing.";
  if (nation.treasury < 8) return "Insufficient treasury.";
  nation.treasury -= 8;
  nation.approval = Math.min(100, nation.approval + 2);
  nation.stability = Math.min(100, nation.stability + 2);
  pushNews(state, "Domestic wartime measures steady the home front.", "info", "alert");
  return null;
}

export function proposeCeasefire(state: GameState, warId: string): string | null {
  const war = state.wars.find((item) => item.id === warId);
  if (!war || !war.active) return "No active war.";
  const player = state.player.nationId;
  if (!isWarParty(war, player)) return "You are not a party to this war.";
  const side = warSide(war, player);
  const other = side === "attacker" ? war.defenderId : war.attackerId;
  const relation = getRelation(state, player, other);
  const exhaustion =
    ((state.nations[player]?.warExhaustion ?? 0) + (state.nations[other]?.warExhaustion ?? 0)) / 2;
  if (exhaustion < 18 && relation > -20 && war.days < 12) {
    return "Neither side is ready for a ceasefire yet.";
  }
  finishWar(state, war, "ceasefire");
  return null;
}

function maybeHonorAlliances(state: GameState, war: War): void {
  war.attackerAllies ??= [];
  war.defenderAllies ??= [];
  for (const nationId of Object.keys(state.nations)) {
    if (nationId === war.attackerId || nationId === war.defenderId || nationId === state.player.nationId) continue;
    if (isWarParty(war, nationId)) continue;
    const alliedToDefender = getRelation(state, nationId, war.defenderId) >= 55;
    const alliedToAttacker = getRelation(state, nationId, war.attackerId) >= 55;
    if (alliedToDefender && !alliedToAttacker && !war.defenderAllies.includes(nationId)) {
      war.defenderAllies.push(nationId);
    } else if (alliedToAttacker && !alliedToDefender && !war.attackerAllies.includes(nationId)) {
      war.attackerAllies.push(nationId);
    }
  }
}

export function finishWar(state: GameState, war: War, reason: "ceasefire" | "collapse" | "treaty"): void {
  war.active = false;
  withdrawForces(state, war);
  war.truceUntilDay = state.dayIndex + 90;
  const attacker = state.nations[war.attackerId];
  const defender = state.nations[war.defenderId];
  if (attacker) attacker.warExhaustion = Math.max(0, attacker.warExhaustion - 6);
  if (defender) defender.warExhaustion = Math.max(0, defender.warExhaustion - 6);
  state.worldTension = Math.max(0, state.worldTension - 4);
  pushNews(
    state,
    reason === "ceasefire"
      ? `Ceasefire between ${nationName(state, war.attackerId)} and ${nationName(state, war.defenderId)}.`
      : reason === "treaty"
        ? `Peace treaty between ${nationName(state, war.attackerId)} and ${nationName(state, war.defenderId)}.`
        : `Fighting ends as one side can no longer sustain the theater.`,
    "major",
  );
  if (reason === "collapse" && isWarParty(war, state.player.nationId)) {
    const side = warSide(war, state.player.nationId);
    const playerWon =
      (side === "attacker" && (defender?.military ?? 0) < (attacker?.military ?? 0)) ||
      (side === "defender" && (attacker?.military ?? 0) <= (defender?.military ?? 0));
    if (playerWon) state.player.warsWon += 1;
  }
}

export function warReadyToCollapse(state: GameState, war: War): boolean {
  if (!war.active) return false;
  const attacker = state.nations[war.attackerId];
  const defender = state.nations[war.defenderId];
  if (!attacker || !defender) return false;
  return Math.abs(war.front ?? 0) >= 100 || attacker.military < 12 || defender.military < 12 || attacker.warExhaustion > 92 || defender.warExhaustion > 92;
}

export function tickWars(state: GameState): void {
  tickMovements(state);
  for (const war of state.wars) {
    if (!war.active || state.peaceConference?.warId === war.id) continue;
    war.days += 1;
    war.attackerAllies ??= [];
    war.defenderAllies ??= [];

    const attacker = state.nations[war.attackerId];
    const defender = state.nations[war.defenderId];
    if (!attacker || !defender) continue;

    const battle = advanceFront(state, war);
    if (!battle) continue;
    const {swing,loss} = battle;
    attacker.military = Math.max(0, attacker.military - 0.15 - Math.max(0, -swing) * 0.2);
    defender.military = Math.max(0, defender.military - 0.18 - Math.max(0, swing) * 0.2);
    attacker.warExhaustion = Math.min(100, attacker.warExhaustion + 0.35);
    defender.warExhaustion = Math.min(100, defender.warExhaustion + 0.4);
    attacker.stability = Math.max(0, attacker.stability - 0.05);
    defender.stability = Math.max(0, defender.stability - 0.08);
    war.intensity = Math.max(10, Math.min(100, war.intensity + (swing > 0 ? 0.4 : -0.2)));
    war.militaryCasualties = (war.militaryCasualties ?? 0) + Math.round(loss * 4 + war.intensity * 0.04);
    war.civilianCasualties = (war.civilianCasualties ?? 0) + Math.round(2 + war.intensity * 0.05);
    const playerId = state.player.nationId;
    const engaged = state.units.filter((unit) => unit.engagedIn === war.id);
    const playerEngaged = engaged.filter((unit) => unit.ownerId === playerId);
    if (playerEngaged.length > 0) {
      war.playerCombatDays = (war.playerCombatDays ?? 0) + 1;
      const share = playerEngaged.length / Math.max(1, engaged.length);
      war.playerMilitaryCasualties = (war.playerMilitaryCasualties ?? 0) + Math.round((loss * 4 + war.intensity * 0.04) * share);
      const fightingAtHome = playerEngaged.some((unit) => unit.locationId === playerId) || war.theaterId === playerId;
      war.playerCivilianCasualties = (war.playerCivilianCasualties ?? 0) + (fightingAtHome ? Math.round((2 + war.intensity * 0.05) * share) : 0);
    }

    const nuclearPair =
      (state.nations[war.attackerId]?.nuclearReady ?? 0) > 50 && (state.nations[war.defenderId]?.nuclearReady ?? 0) > 50;
    if (nuclearPair && state.worldTension > 88 && chance(state, 0.01)) {
      pushNews(state, "Nuclear brinkmanship warning: strategic forces are on a launch clock.", "crisis");
      state.worldTension = Math.min(100, state.worldTension + 3);
      if (state.player.defcon > 2) state.player.defcon = 2;
    }
    if (nuclearPair && state.worldTension >= 98 && state.player.defcon === 1 && chance(state, 0.02)) {
      endGameNuclear(state);
      return;
    }

  }
}

function endGameNuclear(state: GameState): void {
  state.gameOver = {
    kind: "nuclear",
    title: "Strategic nuclear exchange",
    summary: [
      "Escalation crossed the nuclear threshold.",
      `Date index ${state.dayIndex}`,
      `World tension ${Math.round(state.worldTension)}`,
    ],
  };
  state.paused = true;
  state.pendingAutoPause = "Nuclear exchange";
}

export function tickMilitaryEconomy(state: GameState): void {
  const player = state.nations[state.player.nationId];
  if (!player) return;
  const defense = state.player.budget.defense;
  player.military = Math.max(0, Math.min(100, player.military + (defense - 22) * 0.01));
  if (state.player.defcon <= 3) player.nuclearReady = Math.min(100, player.nuclearReady + 0.15);
  else player.nuclearReady = Math.max(player.nuclearReady > 0 ? 20 : 0, player.nuclearReady - 0.05);
}
