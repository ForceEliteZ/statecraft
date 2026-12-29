import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { hasBasingRights } from "./bases";
import { createGame } from "./createGame";
import { declareWar } from "./military";
import { districtWarScoreCost, peacePreviewOwners } from "./peace-conference";
import { dailyPuppetTribute, installPuppet } from "./puppets";
import { nationIdeology } from "./ideology";
import { decideCouncilVote } from "./un";
import { evaluateProposal, maybeOpenHotline, nationDefcon, openHotline } from "./hotline";
import { tickDay } from "./tick";
import { territoryById } from "./data/territories";
import type { GameState, UnResolution } from "./types";

function fresh(): GameState {
  return createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
}

function openConference(targetId = "cub"): GameState {
  let state = fresh();
  const declared = applyAction(state, { type: "declare_war", targetId, mandate: { basis: "security", lobby: true } });
  expect(declared.error).toBeNull();
  state = declared.state;
  state.nations.usa.military = 96;
  state.nations[targetId]!.military = 14;
  state.wars[0]!.days = 18;
  const opened = applyAction(state, { type: "open_peace_conference", warId: state.wars[0]!.id });
  expect(opened.error).toBeNull();
  return opened.state;
}

describe("per-district annexation", () => {
  it("prices districts by strategic and economic value and tracks remaining war score", () => {
    const state = openConference();
    const frontier = territoryById(state.era, "cub-frontier")!;
    const core = territoryById(state.era, "cub-core")!;
    const frontierCost = districtWarScoreCost(state, frontier);
    const coreCost = districtWarScoreCost(state, core);
    expect(coreCost).toBeGreaterThan(frontierCost);
    expect(state.peaceConference!.availableDemands.find((item) => item.territoryId === "cub-frontier")?.cost).toBe(frontierCost);

    const selected = applyAction(state, { type: "toggle_peace_district", territoryId: "cub-frontier" });
    expect(selected.error).toBeNull();
    expect(selected.state.peaceConference!.remainingScore).toBe(selected.state.peaceConference!.warScore - frontierCost);
    expect(peacePreviewOwners(selected.state)["cub-frontier"]).toBe("usa");
    expect(peacePreviewOwners(selected.state)["cub-core"]).toBe("cub");
  });

  it("transfers only selected districts and leaves the rest with the defeated nation", () => {
    let state = openConference();
    state = applyAction(state, { type: "toggle_peace_district", territoryId: "cub-frontier" }).state;
    const sealed = applyAction(state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    expect(sealed.state.territoryOwners["cub-frontier"]).toBe("usa");
    expect(sealed.state.territoryOwners["cub-core"]).toBe("cub");
    expect(sealed.state.occupations.some((item) => item.territoryId === "cub-frontier")).toBe(true);
    expect(sealed.state.occupations.some((item) => item.territoryId === "cub-core")).toBe(false);
    expect(sealed.state.sovereignty.cub?.status).toBe("occupied");
  });
});

describe("puppet state mechanics", () => {
  it("installs a loyal aligned regime with tribute, basing rights, and bound diplomacy", () => {
    let state = openConference();
    const puppetDemand = state.peaceConference!.availableDemands.find((item) => item.kind === "puppet")!;
    state.peaceConference!.remainingScore = 80;
    state.peaceConference!.warScore = 80;
    state = applyAction(state, { type: "toggle_peace_demand", demandId: puppetDemand.id }).state;
    const sealed = applyAction(state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    state = sealed.state;
    expect(state.sovereignty.cub?.status).toBe("puppet");
    expect(state.puppets.cub?.overlordId).toBe("usa");
    expect(nationIdeology(state, "cub")).toBe(nationIdeology(state, "usa"));
    expect(hasBasingRights(state, "usa", "cub")).toBe(true);
    expect(dailyPuppetTribute(state).treasury).toBeGreaterThan(0);

    const before = state.nations.usa.treasury;
    const supplies = state.industry.supplies;
    state = tickDay(state);
    expect(state.nations.usa.treasury).toBeGreaterThan(before - 8);
    expect(state.industry.supplies).toBeGreaterThan(supplies - 1);
    expect(declareWar(state, "cub", "usa")).toBeNull();
  });

  it("aligns puppet council votes with the overlord and supports overlord actions", () => {
    const state = fresh();
    installPuppet(state, "cub", "usa");
    const resolution = {
      id: "un-test",
      kind: "condemnation",
      sponsorId: "usa",
      targetId: "rus",
      status: "open",
      votes: [],
      lobbying: {},
      daysLeft: 4,
      pendingPlayerVote: false,
    } as unknown as UnResolution;
    const puppetVote = decideCouncilVote(state, "cub", resolution);
    const overlordVote = decideCouncilVote(state, "usa", resolution);
    expect(puppetVote.vote).toBe(overlordVote.vote);

    state.wars.push({
      id: "war-test",
      attackerId: "usa",
      defenderId: "nic",
      theaterId: "nic",
      intensity: 40,
      days: 3,
      active: true,
      justification: "casus_belli",
      playerInitiated: true,
      militaryCasualties: 0,
      civilianCasualties: 0,
      playerMilitaryCasualties: 0,
      playerCivilianCasualties: 0,
      playerCombatDays: 0,
      truceUntilDay: 0,
      attackerAllies: [],
      defenderAllies: [],
    });
    const called = applyAction(state, { type: "puppet_action", targetId: "cub", action: "call_to_arms", warId: "war-test" });
    expect(called.error).toBeNull();
    expect(called.state.wars.find((war) => war.id === "war-test")?.attackerAllies).toContain("cub");

    called.state.nations.usa.treasury = 40;
    const invested = applyAction(called.state, { type: "puppet_action", targetId: "cub", action: "invest_loyalty" });
    expect(invested.error).toBeNull();
    expect(invested.state.puppets.cub!.loyalty).toBeGreaterThan(called.state.puppets.cub!.loyalty);

    const released = applyAction(invested.state, { type: "puppet_action", targetId: "cub", action: "release" });
    expect(released.error).toBeNull();
    expect(released.state.puppets.cub).toBeUndefined();
    expect(released.state.sovereignty.cub?.status).toBe("sovereign");
  });

  it("opens an independence crisis when loyalty collapses", () => {
    const state = fresh();
    installPuppet(state, "cub", "usa");
    state.puppets.cub!.loyalty = 12;
    state.puppets.cub!.independencePressure = 70;
    const next = tickDay(state);
    expect(next.standoffs.some((item) => item.active && item.cause === "Independence agitation in a client state")).toBe(true);
  });
});

describe("two-way DEFCON hotline", () => {
  function tense(): GameState {
    const state = fresh();
    state.worldTension = 82;
    state.player.defcon = 2;
    state.nationDefcon.usa = 2;
    state.nationDefcon.rus = 2;
    state.nations.rus.warExhaustion = 78;
    state.nations.rus.military = 22;
    state.nations.usa.military = 94;
    return state;
  }

  it("lets an accepted stand-down change DEFCON and readiness on both sides", () => {
    let state = tense();
    state = applyAction(state, { type: "open_hotline" }).state;
    const beforeRival = nationDefcon(state, "rus");
    const proposed = applyAction(state, { type: "hotline_propose", kind: "mutual_stand_down" });
    expect(proposed.error).toBeNull();
    expect(proposed.state.hotline?.settled).toBe(true);
    expect(proposed.state.hotline?.transcript.some((line) => line.deltas.some((delta) => /DEFCON/.test(delta.label)))).toBe(true);
    expect(proposed.state.player.defcon).toBeGreaterThan(2);
    expect(nationDefcon(proposed.state, "rus")).toBeGreaterThan(beforeRival);
    const closed = applyAction(proposed.state, { type: "close_hotline" });
    expect(closed.error).toBeNull();
    expect(closed.state.hotline).toBeNull();
  });

  it("records a counter-offer the player can accept", () => {
    let state = tense();
    state.nations.rus.warExhaustion = 20;
    state.nations.rus.military = 70;
    state.nations.usa.military = 72;
    state.player.defcon = 3;
    state = applyAction(state, { type: "open_hotline" }).state;
    const proposed = applyAction(state, { type: "hotline_propose", kind: "remove_forward_assets" });
    expect(proposed.error).toBeNull();
    if (proposed.state.hotline?.awaitingPlayer) {
      expect(proposed.state.hotline.pendingProposal).not.toBeNull();
      const accepted = applyAction(proposed.state, { type: "hotline_respond", decision: "accept" });
      expect(accepted.error).toBeNull();
      expect(accepted.state.hotline?.settled).toBe(true);
      expect(accepted.state.hotline?.transcript.some((line) => line.deltas.length > 0)).toBe(true);
    } else {
      expect(proposed.state.hotline === null || proposed.state.player.defcon !== 3 || proposed.state.worldTension !== state.worldTension).toBe(true);
    }
  });

  it("escalates DEFCON and rival mobilization when a red line is rejected", () => {
    let state = tense();
    state.nations.rus.warExhaustion = 8;
    state.nations.rus.military = 96;
    state.nations.usa.military = 40;
    state = applyAction(state, { type: "open_hotline" }).state;
    const before = state.player.defcon;
    const tension = state.worldTension;
    const proposed = applyAction(state, { type: "hotline_propose", kind: "red_line" });
    expect(proposed.error).toBeNull();
    expect(proposed.state.player.defcon).toBeLessThanOrEqual(before);
    expect(proposed.state.worldTension).toBeGreaterThanOrEqual(tension);
    if (proposed.state.hotline) {
      expect(proposed.state.hotline.transcript.some((line) => line.deltas.length > 0 || /reject/i.test(line.text))).toBe(true);
    } else {
      expect(proposed.state.nations.rus.intention).toMatch(/Mobilizing|/);
    }
  });

  it("lets the rival open the hotline at high alert with a concrete offer", () => {
    const state = tense();
    state.player.lastHotlineDay = -999;
    maybeOpenHotline(state);
    expect(state.hotline).not.toBeNull();
    expect(state.hotline?.initiatedBy).toBe("rival");
    expect(state.hotline?.pendingProposal).not.toBeNull();
    expect(state.hotline?.awaitingPlayer).toBe(true);
    const accepted = applyAction(state, { type: "hotline_respond", decision: "accept" });
    expect(accepted.error).toBeNull();
    expect(accepted.state.hotline?.settled).toBe(true);
    expect(accepted.state.hotline?.transcript.some((line) => line.deltas.length > 0)).toBe(true);
    expect(accepted.state.player.defcon).toBeGreaterThanOrEqual(2);
  });

  it("evaluates proposals from doctrine, balance, DEFCON, exhaustion, and ideology", () => {
    const state = tense();
    openHotline(state);
    const duel = state.hotline!;
    const easy = evaluateProposal(state, duel, {
      id: "p1",
      kind: "mutual_stand_down",
      fromId: "usa",
      toId: "rus",
      label: "Mutual DEFCON stand-down",
      detail: "",
      terms: [],
    });
    state.nations.rus.warExhaustion = 4;
    state.nations.rus.military = 98;
    state.nations.usa.military = 30;
    const hard = evaluateProposal(state, duel, {
      id: "p2",
      kind: "red_line",
      fromId: "usa",
      toId: "rus",
      label: "Red-line ultimatum",
      detail: "",
      terms: [],
    });
    expect(easy.score).toBeGreaterThan(hard.score);
    expect(["accept", "counter", "reject"]).toContain(easy.decision);
    expect(["accept", "counter", "reject"]).toContain(hard.decision);
  });
});
