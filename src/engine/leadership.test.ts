import { expect, it } from "vitest";
import { createGame } from "./createGame";
import { applyAction } from "./actions";
import { handleInquiry, leadershipRoll, openInquiry, tickLeadership } from "./leadership";
import { deserializeGame, serializeGame } from "./save";

const start = () => createGame({nationId:"usa",era:"modern",seed:42});

it("uses one rare global roll and keeps a three year cooldown across saves", () => {
  const rng = {rngState:71};
  let global = 0, home = 0;
  for (let i=0;i<100000;i++) {
    const r = leadershipRoll(rng);
    if (r) global++;
    if (r?.home) home++;
  }
  expect(global).toBeGreaterThan(650);
  expect(global).toBeLessThan(1000);
  expect(home).toBeGreaterThan(55);
  expect(home).toBeLessThan(155);
  const s = start();
  openInquiry(s,"usa",true);
  const restored = deserializeGame(serializeGame(s))!;
  expect(restored.leadership.nextCheck).toBe(1095);
  expect(restored.leadership.successors.usa).toBe(1);
  expect(restored.gameOver).toBeFalsy();
  expect(restored.leadership.active?.phase).toBe("briefing");
  restored.leadership.active = null;
  restored.dayIndex = 1094;
  const seed = restored.rngState;
  tickLeadership(restored);
  expect(restored.rngState).toBe(seed);
});

it("requires a completed investigation before sanctions and never sanctions a domestic finding", () => {
  const s = start();
  openInquiry(s,"usa",false);
  const c = s.leadership.active!;
  c.sponsor = null;
  expect(handleInquiry(s,c.id,"sanction")).toBeTruthy();
  expect(handleInquiry(s,c.id,"commission")).toBeNull();
  s.dayIndex = c.due - 1;
  tickLeadership(s);
  expect(c.phase).toBe("investigating");
  s.dayIndex++;
  tickLeadership(s);
  expect(c.phase).toBe("report");
  expect(c.finding).not.toBe("foreign");
  expect(handleInquiry(s,c.id,"sanction")).toBeTruthy();
  expect(handleInquiry(s,c.id,"publish")).toBeNull();
  expect(s.leadership.history).toHaveLength(1);
});

it("lets the affected AI government respond and the player choose a separate response", () => {
  const s = start();
  openInquiry(s,"can",true);
  const c = s.leadership.active!;
  c.sponsor = "rus";
  handleInquiry(s,c.id,"commission");
  s.dayIndex = c.due;
  s.rngState = 1;
  tickLeadership(s);
  expect(c.finding).toBe("foreign");
  expect(s.sanctions.can).toContain("rus");
  const joined = applyAction(s,{type:"inquiry", id:c.id, decision:"sanction"});
  expect(joined.error).toBeNull();
  expect(joined.state.sanctions.usa).toContain("rus");
  expect(joined.state.leadership.active).toBeNull();
});

it("allows a second review only once and automatically closes unanswered cases", () => {
  const s = start();
  openInquiry(s,"can",false);
  const c = s.leadership.active!;
  s.dayIndex = c.due;
  tickLeadership(s);
  expect(c.route).toBe("local");
  s.dayIndex = c.due;
  s.rngState = 1;
  tickLeadership(s);
  expect(c.finding).toBe("inconclusive");
  expect(handleInquiry(s,c.id,"extend")).toBeNull();
  expect(handleInquiry(s,c.id,"extend")).toBeTruthy();
  s.dayIndex = c.due;
  tickLeadership(s);
  s.dayIndex = c.due;
  tickLeadership(s);
  expect(s.leadership.active).toBeNull();
});
