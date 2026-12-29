import { MILITARY_INTEL_THRESHOLD, activeOperations, militaryReadiness, rivalsOf, standoffsForNation, warsForNation } from "./conflicts";
import { visibleIntel } from "./intel";
import { hasPact } from "./pacts";
import { ideologyLabel, nationIdeology } from "./ideology";
import { legalProfileFor, recentActsFor } from "./aiDiplomacy";
import { activeUnModifiers } from "./un";
import { defsOf, getRelation, nationName } from "./state";
import type { GameState } from "./types";

export function intelLevelLabel(coverage: number, self: boolean): string {
  if (self) return "Full national picture";
  if (coverage <= 0) return "No coverage";
  if (coverage < 25) return "Thin";
  if (coverage < 45) return "Partial";
  if (coverage < 65) return "Substantial";
  return "Deep";
}

export function relationLabel(value: number, self: boolean): string {
  if (self) return "Self";
  if (value >= 50) return `Allied (${value})`;
  if (value >= 20) return `Friendly (${value})`;
  if (value <= -50) return `Hostile (${value})`;
  if (value <= -20) return `Tense (${value})`;
  return `Neutral (${value})`;
}

export function hoverBrief(state: GameState, nationId: string | null, fallbackName?: string) {
  if (!nationId || !state.nations[nationId]) {
    return {
      name: fallbackName ?? "Unaligned territory",
      bloc: "Unaligned",
      relation: "Outside simulation",
      intel: "None",
    };
  }
  const def = defsOf(state)[nationId];
  const self = nationId === state.player.nationId;
  const intel = visibleIntel(state, nationId);
  return {
    name: def?.name ?? nationId,
    bloc: def ? `${def.government} · ${def.bloc} · ${ideologyLabel(nationIdeology(state, nationId))}` : "Unknown",
    relation: relationLabel(getRelation(state, state.player.nationId, nationId), self),
    intel: `${intelLevelLabel(intel.coverage, self)} · ${Math.round(intel.coverage)}%`,
  };
}

export function countryDossier(state: GameState, nationId: string) {
  const intel = visibleIntel(state, nationId);
  const self = nationId === state.player.nationId;
  const covered = self || intel.coverage >= MILITARY_INTEL_THRESHOLD;
  const wars = warsForNation(state, nationId);
  const standoffs = standoffsForNation(state, nationId);
  return {
    intel,
    covered,
    wars,
    hiddenWars: !covered && (wars.length > 0 || standoffs.length > 0),
    standoffs,
    rivals: covered ? rivalsOf(state, nationId).map((id) => ({ id, name: nationName(state, id), relation: getRelation(state, nationId, id) })) : [],
    readiness: covered ? militaryReadiness(state, nationId) : null,
    operations: covered ? activeOperations(state, nationId) : [],
    alliance: !self && hasPact(state, state.player.nationId, nationId, "alliance"),
    nonAggression: !self && hasPact(state, state.player.nationId, nationId, "non_aggression"),
    doctrine: legalProfileFor(state, nationId),
    unModifiers: activeUnModifiers(state, nationId),
    recentActs: recentActsFor(state, nationId),
  };
}
