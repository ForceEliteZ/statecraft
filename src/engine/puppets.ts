import { clamp } from "./calendar";
import { nationIdeology } from "./ideology";
import { territoriesOfNation } from "./data/territories";
import { ownerOfTerritory, setNationStatus } from "./occupation";
import { warSide } from "./warSides";
import { adjustRelation, getRelation, nationName, pushNews } from "./state";
import type { GameState, Ideology, PuppetAction, PuppetRecord, War } from "./types";

export const PUPPET_TRIBUTE_BASE = 0.08;

export function puppetRecord(state: GameState, nationId: string): PuppetRecord | undefined {
  return state.puppets[nationId];
}

export function isPuppetOf(state: GameState, nationId: string, overlordId: string): boolean {
  const record = state.puppets[nationId];
  return Boolean(record && record.overlordId === overlordId);
}

export function overlordOf(state: GameState, nationId: string): string | null {
  return state.puppets[nationId]?.overlordId ?? state.sovereignty[nationId]?.overlordId ?? null;
}

export function puppetsOf(state: GameState, overlordId: string): PuppetRecord[] {
  return Object.values(state.puppets).filter((record) => record.overlordId === overlordId);
}

export function playerPuppets(state: GameState): PuppetRecord[] {
  return puppetsOf(state, state.player.nationId);
}

export function remainingPuppetDistricts(state: GameState, nationId: string): string[] {
  return territoriesOfNation(state.era, nationId)
    .map((territory) => territory.id)
    .filter((territoryId) => ownerOfTerritory(state, territoryId) === nationId);
}

export function puppetTributeValue(state: GameState, nationId: string): {
  treasury: number;
  industry: number;
  supplies: number;
} {
  const record = state.puppets[nationId];
  const nation = state.nations[nationId];
  if (!record || !nation) return { treasury: 0, industry: 0, supplies: 0 };
  const districts = remainingPuppetDistricts(state, nationId).length;
  const scale = Math.max(0.35, districts / 2);
  const loyaltyFactor = 0.55 + record.loyalty / 220;
  const control = 1.15 - record.autonomy / 180;
  const treasury = Math.round(nation.economy * record.tributeRate * scale * loyaltyFactor * control * 10) / 10;
  const industry = Math.round(nation.economy * 0.012 * scale * control * 10) / 10;
  const supplies = Math.round((nation.military * 0.018 + 0.4) * scale * control * 10) / 10;
  return { treasury, industry, supplies };
}

export function dailyPuppetTribute(state: GameState, overlordId = state.player.nationId): {
  treasury: number;
  industry: number;
  supplies: number;
  puppets: { nationId: string; treasury: number; supplies: number }[];
} {
  const puppets = puppetsOf(state, overlordId).map((record) => {
    const value = puppetTributeValue(state, record.nationId);
    return { nationId: record.nationId, treasury: value.treasury, supplies: value.supplies, industry: value.industry };
  });
  return {
    treasury: Math.round(puppets.reduce((sum, item) => sum + item.treasury, 0) * 10) / 10,
    industry: Math.round(puppets.reduce((sum, item) => sum + item.industry, 0) * 10) / 10,
    supplies: Math.round(puppets.reduce((sum, item) => sum + item.supplies, 0) * 10) / 10,
    puppets: puppets.map(({ nationId, treasury, supplies }) => ({ nationId, treasury, supplies })),
  };
}

export function installPuppet(state: GameState, nationId: string, overlordId: string): PuppetRecord | null {
  if (!state.nations[nationId] || !state.nations[overlordId] || nationId === overlordId) return null;
  if (remainingPuppetDistricts(state, nationId).length === 0) return null;
  const overlordIdeology = nationIdeology(state, overlordId);
  state.ideologies[nationId] = overlordIdeology;
  setNationStatus(state, nationId, nationId, "puppet", overlordId);
  const nation = state.nations[nationId];
  nation.intention = `Client government aligned with ${nationName(state, overlordId)}`;
  nation.civilLiberties = clamp(nation.civilLiberties - 8, 0, 100);
  nation.institutionalIndependence = clamp(nation.institutionalIndependence - 18, 0, 100);
  const record: PuppetRecord = {
    nationId,
    overlordId,
    loyalty: 58,
    autonomy: 42,
    tributeRate: PUPPET_TRIBUTE_BASE,
    installedOnDay: state.dayIndex,
    lastActionDay: state.dayIndex,
    independencePressure: 8,
  };
  state.puppets[nationId] = record;
  alignPuppetDiplomacy(state, nationId, overlordId);
  pushNews(
    state,
    `${nationName(state, overlordId)} installs a loyal client regime in ${nationName(state, nationId)}.`,
    "major",
    overlordId === state.player.nationId ? "alert" : "world",
  );
  return record;
}

export function alignPuppetDiplomacy(state: GameState, nationId: string, overlordId: string): void {
  adjustRelation(state, nationId, overlordId, 18);
  for (const otherId of Object.keys(state.nations)) {
    if (otherId === nationId || otherId === overlordId) continue;
    const overlordRelation = getRelation(state, overlordId, otherId);
    const current = getRelation(state, nationId, otherId);
    const target = current * 0.35 + overlordRelation * 0.65;
    adjustRelation(state, nationId, otherId, target - current);
  }
}

export function puppetBlocksWar(state: GameState, attackerId: string, defenderId: string): string | null {
  const attackerOverlord = overlordOf(state, attackerId);
  if (!attackerOverlord) return null;
  if (defenderId === attackerOverlord) {
    return `${nationName(state, attackerId)} cannot declare war on its overlord.`;
  }
  const defenderOverlord = overlordOf(state, defenderId);
  if (defenderOverlord === attackerOverlord) {
    return "Client states of the same overlord cannot open a separate war.";
  }
  if (attackerId !== state.player.nationId) {
    return `${nationName(state, attackerId)} cannot declare war without its overlord.`;
  }
  return null;
}

export function puppetVoteSponsor(state: GameState, voterId: string): string {
  return overlordOf(state, voterId) ?? voterId;
}

export function callPuppetToArms(state: GameState, puppetId: string, warId?: string): string | null {
  const record = state.puppets[puppetId];
  if (!record || record.overlordId !== state.player.nationId) return "That government is not your puppet.";
  const war =
    (warId ? state.wars.find((item) => item.id === warId && item.active) : null) ??
    state.wars.find((item) => item.active && warSide(item, state.player.nationId));
  if (!war) return "No active war is available for a call to arms.";
  const side = warSide(war, state.player.nationId);
  if (!side) return "You are not a party to that war.";
  if (warSide(war, puppetId)) return `${nationName(state, puppetId)} is already in this war.`;
  if (record.loyalty < 28) return `${nationName(state, puppetId)} is too disloyal to answer a call to arms.`;
  if (side === "attacker") war.attackerAllies = [...(war.attackerAllies ?? []), puppetId];
  else war.defenderAllies = [...(war.defenderAllies ?? []), puppetId];
  record.loyalty = clamp(record.loyalty - 4, 0, 100);
  record.lastActionDay = state.dayIndex;
  const puppet = state.nations[puppetId];
  if (puppet) puppet.warExhaustion = clamp(puppet.warExhaustion + 6, 0, 100);
  const formation = state.units.find((unit) => unit.ownerId === puppetId && unit.type === "ground" && !unit.transit);
  if (formation) {
    formation.locationId = war.theaterId;
    formation.engagedIn = war.id;
  }
  pushNews(
    state,
    `${nationName(state, puppetId)} answers the call to arms and joins the war.`,
    "crisis",
    "alert",
  );
  return null;
}

export function applyPuppetAction(
  state: GameState,
  targetId: string,
  action: PuppetAction,
  warId?: string,
): string | null {
  const record = state.puppets[targetId];
  if (!record || record.overlordId !== state.player.nationId) return "That government is not your puppet.";
  const player = state.nations[state.player.nationId];
  const puppet = state.nations[targetId];
  if (!player || !puppet) return "Nation missing.";

  if (action === "call_to_arms") return callPuppetToArms(state, targetId, warId);

  if (action === "extract_tribute") {
    const value = puppetTributeValue(state, targetId);
    const take = Math.max(4, Math.round(value.treasury * 8 + puppet.treasury * 0.08));
    if (puppet.treasury < 2) return "The puppet treasury is exhausted.";
    const actual = Math.min(take, Math.max(2, puppet.treasury));
    puppet.treasury -= actual;
    player.treasury += actual;
    record.tributeRate = clamp(record.tributeRate + 0.02, 0.04, 0.22);
    record.loyalty = clamp(record.loyalty - 9, 0, 100);
    record.autonomy = clamp(record.autonomy - 3, 0, 100);
    record.independencePressure = clamp(record.independencePressure + 8, 0, 100);
    record.lastActionDay = state.dayIndex;
    pushNews(state, `Emergency tribute of ${actual.toFixed(0)} is extracted from ${nationName(state, targetId)}.`, "major", "alert");
    return null;
  }

  if (action === "tighten_control") {
    if (state.player.politicalCapital < 5) return "Insufficient political capital.";
    state.player.politicalCapital -= 5;
    record.autonomy = clamp(record.autonomy - 12, 4, 100);
    record.loyalty = clamp(record.loyalty - 6, 0, 100);
    record.tributeRate = clamp(record.tributeRate + 0.015, 0.04, 0.22);
    record.independencePressure = clamp(record.independencePressure + 6, 0, 100);
    record.lastActionDay = state.dayIndex;
    puppet.institutionalIndependence = clamp(puppet.institutionalIndependence - 8, 0, 100);
    puppet.civilLiberties = clamp(puppet.civilLiberties - 4, 0, 100);
    pushNews(state, `Control over ${nationName(state, targetId)} is tightened.`, "major", "alert");
    return null;
  }

  if (action === "invest_loyalty") {
    if (player.treasury < 10) return "Insufficient treasury.";
    player.treasury -= 10;
    record.loyalty = clamp(record.loyalty + 14, 0, 100);
    record.autonomy = clamp(record.autonomy + 4, 0, 100);
    record.independencePressure = clamp(record.independencePressure - 10, 0, 100);
    record.lastActionDay = state.dayIndex;
    puppet.stability = clamp(puppet.stability + 4, 0, 100);
    puppet.approval = clamp(puppet.approval + 3, 0, 100);
    adjustRelation(state, state.player.nationId, targetId, 6);
    pushNews(state, `Investment and patronage raise loyalty in ${nationName(state, targetId)}.`, "major", "alert");
    return null;
  }

  if (action === "release") {
    releasePuppet(state, targetId);
    return null;
  }

  return "Unknown puppet action.";
}

export function releasePuppet(state: GameState, nationId: string): void {
  const record = state.puppets[nationId];
  if (!record) return;
  delete state.puppets[nationId];
  const remaining = remainingPuppetDistricts(state, nationId);
  if (remaining.length === territoriesOfNation(state.era, nationId).length) {
    setNationStatus(state, nationId, nationId, "sovereign");
  }
  const nation = state.nations[nationId];
  if (nation) nation.intention = "Restored to independent government";
  adjustRelation(state, record.overlordId, nationId, 10);
  pushNews(
    state,
    `${nationName(state, record.overlordId)} releases ${nationName(state, nationId)} from client status.`,
    "major",
    record.overlordId === state.player.nationId ? "alert" : "world",
  );
}

export function tickPuppets(state: GameState): void {
  for (const record of Object.values(state.puppets)) {
    const puppet = state.nations[record.nationId];
    const overlord = state.nations[record.overlordId];
    if (!puppet || !overlord) {
      delete state.puppets[record.nationId];
      continue;
    }
    if (remainingPuppetDistricts(state, record.nationId).length === 0) {
      delete state.puppets[record.nationId];
      continue;
    }

    const tribute = puppetTributeValue(state, record.nationId);
    if (record.overlordId === state.player.nationId) {
      overlord.treasury = Math.round((overlord.treasury + tribute.treasury) * 10) / 10;
      overlord.economy = clamp(overlord.economy + tribute.industry * 0.04, 0, 100);
      state.industry.supplies = Math.round((state.industry.supplies + tribute.supplies) * 10) / 10;
    } else {
      overlord.treasury = Math.round((overlord.treasury + tribute.treasury * 0.6) * 10) / 10;
    }
    puppet.treasury = Math.max(0, Math.round((puppet.treasury - tribute.treasury * 0.7) * 10) / 10);

    const atWar = state.wars.some((war) => war.active && warSide(war, record.nationId));
    const drift =
      (record.autonomy - 40) * 0.01 -
      (record.tributeRate - PUPPET_TRIBUTE_BASE) * 18 -
      (atWar ? 0.18 : 0) +
      (record.loyalty > 70 ? 0.08 : 0);
    record.loyalty = clamp(record.loyalty + drift, 0, 100);
    record.independencePressure = clamp(
      record.independencePressure + (record.loyalty < 35 ? 0.7 : -0.15) + (record.autonomy > 70 ? 0.25 : 0),
      0,
      100,
    );

    if (record.overlordId === state.player.nationId && record.loyalty < 24 && record.independencePressure > 62) {
      triggerIndependencePushback(state, record);
    }

    puppet.intention = `Client of ${nationName(state, record.overlordId)} · loyalty ${Math.round(record.loyalty)}`;
    const aligned: Ideology = nationIdeology(state, record.overlordId);
    if (state.ideologies[record.nationId] !== aligned && record.loyalty >= 40) {
      state.ideologies[record.nationId] = aligned;
    }
  }
}

function triggerIndependencePushback(state: GameState, record: PuppetRecord): void {
  record.independencePressure = 28;
  record.loyalty = clamp(record.loyalty + 4, 0, 100);
  record.autonomy = clamp(record.autonomy + 8, 0, 100);
  const existing = state.standoffs.find(
    (item) =>
      item.active &&
      ((item.aggressorId === record.nationId && item.targetId === record.overlordId) ||
        (item.aggressorId === record.overlordId && item.targetId === record.nationId)),
  );
  if (!existing) {
    state.standoffs.unshift({
      id: `standoff-puppet-${record.nationId}-${state.dayIndex}`,
      aggressorId: record.nationId,
      targetId: record.overlordId,
      intensity: 46,
      days: 0,
      active: true,
      cause: "Independence agitation in a client state",
    });
  }
  adjustRelation(state, record.overlordId, record.nationId, -12);
  state.worldTension = clamp(state.worldTension + 3, 0, 100);
  pushNews(
    state,
    `${nationName(state, record.nationId)} pushes back against ${nationName(state, record.overlordId)} and demands greater independence.`,
    "crisis",
    record.overlordId === state.player.nationId ? "alert" : "world",
  );
  if (record.overlordId === state.player.nationId && state.autoPause.crises) {
    state.pendingAutoPause = "Puppet independence crisis";
    state.paused = true;
  }
}

export function hydratePuppets(state: GameState): void {
  state.puppets ??= {};
  for (const [nationId, record] of Object.entries(state.sovereignty ?? {})) {
    if (record.status !== "puppet" || !record.overlordId || state.puppets[nationId]) continue;
    state.puppets[nationId] = {
      nationId,
      overlordId: record.overlordId,
      loyalty: 52,
      autonomy: 46,
      tributeRate: PUPPET_TRIBUTE_BASE,
      installedOnDay: state.dayIndex,
      lastActionDay: state.dayIndex,
      independencePressure: 10,
    };
  }
}

export function puppetWarContribution(state: GameState, war: War, nationId: string): number {
  const record = state.puppets[nationId];
  if (!record) return 0;
  if (!warSide(war, record.overlordId) || !warSide(war, nationId)) return 0;
  return 4 + record.loyalty * 0.04;
}
