import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { dailyForceCost } from "./modernization";
import { tickDays } from "./tick";
import type { GameState } from "./types";

function fresh(): GameState {
  return createGame({ era: "modern", nationId: "usa", seed: 21 });
}

describe("military spending and modernization", () => {
  it("raises funding tier and investment sliders", () => {
    let state = fresh();
    const baseline = dailyForceCost(state);
    state = applyAction(state, { type: "set_funding_tier", tier: 5 }).state;
    state = applyAction(state, { type: "set_force_investment", field: "readiness", value: 90 }).state;
    expect(state.force.fundingTier).toBe(5);
    expect(state.force.readinessSpend).toBe(90);
    expect(dailyForceCost(state)).toBeGreaterThan(baseline);
  });

  it("grows military power, readiness, recruitment, and air defense over time", () => {
    let state = fresh();
    state.nations.usa.military = 70;
    state.force.readiness = 40;
    state.force.recruitmentCapacity = 30;
    state.force.airDefense = 28;
    state = applyAction(state, { type: "set_funding_tier", tier: 5 }).state;
    state = applyAction(state, { type: "set_force_investment", field: "readiness", value: 95 }).state;
    state = applyAction(state, { type: "set_force_investment", field: "recruitment", value: 95 }).state;
    state = applyAction(state, { type: "set_force_investment", field: "airDefense", value: 95 }).state;
    state = applyAction(state, { type: "set_force_investment", field: "modernization", value: 90 }).state;
    const later = tickDays(state, 25);
    expect(later.nations.usa.military).toBeGreaterThan(70);
    expect(later.force.readiness).toBeGreaterThan(40);
    expect(later.force.recruitmentCapacity).toBeGreaterThan(30);
    expect(later.force.airDefense).toBeGreaterThan(28);
    expect(later.nations.usa.treasury).toBeLessThan(state.nations.usa.treasury);
  });

  it("blocks recruitment when capacity is exhausted", () => {
    const state = fresh();
    state.force.recruitmentCapacity = 4;
    const blocked = applyAction(state, { type: "recruit_unit", unitType: "air" });
    expect(blocked.error).toMatch(/Recruitment capacity/);
  });
});
