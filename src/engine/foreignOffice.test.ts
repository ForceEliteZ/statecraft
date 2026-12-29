import { expect, it } from "vitest";
import { createGame } from "./createGame";
import { applyAction } from "./actions";
import { tickForeignOffice } from "./foreignOffice";
import { declareWar, finishWar } from "./military";
import { setRelation } from "./state";
import { playerInWar } from "./warSides";
import { deserializeGame, serializeGame } from "./save";

function start() {
  const s = createGame({ nationId:"usa", era:"modern", seed:140 });
  s.dayIndex = 30;
  s.nations.usa.treasury = 60;
  return s;
}

it("offers real war entry or equipment and invalidates a withdrawn call", () => {
  const s = start();
  const war = declareWar(s,"ind","pak")!;
  war.days = 4;
  tickForeignOffice(s);
  const request = s.foreignOffice.pending!;
  expect(request.warId).toBe(war.id);
  const id = request.id;
  const aid = applyAction(s,{ type:"reply", id, reply:"limited" }).state;
  expect(playerInWar(aid,aid.wars[0])).toBe(false);
  expect(aid.nations.usa.treasury).toBe(60-request.amount);
  expect(aid.nations[request.from].military).toBeGreaterThan(s.nations[request.from].military);
  const joined = applyAction(s,{ type:"reply", id, reply:"accept", mandate: { basis: "assistance", lobby: true } }).state;
  expect(playerInWar(joined,joined.wars[0])).toBe(true);
  finishWar(s,war,"ceasefire");
  expect(applyAction(s,{type:"reply",id,reply:"accept"}).error).toBeTruthy();
  tickForeignOffice(s);
  expect(s.foreignOffice.pending).toBeNull();
});

it("settles a loan once after saving and limits repayment to available funds", () => {
  const s = start();
  s.foreignOffice.pending = {id:"test",from:"can",kind:"debt",due:35,amount:14};
  const loan = applyAction(s,{type:"reply",id:"test",reply:"accept"}).state;
  expect(loan.nations.usa.treasury).toBe(46);
  const restored = deserializeGame(serializeGame(loan))!;
  restored.nations.can.treasury = 8;
  restored.dayIndex += 45;
  tickForeignOffice(restored);
  tickForeignOffice(restored);
  expect(restored.nations.usa.treasury).toBe(54);
  expect(restored.nations.can.treasury).toBe(0);
  expect(restored.foreignOffice.loans).toHaveLength(0);
});

it("gives both countries a stake in outbound requests and prevents repeat borrowing", () => {
  const s = start();
  setRelation(s,"usa","can",80);
  s.nations.can.treasury = 40;
  const ask = {type:"ask_support",kind:"loan",targetId:"can"} as const;
  const next = applyAction(s,ask).state;
  expect(next.nations.can.treasury).toBe(25);
  expect(next.nations.usa.treasury).toBe(75);
  expect(applyAction(next,ask).error).toBeTruthy();
});

it("lets a government reinforce or reform its institutions", () => {
  const s = start();
  const next = applyAction(s,{type:"mandate",plan:"executive"}).state;
  expect(next.player.authoritarian).toBeGreaterThan(s.player.authoritarian);
  expect(next.nations.usa.institutionalIndependence).toBeLessThan(s.nations.usa.institutionalIndependence);
  expect(applyAction(next,{type:"mandate",plan:"continuity"}).error).toBeTruthy();
});
