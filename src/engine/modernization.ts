import type { ForceInvestment, FundingTier, GameState, UnitType } from "./types";

export const FUNDING_LABEL: Record<FundingTier, string> = {
  1: "Austerity",
  2: "Sustainment",
  3: "Standard",
  4: "Surge",
  5: "Wartime mobilization",
};

const TIER_COST: Record<FundingTier, number> = {
  1: 0.4,
  2: 0.9,
  3: 1.5,
  4: 2.4,
  5: 3.4,
};

const TIER_MILITARY: Record<FundingTier, number> = {
  1: -0.04,
  2: 0.01,
  3: 0.035,
  4: 0.07,
  5: 0.11,
};

export function dailyForceCost(state: GameState): number {
  const force = state.force;
  const investment =
    (force.readinessSpend + force.recruitmentSpend + force.airDefenseSpend + force.modernizationSpend) * 0.012;
  return Math.round((TIER_COST[force.fundingTier] + investment) * 10) / 10;
}

export function setFundingTier(state: GameState, tier: FundingTier): string | null {
  if (tier < 1 || tier > 5) return "Unknown funding tier.";
  state.force.fundingTier = tier;
  return null;
}

export function setForceInvestment(state: GameState, field: ForceInvestment, value: number): string | null {
  const next = Math.max(0, Math.min(100, Math.round(value)));
  if (field === "readiness") state.force.readinessSpend = next;
  else if (field === "recruitment") state.force.recruitmentSpend = next;
  else if (field === "airDefense") state.force.airDefenseSpend = next;
  else if (field === "modernization") state.force.modernizationSpend = next;
  else return "Unknown investment line.";
  return null;
}

export function recruitmentGate(state: GameState, unitType: UnitType): string | null {
  const needed = unitType === "nuclear" ? 55 : unitType === "naval" ? 28 : 18;
  if (state.force.recruitmentCapacity < needed) {
    return `Recruitment capacity is too low for a ${unitType} formation. Raise military spending.`;
  }
  if (state.force.readiness < 22) return "Force readiness is too low to field new units.";
  return null;
}

export function consumeRecruitment(state: GameState, unitType: UnitType): void {
  const drain = unitType === "nuclear" ? 10 : unitType === "naval" ? 6 : 4;
  state.force.recruitmentCapacity = Math.max(0, state.force.recruitmentCapacity - drain);
  state.force.readiness = Math.max(0, state.force.readiness - 1.5);
}

export function tickModernization(state: GameState): void {
  const nation = state.nations[state.player.nationId];
  if (!nation) return;
  const force = state.force;
  const cost = dailyForceCost(state);
  nation.treasury = Math.round((nation.treasury - cost) * 10) / 10;

  const funded = nation.treasury >= 0;
  const tierPush = TIER_MILITARY[force.fundingTier] * (funded ? 1 : 0.25);
  const modernPush = (force.modernizationSpend - 30) * 0.0009;
  nation.military = clamp(nation.military + tierPush + modernPush);

  const readinessTarget = funded ? 28 + force.readinessSpend * 0.62 + force.fundingTier * 4 : 24;
  force.readiness = drift(force.readiness, readinessTarget, 0.08);

  const recruitTarget = funded ? 16 + force.recruitmentSpend * 0.7 + force.fundingTier * 3 : 12;
  force.recruitmentCapacity = drift(force.recruitmentCapacity, recruitTarget, 0.07);

  const airTarget = funded ? 18 + force.airDefenseSpend * 0.68 + force.modernizationSpend * 0.12 : 14;
  force.airDefense = drift(force.airDefense, airTarget, 0.06);

  if (force.fundingTier >= 4) {
    nation.approval = clamp(nation.approval - 0.02);
    state.worldTension = Math.min(100, state.worldTension + 0.03);
  }
  if (force.fundingTier === 1) {
    nation.approval = clamp(nation.approval + 0.015);
  }

  const nuclearTech = state.tech[state.player.nationId];
  if (
    nation.nuclearReady > 0 &&
    (nuclearTech?.unlocked.includes("nuclear_triad") || nuclearTech?.unlocked.includes("nuclear_weapons_program"))
  ) {
    nation.nuclearReady = Math.min(100, nation.nuclearReady + 0.08);
  }
}

function drift(current: number, target: number, rate: number): number {
  return clamp(current + (target - current) * rate);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
