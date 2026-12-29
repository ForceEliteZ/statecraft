import { expose, exposureRisk } from "./exposure";
import { nationDefMap } from "./data/nations";
import { chance } from "./rng";
import { adjustRelation, nationName, pushNews } from "./state";
import type { CovertOp, GameState, SpyNetwork } from "./types";

export function networkFor(state: GameState, ownerId: string, targetId: string): SpyNetwork | undefined {
  return state.networks.find((network) => network.ownerId === ownerId && network.targetId === targetId);
}

export function assignNetwork(state: GameState, targetId: string, agencyId: string): string | null {
  const playerId = state.player.nationId;
  if (targetId === playerId) return "Domestic agencies already cover the home front.";
  if (!state.nations[targetId]) return "Unknown target.";
  const agencies = nationDefMap(state.era)[playerId]?.agencies ?? [];
  const agency = agencies.find((item) => item.id === agencyId);
  if (!agency) return "Unknown agency.";
  if (agency.role !== "foreign_intel" && agency.role !== "signals" && agency.role !== "military") {
    return "That agency cannot run a foreign network.";
  }
  const existing = networkFor(state, playerId, targetId);
  if (existing) {
    existing.agencyId = agencyId;
    pushNews(state, `${agency.short} assumes the ${nationName(state, targetId)} network.`, "info");
    return null;
  }
  if (state.nations[playerId].treasury < 4) return "Need 4 treasury.";
  state.networks.push({
    id: `net-${playerId}-${targetId}`,
    ownerId: playerId,
    targetId,
    agencyId,
    coverage: 8,
  });
  const nation = state.nations[playerId];
  if (nation) nation.treasury -= 4;
  pushNews(state, `${agency.short} begins building a network in ${nationName(state, targetId)}.`, "info");
  return null;
}

export function tickNetworks(state: GameState): void {
  const intelBudget = state.player.budget.intelligence;
  for (const network of state.networks) {
    if (network.ownerId === state.player.nationId) {
      const gain = 0.18 + intelBudget * 0.012 + (network.agencyId ? 0.04 : 0);
      network.coverage = Math.min(100, network.coverage + gain);
    } else {
      network.coverage = Math.min(100, network.coverage + 0.25);
    }
  }
}

export function runCovertOp(state: GameState, targetId: string, op: CovertOp): string | null {
  const playerId = state.player.nationId;
  if (op === "counterintel") {
    const foreign = state.networks.filter((network) => network.targetId === playerId && network.ownerId !== playerId);
    if (foreign.length === 0) return "No foreign networks detected at actionable strength.";
    for (const network of foreign) network.coverage = Math.max(0, network.coverage - 12);
    pushNews(state, "Counterintelligence sweep degrades foreign networks.", "major");
    return null;
  }

  const network = networkFor(state, playerId, targetId);
  const needed = op === "steal_intel" ? 35 : op === "influence" ? 50 : 60;
  if (!network || network.coverage < needed) {
    return `Coverage must reach ${needed}% before this operation.`;
  }
  const target = state.nations[targetId];
  if (!target) return "Unknown target.";

  if (state.player.cooldowns["operation_"+targetId]) return "Network recovering.";
  state.player.cooldowns["operation_"+targetId] = 7;
  const exposed = chance(state, exposureRisk(network.coverage));
  if (op === "steal_intel") {
    network.coverage = Math.min(100, network.coverage + 8);
    state.player.politicalCapital = Math.min(100, state.player.politicalCapital + 3);
    pushNews(state, `Intelligence haul from ${nationName(state, targetId)} improves the dossier.`, "major");
  } else if (op === "sabotage") {
    target.economy = Math.max(0, target.economy - 3);
    target.stability = Math.max(0, target.stability - 2);
    state.worldTension = Math.min(100, state.worldTension + 2);
    state.recentCovert[targetId] = state.dayIndex;
    pushNews(state, `Infrastructure sabotage reported in ${nationName(state, targetId)}.`, "major");
  } else if (op === "influence") {
    target.stability = Math.max(0, target.stability - 2);
    target.approval = Math.max(0, target.approval - 2);
    adjustRelation(state, playerId, targetId, -3);
    state.recentCovert[targetId] = state.dayIndex;
    pushNews(state, `Opposition funding and influence operations surface in ${nationName(state, targetId)}.`, "info");
  }

  if (exposed) {
    expose(state,playerId,targetId,op === "steal_intel" ? "intelligence theft" : op === "influence" ? "election interference" : "sabotage",op === "steal_intel" ? 1 : 2);
    adjustRelation(state, playerId, targetId, -10);
    network.coverage = Math.max(5, network.coverage - 15);
    state.worldTension = Math.min(100, state.worldTension + 3);
    const home = state.nations[playerId];
    if (home) home.approval = Math.max(0, home.approval - 2);
    pushNews(state, `Covert operation in ${nationName(state, targetId)} is exposed.`, "crisis");
  }
  return null;
}

export function visibleIntel(state: GameState, targetId: string): {
  coverage: number;
  stability: number | null;
  military: number | null;
  approval: number | null;
  intention: string | null;
  economy: number | null;
} {
  if (targetId === state.player.nationId) {
    const self = state.nations[targetId];
    return {
      coverage: 100,
      stability: self?.stability ?? null,
      military: self?.military ?? null,
      approval: self?.approval ?? null,
      intention: self?.intention ?? null,
      economy: self?.economy ?? null,
    };
  }
  const coverage = networkFor(state, state.player.nationId, targetId)?.coverage ?? 0;
  const target = state.nations[targetId];
  return {
    coverage,
    stability: coverage >= 25 ? (target?.stability ?? null) : null,
    economy: coverage >= 35 ? (target?.economy ?? null) : null,
    military: coverage >= 45 ? (target?.military ?? null) : null,
    approval: coverage >= 55 ? (target?.approval ?? null) : null,
    intention: coverage >= 65 ? (target?.intention ?? null) : null,
  };
}
