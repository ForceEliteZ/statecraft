import { describe, expect, it } from "vitest";
import { applyAction, createGame, dailyBalance, deserializeGame, serializeGame, tickDays } from "./index";
import { policyWeight, reformCost, tickPolicies } from "./policies";

const fresh = () => createGame({ era: "modern", nationId: "usa", seed: 8 });
const reform = { type: "propose_policy", reform: { area: "healthcare", choice: 2 } } as const;

describe("national policy", () => {
  it("requires a signature and changes funded services and hospital risk", () => {
    const start = fresh();
    const proposed = applyAction(start, reform).state;
    expect(proposed.nations.usa.policies.healthcare).toBe(0);
    expect(proposed.player.politicalCapital).toBe(start.player.politicalCapital - reformCost(start.nations.usa));
    expect(applyAction(proposed, reform).error).toBeTruthy();
    const id = proposed.legislature.pending!.id;
    const saved = deserializeGame(serializeGame(proposed))!;
    const signed = applyAction(saved, { type: "decide_bill", id, decision: "signed" }).state;
    expect(signed.nations.usa.policies.healthcare).toBe(2);
    expect(dailyBalance(signed)).toBeCloseTo(dailyBalance(start) - 1.3);
    expect(policyWeight(signed.nations.usa, "hospital_capacity")).toBeLessThan(policyWeight(start.nations.usa, "hospital_capacity"));
    expect(signed.player.cooldowns.policy_healthcare).toBe(30);
    expect(applyAction(signed, { type: "propose_policy", reform: { area: "healthcare", choice: 1 } }).error).toBeTruthy();
    expect(tickDays(signed, 30).player.cooldowns.policy_healthcare).toBeUndefined();
  });

  it("keeps the existing policy after veto or expiry and respects capital limits", () => {
    const state = fresh();
    const pending = applyAction(state, reform).state;
    const id = pending.legislature.pending!.id;
    const veto = applyAction(pending, { type: "decide_bill", id, decision: "vetoed" });
    expect(veto.state.nations.usa.policies).toEqual(state.nations.usa.policies);
    expect(tickDays(pending, 12).nations.usa.policies).toEqual(state.nations.usa.policies);
    state.player.politicalCapital = 0;
    expect(applyAction(state, reform).error).toMatch(/capital/);
  });

  it("allows AI reviews without changing the player's policies", () => {
    const state = fresh();
    state.nations.gbr.stability = 10;
    state.nations.gbr.policies.borders = 0;
    state.nations.usa.stability = 10;
    for (let i = 30; i < 90; i++) {
      state.dayIndex = i;
      tickPolicies(state);
    }
    expect(state.nations.gbr.policies.borders).toBe(2);
    expect(state.nations.usa.policies.borders).toBe(1);
  });

  it("initializes all nations when loading a pre-policy campaign", () => {
    const legacy = JSON.stringify(fresh(), (key, value) => key === "policies" ? undefined : value);
    const restored = deserializeGame(legacy)!;
    expect(restored.nations.usa.policies).toEqual(fresh().nations.usa.policies);
    expect(Object.values(restored.nations).every(n => !!n.policies)).toBe(true);
  });
});
