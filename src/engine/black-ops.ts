import { expose, flagRisk, technicalRisk } from "./exposure";
import { networkFor } from "./intel";
import { chance } from "./rng";
import { adjustRelation, allocId, nationName, pushNews } from "./state";
import type {
  EconomicMove,
  EmbargoCommodity,
  FalseFlagIncident,
  GameState,
  TechnicalOp,
} from "./types";

export const INCIDENT_LABEL: Record<FalseFlagIncident, string> = {
  border_clash: "Border clash",
  embassy_attack: "Embassy attack",
  maritime_incident: "Maritime incident",
  infrastructure_blast: "Infrastructure blast",
};

export const CYBER_LABEL: Record<TechnicalOp, string> = {
  degrade_radar: "Degrade air-defense radar",
  degrade_grid: "Disrupt the power grid",
  sigint_wiretap: "SIGINT / wiretap sweep",
  radar_jamming: "Radar jamming",
  sabotage: "Infrastructure sabotage",
};

export function technicalOpsFor(era: GameState["era"]): TechnicalOp[] {
  return era === "coldwar" ? ["sigint_wiretap", "radar_jamming", "sabotage"] : ["degrade_radar", "degrade_grid"];
}

export const CYBER_UNLOCK_THRESHOLD = 40;
export const SIGINT_UNLOCK_THRESHOLD = 30;

export function displayedTechPercent(progress: number): number {
  return Math.round(progress);
}

export function technicalOpsReady(state: GameState): { ready: boolean; reason: string | null; shown: number; threshold: number } {
  const playerId = state.player.nationId;
  const tech = state.tech[playerId];
  if (state.era === "modern") {
    const shown = displayedTechPercent(tech?.progress.cyber_ew ?? 0);
    const ready = Boolean(tech?.unlocked.includes("cyber_ew") || shown >= CYBER_UNLOCK_THRESHOLD);
    return {
      ready,
      reason: ready ? null : `Cyber & Electronic Warfare research must reach ${CYBER_UNLOCK_THRESHOLD}% or be fielded. Now ${shown}%.`,
      shown,
      threshold: CYBER_UNLOCK_THRESHOLD,
    };
  }
  const shown = displayedTechPercent(tech?.progress.recon_sigint ?? 0);
  const ready = Boolean(tech?.unlocked.includes("recon_sigint") || shown >= SIGINT_UNLOCK_THRESHOLD);
  return {
    ready,
    reason: ready ? null : `Reconnaissance Satellites & SIGINT research must reach ${SIGINT_UNLOCK_THRESHOLD}% or be fielded. Now ${shown}%.`,
    shown,
    threshold: SIGINT_UNLOCK_THRESHOLD,
  };
}

export const ECONOMIC_LABEL: Record<EconomicMove, string> = {
  sanctions_package: "Sanctions package",
  embargo_energy: "Energy embargo",
  embargo_semiconductor: "Semiconductor embargo",
  embargo_grain: "Grain embargo",
};

const COMMODITY_FOR_MOVE: Record<Exclude<EconomicMove, "sanctions_package">, EmbargoCommodity> = {
  embargo_energy: "energy",
  embargo_semiconductor: "semiconductor",
  embargo_grain: "grain",
};

export function casusBelliAgainst(state: GameState, targetId: string): boolean {
  return Boolean(state.blackOps.casusBelli && state.blackOps.casusBelli.againstId === targetId && state.blackOps.casusBelli.daysLeft > 0);
}

export function applyCasusBelliWarBonus(state: GameState, targetId: string): void {
  if (!casusBelliAgainst(state, targetId)) return;
  const nation = state.nations[state.player.nationId];
  if (nation) {
    nation.approval = Math.min(100, nation.approval + 5);
    nation.legislativeSupport = Math.min(100, nation.legislativeSupport + 3);
  }
  pushNews(state, "The staged incident is cited as a casus belli. Wartime approval firms up.", "major", "alert");
}

export function planFalseFlag(state: GameState, attributedId: string, incident: FalseFlagIncident): string | null {
  const playerId = state.player.nationId;
  if (attributedId === playerId) return "A false flag must be attributed to a rival.";
  if (!state.nations[attributedId]) return "Unknown rival.";
  const network = networkFor(state, playerId, attributedId);
  if (!network || network.coverage < 40) return "Coverage must reach 40% to stage a deniable incident.";
  const player = state.nations[playerId];
  if (!player) return "Nation missing.";
  if (player.treasury < 10) return "Insufficient treasury.";
  if (state.player.politicalCapital < 6) return "Insufficient political capital.";

  player.treasury -= 10;
  state.player.politicalCapital -= 6;
  const record = {
    id: allocId(state, "flag"),
    attributedId,
    incident,
    exposed: false,
    dayIndex: state.dayIndex,
  };
  state.blackOps.falseFlags.unshift(record);

  const exposed = chance(state, flagRisk(network.coverage));
  if (exposed) {
    record.exposed = true;
    expose(state,playerId,attributedId,"staged incident",3);
    player.approval = Math.max(0, player.approval - 12);
    player.stability = Math.max(0, player.stability - 6);
    player.legislativeSupport = Math.max(0, player.legislativeSupport - 8);
    adjustRelation(state, playerId, attributedId, -22);
    for (const nationId of Object.keys(state.nations)) {
      if (nationId === playerId || nationId === attributedId) continue;
      adjustRelation(state, nationId, playerId, -6);
    }
    state.worldTension = Math.min(100, state.worldTension + 8);
    network.coverage = Math.max(5, network.coverage - 20);
    state.blackOps.casusBelli = null;
    pushNews(
      state,
      `False-flag exposure: the ${INCIDENT_LABEL[incident].toLowerCase()} blamed on ${nationName(state, attributedId)} is traced home.`,
      "crisis",
      "alert",
    );
    state.pendingAutoPause = "False-flag exposure";
    return null;
  }

  player.approval = Math.min(100, player.approval + 6);
  adjustRelation(state, playerId, attributedId, -14);
  state.worldTension = Math.min(100, state.worldTension + 5);
  state.blackOps.casusBelli = {
    againstId: attributedId,
    attributedId,
    daysLeft: 21,
    incident,
  };
  pushNews(
    state,
    `${INCIDENT_LABEL[incident]} is attributed to ${nationName(state, attributedId)}. Public anger hardens toward war.`,
    "crisis",
    "alert",
  );
  return null;
}

export function runCyberOp(state: GameState, targetId: string, op: TechnicalOp): string | null {
  const allowed = technicalOpsFor(state.era);
  if (!allowed.includes(op)) {
    return state.era === "coldwar"
      ? "Use SIGINT, radar jamming, or sabotage in the Cold War campaign."
      : "Offensive cyber operations belong to the 21st Century campaign.";
  }
  const playerId = state.player.nationId;
  if (targetId === playerId) return "Select a foreign target.";
  if (!state.nations[targetId]) return "Unknown target.";
  const network = networkFor(state, playerId, targetId);
  const unlock = technicalOpsReady(state);
  if (!unlock.ready) return unlock.reason;
  if (!network || network.coverage < 30) return "Coverage must reach 30% before this technical operation.";
  const player = state.nations[playerId];
  const target = state.nations[targetId];
  if (!player || !target) return "Nation missing.";
  if (player.treasury < 7) return "Insufficient treasury.";

  player.treasury -= 7;
  const detect = technicalRisk(network.coverage);
  const windowDays = op === "degrade_radar" || op === "radar_jamming" ? 4 : 5;
  state.blackOps.cyber = state.blackOps.cyber.filter((item) => !(item.targetId === targetId && item.op === op && item.attackerId === playerId));
  state.blackOps.cyber.push({
    id: allocId(state, "cyber"),
    attackerId: playerId,
    targetId,
    op,
    daysLeft: windowDays,
  });

  if (op === "degrade_radar" || op === "radar_jamming") {
    target.military = Math.max(0, target.military - 2);
    pushNews(
      state,
      state.era === "modern"
        ? `Cyber intrusion blinds air-defense radar in ${nationName(state, targetId)}. Strike windows are open.`
        : `Radar jamming disrupts air-defense sets in ${nationName(state, targetId)}. Strike windows are open.`,
      "major",
    );
  } else if (op === "sigint_wiretap") {
    network.coverage = Math.min(100, network.coverage + 8);
    pushNews(state, `SIGINT and wiretap coverage deepens inside ${nationName(state, targetId)}.`, "major");
  } else {
    target.economy = Math.max(0, target.economy - 3);
    target.stability = Math.max(0, target.stability - 2);
    pushNews(
      state,
      state.era === "modern"
        ? `Power-grid disruption cascades through ${nationName(state, targetId)}.`
        : `Sabotage hits infrastructure in ${nationName(state, targetId)}.`,
      "major",
    );
  }

  if (chance(state, detect)) {
    expose(state,playerId,targetId,CYBER_LABEL[op],op==="sigint_wiretap"?1:2);
    adjustRelation(state, playerId, targetId, -12);
    state.worldTension = Math.min(100, state.worldTension + 3);
    player.approval = Math.max(0, player.approval - 2);
    pushNews(
      state,
      state.era === "modern"
        ? `${nationName(state, targetId)} attributes a cyberattack to ${nationName(state, playerId)}.`
        : `${nationName(state, targetId)} protests a technical penetration linked to ${nationName(state, playerId)}.`,
      "crisis",
    );
  }
  return null;
}

export function radarDegraded(state: GameState, targetId: string): boolean {
  return state.blackOps.cyber.some(
    (item) => item.targetId === targetId && (item.op === "degrade_radar" || item.op === "radar_jamming") && item.daysLeft > 0,
  );
}

export function gridDegraded(state: GameState, targetId: string): boolean {
  return state.blackOps.cyber.some(
    (item) => item.targetId === targetId && (item.op === "degrade_grid" || item.op === "sabotage") && item.daysLeft > 0,
  );
}

export function runEconomicWarfare(state: GameState, targetId: string, move: EconomicMove): string | null {
  const playerId = state.player.nationId;
  if (targetId === playerId) return "Select a foreign target.";
  const player = state.nations[playerId];
  const target = state.nations[targetId];
  if (!player || !target) return "Unknown target.";

  if (move === "sanctions_package") {
    if (player.treasury < 4) return "Insufficient treasury.";
    player.treasury -= 4;
    state.sanctions[playerId] ??= [];
    if (!state.sanctions[playerId].includes(targetId)) state.sanctions[playerId].push(targetId);
    target.economy = Math.max(0, target.economy - 4);
    target.treasury = Math.max(0, target.treasury - 8);
    adjustRelation(state, playerId, targetId, -14);
    state.worldTension = Math.min(100, state.worldTension + 3);
    player.approval = Math.min(100, player.approval + 1);
    pushNews(state, `${nationName(state, playerId)} opens a full sanctions package against ${nationName(state, targetId)}.`, "major");
    return null;
  }

  const commodity = COMMODITY_FOR_MOVE[move];
  if (state.era === "coldwar" && commodity === "semiconductor") {
    return "Semiconductor embargoes belong to the 21st Century campaign.";
  }
  const already = state.blackOps.embargoes.some(
    (item) => item.fromId === playerId && item.targetId === targetId && item.commodity === commodity,
  );
  if (already) return "That embargo is already in force.";
  if (player.treasury < 5) return "Insufficient treasury.";
  player.treasury -= 5;
  state.blackOps.embargoes.push({ fromId: playerId, targetId, commodity });
  const hit = commodity === "energy" ? 3.2 : commodity === "grain" ? 2.6 : 3.8;
  target.economy = Math.max(0, target.economy - hit);
  adjustRelation(state, playerId, targetId, -10);
  state.worldTension = Math.min(100, state.worldTension + 2);
  pushNews(
    state,
    `${nationName(state, playerId)} embargoes ${commodity} shipments to ${nationName(state, targetId)}.`,
    "major",
  );
  return null;
}

export function liftEmbargo(state: GameState, targetId: string, commodity: EmbargoCommodity): string | null {
  const playerId = state.player.nationId;
  const before = state.blackOps.embargoes.length;
  state.blackOps.embargoes = state.blackOps.embargoes.filter(
    (item) => !(item.fromId === playerId && item.targetId === targetId && item.commodity === commodity),
  );
  if (state.blackOps.embargoes.length === before) return "No matching embargo to lift.";
  adjustRelation(state, playerId, targetId, 5);
  pushNews(state, `${nationName(state, playerId)} lifts the ${commodity} embargo on ${nationName(state, targetId)}.`, "info");
  return null;
}

export function fundProxy(state: GameState, warId: string, sideId: string): string | null {
  const war = state.wars.find((item) => item.id === warId && item.active);
  if (!war) return "No active conflict.";
  if (war.attackerId === state.player.nationId || war.defenderId === state.player.nationId) {
    return "Proxy funding is for foreign wars.";
  }
  if (sideId !== war.attackerId && sideId !== war.defenderId) return "Choose a belligerent.";
  const player = state.nations[state.player.nationId];
  if (!player) return "Nation missing.";
  if (player.treasury < 12) return "Insufficient treasury.";
  player.treasury -= 12;
  state.blackOps.proxies = state.blackOps.proxies.filter((item) => item.warId !== warId);
  state.blackOps.proxies.push({ warId, sideId, dailyCost: 1.4 });
  const side = state.nations[sideId];
  if (side) side.military = Math.min(100, side.military + 2);
  war.intensity = Math.min(100, war.intensity + 6);
  state.worldTension = Math.min(100, state.worldTension + 2);
  adjustRelation(state, state.player.nationId, sideId, 6);
  const other = sideId === war.attackerId ? war.defenderId : war.attackerId;
  adjustRelation(state, state.player.nationId, other, -8);
  pushNews(
    state,
    `${nationName(state, state.player.nationId)} funds proxy forces for ${nationName(state, sideId)} in the ${nationName(state, war.attackerId)}–${nationName(state, war.defenderId)} war.`,
    "major",
  );
  return null;
}

export function haltProxy(state: GameState, warId: string): string | null {
  const before = state.blackOps.proxies.length;
  state.blackOps.proxies = state.blackOps.proxies.filter((item) => item.warId !== warId);
  if (state.blackOps.proxies.length === before) return "No proxy funding is active in that war.";
  pushNews(state, "Proxy funding is cut off.", "info");
  return null;
}

export function tickBlackOps(state: GameState): void {
  if (state.blackOps.casusBelli) {
    state.blackOps.casusBelli.daysLeft -= 1;
    if (state.blackOps.casusBelli.daysLeft <= 0) state.blackOps.casusBelli = null;
  }

  for (const window of state.blackOps.cyber) window.daysLeft -= 1;
  state.blackOps.cyber = state.blackOps.cyber.filter((item) => item.daysLeft > 0);

  for (const embargo of state.blackOps.embargoes) {
    const target = state.nations[embargo.targetId];
    if (!target) continue;
    const drain = embargo.commodity === "energy" ? 0.05 : embargo.commodity === "grain" ? 0.04 : 0.06;
    target.economy = Math.max(0, target.economy - drain);
    if (embargo.fromId === state.player.nationId) {
      const player = state.nations[state.player.nationId];
      if (player && embargo.commodity === "energy") player.economy = Math.max(0, player.economy - 0.01);
    }
  }

  const player = state.nations[state.player.nationId];
  for (const proxy of state.blackOps.proxies) {
    const war = state.wars.find((item) => item.id === proxy.warId && item.active);
    if (!war) {
      proxy.dailyCost = 0;
      continue;
    }
    if (player) player.treasury = Math.round((player.treasury - proxy.dailyCost) * 10) / 10;
    const side = state.nations[proxy.sideId];
    if (side) side.military = Math.min(100, side.military + 0.08);
    war.intensity = Math.min(100, war.intensity + 0.15);
  }
  state.blackOps.proxies = state.blackOps.proxies.filter((proxy) =>
    state.wars.some((war) => war.id === proxy.warId && war.active),
  );
}
