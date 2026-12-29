import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { advanceDate, formatDate } from "./calendar";
import { createGame } from "./createGame";
import { spawnCrisis } from "./crises";
import { getNationDefs } from "./data/nations";
import { visibleIntel } from "./intel";
import { deserializeGame, serializeGame } from "./save";
import { tickDay, tickDays } from "./tick";
import type { GameState } from "./types";

function fresh(nationId: "usa" | "deu" | "chn" = "usa", era: "coldwar" | "modern" = "coldwar"): GameState {
  return createGame({ era, nationId, seed: 1962 });
}

describe("simulation clock", () => {
  it("advances one day at a time and rolls months and leap days", () => {
    expect(advanceDate({ year: 1962, month: 10, day: 1 })).toEqual({ year: 1962, month: 10, day: 2 });
    expect(advanceDate({ year: 1962, month: 10, day: 31 })).toEqual({ year: 1962, month: 11, day: 1 });
    expect(advanceDate({ year: 1964, month: 2, day: 28 })).toEqual({ year: 1964, month: 2, day: 29 });
    expect(advanceDate({ year: 1963, month: 2, day: 28 })).toEqual({ year: 1963, month: 3, day: 1 });
    expect(advanceDate({ year: 1962, month: 12, day: 31 })).toEqual({ year: 1963, month: 1, day: 1 });
  });

  it("tickDay moves the campaign clock and day index", () => {
    const start = fresh();
    expect(formatDate(start.date)).toBe("1 October 1962");
    const next = tickDay(start);
    expect(next.date).toEqual({ year: 1962, month: 10, day: 2 });
    expect(next.dayIndex).toBe(1);
    expect(start.dayIndex).toBe(0);
  });

  it("can run a multi-day span without ending immediately", () => {
    const later = tickDays(fresh(), 20);
    expect(later.dayIndex).toBe(20);
    expect(later.date.month).toBe(10);
    expect(later.date.day).toBe(21);
  });
});

describe("procedural crisis engine", () => {
  it("builds multi-option crises with agency responses for the player nation", () => {
    const state = fresh("usa", "coldwar");
    const crisis = spawnCrisis(state, "usa", "flood");
    expect(crisis).not.toBeNull();
    expect(crisis?.options.length).toBeGreaterThanOrEqual(3);
    expect(crisis?.options.some((option) => option.agencyId === "fema")).toBe(true);
    expect(crisis?.playerFacing).toBe(true);
  });

  it("uses era-specific templates", () => {
    const cold = fresh("usa", "coldwar");
    const modern = createGame({ era: "modern", nationId: "usa", seed: 2026 });
    expect(spawnCrisis(cold, "usa", "missile")?.templateId).toBe("missile");
    expect(spawnCrisis(modern, "usa", "cyber")?.options.some((option) => option.agencyId)).toBe(true);
    expect(spawnCrisis(modern, "usa", "flood")?.title.toLowerCase()).toContain("flood");
  });

  it("resolving a crisis applies tradeoffs and marks it resolved", () => {
    let state = fresh();
    const crisis = spawnCrisis(state, "usa", "flood");
    expect(crisis).not.toBeNull();
    const before = state.nations.usa.approval;
    const result = applyAction(state, {
      type: "resolve_crisis",
      crisisId: crisis!.id,
      optionId: "civil_deploy",
    });
    expect(result.error).toBeNull();
    state = result.state;
    expect(state.crises.find((item) => item.id === crisis!.id)?.resolved).toBe(true);
    expect(state.nations.usa.approval).toBeGreaterThan(before);
    expect(state.player.crisesResolved).toBe(1);
  });

  it("can generate player crises over a long seeded run", () => {
    let state = createGame({ era: "modern", nationId: "gbr", seed: 77 });
    state = tickDays(state, 180);
    expect(state.crises.length + state.player.crisesResolved).toBeGreaterThan(0);
    expect(state.news.length).toBeGreaterThan(1);
  });
});

describe("AI nation ticks", () => {
  it("includes at least 30 active AI nations beside the player", () => {
    const cold = getNationDefs("coldwar");
    const modern = getNationDefs("modern");
    expect(cold.length).toBeGreaterThanOrEqual(36);
    expect(modern.length).toBeGreaterThanOrEqual(36);
    expect(cold.filter((nation) => nation.id !== "usa").length).toBeGreaterThanOrEqual(30);
    expect(modern.filter((nation) => nation.id !== "usa").length).toBeGreaterThanOrEqual(30);
  });

  it("advances AI nations on the same clock and writes world news", () => {
    const start = fresh();
    const before = start.nations.fra.stability;
    const later = tickDays(start, 45);
    const aiChanged =
      later.nations.fra.stability !== before ||
      later.nations.ind.economy !== start.nations.ind.economy ||
      later.news.length > start.news.length ||
      later.networks.some((network) => network.ownerId !== "usa");
    expect(aiChanged).toBe(true);
    expect(Object.keys(later.nations).length).toBe(Object.keys(start.nations).length);
  });
});

describe("polling and the 30 percent removal rule", () => {
  it("opens a removal process when approval falls below 30", () => {
    const state = fresh();
    state.nations.usa.approval = 24;
    state.nations.usa.stability = 30;
    state.nations.usa.economy = 30;
    state.player.authoritarian = 5;
    state.nations.usa.institutionalIndependence = 80;
    const next = tickDay(state);
    expect(next.nations.usa.approval).toBeLessThan(30);
    expect(next.player.removal).not.toBeNull();
    expect(next.player.removal?.kind).toBe("impeachment");
  });

  it("uses no-confidence and party ouster labels for other systems", () => {
    const uk = createGame({ era: "modern", nationId: "gbr", seed: 3 });
    uk.nations.gbr.approval = 20;
    uk.player.authoritarian = 4;
    const ukNext = tickDay(uk);
    expect(ukNext.player.removal?.kind).toBe("no_confidence");

    const china = createGame({ era: "modern", nationId: "chn", seed: 3 });
    china.nations.chn.approval = 18;
    china.player.authoritarian = 10;
    const chinaNext = tickDay(china);
    expect(chinaNext.player.removal?.kind).toBe("party_ouster");
  });

  it("can remove the player if the process expires without recovery or consolidation", () => {
    let state = fresh();
    state.nations.usa.approval = 12;
    state.nations.usa.legislativeSupport = 10;
    state.nations.usa.institutionalIndependence = 90;
    state.player.judiciary = 90;
    state.player.parliament = 80;
    state.player.authoritarian = 0;
    state.player.removal = {
      kind: "impeachment",
      label: "Impeachment inquiry",
      daysLeft: 1,
      startedOn: { ...state.date },
    };
    state = tickDay(state);
    expect(state.gameOver?.kind).toBe("removed");
  });
});

describe("elections", () => {
  it("ends the campaign when the player loses election day", () => {
    const state = fresh();
    state.date = { year: 1964, month: 11, day: 2 };
    state.nations.usa.approval = 28;
    state.nations.usa.legislativeSupport = 20;
    state.player.nextElection = { year: 1964, month: 11, day: 3 };
    const next = tickDay(state);
    expect(next.date).toEqual({ year: 1964, month: 11, day: 3 });
    expect(next.gameOver?.kind).toBe("election");
  });

  it("keeps the player in office after a winning election and schedules the next one", () => {
    const state = fresh();
    state.date = { year: 1964, month: 11, day: 2 };
    state.nations.usa.approval = 68;
    state.nations.usa.legislativeSupport = 64;
    state.nations.usa.economy = 70;
    state.player.nextElection = { year: 1964, month: 11, day: 3 };
    const next = tickDay(state);
    expect(next.gameOver).toBeNull();
    expect(next.player.nextElection.year).toBe(1968);
  });
});

describe("authoritarian takeover", () => {
  it("raises consolidation through institutional power moves", () => {
    let state = fresh("deu", "modern");
    const start = state.player.authoritarian;
    for (const move of ["emergency_decree", "weaken_courts", "weaken_parliament", "state_media"] as const) {
      state.player.politicalCapital = 80;
      const result = applyAction(state, { type: "power", move });
      expect(result.error).toBeNull();
      state = result.state;
    }
    expect(state.player.authoritarian).toBeGreaterThan(start + 20);
    expect(state.nations.deu.institutionalIndependence).toBeLessThan(70);
  });

  it("lets consolidated control neutralize a sub-30 removal process", () => {
    let state = fresh("deu", "modern");
    state.player.authoritarian = 80;
    state.nations.deu.institutionalIndependence = 20;
    state.nations.deu.approval = 18;
    state.player.removal = {
      kind: "no_confidence",
      label: "Vote of no confidence",
      daysLeft: 10,
      startedOn: { ...state.date },
    };
    state = tickDay(state);
    expect(state.gameOver).toBeNull();
    expect(state.player.removal).toBeNull();
  });

  it("suspends elections only after a meaningful authoritarian shift", () => {
    let state = fresh();
    state.player.politicalCapital = 40;
    const blocked = applyAction(state, { type: "power", move: "suspend_elections" });
    expect(blocked.error).toMatch(/too low/);
    state.player.authoritarian = 50;
    const opened = applyAction(state, { type: "power", move: "suspend_elections" });
    expect(opened.error).toBeNull();
    expect(opened.state.player.electionsSuspended).toBe(true);
  });
});

describe("military deployments", () => {
  it("deploys and recalls a player unit", () => {
    const state = fresh();
    const unit = state.units.find((item) => item.ownerId === "usa" && item.type === "ground");
    expect(unit).toBeTruthy();
    const deployed = applyAction(state, { type: "deploy_unit", unitId: unit!.id, locationId: "cub" });
    expect(deployed.error).toBeNull();
    expect(deployed.state.units.find((item) => item.id === unit!.id)?.locationId).toBe("cub");
    const recalled = applyAction(deployed.state, { type: "recall_unit", unitId: unit!.id });
    expect(recalled.state.units.find((item) => item.id === unit!.id)?.locationId).toBe("usa");
  });

  it("recruits units, changes DEFCON, and can open a war", () => {
    let state = fresh();
    const before = state.units.filter((unit) => unit.ownerId === "usa").length;
    const recruited = applyAction(state, { type: "recruit_unit", unitType: "air" });
    expect(recruited.error).toBeNull();
    state = recruited.state;
    expect(state.units.filter((unit) => unit.ownerId === "usa").length).toBe(before + 1);
    const defcon = applyAction(state, { type: "set_defcon", defcon: 2 });
    expect(defcon.state.player.defcon).toBe(2);
    const war = applyAction(defcon.state, { type: "declare_war", targetId: "cub", mandate: { basis: "security", lobby: true } });
    expect(war.error).toBeNull();
    expect(war.state.wars.some((item) => item.active && item.defenderId === "cub")).toBe(true);
  });
});

describe("spy networks", () => {
  it("builds coverage over time and hides intel until thresholds are met", () => {
    let state = fresh();
    expect(visibleIntel(state, "rus").military).toBeNull();
    const assigned = applyAction(state, { type: "assign_network", targetId: "rus", agencyId: "cia" });
    expect(assigned.error).toBeNull();
    state = assigned.state;
    expect(state.networks.some((network) => network.targetId === "rus" && network.ownerId === "usa")).toBe(true);
    const startCoverage = state.networks.find((network) => network.targetId === "rus")!.coverage;
    state = tickDays(state, 40);
    const grown = state.networks.find((network) => network.ownerId === "usa" && network.targetId === "rus");
    expect(grown?.coverage ?? 0).toBeGreaterThan(startCoverage);
  });

  it("blocks covert operations until coverage is high enough", () => {
    let state = fresh();
    state = applyAction(state, { type: "assign_network", targetId: "cub", agencyId: "cia" }).state;
    const blocked = applyAction(state, { type: "covert_op", targetId: "cub", op: "sabotage" });
    expect(blocked.error).toMatch(/Coverage/);
    const network = state.networks.find((item) => item.targetId === "cub" && item.ownerId === "usa");
    if (network) network.coverage = 70;
    const before = state.nations.cub.economy;
    const ran = applyAction(state, { type: "covert_op", targetId: "cub", op: "sabotage" });
    expect(ran.error).toBeNull();
    expect(ran.state.nations.cub.economy).toBeLessThanOrEqual(before);
  });
});

describe("persistence", () => {
  it("round-trips campaign state", () => {
    const state = tickDays(fresh(), 5);
    const restored = deserializeGame(serializeGame(state));
    expect(restored?.dayIndex).toBe(5);
    expect(restored?.player.nationId).toBe("usa");
    expect(restored?.era).toBe("coldwar");
  });
});
