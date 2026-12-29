import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { casusBelliAgainst, radarDegraded } from "./black-ops";
import { createGame } from "./createGame";
import { declareWar } from "./military";
import { interceptionChance } from "./strikes";
import { tickDays } from "./tick";
import type { GameState } from "./types";

function modern(): GameState {
  return createGame({ era: "modern", nationId: "usa", seed: 18 });
}

function withNetwork(state: GameState, targetId: string, coverage: number): GameState {
  const assigned = applyAction(state, { type: "assign_network", targetId, agencyId: "cia" });
  const next = assigned.state;
  const network = next.networks.find((item) => item.ownerId === "usa" && item.targetId === targetId);
  if (network) network.coverage = coverage;
  return next;
}

describe("false-flag operations", () => {
  it("requires coverage before a staged incident", () => {
    const blocked = applyAction(modern(), { type: "plan_false_flag", attributedId: "rus", incident: "border_clash" });
    expect(blocked.error).toMatch(/Coverage/);
  });

  it("can manufacture a casus belli or expose the plot", () => {
    let manufactured = false;
    let exposed = false;
    for (let seed = 1; seed < 50 && (!manufactured || !exposed); seed += 1) {
      let state = withNetwork(modern(), "rus", 70);
      state.rngState = seed;
      state.player.politicalCapital = 40;
      const approval = state.nations.usa.approval;
      const result = applyAction(state, { type: "plan_false_flag", attributedId: "rus", incident: "embassy_attack" });
      expect(result.error).toBeNull();
      state = result.state;
      if (casusBelliAgainst(state, "rus")) {
        manufactured = true;
        expect(state.nations.usa.approval).toBeGreaterThan(approval);
        const war = applyAction(state, { type: "declare_war", targetId: "rus", mandate: { basis: "pretext", lobby: false } });
        expect(war.error).toBeNull();
        expect(war.state.nations.usa.approval).toBeGreaterThan(state.nations.usa.approval - 0.1);
      }
      if (state.blackOps.falseFlags[0]?.exposed) {
        exposed = true;
        expect(state.nations.usa.approval).toBeLessThan(approval);
      }
    }
    expect(manufactured).toBe(true);
    expect(exposed).toBe(true);
  });
});

describe("cyberwarfare", () => {
  it("is unavailable in the Cold War", () => {
    const cold = withNetwork(createGame({ era: "coldwar", nationId: "usa", seed: 3 }), "cub", 60);
    const blocked = applyAction(cold, { type: "cyber_op", targetId: "cub", op: "degrade_radar" });
    expect(blocked.error).toMatch(/SIGINT|Cold War|cyber/i);
  });

  it("degrades radar and lowers interception odds before a strike", () => {
    let state = withNetwork(modern(), "rus", 66);
    state.tech.usa.progress.cyber_ew = 55;
    const before = interceptionChance(state, {
      kind: "missile",
      variant: "cruise",
      targetId: "rus",
      targetClass: "air_defense",
      attackerId: "usa",
    });
    const ran = applyAction(state, { type: "cyber_op", targetId: "rus", op: "degrade_radar" });
    expect(ran.error).toBeNull();
    state = ran.state;
    expect(radarDegraded(state, "rus")).toBe(true);
    const after = interceptionChance(state, {
      kind: "missile",
      variant: "cruise",
      targetId: "rus",
      targetClass: "air_defense",
      attackerId: "usa",
    });
    expect(after).toBeLessThan(before);
  });
});

describe("economic warfare and proxies", () => {
  it("applies a sanctions package and a commodity embargo", () => {
    let state = modern();
    const economy = state.nations.chn.economy;
    state = applyAction(state, { type: "economic_warfare", targetId: "chn", move: "sanctions_package" }).state;
    expect(state.nations.chn.economy).toBeLessThan(economy);
    expect(state.sanctions.usa).toContain("chn");
    const afterSanction = state.nations.chn.economy;
    state = applyAction(state, { type: "economic_warfare", targetId: "chn", move: "embargo_semiconductor" }).state;
    expect(state.blackOps.embargoes.some((item) => item.commodity === "semiconductor" && item.targetId === "chn")).toBe(true);
    const later = tickDays(state, 8);
    expect(later.nations.chn.economy).toBeLessThan(afterSanction);
    const lifted = applyAction(later, { type: "lift_embargo", targetId: "chn", commodity: "semiconductor" });
    expect(lifted.error).toBeNull();
  });

  it("funds a proxy faction inside a foreign war", () => {
    const state = modern();
    declareWar(state, "ind", "pak");
    const war = state.wars.find((item) => item.active && item.attackerId === "ind");
    expect(war).toBeTruthy();
    const funded = applyAction(state, { type: "fund_proxy", warId: war!.id, sideId: "ind" });
    expect(funded.error).toBeNull();
    expect(funded.state.blackOps.proxies[0]?.sideId).toBe("ind");
    const unfunded = tickDays(state, 4);
    const later = tickDays(funded.state, 4);
    expect(later.nations.ind.military).toBeGreaterThan(unfunded.nations.ind.military);
    const halted = applyAction(later, { type: "halt_proxy", warId: war!.id });
    expect(halted.error).toBeNull();
    expect(halted.state.blackOps.proxies).toHaveLength(0);
  });
});
