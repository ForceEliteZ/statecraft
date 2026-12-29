import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { getNationDefs } from "./data/nations";
import { isNuclearPower } from "./strikes";
import { technicalOpsFor } from "./black-ops";
import { grantNuclearCapability, nuclearProgramId, techIdsFor, TECH_LABEL } from "./tech-espionage";
import type { GameState } from "./types";

function cold(nationId: "usa" | "chn" | "can" | "deu" = "usa"): GameState {
  return createGame({ era: "coldwar", nationId, seed: 1962 });
}

function modern(nationId: "usa" | "chn" | "can" | "deu" = "usa"): GameState {
  return createGame({ era: "modern", nationId, seed: 2026 });
}

describe("era-accurate technology lists", () => {
  it("uses Cold War programs only in 1962", () => {
    const ids = techIdsFor("coldwar");
    expect(ids).toEqual([
      "icbm_slbm_guidance",
      "supersonic_aviation",
      "sam_radar_defense",
      "nuclear_submarines",
      "recon_sigint",
      "mechanized_armor",
      "nuclear_weapons_program",
    ]);
    expect(ids).not.toContain("cyber_ew");
    expect(ids).not.toContain("stealth_aviation");
    expect(ids).not.toContain("drones_isr");
    expect(TECH_LABEL.recon_sigint).toMatch(/SIGINT/);
    const state = cold();
    expect(Object.keys(state.tech.usa.progress).sort()).toEqual([...ids].sort());
    expect(state.tech.usa.progress.cyber_ew).toBeUndefined();
  });

  it("uses 21st Century programs only in 2026", () => {
    const ids = techIdsFor("modern");
    expect(ids).toEqual([
      "hypersonic_missiles",
      "stealth_aviation",
      "integrated_abm",
      "cyber_ew",
      "drones_isr",
      "nuclear_triad",
    ]);
    expect(ids).not.toContain("nuclear_weapons_program");
    expect(ids).not.toContain("recon_sigint");
    const state = modern();
    expect(Object.keys(state.tech.usa.progress).sort()).toEqual([...ids].sort());
  });

  it("replaces modern cyber operations with Cold War SIGINT, jamming, and sabotage", () => {
    expect(technicalOpsFor("coldwar")).toEqual(["sigint_wiretap", "radar_jamming", "sabotage"]);
    expect(technicalOpsFor("modern")).toEqual(["degrade_radar", "degrade_grid"]);
  });
});

describe("era-accurate military scores", () => {
  it("keeps the 1962 superpower balance and a large low-tech PLA", () => {
    const defs = Object.fromEntries(getNationDefs("coldwar").map((nation) => [nation.id, nation]));
    expect(defs.rus.start.military).toBeGreaterThan(defs.usa.start.military - 3);
    expect(defs.usa.start.military).toBeGreaterThanOrEqual(90);
    expect(defs.rus.start.military).toBeGreaterThanOrEqual(90);
    expect(defs.gbr.start.military).toBeGreaterThan(defs.can.start.military);
    expect(defs.deu.start.military).toBeGreaterThan(defs.can.start.military);
    expect(defs.chn.start.military).toBeLessThan(defs.gbr.start.military);
    expect(defs.chn.start.military).toBeGreaterThan(50);
  });

  it("ranks the United States, Russia, and China as the 2026 top three", () => {
    const defs = Object.fromEntries(getNationDefs("modern").map((nation) => [nation.id, nation]));
    const ranked = Object.values(defs)
      .slice()
      .sort((a, b) => b.start.military - a.start.military)
      .slice(0, 3)
      .map((nation) => nation.id);
    expect(ranked).toEqual(["usa", "chn", "rus"]);
    expect(defs.deu.start.military).toBeLessThan(defs.gbr.start.military + 1);
    expect(defs.can.start.military).toBeLessThan(60);
  });
});

describe("era-accurate nuclear capability", () => {
  it("treats the US, USSR, UK, and nascent France as 1962 nuclear powers, not China, Canada, or West Germany", () => {
    const state = cold();
    expect(isNuclearPower(state, "usa")).toBe(true);
    expect(isNuclearPower(state, "rus")).toBe(true);
    expect(isNuclearPower(state, "gbr")).toBe(true);
    expect(isNuclearPower(state, "fra")).toBe(true);
    expect(state.nations.fra.nuclearReady).toBeLessThan(state.nations.gbr.nuclearReady);
    expect(isNuclearPower(state, "chn")).toBe(false);
    expect(isNuclearPower(state, "can")).toBe(false);
    expect(isNuclearPower(state, "deu")).toBe(false);
    expect(state.nations.chn.nuclearReady).toBe(0);
    expect(getNationDefs("coldwar").find((nation) => nation.id === "chn")?.nuclear).toBe(false);
  });

  it("gives 2026 arsenals to the US, Russia, China, UK, France, India, Pakistan, Israel, and North Korea", () => {
    const state = modern();
    for (const id of ["usa", "rus", "chn", "gbr", "fra", "ind", "pak", "isr", "prk"]) {
      expect(isNuclearPower(state, id)).toBe(true);
    }
    expect(isNuclearPower(state, "deu")).toBe(false);
    expect(isNuclearPower(state, "can")).toBe(false);
    expect(state.nations.usa.military).toBeGreaterThan(state.nations.chn.military);
    expect(state.nations.chn.military).toBeGreaterThan(state.nations.rus.military - 3);
  });

  it("blocks nuclear launch options for a 1962 non-nuclear government", () => {
    let state = cold("chn");
    state = applyAction(state, { type: "begin_launch", targetId: "twn" }).state;
    const drafted = applyAction(state, {
      type: "set_launch_draft",
      kind: "nuclear",
      variant: "icbm",
      targetId: "twn",
      targetClass: "bases",
      salvo: 1,
    });
    expect(drafted.error).toMatch(/no nuclear/);
  });

  it("lets 1962 China research a nuclear program and unlock strike authority", () => {
    const state = cold("chn");
    expect(nuclearProgramId("coldwar")).toBe("nuclear_weapons_program");
    const focused = applyAction(state, { type: "set_tech_focus", techId: "nuclear_weapons_program" });
    expect(focused.error).toBeNull();
    state.tech.chn.progress.nuclear_weapons_program = 100;
    grantNuclearCapability(state, "chn", "fields a nuclear deterrent.");
    expect(isNuclearPower(state, "chn")).toBe(true);
    const opened = applyAction(state, { type: "begin_launch", targetId: "twn" });
    expect(opened.error).toBeNull();
    const drafted = applyAction(opened.state, {
      type: "set_launch_draft",
      kind: "nuclear",
      variant: "tactical",
      targetId: "twn",
      targetClass: "frontline",
      salvo: 1,
    });
    expect(drafted.error).toBeNull();
  });

  it("unlocks nuclear capability when stolen nuclear blueprints are fielded", () => {
    const state = cold("chn");
    state.networks.push({
      id: "net-chn-rus",
      ownerId: "chn",
      targetId: "rus",
      agencyId: "mss",
      coverage: 80,
    });
    state.tech.chn.progress.nuclear_weapons_program = 50;
    state.tech.rus.unlocked = ["nuclear_weapons_program"];
    state.tech.rus.progress.nuclear_weapons_program = 100;
    state.nations.chn.treasury = 40;
    const stolen = applyAction(state, {
      type: "steal_blueprints",
      targetId: "rus",
      techId: "nuclear_weapons_program",
    });
    expect(stolen.error).toBeNull();
    expect(isNuclearPower(stolen.state, "chn")).toBe(true);
  });

  it("blocks nuclear unit recruitment until a government actually has an arsenal", () => {
    const china = cold("chn");
    china.force.recruitmentCapacity = 80;
    china.force.readiness = 60;
    china.nations.chn.treasury = 80;
    const blocked = applyAction(china, { type: "recruit_unit", unitType: "nuclear" });
    expect(blocked.error).toMatch(/nuclear arsenal/);

    grantNuclearCapability(china, "chn", "fields a nuclear deterrent.");
    const recruited = applyAction(china, { type: "recruit_unit", unitType: "nuclear" });
    expect(recruited.error).toBeNull();
    expect(recruited.state.units.some((unit) => unit.ownerId === "chn" && unit.type === "nuclear")).toBe(true);
  });
});
