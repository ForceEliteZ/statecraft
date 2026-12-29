import { clamp, formatDate, round1 } from "./calendar";
import { nationDefMap } from "./data/nations";
import type { GameState, NewsItem, StatEffects } from "./types";

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function defsOf(state: GameState) {
  return nationDefMap(state.era);
}

export function nationName(state: GameState, nationId: string): string {
  return defsOf(state)[nationId]?.name ?? nationId;
}

export function relationKey(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function getRelation(state: GameState, a: string, b: string): number {
  if (a === b) return 100;
  const [x, y] = relationKey(a, b);
  return state.relations[x]?.[y] ?? 0;
}

export function setRelation(state: GameState, a: string, b: string, value: number): void {
  if (a === b) return;
  const [x, y] = relationKey(a, b);
  state.relations[x] ??= {};
  state.relations[x][y] = clamp(Math.round(value), -100, 100);
}

export function adjustRelation(state: GameState, a: string, b: string, delta: number): void {
  setRelation(state, a, b, getRelation(state, a, b) + delta);
}

export function allocId(state: GameState, prefix: string): string {
  const id = `${prefix}-${state.nextId}`;
  state.nextId += 1;
  return id;
}

export function pushNews(
  state: GameState,
  headline: string,
  tone: NewsItem["tone"] = "info",
  channel: NewsItem["channel"] = tone === "crisis" ? "alert" : "world",
): void {
  state.news.unshift({
    id: allocId(state, "news"),
    date: { ...state.date },
    headline,
    tone,
    channel,
  });
  if (state.news.length > 80) state.news.length = 80;
}

export function applyEffects(state: GameState, nationId: string, effects: StatEffects, playerOwned: boolean): void {
  const nation = state.nations[nationId];
  if (!nation) return;
  if (effects.approval) nation.approval = clamp(nation.approval + effects.approval, 0, 100);
  if (effects.stability) nation.stability = clamp(nation.stability + effects.stability, 0, 100);
  if (effects.economy) nation.economy = clamp(nation.economy + effects.economy, 0, 100);
  if (effects.treasury) nation.treasury = round1(nation.treasury + effects.treasury);
  if (effects.military) nation.military = clamp(nation.military + effects.military, 0, 100);
  if (effects.warExhaustion) nation.warExhaustion = clamp(nation.warExhaustion + effects.warExhaustion, 0, 100);
  if (effects.legislativeSupport) {
    nation.legislativeSupport = clamp(nation.legislativeSupport + effects.legislativeSupport, 0, 100);
  }
  if (effects.institutionalIndependence) {
    nation.institutionalIndependence = clamp(
      nation.institutionalIndependence + effects.institutionalIndependence,
      0,
      100,
    );
  }
  if (effects.civilLiberties) nation.civilLiberties = clamp(nation.civilLiberties + effects.civilLiberties, 0, 100);
  if (effects.worldTension) state.worldTension = clamp(state.worldTension + effects.worldTension, 0, 100);

  if (!playerOwned || nationId !== state.player.nationId) {
    if (effects.relationTarget && effects.relationDelta) {
      adjustRelation(state, nationId, effects.relationTarget, effects.relationDelta);
    }
    return;
  }

  const player = state.player;
  if (effects.politicalCapital) player.politicalCapital = clamp(player.politicalCapital + effects.politicalCapital, 0, 100);
  if (effects.authoritarian) player.authoritarian = clamp(player.authoritarian + effects.authoritarian, 0, 100);
  if (effects.pressControl) player.pressControl = clamp(player.pressControl + effects.pressControl, 0, 100);
  if (effects.judiciary) player.judiciary = clamp(player.judiciary + effects.judiciary, 0, 100);
  if (effects.parliament) player.parliament = clamp(player.parliament + effects.parliament, 0, 100);
  if (effects.suspendElections) player.electionsSuspended = true;
  if (effects.relationTarget && effects.relationDelta) {
    adjustRelation(state, nationId, effects.relationTarget, effects.relationDelta);
  }
}

export function summarizeRun(state: GameState): string[] {
  const nation = state.nations[state.player.nationId];
  return [
    `${nationName(state, state.player.nationId)} · ${formatDate(state.date)}`,
    `Days in office: ${state.dayIndex}`,
    `Approval ${Math.round(nation?.approval ?? 0)} · Stability ${Math.round(nation?.stability ?? 0)} · Economy ${Math.round(nation?.economy ?? 0)}`,
    `Crises resolved: ${state.player.crisesResolved} · Decisions: ${state.player.decisionsTaken} · Wars won: ${state.player.warsWon}`,
    `World tension ${Math.round(state.worldTension)} · Authoritarian consolidation ${Math.round(state.player.authoritarian)}`,
  ];
}

export function endGame(state: GameState, kind: NonNullable<GameState["gameOver"]>["kind"], title: string): void {
  state.gameOver = { kind, title, summary: summarizeRun(state) };
  state.paused = true;
  state.pendingAutoPause = title;
}
