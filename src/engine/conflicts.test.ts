import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { openStandoff, tickStandoffs } from "./conflicts";
import { countryDossier, hoverBrief } from "./dossier";
import { createGame } from "./createGame";
import { spawnCrisis } from "./crises";
import { declareWar } from "./military";
import { getRelation, setRelation } from "./state";
import type { GameState } from "./types";

function fresh(nationId: "usa" | "gbr" = "usa"): GameState {
  return createGame({ era: "modern", nationId, seed: 2026 });
}

describe("autonomous escalation", () => {
  function confrontation() {
    const state = fresh();
    state.dayIndex = 100;
    state.worldTension = 85;
    state.standoffs = [];
    setRelation(state, "ind", "pak", -80);
    Object.assign(state.nations.ind, { military: 55, stability: 65 });
    state.nations.pak.military = 40;
    openStandoff(state, "ind", "pak", 85)!.days = 9;
    return state;
  }

  it("lets a sustained confrontation escalate between ready opponents", () => {
    const state = confrontation();
    tickStandoffs(state);
    expect(state.wars.some(w => w.attackerId === "ind" && w.defenderId === "pak")).toBe(true);
  });

  it("avoids immediate collapses and new fronts for a depleted army", () => {
    for (const nationId of ["ind", "pak"]) {
      const state = confrontation();
      state.nations[nationId].warExhaustion = 96;
      tickStandoffs(state);
      expect(state.wars).toHaveLength(0);
      expect(state.standoffs).toHaveLength(0);
    }
  });
});

describe("diplomatic remarks and pacts", () => {
  it("lets the player insult, condemn, and praise a foreign government", () => {
    let state = fresh();
    const before = getRelation(state, "usa", "irl");
    const approval = state.nations.usa.approval;
    const insult = applyAction(state, { type: "diplomacy", targetId: "irl", move: "insult" });
    expect(insult.error).toBeNull();
    state = insult.state;
    expect(getRelation(state, "usa", "irl")).toBeLessThan(before);
    expect(state.nations.usa.approval).toBeGreaterThan(approval);

    const condemned = applyAction(state, { type: "diplomacy", targetId: "gbr", move: "condemn" });
    expect(condemned.error).toBeNull();
    expect(getRelation(condemned.state, "usa", "gbr")).toBeLessThan(getRelation(state, "usa", "gbr"));

    const praised = applyAction(condemned.state, { type: "diplomacy", targetId: "can", move: "praise" });
    expect(praised.error).toBeNull();
    expect(getRelation(praised.state, "usa", "can")).toBeGreaterThan(getRelation(condemned.state, "usa", "can"));
  });

  it("signs a non-aggression pact and can win a war vote against a different target", () => {
    let state = fresh();
    state.player.politicalCapital = 20;
    const pact = applyAction(state, { type: "diplomacy", targetId: "can", move: "non_aggression" });
    expect(pact.error).toBeNull();
    expect(pact.state.pacts.some((item) => item.kind === "non_aggression")).toBe(true);

    const war = applyAction(pact.state, { type: "declare_war", targetId: "cub", mandate: { basis: "security", lobby: true } });
    expect(war.error).toBeNull();
    expect(war.state.wars.some((item) => item.active && item.defenderId === "cub")).toBe(true);
  });
});

describe("intel-gated country dossier", () => {
  it("hides military conflict detail until coverage is sufficient and can deploy a network", () => {
    let state = fresh();
    const hidden = countryDossier(state, "irl");
    expect(hidden.covered).toBe(false);
    expect(hidden.readiness).toBeNull();
    expect(hoverBrief(state, "irl").intel.toLowerCase()).toContain("no coverage");

    const assigned = applyAction(state, { type: "assign_network", targetId: "irl", agencyId: "cia" });
    expect(assigned.error).toBeNull();
    state = assigned.state;
    const network = state.networks.find((item) => item.targetId === "irl" && item.ownerId === "usa");
    expect(network).toBeTruthy();
    if (network) network.coverage = 50;
    const open = countryDossier(state, "irl");
    expect(open.covered).toBe(true);
    expect(open.readiness?.military).toBeGreaterThan(0);
  });
});

describe("war intervention", () => {
  it("does not open with a scripted UK-Ireland standoff or hostile baseline", () => {
    const modern = fresh();
    const cold = createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
    expect(modern.standoffs.some((item) => item.aggressorId === "gbr" && item.targetId === "irl")).toBe(false);
    expect(cold.standoffs.some((item) => item.aggressorId === "gbr" && item.targetId === "irl")).toBe(false);
    expect(getRelation(modern, "gbr", "irl")).toBeGreaterThan(-20);
    expect(getRelation(cold, "gbr", "irl")).toBeGreaterThan(-20);
  });

  it("lets the player enter a fixture-seeded standoff on either side", () => {
    const start = fresh();
    setRelation(start, "ind", "pak", -52);
    const standoff = openStandoff(start, "ind", "pak", 44);
    expect(standoff).toBeTruthy();

    const defend = applyAction(start, { type: "intervene_standoff", standoffId: standoff!.id, side: "target", mandate: { basis: "assistance", lobby: true } });
    expect(defend.error).toBeNull();
    const defendedWar = defend.state.wars.find((war) => war.active && war.attackerId === "ind" && war.defenderId === "pak");
    expect(defendedWar?.defenderAllies).toContain("usa");
    expect(defend.state.worldTension).toBeGreaterThan(start.worldTension);
    expect(defend.state.pacts.some((pact) => pact.kind === "alliance")).toBe(true);

    const backStart = fresh();
    setRelation(backStart, "ind", "pak", -52);
    const backStandoff = openStandoff(backStart, "ind", "pak", 44);
    const back = applyAction(backStart, { type: "intervene_standoff", standoffId: backStandoff!.id, side: "aggressor", mandate: { basis: "assistance", lobby: true } });
    expect(back.error).toBeNull();
    expect(back.state.wars.find((war) => war.active)?.attackerAllies).toContain("usa");
  });

  it("lets the player join an ongoing AI war on either side", () => {
    const state = fresh();
    const war = declareWar(state, "ind", "pak");
    expect(war).toBeTruthy();
    const joinDefense = applyAction(state, { type: "intervene_war", warId: war!.id, side: "defender", mandate: { basis: "assistance", lobby: true } });
    expect(joinDefense.error).toBeNull();
    expect(joinDefense.state.wars[0]?.defenderAllies).toContain("usa");

    const joinAttack = applyAction(state, { type: "intervene_war", warId: war!.id, side: "attacker", mandate: { basis: "assistance", lobby: true } });
    expect(joinAttack.error).toBeNull();
    expect(joinAttack.state.wars[0]?.attackerAllies).toContain("usa");
  });
});

describe("crisis war and strike choices", () => {
  it("adds declare-war and strike options to player international crises", () => {
    const state = fresh();
    const crisis = spawnCrisis(state, "usa", "border");
    expect(crisis?.counterpartId).toBeTruthy();
    expect(crisis?.options.some((option) => option.id === "declare_war_response" && option.warTargetId)).toBe(true);
    expect(crisis?.options.some((option) => option.id === "air_strike_response" && option.strikeKind === "air")).toBe(true);
    expect(crisis?.options.some((option) => option.id === "missile_strike_response" && option.strikeKind === "missile")).toBe(true);
  });

  it("declares war from a crisis response", () => {
    const state = fresh();
    const crisis = spawnCrisis(state, "usa", "drone");
    const option = crisis!.options.find((item) => item.id === "declare_war_response");
    const result = applyAction(state, { type: "resolve_crisis", crisisId: crisis!.id, optionId: option!.id, mandate: { basis: "incident", lobby: false } });
    expect(result.error).toBeNull();
    expect(result.state.wars.some((war) => war.active && war.attackerId === "usa")).toBe(true);
    expect(result.state.crises.find((item) => item.id === crisis!.id)?.resolved).toBe(true);
  });

  it("opens the existing launch console from a crisis strike response", () => {
    const state = createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
    const crisis = spawnCrisis(state, "usa", "missile");
    const option = crisis!.options.find((item) => item.id === "missile_strike_response");
    expect(option?.strikeTargetId).toBe("rus");
    const result = applyAction(state, { type: "resolve_crisis", crisisId: crisis!.id, optionId: option!.id });
    expect(result.error).toBeNull();
    expect(result.state.launch?.targetId).toBe("rus");
    expect(result.state.launch?.kind).toBe("missile");
    expect(result.state.paused).toBe(true);
  });
});
