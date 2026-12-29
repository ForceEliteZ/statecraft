import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { PLAYER_CRISIS_CAP, PLAYER_CRISIS_GRACE_DAYS, spawnCrisis } from "./crises";
import { tickDays } from "./tick";

describe("crisis pacing", () => {
  it("spawns no procedural player crises during the opening grace period", () => {
    for (const seed of [1, 7, 19, 42, 77, 1962]) {
      const start = createGame({ era: "coldwar", nationId: "usa", seed });
      const later = tickDays(start, PLAYER_CRISIS_GRACE_DAYS - 1);
      expect(later.crises).toHaveLength(0);
      expect(later.wars.filter((war) => war.active)).toHaveLength(0);
      expect(later.crises.filter((crisis) => crisis.playerFacing)).toHaveLength(0);
    }
  });

  it("enforces a cooldown and a cap on simultaneous player crises", () => {
    let state = createGame({ era: "modern", nationId: "usa", seed: 5 });
    state.dayIndex = PLAYER_CRISIS_GRACE_DAYS;
    const first = spawnCrisis(state, "usa", "flood");
    expect(first).not.toBeNull();
    expect(state.player.lastCrisisDay).toBe(PLAYER_CRISIS_GRACE_DAYS);
    const before = state.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved).length;
    state = tickDays(state, 3);
    const afterCooldownWindow = state.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved).length;
    expect(afterCooldownWindow).toBe(before);

    const capped = createGame({ era: "modern", nationId: "usa", seed: 8 });
    expect(spawnCrisis(capped, "usa", "flood")).not.toBeNull();
    expect(spawnCrisis(capped, "usa", "crash")).not.toBeNull();
    expect(spawnCrisis(capped, "usa", "scandal")).not.toBeNull();
    expect(capped.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved)).toHaveLength(PLAYER_CRISIS_CAP);
    expect(spawnCrisis(capped, "usa", "border")).toBeNull();
  });

  it("lets the player negotiate peace and close an active conflict", () => {
    let state = createGame({ era: "coldwar", nationId: "usa", seed: 11 });
    const war = applyAction(state, { type: "declare_war", targetId: "cub", mandate: { basis: "security", lobby: true } });
    expect(war.error).toBeNull();
    state = war.state;
    const warId = state.wars.find((item) => item.active)?.id;
    expect(warId).toBeTruthy();
    state.player.politicalCapital = 20;
    const peace = applyAction(state, { type: "negotiate_peace", warId: warId! });
    expect(peace.error).toBeNull();
    expect(peace.state.peaceConference?.warId).toBe(warId);
    const chosen = applyAction(peace.state, { type: "toggle_peace_demand", demandId: "white-peace" });
    expect(chosen.error).toBeNull();
    const sealed = applyAction(chosen.state, { type: "confirm_peace_conference" });
    expect(sealed.error).toBeNull();
    expect(sealed.state.wars.find((item) => item.id === warId)?.active).toBe(false);
  });
});
