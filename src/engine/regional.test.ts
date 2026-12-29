import { expect, it } from "vitest";
import { applyAction, createGame, PLAYABLE_IDS, spawnCrisis, serializeGame, deserializeGame } from "./index";
import { autoResolveAiCrisis, expireCrises } from "./crises";
import { STATES } from "./data/regional";
import { eventMultiplier, institution, tickInstitutions } from "./institutions";
import { getRelation, setRelation } from "./state";

it("generates regional choices and an era-specific historical echo for each country", () => {
  expect(new Set(STATES).size).toBe(50);
  for (const id of PLAYABLE_IDS) {
    const echoes = new Set();
    for (const era of ["coldwar","modern"] as const) {
      const s = createGame({era,nationId:id,seed:100});
      const c = spawnCrisis(s,id,"local_unrest")!;
      expect(c.civilian).toBe(true);
      expect(c.options.some(o => o.label === "Deploy National Guard")).toBe(id === "usa");
      if (id === "usa") expect(STATES).toContain(c.region);
      const h = spawnCrisis(s,id,"local_echo")!;
      expect(h.body).toContain("Alternate history");
      echoes.add(h.title);
      expect(institution(s).action).toBeTruthy();
    }
    expect(echoes.size).toBe(2);
  }
});

it("distinguishes relief from a disproportionate deployment and persists coverage", () => {
  for (const urgent of [true,false]) {
    const s = createGame({era:"coldwar",nationId:"usa",seed:2});
    const c = spawnCrisis(s,"usa",urgent ? "local_echo" : "local_unrest")!;
    expect(c.severity === 5).toBe(urgent);
    setRelation(s,"usa","can",99);
    const result = applyAction(s,{type:"resolve_crisis",crisisId:c.id,optionId:"mobilize"});
    expect(result.error).toBeNull();
    const next = deserializeGame(serializeGame(result.state))!;
    expect(next.coverage![0].domestic).not.toBe(next.coverage![0].world);
    expect(getRelation(next,"usa","can")).toBe(urgent ? 100 : 95);
    expect(next.nations.usa.approval > s.nations.usa.approval).toBe(urgent);
  }
});

it("reports inaction and lets foreign leaders respond without spending player funds", () => {
  const s = createGame({era:"modern",nationId:"can",seed:18});
  const funds = s.nations.can.treasury;
  autoResolveAiCrisis(s,spawnCrisis(s,"usa","local_disaster")!);
  expect(s.nations.can.treasury).toBe(funds);
  const c = spawnCrisis(s,"can","local_services")!;
  c.daysLeft = 1;
  expireCrises(s);
  expect(s.coverage![0].domestic).toContain("deadline");
});

it("applies government-specific weights, rewards, penalties and consultation cooldowns", () => {
  const s = createGame({era:"coldwar",nationId:"rus",seed:14});
  expect(institution(s).name).toContain("paranoia");
  expect(eventMultiplier(s,"rus","crash")).toBeLessThan(1);
  expect(eventMultiplier(s,"usa","scandal")).toBeGreaterThan(1);
  s.dayIndex = 30;
  const capital = s.player.politicalCapital = 50;
  s.player.pressure = 0;
  tickInstitutions(s);
  expect(s.player.politicalCapital).toBeGreaterThan(capital);
  s.player.pressure = 90;
  s.dayIndex = 60;
  tickInstitutions(s);
  expect(s.player.politicalCapital).toBeLessThan(capital);
  const next = applyAction(s,{type:"consult"}).state;
  expect(next.player.pressure).toBe(s.player.pressure! - 20);
  expect(applyAction(next,{type:"consult"}).error).toBeTruthy();
});
