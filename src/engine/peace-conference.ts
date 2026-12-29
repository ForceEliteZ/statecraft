import { clamp } from "./calendar";
import { territoriesOfNation, territoryById } from "./data/territories";
import { finishWar } from "./military";
import { isWarParty, warSide } from "./warSides";
import {
  annexTerritory,
  ownerOfTerritory,
  releaseTerritory,
  setNationStatus,
  territoriesOwnedByPlayer,
} from "./occupation";
import { installPuppet, remainingPuppetDistricts } from "./puppets";
import { presentPostWarTally, territoriesOwnedBy } from "./postwar-tally";
import { adjustRelation, nationName, pushNews } from "./state";
import type { GameState, PeaceConference, PeaceDemand, PeaceOutcome, PeaceTrigger, TerritoryDef, War } from "./types";

export function enemyOfPlayer(war: War, playerId: string): string {
  return warSide(war, playerId) === "attacker" ? war.defenderId : war.attackerId;
}

export function playerIsPrincipal(war: War, playerId: string): boolean {
  return war.attackerId === playerId || war.defenderId === playerId;
}

export function playerCombatPresence(state: GameState, war: War): {
  deployed: number;
  strength: number;
  engaged: number;
  combatDays: number;
} {
  const playerId = state.player.nationId;
  const theaters = new Set([war.attackerId, war.defenderId, war.theaterId]);
  const units = state.units.filter((unit) => unit.ownerId === playerId && unit.type !== "nuclear" && !unit.transit);
  const deployedUnits = units.filter((unit) => {
    if (unit.engagedIn === war.id) return true;
    if (!theaters.has(unit.locationId)) return false;
    if (playerIsPrincipal(war, playerId) && unit.locationId === playerId) return true;
    return unit.locationId !== playerId;
  });
  return {
    deployed: deployedUnits.length,
    strength: deployedUnits.reduce((sum, unit) => sum + unit.strength, 0),
    engaged: units.filter((unit) => unit.engagedIn === war.id).length,
    combatDays: war.playerCombatDays ?? 0,
  };
}

export function playerWarScore(state: GameState, war: War, trigger: PeaceTrigger): number {
  const playerId = state.player.nationId;
  const enemyId = enemyOfPlayer(war, playerId);
  const player = state.nations[playerId];
  const enemy = state.nations[enemyId];
  const principal = playerIsPrincipal(war, playerId);
  const presence = playerCombatPresence(state, war);
  const playerPower = principal
    ? (player?.military ?? 30) + presence.strength * 0.08
    : presence.strength * 0.12;
  const enemyPower = (enemy?.military ?? 30) + deployedStrength(state, enemyId, war);
  const defender = warSide(war, playerId) === "defender";
  const front = (war.front ?? 0) * (defender ? -1 : 1);

  if (!principal) {
    let score = 6 + Math.min(10, war.days * 0.08) + presence.strength * 0.07 + presence.combatDays * 0.55 + Math.max(0, front) * 0.12;
    if (presence.strength < 8 && presence.combatDays === 0) score = Math.min(score, 16);
    if (trigger === "capitulation" && presence.combatDays > 0) score += 8;
    if ((player?.warExhaustion ?? 0) > 70) score -= 4;
    return Math.round(clamp(score, 4, 100));
  }

  let score = 30 + (playerPower - enemyPower) * 0.42 + Math.min(22, war.days * 0.32) + (war.intensity - 40) * 0.1;
  score += front * 0.34;
  score += Math.min(10, presence.combatDays * 0.35);
  if (presence.strength < 8 && presence.combatDays === 0) score -= 8;
  if (defender) score += 6;
  if (trigger === "capitulation") score += 16;
  if ((enemy?.warExhaustion ?? 0) > 70) score += 6;
  if ((player?.warExhaustion ?? 0) > 70) score -= 8;
  return Math.round(clamp(score, 6, 100));
}

function deployedStrength(state: GameState, nationId: string, war: War): number {
  const theaters = new Set([war.attackerId, war.defenderId, war.theaterId, nationId]);
  return state.units
    .filter((unit) => !unit.transit && unit.ownerId === nationId && theaters.has(unit.locationId))
    .reduce((sum, unit) => sum + unit.strength * 0.06, 0);
}

export function peaceDemandBlock(conference: { remainingScore: number; selectedDemandIds: string[] }, demand: { id: string; cost: number; kind: string }): string | null {
  if (demand.kind === "white_peace" || conference.selectedDemandIds.includes(demand.id) || demand.cost <= 0) return null;
  if (conference.remainingScore < demand.cost) {
    return `Need ${demand.cost - conference.remainingScore} more war score`;
  }
  return null;
}

export function districtWarScoreCost(state: GameState, territory: TerritoryDef): number {
  const nation = state.nations[territory.nationId];
  const economy = nation?.economy ?? 40;
  const military = nation?.military ?? 30;
  const strategic = territory.kind === "core" ? 18 : 7;
  const value = economy * 0.2 + military * 0.14 + strategic;
  const base = territory.kind === "core" ? 26 : 14;
  return Math.round(clamp(base + value * 0.28, 12, 62));
}

export function selectedPeaceDistricts(conference: PeaceConference): string[] {
  return conference.availableDemands
    .filter((demand) => demand.kind === "annex" && demand.territoryId && conference.selectedDemandIds.includes(demand.id))
    .map((demand) => demand.territoryId!) ;
}

export function peacePreviewOwners(state: GameState): Record<string, string> {
  const owners = { ...state.territoryOwners };
  const conference = state.peaceConference;
  if (!conference) return owners;
  for (const territoryId of selectedPeaceDistricts(conference)) {
    owners[territoryId] = state.player.nationId;
  }
  return owners;
}

export function conferenceEnemyId(state: GameState): string | null {
  const conference = state.peaceConference;
  if (!conference) return null;
  const war = state.wars.find((item) => item.id === conference.warId);
  if (!war) return conference.loserId;
  return enemyOfPlayer(war, state.player.nationId);
}

export function buildPeaceDemands(state: GameState, war: War): PeaceDemand[] {
  const playerId = state.player.nationId;
  const enemyId = enemyOfPlayer(war, playerId);
  const enemyName = nationName(state, enemyId);
  const demands: PeaceDemand[] = [
    {
      id: "white-peace",
      kind: "white_peace",
      cost: 0,
      label: "White peace",
      detail: "End the fighting with no annexation, tribute, or occupation terms.",
    },
  ];

  for (const territory of territoriesOfNation(state.era, enemyId)) {
    if (ownerOfTerritory(state, territory.id) !== enemyId) continue;
    const cost = districtWarScoreCost(state, territory);
    const value = territory.kind === "core" ? "capital district" : "frontier district";
    demands.push({
      id: `annex-${territory.id}`,
      kind: "annex",
      territoryId: territory.id,
      cost,
      label: `Annex ${territory.name}`,
      detail: `Spend ${cost} war score to annex this ${value} of ${enemyName}. Cost scales with local economic and strategic value.`,
    });
  }

  demands.push(
    {
      id: `puppet-${enemyId}`,
      kind: "puppet",
      cost: 36,
      label: `Establish a puppet government in ${enemyName}`,
      detail: "Keep the state intact under your supervision. Costs 36 war score.",
    },
    {
      id: `demilitarize-${enemyId}`,
      kind: "demilitarize",
      cost: 18,
      label: `Demilitarize ${enemyName}`,
      detail: "Strip heavy forces and restrict rearmament. Costs 18 war score.",
    },
    {
      id: `reparations-${enemyId}`,
      kind: "reparations",
      cost: 14,
      label: `War reparations from ${enemyName}`,
      detail: "Transfer treasury reserves as an indemnity. Costs 14 war score.",
    },
  );

  return demands;
}

export function openPeaceConference(state: GameState, warId: string, trigger: PeaceTrigger): string | null {
  const war = state.wars.find((item) => item.id === warId);
  if (!war || !war.active) return "No active conflict.";
  const playerId = state.player.nationId;
  if (!isWarParty(war, playerId)) return "You are not a party to this conflict.";
  if (state.peaceConference) return "A peace conference is already open.";
  const enemyId = enemyOfPlayer(war, playerId);
  const warScore = playerWarScore(state, war, trigger);
  const conference: PeaceConference = {
    warId,
    winnerId: warScore >= 40 ? playerId : enemyId,
    loserId: warScore >= 40 ? enemyId : playerId,
    warScore,
    remainingScore: warScore,
    trigger,
    selectedDemandIds: [],
    availableDemands: buildPeaceDemands(state, war),
  };
  state.peaceConference = conference;
  state.paused = true;
  state.pendingAutoPause = trigger === "capitulation" ? "Enemy capitulation" : "Peace conference";
  pushNews(
    state,
    trigger === "capitulation"
      ? `${nationName(state, enemyId)} can no longer sustain the war. Peace conference opens.`
      : `Peace conference opened with ${nationName(state, enemyId)}.`,
    "major",
    "alert",
  );
  return null;
}

export function togglePeaceDemand(state: GameState, demandId: string): string | null {
  const conference = state.peaceConference;
  if (!conference) return "No peace conference is open.";
  const demand = conference.availableDemands.find((item) => item.id === demandId);
  if (!demand) return "Unknown peace demand.";

  if (demand.kind === "white_peace") {
    conference.selectedDemandIds = conference.selectedDemandIds.includes(demandId) ? [] : [demandId];
    conference.remainingScore = conference.warScore;
    return null;
  }

  conference.selectedDemandIds = conference.selectedDemandIds.filter((id) => id !== "white-peace");
  if (conference.selectedDemandIds.includes(demandId)) {
    conference.selectedDemandIds = conference.selectedDemandIds.filter((id) => id !== demandId);
  } else {
    if (conference.remainingScore < demand.cost) return "Insufficient war score for that demand.";
    conference.selectedDemandIds.push(demandId);
  }
  conference.remainingScore = remainingScore(conference);
  return null;
}

export function togglePeaceDistrict(state: GameState, territoryId: string): string | null {
  const conference = state.peaceConference;
  if (!conference) return "No peace conference is open.";
  const demand = conference.availableDemands.find((item) => item.kind === "annex" && item.territoryId === territoryId);
  if (!demand) return "That district is not available for annexation.";
  return togglePeaceDemand(state, demand.id);
}

function remainingScore(conference: PeaceConference): number {
  const spent = conference.availableDemands
    .filter((demand) => conference.selectedDemandIds.includes(demand.id))
    .reduce((sum, demand) => sum + demand.cost, 0);
  return Math.max(0, conference.warScore - spent);
}

export function closePeaceConference(state: GameState): string | null {
  if (!state.peaceConference) return "No peace conference is open.";
  if (state.peaceConference.trigger === "capitulation") {
    return "Capitulation talks must be concluded.";
  }
  state.peaceConference = null;
  if (state.pendingAutoPause === "Peace conference") state.pendingAutoPause = null;
  return null;
}

export function confirmPeaceConference(state: GameState): string | null {
  const conference = state.peaceConference;
  if (!conference) return "No peace conference is open.";
  const war = state.wars.find((item) => item.id === conference.warId);
  if (!war || !war.active) return "No active conflict.";
  if (conference.selectedDemandIds.length === 0) return "Select white peace or at least one demand.";
  if (conference.remainingScore < 0) return "War score exceeded.";

  const playerId = state.player.nationId;
  const enemyId = enemyOfPlayer(war, playerId);
  const beforeOwned = new Set(territoriesOwnedBy(state, playerId));
  const selected = conference.availableDemands.filter((demand) => conference.selectedDemandIds.includes(demand.id));
  const whitePeace = selected.some((demand) => demand.kind === "white_peace");

  if (selected.some(d => d.kind === "annex")) {
    if (war.days < 14 && conference.trigger !== "capitulation") return "Territorial claims require 14 days of fighting or capitulation.";
  }
  if (selected.some((demand) => demand.kind === "puppet") && selected.filter((demand) => demand.kind === "annex").length === territoriesOfNation(state.era, enemyId).filter((territory) => ownerOfTerritory(state, territory.id) === enemyId).length) {
    return "A puppet government needs at least one remaining district.";
  }
  if (!whitePeace) {
    for (const demand of selected) {
      applyDemand(state, demand, playerId, enemyId);
    }
  }

  const gained = territoriesOwnedBy(state, playerId).filter((id) => !beforeOwned.has(id));
  const outcome: PeaceOutcome = whitePeace ? "treaty" : gained.length > 0 || selected.some((demand) => demand.kind !== "white_peace")
    ? conference.warScore >= 50
      ? "victory"
      : "treaty"
    : "treaty";

  finishWar(state, war, whitePeace ? "ceasefire" : "treaty");
  if (outcome === "victory") state.player.warsWon += 1;
  state.peaceConference = null;
  presentPostWarTally(state, war, outcome, gained, []);
  pushNews(
    state,
    whitePeace
      ? `White peace concluded with ${nationName(state, enemyId)}.`
      : selected.some((demand) => demand.kind === "annex")
        ? `Peace settlement transfers ${gained.length} district${gained.length === 1 ? "" : "s"} from ${nationName(state, enemyId)}.`
        : `Peace settlement imposed on ${nationName(state, enemyId)}.`,
    "major",
    "alert",
  );
  return null;
}

function applyDemand(state: GameState, demand: PeaceDemand, playerId: string, enemyId: string): void {
  if (demand.kind === "annex" && demand.territoryId) {
    annexTerritory(state, demand.territoryId, playerId);
    adjustRelation(state, playerId, enemyId, -18);
    state.worldTension = clamp(state.worldTension + 4, 0, 100);
    return;
  }
  if (demand.kind === "puppet") {
    if (remainingPuppetDistricts(state, enemyId).length === 0) return;
    installPuppet(state, enemyId, playerId);
    adjustRelation(state, playerId, enemyId, -10);
    return;
  }
  if (demand.kind === "demilitarize") {
    setNationStatus(state, enemyId, state.sovereignty[enemyId]?.ownerId ?? enemyId, "demilitarized", state.sovereignty[enemyId]?.overlordId ?? null);
    const enemy = state.nations[enemyId];
    if (enemy) enemy.military = clamp(enemy.military * 0.45, 4, 100);
    for (const unit of state.units) {
      if (unit.ownerId === enemyId) unit.strength = Math.max(8, unit.strength * 0.5);
    }
    return;
  }
  if (demand.kind === "reparations") {
    const player = state.nations[playerId];
    const enemy = state.nations[enemyId];
    if (player && enemy) {
      const take = Math.min(28, Math.max(8, enemy.treasury * 0.18));
      enemy.treasury -= take;
      player.treasury += take;
    }
  }
}

export function handleWarCollapse(state: GameState, war: War): void {
  const playerId = state.player.nationId;
  const involved = isWarParty(war, playerId);
  const front = war.front ?? 0;
  if (!involved) {
    const loser = front > 0 ? war.defenderId : war.attackerId;
    const winner = front > 0 ? war.attackerId : war.defenderId;
    const id = loser + "-frontier";
    if (Math.abs(front) >= 50 && ownerOfTerritory(state, id) === loser) {
      annexTerritory(state, id, winner);
      pushNews(state, nationName(state, winner) + " takes the frontier of " + nationName(state, loser) + " in the settlement.", "major");
    }
    finishWar(state, war, "collapse");
    return;
  }
  const enemyId = enemyOfPlayer(war, playerId);
  const player = state.nations[playerId];
  const enemy = state.nations[enemyId];
  const progress = warSide(war, playerId) === "attacker" ? front : -front;
  const playerCollapsed = progress <= -100 || (player?.military ?? 0) < 12 || (player?.warExhaustion ?? 0) > 92;
  const enemyCollapsed = progress >= 100 || (enemy?.military ?? 0) < 12 || (enemy?.warExhaustion ?? 0) > 92;
  const playerWinning = (player?.military ?? 0) + 4 >= (enemy?.military ?? 0);

  if (progress >= 100 || (progress > -100 && enemyCollapsed && (!playerCollapsed || playerWinning))) {
    openPeaceConference(state, war.id, "capitulation");
    return;
  }

  applyDefeatSettlement(state, war);
}

function applyDefeatSettlement(state: GameState, war: War): void {
  const playerId = state.player.nationId;
  const enemyId = enemyOfPlayer(war, playerId);
  const lost: string[] = [];
  if (war.attackerId !== playerId && war.defenderId !== playerId) {
    const principal = war.attackerId === enemyId ? war.defenderId : war.attackerId;
    const border = principal + "-frontier";
    if (Math.abs(war.front ?? 0) >= 50 && ownerOfTerritory(state,border) === principal) {
      annexTerritory(state,border,enemyId);
    }
    finishWar(state,war,"collapse");
    presentPostWarTally(state,war,"defeat",[],lost);
    return;
  }
  const home = playerId + "-frontier";
  const occupiedHome = (war.front ?? 0) * (war.attackerId === playerId ? 1 : -1) <= -50 &&
    [war.attackerId, war.defenderId].includes(playerId) && ownerOfTerritory(state, home) === playerId;
  const owned = territoriesOwnedByPlayer(state);
  const frontier = owned.find((territoryId) => territoryById(state.era, territoryId)?.kind === "frontier") ?? owned[0];
  if (occupiedHome) {
    annexTerritory(state, home, enemyId);
    lost.push(home);
  } else if (frontier) {
    releaseTerritory(state, frontier);
    lost.push(frontier);
  } else {
    const homeFrontier = `${playerId}-frontier`;
    if (ownerOfTerritory(state, homeFrontier) === playerId) {
      annexTerritory(state, homeFrontier, enemyId);
      lost.push(homeFrontier);
    }
  }
  finishWar(state, war, "collapse");
  presentPostWarTally(state, war, "defeat", [], lost);
}

export function concludeCeasefireWithTally(state: GameState, war: War): void {
  if (war.active) finishWar(state, war, "ceasefire");
  const playerId = state.player.nationId;
  if (isWarParty(war, playerId)) {
    presentPostWarTally(state, war, "ceasefire", [], []);
  }
}

export function dismissPostWarTally(state: GameState): string | null {
  if (!state.postWarTally) return "No post-war tally is open.";
  state.postWarTally = null;
  return null;
}

export function playerTruceWith(state: GameState, targetId: string): boolean {
  const playerId = state.player.nationId;
  return state.wars.some(
    (war) =>
      !war.active &&
      (war.truceUntilDay ?? 0) > state.dayIndex &&
      ((war.attackerId === playerId && war.defenderId === targetId) ||
        (war.defenderId === playerId && war.attackerId === targetId)),
  );
}
