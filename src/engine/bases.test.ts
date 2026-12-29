import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { canReachTarget, hasBasingRights, isOccupiedBy } from "./bases";
import { createGame } from "./createGame";
import { interceptionChance } from "./strikes";
import { tickDays } from "./tick";
import type { GameState } from "./types";

function fresh(): GameState {
  return createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
}

describe("military bases", () => {
  it("seeds domestic and allied bases for the player government", () => {
    const state = fresh();
    expect(state.bases.some((base) => base.ownerId === "usa" && base.hostId === "usa" && base.kind === "air")).toBe(true);
    expect(state.bases.some((base) => base.ownerId === "usa" && base.hostId === "gbr")).toBe(true);
    expect(hasBasingRights(state, "usa", "usa")).toBe(true);
    expect(hasBasingRights(state, "usa", "gbr")).toBe(true);
  });

  it("builds a domestic base and refuses a hostile host without occupation", () => {
    let state = fresh();
    const before = state.bases.filter((base) => base.ownerId === "usa").length;
    const built = applyAction(state, { type: "build_base", hostId: "usa", kind: "naval" });
    expect(built.error).toBeNull();
    state = built.state;
    expect(state.bases.filter((base) => base.ownerId === "usa").length).toBe(before + 1);

    const blocked = applyAction(state, { type: "build_base", hostId: "cub", kind: "air" });
    expect(blocked.error).toMatch(/Basing rights/);
  });

  it("allows a base in occupied territory after a ground deployment", () => {
    let state = fresh();
    state = applyAction(state, { type: "declare_war", targetId: "cub", mandate: { basis: "security", lobby: true } }).state;
    const unit = state.units.find((item) => item.ownerId === "usa" && item.type === "ground");
    expect(unit).toBeTruthy();
    state = applyAction(state, { type: "deploy_unit", unitId: unit!.id, locationId: "cub" }).state;
    expect(isOccupiedBy(state, "usa", "cub")).toBe(true);
    const built = applyAction(state, { type: "build_base", hostId: "cub", kind: "air" });
    expect(built.error).toBeNull();
    expect(built.state.bases.some((base) => base.ownerId === "usa" && base.hostId === "cub")).toBe(true);
  });

  it("extends strike reach through forward bases and raises interception with radar outposts", () => {
    const state = fresh();
    expect(canReachTarget(state, "usa", "cub", "missile", "cruise")).toBe(true);
    const far = canReachTarget(state, "can", "vnm", "air", "tactical_airstrike");
    expect(far).toBe(false);

    const weak = fresh();
    weak.bases = weak.bases.filter((base) => base.ownerId !== "cub");
    const strong = fresh();
    strong.bases.push({
      id: "radar-cub",
      ownerId: "cub",
      hostId: "cub",
      kind: "missile_radar",
      name: "Cuban radar",
      readiness: 80,
      operational: true,
    });
    const probe = { kind: "missile" as const, variant: "cruise" as const, targetId: "cub", targetClass: "bases" as const };
    expect(interceptionChance(strong, probe)).toBeGreaterThan(interceptionChance(weak, probe));
  });

  it("charges daily maintenance and can take a neglected base offline", () => {
    const state = fresh();
    const treasury = state.nations.usa.treasury;
    const later = tickDays(state, 3);
    expect(later.nations.usa.treasury).toBeLessThan(treasury + 20);
    later.nations.usa.treasury = -4;
    later.bases
      .filter((base) => base.ownerId === "usa")
      .forEach((base) => {
        base.readiness = 16;
      });
    const starved = tickDays(later, 2);
    expect(starved.bases.some((base) => base.ownerId === "usa" && !base.operational)).toBe(true);
  });
});
