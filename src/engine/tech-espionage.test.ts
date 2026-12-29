import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { stealBlueprints, techIdsFor } from "./tech-espionage";
import { tickDays } from "./tick";
import type { GameState } from "./types";

function fresh(era: "coldwar" | "modern" = "modern"): GameState {
  return createGame({ era, nationId: "usa", seed: 44 });
}

describe("technology research", () => {
  it("seeds era research tracks for major nations and advances them over time", () => {
    const state = fresh();
    expect(state.tech.usa).toBeTruthy();
    expect(state.tech.rus.progress.integrated_abm).toBeGreaterThan(0);
    const before = state.tech.usa.progress.stealth_aviation ?? 0;
    const later = tickDays(state, 20);
    expect(later.tech.usa.progress.stealth_aviation ?? 0).toBeGreaterThan(before);
    expect(later.tech.chn.progress.hypersonic_missiles ?? 0).toBeGreaterThan(state.tech.chn.progress.hypersonic_missiles ?? 0);
  });

  it("lets the player focus a program and raise research funding", () => {
    let state = fresh();
    const focused = applyAction(state, { type: "set_tech_focus", techId: "stealth_aviation" });
    expect(focused.error).toBeNull();
    state = focused.state;
    expect(state.tech.usa.focus).toBe("stealth_aviation");
    state = applyAction(state, { type: "set_tech_funding", value: 80 }).state;
    expect(state.tech.usa.funding).toBe(80);
  });

  it("blocks modern cyber focus in the Cold War and hides those programs", () => {
    const state = createGame({ era: "coldwar", nationId: "usa", seed: 9 });
    expect(techIdsFor("coldwar")).not.toContain("cyber_ew");
    expect(techIdsFor("coldwar")).not.toContain("stealth_aviation");
    const blocked = applyAction(state, { type: "set_tech_focus", techId: "cyber_ew" });
    expect(blocked.error).toMatch(/era/);
  });
});

describe("blueprint theft", () => {
  it("requires an active network with sufficient coverage", () => {
    const state = fresh();
    const blocked = applyAction(state, { type: "steal_blueprints", targetId: "rus", techId: "stealth_aviation" });
    expect(blocked.error).toMatch(/Coverage/);
  });

  it("copies research progress from a penetrated rival", () => {
    let state = fresh();
    state = applyAction(state, { type: "assign_network", targetId: "rus", agencyId: "cia" }).state;
    const network = state.networks.find((item) => item.ownerId === "usa" && item.targetId === "rus");
    if (network) network.coverage = 72;
    state.tech.rus.progress.stealth_aviation = 64;
    const before = state.tech.usa.progress.stealth_aviation ?? 0;
    const stolen = applyAction(state, { type: "steal_blueprints", targetId: "rus", techId: "stealth_aviation" });
    expect(stolen.error).toBeNull();
    expect(stolen.state.tech.usa.progress.stealth_aviation ?? 0).toBeGreaterThan(before);
  });

  it("can unlock a stolen fielded upgrade and may trigger a scandal", () => {
    let unlocked = false;
    let scandal = false;
    for (let seed = 1; seed < 40 && (!unlocked || !scandal); seed += 1) {
      const state = fresh();
      state.rngState = seed;
      state.networks.push({
        id: "net-usa-rus",
        ownerId: "usa",
        targetId: "rus",
        agencyId: "cia",
        coverage: 80,
      });
      state.tech.rus.unlocked.push("hypersonic_missiles");
      state.tech.rus.progress.hypersonic_missiles = 100;
      state.tech.usa.progress.hypersonic_missiles = 50;
      const error = stealBlueprints(state, "rus", "hypersonic_missiles");
      expect(error).toBeNull();
      if (state.tech.usa.unlocked.includes("hypersonic_missiles")) unlocked = true;
      if (state.news.some((item) => item.headline.toLowerCase().includes("scandal"))) scandal = true;
    }
    expect(unlocked).toBe(true);
    expect(scandal).toBe(true);
  });
});
