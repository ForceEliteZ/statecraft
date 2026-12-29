import { expose, theftRisk } from "./exposure";
import { nationDefMap } from "./data/nations";
import { networkFor } from "./intel";
import { chance } from "./rng";
import { adjustRelation, allocId, nationName, pushNews } from "./state";
import type { Era, GameState, NationTechState, TechId } from "./types";

export const COLD_WAR_TECH_IDS: TechId[] = [
  "icbm_slbm_guidance",
  "supersonic_aviation",
  "sam_radar_defense",
  "nuclear_submarines",
  "recon_sigint",
  "mechanized_armor",
  "nuclear_weapons_program",
];

export const MODERN_TECH_IDS: TechId[] = [
  "hypersonic_missiles",
  "stealth_aviation",
  "integrated_abm",
  "cyber_ew",
  "drones_isr",
  "nuclear_triad",
];

export const TECH_IDS: TechId[] = [...COLD_WAR_TECH_IDS, ...MODERN_TECH_IDS];

export const TECH_LABEL: Record<TechId, string> = {
  icbm_slbm_guidance: "Early ICBM/SLBM Guidance",
  supersonic_aviation: "Supersonic Interceptors & Strategic Bombers",
  sam_radar_defense: "Early SAM/Radar Air Defense",
  nuclear_submarines: "Nuclear Submarines",
  recon_sigint: "Reconnaissance Satellites & SIGINT",
  mechanized_armor: "Mechanized Armor",
  nuclear_weapons_program: "Nuclear Weapons Program",
  hypersonic_missiles: "Hypersonic & Precision Missiles",
  stealth_aviation: "5th/6th-Gen Stealth Aviation",
  integrated_abm: "Integrated ABM/Air Defense",
  cyber_ew: "Cyber & Electronic Warfare",
  drones_isr: "Autonomous Drones & Satellite ISR",
  nuclear_triad: "Modernized Nuclear Triad",
};

export const TECH_DETAIL: Record<TechId, string> = {
  icbm_slbm_guidance: "Improves early ballistic accuracy for ICBM and SLBM shots.",
  supersonic_aviation: "Fields faster interceptors and longer-range strategic bombers.",
  sam_radar_defense: "Raises interception with early surface-to-air missiles and radar nets.",
  nuclear_submarines: "Extends sea-based deterrence and naval strike reach.",
  recon_sigint: "U-2, Corona, and wiretap coverage improve targeting and warning.",
  mechanized_armor: "Strengthens ground formations and theater staying power.",
  nuclear_weapons_program: "Lets a non-nuclear government research and field a first deterrent.",
  hypersonic_missiles: "Improves missile accuracy and lowers enemy intercept odds.",
  stealth_aviation: "Air sorties become harder to detect and intercept.",
  integrated_abm: "Raises interception against aircraft, cruise missiles, and ballistic shots.",
  cyber_ew: "Strengthens cyber and electronic attacks against radar nets and power grids.",
  drones_isr: "Persistent drone and satellite coverage improves strike timing.",
  nuclear_triad: "Modernizes the deterrent and can open a nuclear program for a non-nuclear state.",
};

export function techIdsFor(era: Era): TechId[] {
  return era === "coldwar" ? COLD_WAR_TECH_IDS : MODERN_TECH_IDS;
}

export function nuclearProgramId(era: Era): TechId {
  return era === "coldwar" ? "nuclear_weapons_program" : "nuclear_triad";
}

export function isNuclearTech(techId: TechId): boolean {
  return techId === "nuclear_weapons_program" || techId === "nuclear_triad";
}

function startProgress(era: Era, nuclear: boolean, major: boolean): Partial<Record<TechId, number>> {
  const progress: Partial<Record<TechId, number>> = {};
  for (const id of techIdsFor(era)) {
    progress[id] = major ? 10 : 4;
  }
  if (era === "coldwar") {
    progress.sam_radar_defense = major ? 16 : 6;
    progress.mechanized_armor = major ? 18 : 8;
    progress.recon_sigint = major ? 12 : 5;
    progress.nuclear_weapons_program = nuclear ? 100 : 8;
  } else {
    progress.integrated_abm = major ? 18 : 7;
    progress.cyber_ew = major ? 16 : 6;
    progress.drones_isr = major ? 14 : 5;
    progress.nuclear_triad = nuclear ? 100 : 6;
  }
  return progress;
}

export function emptyTechState(era: Era, major: boolean, nuclear: boolean): NationTechState {
  const unlocked: TechId[] = [];
  if (nuclear) unlocked.push(nuclearProgramId(era));
  return {
    progress: startProgress(era, nuclear, major),
    unlocked,
    focus: nuclear ? techIdsFor(era)[0] ?? null : nuclearProgramId(era),
    funding: major ? 36 : 18,
  };
}

function techMatchesEra(tech: NationTechState, era: Era): boolean {
  return techIdsFor(era).every((id) => typeof tech.progress[id] === "number");
}

export function seedTech(state: GameState): void {
  const defs = nationDefMap(state.era);
  for (const nationId of Object.keys(state.nations)) {
    const existing = state.tech[nationId];
    if (existing && techMatchesEra(existing, state.era)) continue;
    const def = defs[nationId];
    state.tech[nationId] = emptyTechState(
      state.era,
      Boolean(def?.major || def?.playable),
      Boolean(def?.nuclear),
    );
  }
}

export function grantNuclearCapability(state: GameState, nationId: string, reason: string): void {
  const nation = state.nations[nationId];
  if (!nation) return;
  nation.nuclearReady = Math.max(nation.nuclearReady, 42);
  const tech = state.tech[nationId];
  const program = nuclearProgramId(state.era);
  if (tech) {
    tech.progress[program] = 100;
    if (!tech.unlocked.includes(program)) tech.unlocked.push(program);
  }
  if (!state.units.some((unit) => unit.ownerId === nationId && unit.type === "nuclear")) {
    state.units.push({
      id: allocId(state, "unit"),
      ownerId: nationId,
      type: "nuclear",
      name: state.era === "coldwar" ? "Strategic rocket forces" : "Strategic nuclear command",
      strength: 72,
      locationId: nationId,
      homeId: nationId,
    });
  }
  pushNews(state, `${nationName(state, nationId)} ${reason}`, "crisis");
}

export function setTechFocus(state: GameState, techId: TechId): string | null {
  if (!techIdsFor(state.era).includes(techId)) return "That program is not available in this era.";
  const tech = state.tech[state.player.nationId];
  if (!tech) return "Research bureau missing.";
  if (tech.unlocked.includes(techId) && !isNuclearTech(techId)) return "That program is already fielded.";
  if (isNuclearTech(techId) && tech.unlocked.includes(techId) && (state.nations[state.player.nationId]?.nuclearReady ?? 0) >= 20) {
    return "That program is already fielded.";
  }
  tech.focus = techId;
  pushNews(state, `National laboratories prioritize ${TECH_LABEL[techId]}.`, "info");
  return null;
}

export function setTechFunding(state: GameState, value: number): string | null {
  const tech = state.tech[state.player.nationId];
  if (!tech) return "Research bureau missing.";
  tech.funding = Math.max(0, Math.min(100, Math.round(value)));
  return null;
}

function unlockIfReady(state: GameState, nationId: string, tech: NationTechState): void {
  for (const id of techIdsFor(state.era)) {
    if ((tech.progress[id] ?? 0) >= 100 && !tech.unlocked.includes(id)) {
      tech.progress[id] = 100;
      tech.unlocked.push(id);
      if (isNuclearTech(id)) {
        grantNuclearCapability(state, nationId, "fields a nuclear deterrent.");
      } else if (nationId === state.player.nationId || nationDefMap(state.era)[nationId]?.major) {
        pushNews(
          state,
          `${nationName(state, nationId)} fields ${TECH_LABEL[id]}.`,
          nationId === state.player.nationId ? "major" : "info",
        );
      }
      if (tech.focus === id) tech.focus = techIdsFor(state.era).find((item) => !tech.unlocked.includes(item)) ?? null;
    }
  }
}

export function dailyResearchCost(state: GameState) {
  const tech = state.tech[state.player.nationId];
  return tech ? 0.18 + tech.funding * 0.012 : 0;
}

export function tickTech(state: GameState): void {
  const defs = nationDefMap(state.era);
  const playerId = state.player.nationId;
  const playerNation = state.nations[playerId];
  const playerTech = state.tech[playerId];
  if (playerTech && playerNation) {
    const spend = dailyResearchCost(state);
    playerNation.treasury = Math.round((playerNation.treasury - spend) * 10) / 10;
  }

  for (const nationId of Object.keys(state.nations)) {
    const tech = state.tech[nationId];
    const def = defs[nationId];
    if (!tech || !def) continue;
    const researching = def.major || def.playable || def.nuclear;
    if (!researching) continue;

    const intelBoost = nationId === playerId ? state.player.budget.intelligence * 0.004 : 0.02;
    const base = 0.12 + tech.funding * 0.006 + intelBoost;
    for (const id of techIdsFor(state.era)) {
      if (tech.unlocked.includes(id)) continue;
      const focused = tech.focus === id ? 1.55 : 0.55;
      tech.progress[id] = Math.min(100, (tech.progress[id] ?? 0) + base * focused);
    }
    unlockIfReady(state, nationId, tech);
  }
}

export function leadingTech(state: GameState, tech: NationTechState): TechId {
  const ids = techIdsFor(state.era);
  let best: TechId = ids[0] ?? "nuclear_weapons_program";
  for (const id of ids) {
    if ((tech.progress[id] ?? 0) > (tech.progress[best] ?? 0)) best = id;
  }
  return best;
}

export function stealBlueprints(state: GameState, targetId: string, techId?: TechId): string | null {
  const playerId = state.player.nationId;
  if (targetId === playerId) return "Domestic laboratories are already open to you.";
  if (!state.nations[targetId]) return "Unknown target.";
  const network = networkFor(state, playerId, targetId);
  if (!network || network.coverage < 50) return "Coverage must reach 50% before blueprints can be copied.";
  const player = state.nations[playerId];
  if (!player) return "Nation missing.";
  if (player.treasury < 6) return "Insufficient treasury.";

  const targetTech = state.tech[targetId];
  const homeTech = state.tech[playerId];
  if (!targetTech || !homeTech) return "Research files are unavailable.";

  const eraIds = techIdsFor(state.era);
  const chosen = techId && eraIds.includes(techId) ? techId : leadingTech(state, targetTech);
  if ((targetTech.progress[chosen] ?? 0) < 12 && !targetTech.unlocked.includes(chosen)) {
    return "The target program is too immature to copy.";
  }

  player.treasury -= 6;
  const stolenUnlock = targetTech.unlocked.includes(chosen) && (homeTech.progress[chosen] ?? 0) >= 35;
  if (stolenUnlock && !homeTech.unlocked.includes(chosen)) {
    homeTech.progress[chosen] = 100;
    homeTech.unlocked.push(chosen);
    if (isNuclearTech(chosen)) grantNuclearCapability(state, playerId, "assembles a deterrent from stolen nuclear blueprints.");
    else pushNews(state, `Stolen ${TECH_LABEL[chosen]} blueprints from ${nationName(state, targetId)} are rushed into service.`, "major");
  } else {
    const gain = 14 + network.coverage * 0.12;
    homeTech.progress[chosen] = Math.min(
      100,
      Math.max(homeTech.progress[chosen] ?? 0, (targetTech.progress[chosen] ?? 0) * 0.55) + gain,
    );
    pushNews(state, `Blueprint theft copies ${TECH_LABEL[chosen]} research from ${nationName(state, targetId)}.`, "major");
    unlockIfReady(state, playerId, homeTech);
  }

  const detectChance = theftRisk(network.coverage,targetTech.unlocked.includes(chosen));
  network.coverage = Math.min(100, network.coverage + 3);
  if (chance(state, detectChance)) {
    expose(state,playerId,targetId,"blueprint theft",2);
    adjustRelation(state, playerId, targetId, -16);
    network.coverage = Math.max(5, network.coverage - 18);
    state.worldTension = Math.min(100, state.worldTension + 4);
    player.approval = Math.max(0, player.approval - 4);
    player.stability = Math.max(0, player.stability - 2);
    pushNews(
      state,
      `Diplomatic scandal: ${nationName(state, targetId)} exposes a blueprint theft by ${nationName(state, playerId)}.`,
      "crisis",
    );
  }
  return null;
}

export function techInterceptModifier(
  state: GameState,
  attackerId: string,
  targetId: string,
  kind: "air" | "missile" | "nuclear",
): number {
  let delta = 0;
  const attacker = state.tech[attackerId];
  const defender = state.tech[targetId];
  if (kind === "air" && (attacker?.unlocked.includes("stealth_aviation") || attacker?.unlocked.includes("supersonic_aviation"))) {
    delta -= 0.08;
  }
  if (
    kind === "missile" &&
    (attacker?.unlocked.includes("hypersonic_missiles") || attacker?.unlocked.includes("icbm_slbm_guidance"))
  ) {
    delta -= 0.06;
  }
  if (defender?.unlocked.includes("integrated_abm") || defender?.unlocked.includes("sam_radar_defense")) delta += 0.07;
  if (kind === "nuclear" && (defender?.unlocked.includes("integrated_abm") || defender?.unlocked.includes("sam_radar_defense"))) {
    delta += 0.04;
  }
  return delta;
}

export function hasTech(state: GameState, nationId: string, techId: TechId): boolean {
  return Boolean(state.tech[nationId]?.unlocked.includes(techId));
}
