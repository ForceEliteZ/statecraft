import { describe, expect, it } from "vitest";
import { applyAction, createGame, dailyBalance, deserializeGame, PLAYABLE_IDS, serializeGame, spawnCrisis, tickDay } from "./index";
import { tickLegislature } from "./legislation";
import { expireCrises } from "./crises";

function fresh(seed = 132) {
  return createGame({ era: "modern", nationId: "usa", seed });
}

function desk() {
  const state = fresh();
  state.dayIndex = state.legislature.nextDay;
  tickLegislature(state);
  return state;
}

describe("legislative calendar", () => {
  it("delivers a majority bill and applies the signature only once", () => {
    const state = desk();
    const bill = state.legislature.pending!;
    expect(bill.chamber).toBe("Congress");
    expect(bill.support).toBeGreaterThan(50);
    const action = { type: "decide_bill", id: bill.id, decision: "signed" } as const;
    const result = applyAction(state, action);
    expect(result.error).toBeNull();
    expect(result.state.nations.usa.treasury).toBeCloseTo(state.nations.usa.treasury + (bill.sign.treasury ?? 0));
    expect(result.state.legislature.history[0].decision).toBe("signed");
    expect(applyAction(result.state, action).error).toBeTruthy();
    expect(result.state.legislature.nextDay).toBeGreaterThan(state.dayIndex);
  });

  it("saves pending bills and applies veto costs or lapse penalties", () => {
    const state = deserializeGame(serializeGame(desk()))!;
    const bill = state.legislature.pending!;
    const veto = applyAction(state, { type: "decide_bill", id: bill.id, decision: "vetoed" });
    expect(veto.state.player.politicalCapital).toBe(state.player.politicalCapital - 4);
    const before = state.nations.usa.approval;
    state.dayIndex = bill.deadline;
    tickLegislature(state);
    expect(state.nations.usa.approval).toBe(before - 2);
    expect(state.legislature.history[0].decision).toBe("lapsed");
  });

  it("migrates old saves and adapts to a change of government", () => {
    const state = deserializeGame(JSON.stringify({ ...fresh(), legislature: undefined, recentCrises: undefined }))!;
    state.player.authoritarian = 70;
    state.dayIndex = state.legislature.nextDay;
    tickLegislature(state);
    expect(state.legislature.pending?.council).toBe(true);
    expect(state.recentCrises).toEqual({});
  });
});

describe("procedural stories", () => {
  it("remembers five recent templates per nation even after archiving", () => {
    function stories(seed: number) {
      const state = fresh(seed);
      const titles: string[] = [];
      for (let i = 0; i < 50; i++) {
        const c = spawnCrisis(state, "usa")!;
        expect(titles.slice(-5)).not.toContain(c.templateId);
        titles.push(c.templateId);
        c.resolved = true;
        expireCrises(state);
      }
      return titles;
    }
    expect(stories(13)).toEqual(stories(13));
    expect(stories(13)).not.toEqual(stories(14));
  });

  it("varies deadlines, reports and costs and respects era gates", () => {
    const cases = Array.from({ length: 30 }, (_, seed) => spawnCrisis(fresh(seed), "usa", "payments")!);
    expect(new Set(cases.map(c => c.daysLeft)).size).toBeGreaterThan(1);
    expect(new Set(cases.map(c => c.body)).size).toBeGreaterThan(1);
    expect(new Set(cases.map(c => c.options[0].treasuryCost)).size).toBeGreaterThan(1);
    expect(spawnCrisis(fresh(), "usa", "broadcast")).toBeNull();
  });
});

it("rechecks resources before authorization and lets the player revise an order", () => {
  const state = applyAction(fresh(), { type: "begin_launch", targetId: "cub" }).state;
  const review = applyAction(state, { type: "advance_launch" }).state;
  expect(review.launch?.phase).toBe("confirm");
  const revised = applyAction(review, { type: "revise_launch" }).state;
  expect(revised.launch?.phase).toBe("configure");
  expect(revised.launch?.targetConfirmed).toBe(false);
  revised.nations.usa.treasury = 0;
  expect(applyAction(revised, { type: "advance_launch" }).error).toMatch(/treasury/);
});

it("keeps a crisis open through a launch draft and abort, and settles it on release", () => {
  const state = fresh();
  const crisis = spawnCrisis(state, "usa", "border")!;
  const option = crisis.options.find(o => o.strikeKind === "missile")!;
  // Use a nearby target to isolate authorization from basing restrictions.
  option.strikeTargetId = "cub";
  const response = { type: "resolve_crisis", crisisId: crisis.id, optionId: option.id } as const;
  const started = applyAction(state, response);
  expect(started.error).toBeNull();
  expect(started.state.crises[0].resolved).toBe(false);
  expect(started.state.worldTension).toBe(state.worldTension);
  const aborted = applyAction(started.state, { type: "abort_launch" }).state;
  expect(aborted.player.crisesResolved).toBe(0);
  expect(aborted.crises[0].resolved).toBe(false);
  const draft = applyAction(aborted, response).state;
  const review = applyAction(draft, { type: "advance_launch" }).state;
  const committed = applyAction(review, { type: "commit_launch", mandate: { basis: "incident", lobby: false } });
  expect(committed.error).toBeNull();
  expect(committed.state.crises[0].resolved).toBe(true);
  expect(committed.state.player.crisesResolved).toBe(1);
  expect(committed.state.worldTension).toBeGreaterThan(state.worldTension);
});

it("allows a revenue bill to address a treasury deficit", () => {
  const state = desk();
  state.nations.usa.treasury = -50;
  const bill = state.legislature.pending!;
  bill.sign = { treasury: 20 };
  const { state: result, error } = applyAction(state, { type: "decide_bill", id: bill.id, decision: "signed" });
  expect(error).toBeNull();
  expect(result.nations.usa.treasury).toBe(-30);
});

it("forecasts the opening balance including recurring defense, base and research costs", () => {
  for (const era of ["coldwar", "modern"] as const) {
    for (const nationId of PLAYABLE_IDS) {
      const state = createGame({ era, nationId, seed: 2 });
      const delta = tickDay(state).nations[nationId].treasury - state.nations[nationId].treasury;
      expect(Math.abs(delta - dailyBalance(state))).toBeLessThan(0.16);
      expect(delta).toBeGreaterThan(-2);
      const taxed = applyAction(state, { type: "set_tax", taxRate: 38 }).state;
      expect(dailyBalance(taxed)).toBeGreaterThan(0);
    }
  }
});
