import { describe, expect, it } from "vitest";
import { legalProfileFor } from "./aiDiplomacy";
import { applyAction } from "./actions";
import { technicalOpsReady } from "./black-ops";
import { interveneInWar } from "./conflicts";
import { createGame } from "./createGame";
import { maybeOpenHotline, openHotline } from "./hotline";
import { defaultIdeologyFor, nationIdeology } from "./ideology";
import { declareWar } from "./military";
import { peaceDemandBlock, playerWarScore } from "./peace-conference";
import { buildPostWarTally, tallyOpponentId } from "./postwar-tally";
import type { GameState } from "./types";

function germany(): GameState {
  return createGame({ era: "modern", nationId: "deu", seed: 2026 });
}

describe("war score participation", () => {
  it("keeps an uninvolved intervener below puppet cost", () => {
    const state = germany();
    declareWar(state, "kor", "prk");
    const war = state.wars.find((item) => item.active)!;
    expect(interveneInWar(state, war.id, "defender")).toBeNull();
    war.days = 16;
    for (const unit of state.units.filter((item) => item.ownerId === "deu")) {
      unit.locationId = "deu";
      delete unit.engagedIn;
      delete unit.transit;
    }
    const score = playerWarScore(state, war, "player_open");
    expect(score).toBeLessThan(36);
    expect(score).toBeLessThan(20);
  });

  it("raises intervener war score after deployed formations fight", () => {
    const state = germany();
    declareWar(state, "kor", "prk");
    const war = state.wars.find((item) => item.active)!;
    interveneInWar(state, war.id, "defender");
    war.days = 16;
    war.playerCombatDays = 10;
    war.front = 40;
    const idle = playerWarScore(state, war, "player_open");
    for (const unit of state.units.filter((item) => item.ownerId === "deu" && item.type === "ground")) {
      unit.locationId = "kor";
      unit.engagedIn = war.id;
    }
    const committed = playerWarScore(state, war, "player_open");
    expect(committed).toBeGreaterThan(idle);
  });
});

describe("intervener post-war tally", () => {
  it("names the opposing belligerent and records zero unengaged casualties", () => {
    const state = germany();
    declareWar(state, "kor", "prk");
    const war = state.wars.find((item) => item.active)!;
    interveneInWar(state, war.id, "attacker");
    war.days = 16;
    war.militaryCasualties = 119;
    war.civilianCasualties = 50;
    war.playerMilitaryCasualties = 0;
    war.playerCivilianCasualties = 0;
    expect(tallyOpponentId(state, war)).toBe("prk");
    const tally = buildPostWarTally(state, war, "treaty", [], []);
    expect(tally.militaryCasualties).toBe(0);
    expect(tally.civilianCasualties).toBe(0);
    const territory = tally.lines.find((line) => line.id === "territory")!;
    expect(territory.detail).toMatch(/No territorial change/);
    expect(territory.approvalDelta).toBe(0);
  });
});

describe("government identity seeding", () => {
  it("classifies Saudi Arabia as an autocracy with matching doctrine", () => {
    const state = createGame({ era: "modern", nationId: "usa", seed: 11 });
    expect(state.nations.sau.civilLiberties).toBeLessThan(30);
    expect(nationIdeology(state, "sau")).not.toBe("liberal_democracy");
    expect(defaultIdeologyFor("modern", "sau")).not.toBe("liberal_democracy");
    expect(legalProfileFor(state, "sau").doctrine).toBe("autocratic_decree");
    expect(legalProfileFor(state, "sau").label).not.toMatch(/Constitutional war-powers/i);
  });

  it("keeps parliamentary democracies liberal and constitutionally constrained", () => {
    const state = createGame({ era: "modern", nationId: "usa", seed: 11 });
    expect(nationIdeology(state, "jpn")).toBe("liberal_democracy");
    expect(legalProfileFor(state, "deu").doctrine).toBe("constitutional_war_powers");
    expect(nationIdeology(state, "usa")).toBe("liberal_democracy");
  });
});

describe("hotline cooldown and counter-offer picker", () => {
  it("opens a counter-term picker instead of auto-sending a canned counter", () => {
    const state = createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
    state.worldTension = 82;
    state.player.defcon = 2;
    state.nationDefcon.rus = 2;
    openHotline(state, "rus", "rival");
    expect(state.hotline?.awaitingPlayer).toBe(true);
    const countered = applyAction(state, { type: "hotline_respond", decision: "counter" });
    expect(countered.error).toBeNull();
    expect(countered.state.hotline?.pickingCounter).toBe(true);
    expect(countered.state.hotline?.awaitingPlayer).toBe(false);
    const proposed = applyAction(countered.state, { type: "hotline_propose", kind: "lift_sanctions" });
    expect(proposed.error).toBeNull();
    expect(proposed.state.hotline?.pickingCounter).toBe(false);
  });

  it("does not immediately reopen a verification hotline after a recent call", () => {
    const state = createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
    state.worldTension = 82;
    state.player.defcon = 3;
    state.player.lastHotlineDay = state.dayIndex;
    state.player.lastHotlineKinds = ["verification"];
    maybeOpenHotline(state);
    expect(state.hotline).toBeNull();
  });
});

describe("threshold consistency", () => {
  it("unlocks cyber ops from the same rounded percent the bureau displays", () => {
    const state = createGame({ era: "modern", nationId: "usa", seed: 9 });
    state.tech.usa.progress.cyber_ew = 39.6;
    expect(Math.round(state.tech.usa.progress.cyber_ew)).toBe(40);
    expect(technicalOpsReady(state).ready).toBe(true);
    state.tech.usa.progress.cyber_ew = 39.4;
    expect(technicalOpsReady(state).ready).toBe(false);
    expect(technicalOpsReady(state).reason).toMatch(/40%/);
  });

  it("reports the exact war-score shortfall on unaffordable peace terms", () => {
    const conference = { remainingScore: 20, selectedDemandIds: [] as string[] };
    expect(peaceDemandBlock(conference, { id: "puppet-prk", cost: 36, kind: "puppet" })).toBe("Need 16 more war score");
    expect(peaceDemandBlock(conference, { id: "white-peace", cost: 0, kind: "white_peace" })).toBeNull();
  });
});
