import { it, expect } from "vitest";
import { applyAction, createGame, serializeGame, deserializeGame, tickDay } from "./index";
import { settlePledge } from "./pledges";
import { pollDrivers, pollingTarget } from "./politics";

const start = () => createGame({nationId:"can",era:"modern",seed:3});

it("keeps a rolling 30-day series and uses the underlying polling factors", () => {
  let s = start();
  const target = pollingTarget(pollDrivers(s));
  s.player.taxRate += 10;
  expect(pollingTarget(pollDrivers(s))).toBeCloseTo(target - 0.8);
  for (let i=0;i<35;i++) s = tickDay(s);
  expect(s.polling).toHaveLength(30);
  expect(s.polling![0].day).toBe(5);
  expect(s.polling![29].day).toBe(34);
});

it("scores an outstanding pledge once at the deadline, including after loading", () => {
  for (const kept of [true,false]) {
    const action = { type:"pledge", goal:"tension" } as const;
    const s = deserializeGame(serializeGame(applyAction(start(),action).state))!;
    expect(applyAction(s,action).error).toBeTruthy();
    s.dayIndex = 59;
    settlePledge(s);
    expect(s.pledge?.due).toBe(60);
    s.worldTension = s.pledge!.target + (kept ? 0 : 1);
    s.dayIndex++;
    const approval = s.nations.can.approval;
    settlePledge(s);
    settlePledge(s);
    expect(s.pledge).toBeUndefined();
    expect(s.nations.can.approval).toBe(approval + (kept ? 3 : -3));
  }
});
