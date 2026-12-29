import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { securityLoyalty } from "./cabinet";
import { createGame } from "./createGame";
import { decreesFor } from "./decrees";
import { commandMenuKind } from "./ideology";
import { focusStatus, focusTreeFor } from "./focus-trees";
import { completeIdeologyTransition, isAllianceFrozen, nationIdeology } from "./ideology";
import { getRelation } from "./state";
import { tickDay, tickDays } from "./tick";
import type { GameState } from "./types";

function fresh(nationId: "usa" | "chn" | "gbr" = "usa", era: "coldwar" | "modern" = "modern"): GameState {
  return createGame({ era, nationId, seed: 2026 });
}

describe("executive orders and dictator decrees", () => {
  it("opens the executive order menu for a constitutional democracy", () => {
    const state = fresh("usa");
    expect(commandMenuKind(state)).toBe("executive_order");
    expect(decreesFor(state).every((decree) => decree.menu === "executive_order")).toBe(true);
  });

  it("opens the dictator decree menu for a consolidated or party-state government", () => {
    const china = fresh("chn");
    expect(commandMenuKind(china)).toBe("dictator_decree");
    const usa = fresh("usa");
    usa.player.authoritarian = 60;
    expect(commandMenuKind(usa)).toBe("dictator_decree");
    expect(decreesFor(usa).some((decree) => decree.id === "dd_martial_law")).toBe(true);
  });

  it("lets the legislature block an executive order when support is thin", () => {
    const state = fresh("usa");
    state.nations.usa.legislativeSupport = 20;
    state.nations.usa.institutionalIndependence = 70;
    const result = applyAction(state, { type: "issue_decree", decreeId: "eo_military_directive" });
    expect(result.error).toMatch(/Legislature/);
    expect(result.state.nations.usa.military).toBe(state.nations.usa.military);
  });

  it("issues a constitutional military directive when institutions concur", () => {
    const state = fresh("usa");
    state.nations.usa.legislativeSupport = 62;
    state.player.judiciary = 50;
    const before = state.nations.usa.military;
    const result = applyAction(state, { type: "issue_decree", decreeId: "eo_military_directive" });
    expect(result.error).toBeNull();
    expect(result.state.nations.usa.military).toBeGreaterThan(before);
  });

  it("lets a dictator decree bypass institutional checks", () => {
    const state = fresh("chn");
    state.nations.chn.legislativeSupport = 10;
    state.nations.chn.institutionalIndependence = 80;
    const result = applyAction(state, { type: "issue_decree", decreeId: "dd_martial_law" });
    expect(result.error).toBeNull();
    expect(result.state.nations.chn.civilLiberties).toBeLessThan(state.nations.chn.civilLiberties);
    expect(result.state.player.authoritarian).toBeGreaterThan(state.player.authoritarian);
  });
});

describe("ideology switching and world reactions", () => {
  it("starts playable democracies and party-states on matching ideologies", () => {
    expect(nationIdeology(fresh("usa"), "usa")).toBe("liberal_democracy");
    expect(nationIdeology(fresh("gbr"), "gbr")).toBe("liberal_democracy");
    expect(nationIdeology(fresh("chn"), "chn")).toBe("communist_state");
  });

  it("makes democratic allies condemn, freeze, and sanction a sudden autocratic break", () => {
    const state = fresh("usa");
    const ukBefore = getRelation(state, "usa", "gbr");
    completeIdeologyTransition(state, "liberal_democracy", "nationalist_autocracy");
    expect(nationIdeology(state, "usa")).toBe("nationalist_autocracy");
    expect(getRelation(state, "usa", "gbr")).toBeLessThan(ukBefore);
    expect(getRelation(state, "usa", "can")).toBeLessThan(60);
    expect(getRelation(state, "usa", "deu")).toBeLessThan(50);
    expect(isAllianceFrozen(state, "usa", "gbr")).toBe(true);
    expect(state.sanctions.gbr ?? []).toContain("usa");
    expect(state.sanctions.can ?? []).toContain("usa");
    expect(state.news.some((item) => item.headline.includes("United Kingdom") && item.headline.includes("sanctions"))).toBe(
      true,
    );
  });

  it("warms ideologically similar autocracies after the same break", () => {
    const state = fresh("usa");
    const chinaBefore = getRelation(state, "usa", "chn");
    completeIdeologyTransition(state, "liberal_democracy", "communist_state");
    expect(getRelation(state, "usa", "chn")).toBeGreaterThan(chinaBefore);
  });

  it("runs a 21-day transition through the campaign clock", () => {
    let state = fresh("usa");
    state.player.authoritarian = 24;
    state.player.politicalCapital = 40;
    const started = applyAction(state, { type: "begin_ideology_transition", ideology: "authoritarian_republic" });
    expect(started.error).toBeNull();
    state = started.state;
    expect(state.player.ideologyTransition?.daysLeft).toBe(21);
    state = tickDays(state, 21);
    expect(state.player.ideologyTransition).toBeNull();
    expect(nationIdeology(state, "usa")).toBe("authoritarian_republic");
  });
});

describe("cabinet loyalty and coup risk", () => {
  it("seeds defense, intelligence, interior, and finance posts", () => {
    const state = fresh("usa");
    expect(state.player.cabinet.map((member) => member.post).sort()).toEqual([
      "defense",
      "finance",
      "intelligence",
      "interior",
    ]);
  });

  it("raises coup risk when authoritarian decrees meet disloyal security chiefs", () => {
    const state = fresh("chn");
    for (const member of state.player.cabinet) {
      if (member.post === "defense" || member.post === "intelligence") member.loyalty = 28;
    }
    const before = state.player.coupRisk;
    const result = applyAction(state, { type: "issue_decree", decreeId: "dd_sweeping_military" });
    expect(result.error).toBeNull();
    expect(securityLoyalty(result.state)).toBeLessThan(42);
    expect(result.state.player.coupRisk).toBeGreaterThan(before);
  });

  it("lets loyal security chiefs help consolidate after a decree", () => {
    const state = fresh("chn");
    for (const member of state.player.cabinet) member.loyalty = 78;
    const before = state.player.authoritarian;
    const result = applyAction(state, { type: "issue_decree", decreeId: "dd_state_media" });
    expect(result.error).toBeNull();
    expect(result.state.player.authoritarian).toBeGreaterThan(before);
  });

  it("can end the campaign in a counter-coup", () => {
    const state = fresh("chn");
    state.player.coupRisk = 90;
    for (const member of state.player.cabinet) {
      if (member.post === "defense" || member.post === "intelligence") member.loyalty = 20;
    }
    let ended = false;
    let cursor = state;
    for (let i = 0; i < 80; i += 1) {
      cursor.player.coupRisk = 90;
      for (const member of cursor.player.cabinet) {
        if (member.post === "defense" || member.post === "intelligence") member.loyalty = 18;
      }
      cursor = tickDay(cursor);
      if (cursor.gameOver?.kind === "coup") {
        ended = true;
        break;
      }
    }
    expect(ended).toBe(true);
  });
});

describe("focus trees and DEFCON hotlines", () => {
  it("builds a branching tree with exclusive regime paths", () => {
    const tree = focusTreeFor("modern", "usa");
    expect(tree.some((node) => node.id === "constitutional_mandate")).toBe(true);
    expect(tree.some((node) => node.id === "emergency_chancellery")).toBe(true);
    expect(tree.find((node) => node.id === "usa_arsenal")).toBeTruthy();
    const state = fresh("usa");
    const opener = tree.find((node) => node.id === "civil_continuity")!;
    expect(focusStatus(state, opener)).toBe("available");
  });

  it("completes a multi-week focus and applies its effects", () => {
    let state = fresh("usa");
    const started = applyAction(state, { type: "start_focus", focusId: "treasury_review" });
    expect(started.error).toBeNull();
    state = started.state;
    expect(state.player.focus.daysRemaining).toBe(14);
    const baseline = tickDays(fresh("usa"), 14);
    state = tickDays(state, 14);
    expect(state.player.focus.completed).toContain("treasury_review");
    expect(state.nations.usa.treasury).toBeGreaterThan(baseline.nations.usa.treasury + 5);
  });

  it("opens a hotline duel in a high-tension standoff and accepts a de-escalation choice", () => {
    let state = fresh("usa", "coldwar");
    state.worldTension = 80;
    state.player.defcon = 2;
    const opened = applyAction(state, { type: "open_hotline" });
    expect(opened.error).toBeNull();
    state = opened.state;
    expect(state.hotline?.counterpartId).toBe("rus");
    state.nations.rus.warExhaustion = 80;
    state.nations.rus.military = 20;
    state.nations.usa.military = 95;
    const tension = state.worldTension;
    const reassured = applyAction(state, { type: "hotline_propose", kind: "mutual_stand_down" });
    expect(reassured.error).toBeNull();
    expect(reassured.state.worldTension).toBeLessThan(tension);
    expect(reassured.state.player.defcon).toBeGreaterThan(2);
  });
});
