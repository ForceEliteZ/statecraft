import { maybeOpenAiStandoff } from "./conflicts";
import { chance, pick, rand } from "./rng";
import { autoResolveAiCrisis } from "./crises";
import { adjustRelation, getRelation, nationName, pushNews } from "./state";
import type { GameState } from "./types";

const INTENTIONS = [
  "Maintain position",
  "Seek trade opening",
  "Harden border posture",
  "Court a new partner",
  "Suppress internal unrest",
  "Prepare coercive diplomacy",
];

export function tickAiNation(state: GameState, nationId: string): void {
  const nation = state.nations[nationId];
  if (!nation || nationId === state.player.nationId) return;

  nation.stability = clamp(nation.stability + (rand(state) - 0.48) * 0.35);
  nation.economy = clamp(nation.economy + (rand(state) - 0.47) * 0.3);
  nation.approval = clamp(nation.approval + (rand(state) - 0.5) * 0.4);
  nation.treasury += (nation.economy - 50) * 0.01;
  if (nation.warExhaustion > 0 && !atWar(state, nationId)) {
    nation.warExhaustion = Math.max(0, nation.warExhaustion - 0.2);
  }

  if (state.dayIndex % 6 === hashOffset(nationId)) {
    nation.intention = pick(state, INTENTIONS);
  }

  const crisis = state.crises.find((item) => item.nationId === nationId && !item.resolved && item.daysLeft < 8);
  if (crisis && chance(state, 0.35)) autoResolveAiCrisis(state, crisis);

  if (state.dayIndex % 9 === hashOffset(nationId) % 9) {
    maybeDiplomacy(state, nationId);
  }
  if (state.dayIndex % 11 === hashOffset(nationId) % 11) {
    maybeEspionage(state, nationId);
  }
  if (state.dayIndex % 13 === hashOffset(nationId) % 13) {
    maybeOpenAiStandoff(state, nationId);
  }
}

export function tickAllAi(state: GameState): void {
  for (const nationId of Object.keys(state.nations)) {
    tickAiNation(state, nationId);
  }
}

function maybeDiplomacy(state: GameState, nationId: string): void {
  const overlordId = state.puppets[nationId]?.overlordId;
  const others = Object.keys(state.nations).filter((id) => id !== nationId);
  if (others.length === 0) return;
  const targetId = pick(state, others);
  if (overlordId && (targetId === overlordId || getRelation(state, overlordId, targetId) >= 20)) return;
  const relation = getRelation(state, nationId, targetId);
  if (relation < -35 && chance(state, 0.35)) {
    if (overlordId) return;
    state.sanctions[nationId] ??= [];
    if (!state.sanctions[nationId].includes(targetId)) {
      state.sanctions[nationId].push(targetId);
      adjustRelation(state, nationId, targetId, -6);
      const target = state.nations[targetId];
      if (target) target.economy = clamp(target.economy - 1.2);
      pushNews(state, `${nationName(state, nationId)} sanctions ${nationName(state, targetId)}.`, "major");
    }
    return;
  }
  if (relation > 30 && chance(state, 0.25)) {
    adjustRelation(state, nationId, targetId, 3);
    if (chance(state, 0.2)) {
      pushNews(state, `${nationName(state, nationId)} and ${nationName(state, targetId)} deepen cooperation.`, "info");
    }
    return;
  }
  adjustRelation(state, nationId, targetId, relation > 0 ? 1 : -1);
}

function maybeEspionage(state: GameState, nationId: string): void {
  const majors = Object.keys(state.nations).filter((id) => id !== nationId);
  const targetId = nationId === state.player.nationId ? state.player.nationId : pick(state, majors);
  if (targetId === nationId) return;
  let network = state.networks.find((item) => item.ownerId === nationId && item.targetId === targetId);
  if (!network) {
    if (!chance(state, 0.4)) return;
    network = {
      id: `net-${nationId}-${targetId}`,
      ownerId: nationId,
      targetId,
      agencyId: "intel",
      coverage: 6,
    };
    state.networks.push(network);
    return;
  }
  network.coverage = Math.min(100, network.coverage + 1.1);

}

function atWar(state: GameState, nationId: string): boolean {
  return state.wars.some((war) => war.active && (war.attackerId === nationId || war.defenderId === nationId));
}

function hashOffset(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash + id.charCodeAt(i) * (i + 1)) % 11;
  return hash;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
