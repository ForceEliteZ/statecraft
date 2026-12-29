import { applyEffects, pushNews } from "./state";
import type { GameState, Pledge } from "./types";

export const goals: Pledge[] = ["approval","stability","treasury","tension"];

export function reading(s: GameState, goal: Pledge) {
  return goal === "tension" ? s.worldTension : s.nations[s.player.nationId][goal];
}

export function pledgeTarget(s: GameState, goal: Pledge) {
  const now = reading(s, goal);
  if (goal === "tension") return Math.max(0, Math.floor(now - 5));
  if (goal === "treasury") return Math.ceil(now + 20);
  return Math.min(100, Math.ceil(now + 4));
}

export function promise(goal: Pledge, target: number) {
  return goal === "treasury" ? "Treasury ≥ " + target : goal === "tension" ? "Tension ≤ " + target + "%"
    : (goal === "approval" ? "Approval" : "Stability") + " ≥ " + target + "%";
}

export function makePledge(s: GameState, goal: Pledge) {
  if (s.pledge) return "You already have an outstanding pledge.";
  if (!goals.includes(goal)) return "Choose a valid goal.";
  const target = pledgeTarget(s,goal);
  s.pledge = {goal,target,due:s.dayIndex + 60};
  s.player.decisionsTaken++;
  pushNews(s,"Government promises " + promise(goal,target) + " in 60 days.", "info", "alert");
  return null;
}

export function settlePledge(s: GameState) {
  if (!s.pledge || s.dayIndex < s.pledge.due || s.gameOver) return;
  const {goal,target} = s.pledge;
  const value = reading(s,goal);
  const kept = goal === "tension" ? value <= target : value >= target;
  s.lastPledge = (kept ? "Kept" : "Broken") + " · " + promise(goal,target) + " · day " + s.dayIndex;
  applyEffects(s,s.player.nationId,kept ? {approval:3,politicalCapital:8} : {approval:-3,politicalCapital:-6},true);
  pushNews(s,s.lastPledge,"major","alert");
  delete s.pledge;
}
