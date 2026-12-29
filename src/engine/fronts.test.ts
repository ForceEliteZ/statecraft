import { expect, it } from "vitest";
import { createGame } from "./createGame";
import { declareWar, deployUnit, finishWar, recallUnit, tickWars } from "./military";
import { fieldController } from "./fronts";
import { handleWarCollapse } from "./peace-conference";
import { deserializeGame, serializeGame } from "./save";

const start = () => createGame({ era: "modern", nationId: "usa", seed: 12 });

it("keeps formations out of combat until arrival and restores the journey from a save", () => {
  const s = start();
  const w = declareWar(s, "usa", "cub")!;
  const u = s.units.find(u => u.ownerId === "usa" && u.type === "ground")!;
  deployUnit(s, u.id, "cub");
  tickWars(s);
  expect(u.engagedIn).toBeUndefined();
  expect(deserializeGame(serializeGame(s))!.units.find(i => i.id === u.id)?.transit).toEqual(u.transit);
  while (u.transit) tickWars(s);
  expect(u.engagedIn).toBe(w.id);
  expect(u.strength).toBeLessThan(62);
  recallUnit(s, u.id);
  expect(u.engagedIn).toBeUndefined();
});

it("takes a frontier with land forces, then returns it at ceasefire", () => {
  const s = start();
  const w = declareWar(s, "usa", "cub")!;
  for (const u of s.units.filter(u => u.ownerId === "usa" && u.type !== "nuclear")) deployUnit(s, u.id, "cub");
  for (let day = 0; day < 20; day++) tickWars(s);
  expect(fieldController(s, "cub", "frontier")).toBe("usa");
  expect(fieldController(s, "cub", "core")).toBe("cub");
  expect(s.territoryOwners["cub-frontier"]).toBe("cub");
  finishWar(s, w, "ceasefire");
  expect(fieldController(s, "cub", "frontier")).toBe("cub");
});

it("does not grant territory for air support alone", () => {
  const s = start();
  declareWar(s, "usa", "cub");
  for (const u of s.units.filter(u => u.ownerId === "usa" && u.type === "air")) deployUnit(s, u.id, "cub");
  for (let i = 0; i < 35; i++) tickWars(s);
  expect(fieldController(s, "cub", "frontier")).toBe("cub");
});

it("lets foreign armies deploy, occupy and keep a captured frontier at capitulation", () => {
  const s = start();
  const w = declareWar(s, "rus", "ukr")!;
  s.nations.rus.military = 95;
  s.nations.ukr.military = 20;
  for (let i = 0; i < 140 && w.front !== 100; i++) tickWars(s);
  expect(w.front).toBe(100);
  handleWarCollapse(s, w);
  expect(s.territoryOwners["ukr-frontier"]).toBe("rus");
  expect(s.territoryOwners["ukr-core"]).toBe("ukr");
});

it("settles a defeated ally's occupied territory without taking the intervening player's home", () => {
  const s = start();
  const w = declareWar(s,"rus","ukr")!;
  w.defenderAllies.push("usa");
  w.front = 100;
  handleWarCollapse(s,w);
  expect(s.territoryOwners["usa-frontier"]).toBe("usa");
  expect(s.territoryOwners["ukr-frontier"]).toBe("rus");
});
