import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { declareWar } from "./military";
import {
  annexTerritory,
  mapControllerId,
  respondToRebellion,
  shouldSpawnRebellion,
  spawnRebellion,
  tickOccupations,
} from "./occupation";
import { districtWarScoreCost, playerTruceWith, playerWarScore } from "./peace-conference";
import { territoryById } from "./data/territories";
import { buildPostWarTally, presentPostWarTally } from "./postwar-tally";
import { tickDay } from "./tick";
import type { GameState } from "./types";

function fresh(): GameState {
  return createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
}

function openWar(state: GameState, targetId = "cub"): GameState {
  const declared = applyAction(state, { type: "declare_war", targetId, mandate: { basis: "security", lobby: true } });
  expect(declared.error).toBeNull();
  return declared.state;
}

describe("peace conference annexation", () => {
  it("opens a conference, spends war score, and annexes a frontier territory", () => {
    let state = openWar(fresh());
    const war = state.wars.find((item) => item.active);
    expect(war).toBeTruthy();
    state.nations.cub.military = 18;
    state.wars[0]!.days = 16;
    const opened = applyAction(state, { type: "open_peace_conference", warId: war!.id });
    expect(opened.error).toBeNull();
    state = opened.state;
    expect(state.peaceConference).not.toBeNull();
    expect(state.peaceConference!.warScore).toBeGreaterThan(26);
    expect(playerWarScore(state, state.wars[0]!, "player_open")).toBe(state.peaceConference!.warScore);

    const frontierCost = districtWarScoreCost(state, territoryById(state.era, "cub-frontier")!);
    const annex = applyAction(state, { type: "toggle_peace_district", territoryId: "cub-frontier" });
    expect(annex.error).toBeNull();
    state = annex.state;
    expect(state.peaceConference?.selectedDemandIds).toContain("annex-cub-frontier");
    expect(state.peaceConference!.remainingScore).toBe(state.peaceConference!.warScore - frontierCost);

    const sealed = applyAction(state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    state = sealed.state;
    expect(state.wars.find((item) => item.id === war!.id)?.active).toBe(false);
    expect(state.territoryOwners["cub-frontier"]).toBe("usa");
    expect(state.sovereignty.cub?.status === "occupied" || state.sovereignty.cub?.status === "annexed").toBe(true);
    expect(mapControllerId(state, "cub")).toBe("usa");
    expect(state.occupations.some((item) => item.territoryId === "cub-frontier" && item.occupierId === "usa")).toBe(true);
    expect(state.postWarTally).not.toBeNull();
    expect(state.postWarTally?.territoriesGained).toContain("cub-frontier");
  });

  it("lets the player annex the core district without first taking the frontier", () => {
    let state = openWar(fresh());
    const warId = state.wars[0]!.id;
    state.nations.usa.military = 95;
    state.nations.cub.military = 12;
    state.wars[0]!.days = 16;
    state = applyAction(state, { type: "open_peace_conference", warId }).state;
    const core = applyAction(state, { type: "toggle_peace_district", territoryId: "cub-core" });
    expect(core.error).toBeNull();
    state = core.state;
    expect(state.peaceConference?.selectedDemandIds).toContain("annex-cub-core");
    expect(state.peaceConference?.selectedDemandIds).not.toContain("annex-cub-frontier");
    const sealed = applyAction(state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    expect(sealed.state.territoryOwners["cub-core"]).toBe("usa");
    expect(sealed.state.territoryOwners["cub-frontier"]).toBe("cub");
    expect(sealed.state.occupations.some((item) => item.territoryId === "cub-core" && item.occupierId === "usa")).toBe(true);
  });

  it("allows white peace without transferring districts", () => {
    let state = openWar(fresh());
    const warId = state.wars[0]!.id;
    state = applyAction(state, { type: "open_peace_conference", warId }).state;
    state = applyAction(state, { type: "toggle_peace_demand", demandId: "white-peace" }).state;
    const sealed = applyAction(state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    expect(sealed.state.wars[0]?.active).toBe(false);
    expect(sealed.state.territoryOwners["cub-frontier"]).toBe("cub");
    expect(sealed.state.postWarTally?.outcome).toBe("treaty");
  });

  it("holds a truce so the defeated side cannot immediately reopen the war", () => {
    let state = openWar(fresh());
    const warId = state.wars[0]!.id;
    state = applyAction(state, { type: "open_peace_conference", warId }).state;
    state = applyAction(state, { type: "toggle_peace_demand", demandId: "white-peace" }).state;
    state = applyAction(state, { type: "confirm_peace_conference" }).state;
    expect(state.wars[0]?.truceUntilDay).toBeGreaterThan(state.dayIndex);
    expect(playerTruceWith(state, "cub")).toBe(true);
    const reopened = applyAction(state, { type: "declare_war", targetId: "cub" });
    expect(reopened.error).toMatch(/truce/);
  });

  it("opens a peace conference when the enemy capitulates", () => {
    let state = openWar(fresh());
    state.nations.cub.military = 8;
    state.nations.cub.warExhaustion = 40;
    state = tickDay(state);
    expect(state.peaceConference?.trigger).toBe("capitulation");
    expect(state.wars[0]?.active).toBe(true);
    expect(state.paused).toBe(true);
  });
});

describe("occupation popularity and rebellions", () => {
  it("tracks local popularity and resistance after annexation", () => {
    const state = fresh();
    const occupation = annexTerritory(state, "cub-frontier", "usa");
    expect(occupation).not.toBeNull();
    expect(occupation!.popularity).toBeGreaterThan(0);
    expect(occupation!.resistance).toBeGreaterThan(0);
    const beforePop = occupation!.popularity;
    tickOccupations(state);
    const after = state.occupations.find((item) => item.territoryId === "cub-frontier");
    expect(after).toBeTruthy();
    expect(after!.popularity).not.toBe(beforePop);
  });

  it("spawns a border rebellion when popularity falls too low", () => {
    const state = fresh();
    const occupation = annexTerritory(state, "cub-frontier", "usa")!;
    occupation.popularity = 12;
    occupation.resistance = 72;
    occupation.garrison = 8;
    expect(shouldSpawnRebellion(occupation)).toBe(true);
    const rebellion = spawnRebellion(state, occupation);
    expect(rebellion).not.toBeNull();
    expect(rebellion?.active).toBe(true);
    expect(state.rebellions.some((item) => item.territoryId === "cub-frontier" && item.active)).toBe(true);

    tickOccupations(state);
    expect(state.rebellions.filter((item) => item.active).length).toBeGreaterThan(0);
  });

  it("eventually sparks a rebellion if occupied land is neglected", () => {
    const state = fresh();
    annexTerritory(state, "cub-frontier", "usa");
    for (let day = 0; day < 36; day += 1) tickOccupations(state);
    expect(state.occupations[0]!.popularity).toBeLessThan(28);
    expect(state.rebellions.some((item) => item.active && item.territoryId === "cub-frontier")).toBe(true);
  });

  it("lets the player answer a rebellion with garrison, reconstruction, or concessions", () => {
    let state = fresh();
    const occupation = annexTerritory(state, "cub-frontier", "usa")!;
    occupation.popularity = 14;
    occupation.resistance = 70;
    const rebellion = spawnRebellion(state, occupation)!;
    state.nations.usa.treasury = 80;
    state.player.politicalCapital = 40;

    const garrison = applyAction(state, {
      type: "respond_rebellion",
      rebellionId: rebellion.id,
      response: "garrison",
    });
    expect(garrison.error).toBeNull();
    expect(garrison.state.occupations[0]!.garrison).toBeGreaterThan(occupation.garrison);
    expect(garrison.state.occupations[0]!.resistance).toBeLessThan(70);

    state = fresh();
    const occ2 = annexTerritory(state, "cub-core", "usa")!;
    occ2.popularity = 16;
    occ2.resistance = 66;
    const reb2 = spawnRebellion(state, occ2)!;
    const rebuilt = respondToRebellion(state, reb2.id, "reconstruction");
    expect(rebuilt).toBeNull();
    expect(state.occupations[0]!.reconstruction).toBeGreaterThan(4);
    expect(state.occupations[0]!.popularity).toBeGreaterThan(16);

    const conceded = applyAction(
      { ...state, player: { ...state.player, politicalCapital: 20 } },
      { type: "respond_rebellion", rebellionId: reb2.id, response: "concession" },
    );
    expect(conceded.error === null || conceded.error === "No active rebellion.").toBe(true);
  });
});

describe("post-war public opinion tally", () => {
  it("breaks down justification, casualties, duration, and territory into a live approval change", () => {
    const defensive = fresh();
    declareWar(defensive, "cub", "usa");
    const defensiveWar = defensive.wars[0]!;
    defensiveWar.days = 20;
    defensiveWar.militaryCasualties = 80;
    defensiveWar.civilianCasualties = 40;
    defensiveWar.playerMilitaryCasualties = 80;
    defensiveWar.playerCivilianCasualties = 40;
    const defensiveTally = buildPostWarTally(defensive, defensiveWar, "victory", ["cub-frontier"], []);

    const aggressive = fresh();
    declareWar(aggressive, "usa", "can");
    const aggressiveWar = aggressive.wars[0]!;
    aggressiveWar.days = 20;
    aggressiveWar.militaryCasualties = 80;
    aggressiveWar.civilianCasualties = 40;
    aggressiveWar.playerMilitaryCasualties = 80;
    aggressiveWar.playerCivilianCasualties = 40;
    aggressiveWar.justification = "unprovoked";
    const aggressiveTally = buildPostWarTally(aggressive, aggressiveWar, "victory", ["cub-frontier"], []);

    expect(defensiveWar.justification).toBe("defensive");
    expect(defensiveTally.lines.map((line) => line.id)).toEqual([
      "justification",
      "casualties",
      "duration",
      "territory",
    ]);
    expect(defensiveTally.netApproval).toBeGreaterThan(aggressiveTally.netApproval);
    expect(aggressiveTally.justification).toBe("unprovoked");

    const before = aggressive.nations.usa.approval;
    const applied = presentPostWarTally(aggressive, aggressiveWar, "treaty", [], []);
    expect(aggressive.nations.usa.approval).toBe(applied.approvalAfter);
    expect(applied.approvalAfter).toBeCloseTo(Math.max(0, Math.min(100, before + applied.netApproval)), 5);
    expect(aggressive.postWarTally?.netApproval).toBe(applied.netApproval);
    expect(aggressive.nations.usa.stability).toBe(applied.stabilityAfter);
  });

  it("applies the tally after a negotiated white peace", () => {
    let state = openWar(fresh(), "cub");
    const warId = state.wars[0]!.id;
    state.player.politicalCapital = 20;
    state = applyAction(state, { type: "negotiate_peace", warId }).state;
    expect(state.peaceConference).not.toBeNull();
    state = applyAction(state, { type: "toggle_peace_demand", demandId: "white-peace" }).state;
    const before = state.nations.usa.approval;
    const sealed = applyAction(state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    expect(sealed.state.postWarTally).not.toBeNull();
    expect(sealed.state.nations.usa.approval).toBe(sealed.state.postWarTally!.approvalAfter);
    expect(sealed.state.postWarTally!.approvalBefore).toBe(before);
    const dismissed = applyAction(sealed.state, { type: "dismiss_post_war_tally" });
    expect(dismissed.error).toBeNull();
    expect(dismissed.state.postWarTally).toBeNull();
  });
});
