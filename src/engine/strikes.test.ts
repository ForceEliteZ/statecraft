import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { interceptionChance, launchFlight, strikeVisualProgress, tickStrikes } from "./strikes";
import { tickDay } from "./tick";
import type { GameState, StrikeFlight } from "./types";

function fresh(): GameState {
  return createGame({ era: "coldwar", nationId: "usa", seed: 42 });
}

function openMissile(state: GameState, targetId = "cub"): GameState {
  const opened = applyAction(state, { type: "begin_launch", targetId });
  expect(opened.error).toBeNull();
  const drafted = applyAction(opened.state, {
    type: "set_launch_draft",
    kind: "missile",
    variant: "cruise",
    targetId,
    targetClass: "bases",
    salvo: 2,
  });
  expect(drafted.error).toBeNull();
  return drafted.state;
}

describe("launch sequence state machine", () => {
  it("requires confirmation before a conventional launch and then creates a flight", () => {
    let state = openMissile(fresh());
    const early = applyAction(state, { type: "commit_launch" });
    expect(early.error).toMatch(/confirmed/);
    const advanced = applyAction(state, { type: "advance_launch" });
    expect(advanced.error).toBeNull();
    expect(advanced.state.launch?.phase).toBe("confirm");
    const committed = applyAction(advanced.state, { type: "commit_launch", mandate: { basis: "security", lobby: true } });
    expect(committed.error).toBeNull();
    expect(committed.state.launch).toBeNull();
    expect(committed.state.strikes[0]?.status).toBe("inbound");
    expect(committed.state.strikes[0]?.targetId).toBe("cub");
    expect(committed.state.paused).toBe(true);
  });

  it("walks the nuclear authorization sequence and honors the abort window", () => {
    let state = fresh();
    state = applyAction(state, { type: "begin_launch", targetId: "rus" }).state;
    state = applyAction(state, {
      type: "set_launch_draft",
      kind: "nuclear",
      variant: "icbm",
      targetId: "rus",
      targetClass: "bases",
      salvo: 1,
    }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    expect(state.launch?.phase).toBe("defcon_check");
    const blocked = applyAction(state, { type: "advance_launch" });
    expect(blocked.error).toMatch(/DEFCON/);
    state = applyAction(state, { type: "launch_raise_readiness" }).state;
    expect(state.player.defcon).toBe(2);
    state = applyAction(state, { type: "advance_launch" }).state;
    expect(state.launch?.phase).toBe("two_key");
    const badKeys = applyAction(state, { type: "submit_launch_keys", keyA: "0000", keyB: "0000" });
    expect(badKeys.error).toMatch(/do not match/);
    const launch = state.launch!;
    state = applyAction(state, { type: "submit_launch_keys", keyA: launch.keyA, keyB: launch.keyB }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    expect(state.launch?.phase).toBe("target_confirm");
    state = applyAction(state, { type: "confirm_launch_target" }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    expect(state.launch?.phase).toBe("abort_window");
    expect(state.launch?.abortWindowOpen).toBe(true);
    const held = applyAction(state, { type: "commit_launch" });
    expect(held.error).toMatch(/Abort window/);
    const aborted = applyAction(state, { type: "abort_launch" });
    expect(aborted.error).toBeNull();
    expect(aborted.state.launch).toBeNull();
    expect(aborted.state.strikes).toHaveLength(0);
  });

  it("commits a nuclear launch only after the abort window closes", () => {
    let state = fresh();
    state.player.defcon = 2;
    state = applyAction(state, { type: "begin_launch", targetId: "cub" }).state;
    state = applyAction(state, {
      type: "set_launch_draft",
      kind: "nuclear",
      variant: "tactical",
      targetId: "cub",
      targetClass: "frontline",
      salvo: 1,
    }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    const keys = state.launch!;
    state = applyAction(state, { type: "submit_launch_keys", keyA: keys.keyA, keyB: keys.keyB }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    state = applyAction(state, { type: "confirm_launch_target" }).state;
    state = applyAction(state, { type: "advance_launch" }).state;
    state = applyAction(state, { type: "close_abort_window" }).state;
    const committed = applyAction(state, { type: "commit_launch", mandate: { basis: "security", lobby: true } });
    expect(committed.error).toBeNull();
    expect(committed.state.strikes[0]?.kind).toBe("nuclear");
  });

  it("blocks nuclear orders for a non-nuclear government", () => {
    let state = createGame({ era: "modern", nationId: "can", seed: 9 });
    state = applyAction(state, { type: "begin_launch", targetId: "rus" }).state;
    const drafted = applyAction(state, {
      type: "set_launch_draft",
      kind: "nuclear",
      variant: "icbm",
      targetId: "rus",
      targetClass: "bases",
      salvo: 1,
    });
    expect(drafted.error).toMatch(/no nuclear/);
  });
});

describe("flight ticks and interception", () => {
  it("advances inbound flights and resolves arrival", () => {
    const state = fresh();
    launchFlight(state, {
      attackerId: "usa",
      targetId: "cub",
      kind: "missile",
      variant: "theater_ballistic",
      targetClass: "air_defense",
      salvo: 1,
    });
    expect(state.strikes[0]?.progress).toBe(0);
    tickStrikes(state);
    const strike = state.strikes[0];
    expect(strike?.progress).toBe(1);
    expect(strike?.status === "impacted" || strike?.status === "intercepted").toBe(true);
    expect(strike?.bda).not.toBeNull();
  });

  it("raises interception odds when the target has stronger defenses", () => {
    const weak = fresh();
    weak.nations.cub.military = 10;
    const strong = fresh();
    strong.nations.cub.military = 90;
    const probe = { kind: "missile" as const, variant: "cruise" as const, targetId: "cub", targetClass: "bases" as const };
    expect(interceptionChance(strong, probe)).toBeGreaterThan(interceptionChance(weak, probe));
    expect(interceptionChance(strong, { ...probe, kind: "nuclear", variant: "icbm" })).toBeLessThan(
      interceptionChance(strong, probe),
    );
  });

  it("applies battle damage and opens a war when a strike is not intercepted", () => {
    const state = fresh();
    state.nations.cub.military = 0;
    state.units = state.units.filter((unit) => unit.ownerId !== "cub");
    const before = state.nations.cub.stability;
    let landed = false;
    for (let seed = 1; seed < 40 && !landed; seed += 1) {
      const trial = fresh();
      trial.rngState = seed;
      trial.nations.cub.military = 0;
      trial.units = trial.units.filter((unit) => unit.ownerId !== "cub");
      launchFlight(trial, {
        attackerId: "usa",
        targetId: "cub",
        kind: "air",
        variant: "tactical_airstrike",
        targetClass: "infrastructure",
        salvo: 2,
      });
      tickStrikes(trial);
      if (trial.strikes[0]?.status === "impacted") {
        landed = true;
        expect(trial.nations.cub.stability).toBeLessThan(before);
        expect(trial.nations.cub.economy).toBeLessThan(state.nations.cub.economy);
        expect(trial.wars.some((war) => war.active && war.defenderId === "cub")).toBe(true);
        expect(trial.worldTension).toBeGreaterThan(state.worldTension);
        expect(trial.strikes[0]?.bda?.intercepted).toBe(false);
      }
    }
    expect(landed).toBe(true);
  });
});

describe("nuclear retaliation and escalation", () => {
  it("puts nuclear powers on DEFCON 1 and launches an AI retaliatory ICBM", () => {
    const state = fresh();
    state.nations.rus.military = 0;
    state.units = state.units.filter((unit) => unit.ownerId !== "rus");
    let retaliated = false;
    for (let seed = 1; seed < 80 && !retaliated; seed += 1) {
      const trial = fresh();
      trial.rngState = seed;
      trial.nations.rus.military = 0;
      trial.units = trial.units.filter((unit) => unit.ownerId !== "rus");
      launchFlight(trial, {
        attackerId: "usa",
        targetId: "rus",
        kind: "nuclear",
        variant: "icbm",
        targetClass: "bases",
        salvo: 1,
      });
      tickStrikes(trial);
      if (trial.strikes.some((strike) => strike.retaliation && strike.attackerId === "rus" && strike.variant === "icbm")) {
        retaliated = true;
        expect(trial.player.defcon).toBe(1);
        expect(trial.worldTension).toBeGreaterThanOrEqual(94);
      }
    }
    expect(retaliated).toBe(true);
  });

  it("ends the campaign in mutual destruction when a retaliatory ICBM lands", () => {
    let ended = false;
    for (let seed = 1; seed < 80 && !ended; seed += 1) {
      const trial = fresh();
      trial.rngState = seed;
      trial.nations.usa.military = 0;
      trial.units = trial.units.filter((unit) => unit.ownerId !== "usa");
      launchFlight(trial, {
        attackerId: "rus",
        targetId: "usa",
        kind: "nuclear",
        variant: "icbm",
        targetClass: "bases",
        salvo: 1,
        retaliation: true,
      });
      tickStrikes(trial);
      if (trial.gameOver?.kind === "nuclear") {
        ended = true;
        expect(trial.gameOver.title).toMatch(/Mutual/);
      }
    }
    expect(ended).toBe(true);
  });

  it("offers the player a retaliation decision when struck by a nuclear power", () => {
    let offered = false;
    for (let seed = 1; seed < 80 && !offered; seed += 1) {
      const trial = fresh();
      trial.rngState = seed;
      trial.nations.usa.military = 0;
      trial.units = trial.units.filter((unit) => unit.ownerId !== "usa");
      launchFlight(trial, {
        attackerId: "rus",
        targetId: "usa",
        kind: "nuclear",
        variant: "tactical",
        targetClass: "bases",
        salvo: 1,
      });
      tickStrikes(trial);
      if (trial.retaliationPending) {
        offered = true;
        expect(trial.retaliationPending.attackerId).toBe("rus");
        expect(trial.player.defcon).toBe(1);
        const declined = applyAction(trial, { type: "decline_retaliation" });
        expect(declined.error).toBeNull();
        expect(declined.state.retaliationPending).toBeNull();
      }
    }
    expect(offered).toBe(true);
  });

  it("keeps the map marker moving forward when a flight day ticks over", () => {
    const flight = { status: "inbound" as const, progress: 0, durationDays: 2 };
    expect(strikeVisualProgress(flight, 0)).toBe(0);
    expect(strikeVisualProgress(flight, 1)).toBe(0.5);
    expect(strikeVisualProgress({ ...flight, progress: 0.5 }, 0)).toBe(0.5);
    expect(strikeVisualProgress({ ...flight, progress: 0.5 }, 0.5)).toBe(0.75);
    expect(strikeVisualProgress({ ...flight, progress: 0.5 }, 1)).toBe(1);
  });

  it("advances flights on the campaign clock", () => {
    const state = fresh();
    launchFlight(state, {
      attackerId: "usa",
      targetId: "gbr",
      kind: "air",
      variant: "strategic_bomber",
      targetClass: "frontline",
      salvo: 1,
    });
    const next = tickDay(state);
    const flight = next.strikes.find((strike: StrikeFlight) => strike.targetId === "gbr");
    expect(flight?.progress ?? 0).toBeGreaterThan(0);
  });
});
