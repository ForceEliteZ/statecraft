import { describe, it, expect } from "vitest";
import { applyAction, createGame, deserializeGame, serializeGame, PLAYABLE_IDS } from "./index";
import { BILLS } from "./data/bills";
import { tickLegislature } from "./legislation";

function session() {
  const s = createGame({ era:"modern", nationId:"usa", seed:42 });
  s.dayIndex = s.legislature.nextDay - 8;
  tickLegislature(s);
  return s;
}

describe("Floor votes", () => {
  it("opens a seeded debate and charges once to lobby both chambers", () => {
    const s = session();
    const bill = s.legislature.proposal!;
    expect(bill).toEqual(session().legislature.proposal);
    const action = { type:"lobby_bill", id:bill.id, stance:"support" } as const;
    const next = applyAction(s, action).state;
    expect(next.player.politicalCapital).toBe(s.player.politicalCapital - 5);
    expect(next.legislature.proposal!.senate).toBe(bill.senate! + 9);
    expect(next.legislature.proposal!.support).toBe(bill.support + 9);
    expect(applyAction(deserializeGame(serializeGame(next))!, action).error).toBeTruthy();
  });

  it("blocks a bill rejected by either chamber and records the result", () => {
    for (const [support, senate] of [[70,30],[30,70],[70,70]]) {
      const s = session();
      Object.assign(s.legislature.proposal!, {support, senate});
      s.dayIndex += 8;
      tickLegislature(s);
      expect(s.legislature.proposal).toBeUndefined();
      if (support + senate === 140) expect(s.legislature.pending?.deadline).toBe(s.dayIndex + 12);
      else {
        expect(s.legislature.pending).toBeNull();
        expect(s.legislature.history[0].decision).toBe("failed");
        expect(s.legislature.nextDay).toBeGreaterThan(s.dayIndex);
      }
    }
  });

  it("keeps proposals in their era and country across a full legislative record", () => {
    expect(new Set(BILLS.map(row => row[0])).size).toBe(BILLS.length);
    for (const era of ["modern","coldwar"] as const) for (const nationId of PLAYABLE_IDS) {
      const s = createGame({era,nationId,seed:19});
      for (let i=0;i<20;i++) {
        s.dayIndex = s.legislature.nextDay - 8;
        tickLegislature(s);
        const bill = s.legislature.proposal!;
        const plan = BILLS.find(row => row[0] === bill.title)!;
        expect(plan[4] ?? era).toBe(era);
        expect(plan[5] ?? nationId).toBe(nationId);
        expect(s.legislature.history.slice(0,8).some(item => item.title === bill.title)).toBe(false);
        s.dayIndex += 8;
        tickLegislature(s);
        s.pendingAutoPause = null;
        if (s.legislature.pending) {
          s.dayIndex += 12;
          tickLegislature(s);
        }
      }
    }
  });
});
