import { expect, it } from "vitest";
import { applyAction, createGame, launchFlight, spawnCrisis } from "../engine";
import { home, move } from "./camera";
import { deploymentPreview, routePath, routePoint } from "./dispatch";
import { eventCue } from "./sound";

it("keeps the pointer fixed when zooming and clamps the edges", () => {
  const p = { x: 70, y: 20 };
  const v = move(home, p, p, 3, 100, 60);
  expect(v.x + p.x * v.k).toBe(p.x);
  expect(v.y + p.y * v.k).toBe(p.y);
  expect(move(v, p, {x:1000,y:-1000}, 1, 100, 60)).toEqual({ x:0, y:-120, k:3 });
  expect(move(v, p, p, 0.01, 100, 60)).toEqual(home);
  expect(move(v, p, p, 99, 100, 60).k).toBe(12);
});

it("alerts once on new events, without replaying saved notifications", () => {
  const before = createGame({ era: "coldwar", nationId: "usa", seed: 11 });
  const next = structuredClone(before);
  spawnCrisis(next, "usa", "flood");
  expect(eventCue(before, next)).toBe("crisis");
  expect(eventCue(next, structuredClone(next))).toBeNull();
  const war = applyAction(before, { type: "declare_war", targetId: "cub", mandate: { basis: "security", lobby: true } }).state;
  expect(eventCue(before, war)).toBe("war");
  for (const kind of ["missile", "nuclear"] as const) {
    launchFlight(next, { kind, variant: kind === "missile" ? "cruise" : "icbm", targetClass: "bases", attackerId:"usa", targetId:"cub", salvo:1 });
    expect(eventCue(before, next)).toBe(kind);
  }
});

it("previews the same mixed stack that the engine moves, without spending anything", () => {
  const game = createGame({era:"modern",nationId:"usa",seed:23});
  const ids = game.units.filter(u=>u.ownerId==="usa" && u.locationId==="usa" && u.type!=="nuclear").map(u=>u.id);
  const plan = deploymentPreview(game,"usa",ids,"bra");
  const result = applyAction(game,{type:"order_group",unitIds:ids,locationId:"bra"}).state;
  const days = result.units.filter(u=>ids.includes(u.id)).map(u=>u.transit!.days);
  expect(plan?.days).toBe(Math.min(...days)+"–"+Math.max(...days)+"d");
  expect(plan?.tension).toBe(result.worldTension-game.worldTension);
  expect(deploymentPreview(result,"bra",ids,"usa")).toBeNull();
  for(const u of result.units) if(ids.includes(u.id)) delete u.transit;
  expect(deploymentPreview(result,"bra",ids,"usa")?.tension).toBe(0);
});

it("discards stale, foreign, strategic and out-of-bounds drops", () => {
  const game = createGame({era:"coldwar",nationId:"usa",seed:23});
  const unit = game.units.find(u=>u.ownerId==="usa" && u.type==="ground")!;
  for(const id of [null,"sea","usa"]) expect(deploymentPreview(game,"usa",[unit.id],id)).toBeNull();
  expect(deploymentPreview(game,"usa",[unit.id,"missing"],"can")).toBeNull();
  unit.type="nuclear";
  expect(deploymentPreview(game,"usa",[unit.id],"can")).toBeNull();
  unit.type="ground";
  unit.ownerId="can";
  expect(deploymentPreview(game,"usa",[unit.id],"can")).toBeNull();
});

it("plots a counter along its displayed quadratic route", () => {
  const a={x:0,y:60}, b={x:100,y:60};
  expect(routePoint(a,b,0)).toEqual(a);
  expect(routePoint(a,b,1)).toEqual(b);
  expect(routePoint(a,b,.5)).toEqual({x:50,y:41});
  expect(routePath(a,b)).toBe("M0 60Q50 22 100 60");
});
