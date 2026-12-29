import { tickStories } from "./stories";
import { tickPlot } from "./plots";
import { production, tickIndustry } from "./industry";
import { tickForeignOperations } from "./exposure";
import { settlePledge } from "./pledges";
import { tickInstitutions } from "./institutions";
import { policyEffects, tickPolicies } from "./policies";
import { tickLeadership } from "./leadership";
import { tickForeignOffice } from "./foreignOffice";
import { tickLegislature } from "./legislation";
import { advanceDate } from "./calendar";
import { tickStandoffs } from "./conflicts";
import { expireCrises, maybeSpawnCrises } from "./crises";
import { tickAllAi } from "./ai";
import { tickAiDiplomacy } from "./aiDiplomacy";
import { tickUn } from "./un";
import { tickNetworks } from "./intel";
import { dailyBaseCost, tickBases } from "./bases";
import { tickBlackOps } from "./black-ops";
import { tickMilitaryEconomy, tickWars, warReadyToCollapse } from "./military";
import { dailyForceCost, tickModernization } from "./modernization";
import { tickOccupations } from "./occupation";
import { handleWarCollapse } from "./peace-conference";
import { tickStrikes } from "./strikes";
import { dailyResearchCost, tickTech } from "./tech-espionage";
import { tickCabinet } from "./cabinet";
import { tickFocus } from "./focus-trees";
import { maybeOpenHotline, tickHotline } from "./hotline";
import { dailyPuppetTribute, tickPuppets } from "./puppets";
import { tickIdeology } from "./ideology";
import { tickElection, tickRemoval, updatePolling } from "./politics";
import { cloneState, endGame, pushNews } from "./state";
import type { GameState } from "./types";

function tickCooldowns(state: GameState): void {
  for (const key of Object.keys(state.player.cooldowns)) {
    const left = (state.player.cooldowns[key] ?? 0) - 1;
    if (left <= 0) delete state.player.cooldowns[key];
    else state.player.cooldowns[key] = left;
  }
}

// Recurring cash flow only. Policy purchases and event responses are one-off costs.
function ordinaryBalance(state: GameState) {
  const { budget, taxRate, nationId } = state.player;
  const spend = Object.values(budget).reduce((sum, share) => sum + share, 0) * 0.045;
  // The tax base funds public services, force upkeep, overseas facilities and research.
  const revenue = (8.75 + state.nations[nationId].economy * 0.035) * taxRate / 32;
  return revenue + production(state).income - spend + policyEffects(state.nations[nationId]).balance;
}

export function dailyBalance(state: GameState) {
  const net = ordinaryBalance(state) - dailyForceCost(state) - dailyBaseCost(state) - dailyResearchCost(state) + dailyPuppetTribute(state).treasury;
  return Math.round(net * 10) / 10;
}

function tickEconomy(state: GameState): void {
  const nation = state.nations[state.player.nationId];
  if (!nation) return;
  const budget = state.player.budget;
  nation.treasury = Math.round((nation.treasury + ordinaryBalance(state)) * 10) / 10;

  nation.economy = clamp(
    nation.economy +
      (budget.infrastructure - 18) * 0.008 +
      (budget.social - 22) * 0.004 -
      Math.max(0, state.player.taxRate - 40) * 0.01 -
      (nation.treasury < 0 ? 0.08 : 0),
  );
  nation.stability = clamp(
    nation.stability + (budget.social - 20) * 0.006 + (nation.economy - 50) * 0.002 - (nation.warExhaustion > 40 ? 0.04 : 0),
  );

  state.player.politicalCapital = Math.min(100, state.player.politicalCapital + 0.35 + budget.diplomacy * 0.004);

  const sanctionedBy = Object.entries(state.sanctions)
    .filter(([, targets]) => targets.includes(nation.id))
    .map(([from]) => from);
  if (sanctionedBy.length > 0) {
    nation.economy = clamp(nation.economy - 0.03 * sanctionedBy.length);
  }

  if (nation.stability < 12 && nation.approval < 18) {
    endGame(state, "collapse", "The government collapses");
  }
}

export function tensionStatus(state: GameState): string | null {
  if (state.worldTension < 95) return null;
  const days = state.extremeTensionDays ?? 0;
  if (days >= 12) return `UN emergency session · extreme tension for ${days} days`;
  if (days >= 8) return `DEFCON pressure · extreme tension for ${days} days`;
  if (days >= 4) return `Flashpoint risk · world tension held at ${Math.round(state.worldTension)}% for ${days} days`;
  return `World tension critical at ${Math.round(state.worldTension)}%`;
}

function tickExtremeTension(state: GameState): void {
  if (state.worldTension >= 95) state.extremeTensionDays = (state.extremeTensionDays ?? 0) + 1;
  else state.extremeTensionDays = 0;
  const days = state.extremeTensionDays;
  if (days === 4) {
    pushNews(state, "Flashpoint risk: world tension has stayed at a critical peak for four days.", "crisis", "alert");
    if (state.autoPause.crises) state.pendingAutoPause = "Extreme world tension";
  }
  if (days === 8) {
    if (state.player.defcon > 3) state.player.defcon = 3;
    pushNews(state, "Sustained extreme tension forces a DEFCON review across nuclear commands.", "crisis", "alert");
    if (state.autoPause.crises) state.pendingAutoPause = "DEFCON pressure from world tension";
  }
  if (days === 12) {
    pushNews(state, "The UN Security Council convenes an emergency session as world tension remains at the ceiling.", "crisis", "alert");
    state.un.reputation[state.player.nationId] = clamp((state.un.reputation[state.player.nationId] ?? 50) - 3);
    if (state.autoPause.crises) state.pendingAutoPause = "UN emergency session";
  }
  if (days > 12 && days % 7 === 0) {
    pushNews(state, `Extreme world tension persists on day ${days}. Flashpoints remain live.`, "major", "alert");
  }
}

function driftWorld(state: GameState): void {
  const activeWars = state.wars.filter((war) => war.active).length;
  const openCrises = state.crises.filter((crisis) => !crisis.resolved).length;
  const drift = activeWars * 0.04 + openCrises * 0.01 - 0.03;
  state.worldTension = clamp(state.worldTension + drift);
  tickExtremeTension(state);

  for (const nation of Object.values(state.nations)) {
    if (nation.id === state.player.nationId) continue;
    if (nation.warExhaustion > 0 && !state.wars.some((war) => war.active && (war.attackerId === nation.id || war.defenderId === nation.id))) {
      nation.warExhaustion = Math.max(0, nation.warExhaustion - 0.15);
    }
  }
}

export function tickDay(state: GameState): GameState {
  if (state.gameOver) return state;
  const next = cloneState(state);
  next.polling = [...(next.polling ?? []).slice(-29), {day:state.dayIndex,value:state.nations[state.player.nationId].approval}];
  next.pendingAutoPause = null;
  next.date = advanceDate(next.date);
  next.dayIndex += 1;

  tickCooldowns(next);
  tickEconomy(next);
  tickIndustry(next);
  tickPolicies(next);
  tickMilitaryEconomy(next);
  tickModernization(next);
  tickBases(next);
  tickTech(next);
  tickBlackOps(next);
  updatePolling(next);
  expireCrises(next);
  maybeSpawnCrises(next);
  tickNetworks(next);
  tickStandoffs(next);
  tickWars(next);
  for (const war of next.wars) {
    if (warReadyToCollapse(next, war)) handleWarCollapse(next, war);
  }
  tickOccupations(next);
  tickPuppets(next);
  tickStrikes(next);
  tickAllAi(next);
  tickForeignOperations(next);
  tickAiDiplomacy(next);
  tickUn(next);
  tickIdeology(next);
  tickCabinet(next);
  tickFocus(next);
  tickHotline(next);
  maybeOpenHotline(next);
  settlePledge(next);
  tickRemoval(next);
  tickElection(next);
  driftWorld(next);
  tickInstitutions(next);
  tickLegislature(next);
  tickForeignOffice(next);
  tickLeadership(next);
  tickPlot(next);
  tickStories(next);

  if (next.dayIndex === 12 && next.era === "coldwar" && next.crises.every((crisis) => crisis.templateId !== "missile" || crisis.nationId !== next.player.nationId)) {
    // Keep the opening fortnight tense without forcing a scripted lock.
    if (next.worldTension < 70) next.worldTension += 2;
    pushNews(next, "Strategic reconnaissance flights increase over contested corridors.", "major");
  }

  return next;
}

export function tickDays(state: GameState, days: number): GameState {
  let cursor = state;
  for (let i = 0; i < days; i += 1) {
    cursor = tickDay(cursor);
    if (cursor.gameOver) break;
  }
  return cursor;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
