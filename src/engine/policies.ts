import { applyEffects, nationName, pushNews } from "./state";
import type { Era, GameState, NationDef, NationState, PolicyArea, PolicyChoice } from "./types";

interface Option {
  name: string;
  detail: string;
  // Treasury per day, economic and stability drift per 30 days, approval target adjustment.
  balance: number;
  economy: number;
  stability: number;
  support: number;
  risk?: number;
}

interface Portfolio {
  name: string;
  incident: string;
  riskLabel: string;
  choices: [Option, Option, Option];
}

export const POLICIES: Record<PolicyArea, Portfolio> = {
  healthcare: {
    name: "Healthcare", incident: "hospital_capacity", riskLabel: "Hospital shortages",
    choices: [
      { name: "Private insurance", detail: "Employers and households buy coverage. Public clinics provide a safety net.", balance: 0.5, economy: 0.3, stability: -0.4, support: -2, risk: 1.4 },
      { name: "Mixed coverage", detail: "Public insurance covers basic care. Private plans cover additional services.", balance: 0, economy: 0, stability: 0, support: 0 },
      { name: "Universal public care", detail: "Taxes fund access for every resident through a national health service.", balance: -0.8, economy: 0, stability: 0.8, support: 3, risk: 0.55 },
    ],
  },
  borders: {
    name: "Borders", incident: "border", riskLabel: "Border incidents",
    choices: [
      { name: "Free movement", detail: "Waive routine entry permits for partner countries and speed up freight.", balance: 0.2, economy: 0.9, stability: -0.5, support: 0, risk: 1.4 },
      { name: "Managed entry", detail: "Use standard visas, work permits and customs checks.", balance: 0, economy: 0, stability: 0, support: 0 },
      { name: "Enhanced screening", detail: "Expand inspection teams and verify permits at every crossing.", balance: -0.4, economy: -0.6, stability: 1, support: 0, risk: 0.5 },
    ],
  },
  education: {
    name: "Education", incident: "scandal", riskLabel: "Cabinet scandals",
    choices: [
      { name: "Local schools", detail: "Local authorities control curricula and raise most school funding.", balance: 0.3, economy: -0.2, stability: 0, support: -1 },
      { name: "Technical training", detail: "Link apprenticeships to employers and prioritize skilled trades.", balance: -0.2, economy: 0.7, stability: 0, support: 0 },
      { name: "Public universities", detail: "Fund scholarships, public administration and independent oversight training.", balance: -0.6, economy: 0.5, stability: 0.2, support: 1, risk: 0.8 },
    ],
  },
  energy: {
    name: "Energy", incident: "energy", riskLabel: "Supply shocks",
    choices: [
      { name: "Market purchases", detail: "Buy fuel on the open market and reduce storage overhead.", balance: 0.3, economy: 0.4, stability: -0.4, support: 0, risk: 1.55 },
      { name: "Diversified supply", detail: "Split purchases among suppliers and maintain domestic production.", balance: 0, economy: 0, stability: 0, support: 0 },
      { name: "Strategic reserves", detail: "Stockpile fuel to protect essential services during disruptions.", balance: -0.4, economy: -0.1, stability: 0.5, support: 1, risk: 0.5 },
    ],
  },
  labor: {
    name: "Labor", incident: "walkout", riskLabel: "Freight strikes",
    choices: [
      { name: "Flexible contracts", detail: "Give employers more discretion over hours and hiring.", balance: 0.2, economy: 0.6, stability: -0.6, support: -1, risk: 1.5 },
      { name: "Mediation", detail: "Offer independent mediators in disputes over pay and working conditions.", balance: 0, economy: 0, stability: 0, support: 0 },
      { name: "Collective bargaining", detail: "Negotiate wages and safety standards across industries.", balance: -0.3, economy: -0.3, stability: 0.6, support: 2, risk: 0.5 },
    ],
  },
};

export const POLICY_AREAS = Object.keys(POLICIES) as PolicyArea[];

// Scenario presets are game abstractions, not legal classifications.
export function initialPolicies(nation: NationDef, era: Era): NationState["policies"] {
  const { id, start } = nation;
  const publicCare = ["gbr", "rus"].includes(id) || (era === "modern" && id === "can");
  return {
    healthcare: id === "usa" ? 0 : publicCare ? 2 : 1,
    borders: start.civilLiberties < 35 ? 2 : 1,
    education: start.economy >= 65 ? 1 : 0,
    energy: era === "coldwar" && start.economy < 50 ? 0 : 1,
    labor: id === "deu" ? 2 : 1,
  };
}

export function policyEffects(nation: NationState) {
  const result = { balance: 0, support: 0, economy: 0, stability: 0 };
  for (const area of POLICY_AREAS) {
    const option = POLICIES[area].choices[nation.policies[area]];
    result.balance += option.balance;
    result.support += option.support;
    result.economy += option.economy;
    result.stability += option.stability;
  }
  return result;
}

export function policyWeight(nation: NationState, incident: string) {
  const area = POLICY_AREAS.find(a => POLICIES[a].incident === incident);
  return area ? POLICIES[area].choices[nation.policies[area]].risk ?? 1 : 1;
}

export function reformCost(nation: NationState) {
  return nation.legislativeSupport < 40 ? 12 : nation.legislativeSupport >= 60 ? 5 : 8;
}

function priority(state: GameState, nation: NationState): [PolicyArea, PolicyChoice] {
  const atWar = state.wars.some(w => w.active && (w.attackerId === nation.id || w.defenderId === nation.id));
  if (atWar || nation.stability < 35) return ["borders", 2];
  if (nation.treasury < 25) return ["healthcare", 0];
  if (nation.approval < 42) return ["healthcare", 2];
  if (nation.stability < 50) return ["labor", 2];
  if (nation.economy < 55) return ["education", 1];
  if (state.worldTension > 68) return ["energy", 2];
  return ["borders", nation.civilLiberties >= 60 ? 0 : 1];
}

export function tickPolicies(state: GameState) {
  let index = 0;
  for (const n of Object.values(state.nations)) {
    const player = n.id === state.player.nationId;
    const effects = policyEffects(n);
    // Player cash flow and approval are accounted for in the budget and polling.
    applyEffects(state, n.id, {
      economy: effects.economy / 30, stability: effects.stability / 30,
      approval: player ? 0 : effects.support / 90,
    }, false);
    if (player) continue;
    n.treasury += effects.balance;
    // Stagger cabinet reviews to avoid a simultaneous policy change across the world.
    const reviewDay = index++ % 60;
    if (state.dayIndex < 30 || state.dayIndex % 60 !== reviewDay) continue;
    const [area, choice] = priority(state, n);
    if (n.policies[area] === choice) continue;
    n.policies[area] = choice;
    pushNews(state, `${nationName(state, n.id)} adopts ${POLICIES[area].choices[choice].name.toLowerCase()}.`, "info");
  }
}
