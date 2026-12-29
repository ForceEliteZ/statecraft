import { describe, expect, it } from "vitest";
import { chooseDiplomaticResponse, forceAiResponse, legalProfileFor } from "./aiDiplomacy";
import { createGame } from "./createGame";
import { declareWar } from "./military";
import { tickDays } from "./tick";
import type { GameState } from "./types";

function modern(nationId: "usa" | "can" | "deu" = "usa"): GameState {
  return createGame({ era: "modern", nationId, seed: 2026 });
}

describe("law-driven AI diplomatic doctrines", () => {
  it("assigns constitutional, neutrality, and autocratic profiles from domestic law", () => {
    const state = modern();
    expect(legalProfileFor(state, "deu").doctrine).toBe("constitutional_war_powers");
    expect(legalProfileFor(state, "can").doctrine).toBe("neutrality_humanitarian");
    expect(legalProfileFor(state, "irl").doctrine).toBe("neutrality_humanitarian");
    expect(legalProfileFor(state, "rus").doctrine).toBe("autocratic_decree");
    expect(legalProfileFor(state, "chn").doctrine).toBe("autocratic_decree");
    expect(legalProfileFor(state, "usa").constraints.join(" ")).toMatch(/Congress|War powers/i);
    expect(legalProfileFor(state, "deu").constraints.join(" ")).toMatch(/Basic Law|parliamentary/i);
  });

  it("makes Canada mediate or aid instead of escalating a foreign war", () => {
    const state = modern();
    declareWar(state, "ind", "pak");
    const war = state.wars.find((item) => item.active)!;
    const choice = chooseDiplomaticResponse(state, "can", {
      kind: "war",
      aggressorId: war.attackerId,
      victimId: war.defenderId,
      intensity: war.intensity,
    });
    expect(["mediate", "aid", "protest"]).toContain(choice);
    expect(choice).not.toBe("escalate");
  });

  it("lets Germany prefer lawful diplomatic tools over unilateral war entry", () => {
    const state = modern("deu");
    declareWar(state, "rus", "ukr");
    const war = state.wars.find((item) => item.active && item.defenderId === "ukr")!;
    const choice = chooseDiplomaticResponse(state, "deu", {
      kind: "war",
      aggressorId: war.attackerId,
      victimId: war.defenderId,
      intensity: 72,
    });
    expect(["sanction", "condemn", "mediate", "protest"]).toContain(choice);
    expect(choice).not.toBe("escalate");
  });

  it("records sanctions or protests in the diplomatic log and world feed", () => {
    const state = modern();
    declareWar(state, "prk", "kor");
    const war = state.wars.find((item) => item.active && item.attackerId === "prk")!;
    const beforeNews = state.news.length;
    forceAiResponse(state, "jpn", {
      kind: "war",
      aggressorId: war.attackerId,
      victimId: war.defenderId,
      intensity: 70,
      warId: war.id,
    });
    expect(state.diplomaticActs.length).toBeGreaterThan(0);
    expect(state.diplomaticActs[0]?.actorId).toBe("jpn");
    expect(state.news.length).toBeGreaterThan(beforeNews);
    expect(state.nations.jpn.intention).not.toBe("Maintain position");
  });

  it("lets AI nations answer wars over a short clock without crashing the campaign", () => {
    const start = modern();
    declareWar(start, "ind", "pak");
    const later = tickDays(start, 12);
    expect(later.dayIndex).toBe(12);
    expect(later.diplomaticActs.length + later.news.length).toBeGreaterThan(start.news.length);
    expect(later.un.resolutions.length + later.diplomaticActs.length).toBeGreaterThanOrEqual(0);
  });
});
