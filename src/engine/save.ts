import { newChronicle } from "./stories";
import { newIndustry } from "./industry";
import { makeUnits } from "./createGame";
import { initialPolicies } from "./policies";
import { nationDefMap } from "./data/nations";
import { ensureCampaignSystems } from "./hydrate";
import { initCabinet } from "./cabinet";
import { initFocus } from "./focus-trees";
import { initIdeologies } from "./ideology";
import { hydratePeaceState } from "./peace-state";
import { initUn } from "./un";
import type { GameState } from "./types";

export const SAVE_KEY = "statecraft-campaign-v1";

export function serializeGame(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeGame(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || parsed.version !== 1 || !parsed.player || !parsed.nations || !parsed.date) return null;
    for (const nation of Object.values(parsed.nations)) {
      nation.policies ??= initialPolicies(nationDefMap(parsed.era)[nation.id], parsed.era);
    }
    // Older scenarios did not include formations for smaller countries.
    const represented = new Set(parsed.units.map(u => u.ownerId));
    for (const def of Object.values(nationDefMap(parsed.era))) {
      if (!represented.has(def.id) && !def.major && !def.playable && !def.nuclear && parsed.nations[def.id]) {
        parsed.units.push(...makeUnits(def.id, parsed.nations[def.id].military, false, parsed.era));
      }
    }
    parsed.industry ??= newIndustry();
    parsed.exposures ??= [];
    parsed.strikes ??= [];
    parsed.foreignOffice ??= { nextDay: parsed.dayIndex + 12, pending: null, recent: [], loans: [], record: [] };
    parsed.chronicle ??= newChronicle(parsed.seed,parsed.dayIndex);
    parsed.leadership ??= { nextCheck: parsed.dayIndex + 90, active: null, successors: {}, history: [] };
    parsed.recentCrises ??= {};
    parsed.legislature ??= { nextDay: parsed.dayIndex + 20, pending: null, history: [] };
    parsed.autoPause.bills ??= true;
    parsed.launch ??= null;
    parsed.retaliationPending ??= null;
    parsed.standoffs ??= [];
    parsed.pacts ??= [];
    parsed.player.lastCrisisDay ??= -999;
    parsed.player.coupRisk ??= 8;
    parsed.player.lastHotlineDay ??= -999;
    parsed.player.hotlineSettlements ??= 0;
    parsed.player.lastHotlineKinds ??= [];
    parsed.extremeTensionDays ??= 0;
    parsed.player.ideologyTransition ??= null;
    parsed.hotline ??= null;
    parsed.puppets ??= {};
    parsed.nationDefcon ??= {};
    parsed.frozenAlliances ??= {};
    parsed.ideologies ??= {};
    initIdeologies(parsed);
    initCabinet(parsed);
    initFocus(parsed);
    parsed.diplomaticActs ??= [];
    parsed.aiResponseCooldowns ??= {};
    initUn(parsed);
    for (const war of parsed.wars ?? []) {
      war.attackerAllies ??= [];
      war.defenderAllies ??= [];
    }
    for (const item of parsed.news ?? []) item.channel ??= item.tone === "crisis" ? "alert" : "world";
    return hydratePeaceState(ensureCampaignSystems(parsed));
  } catch {
    return null;
  }
}

export function saveGame(state: GameState, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(SAVE_KEY, serializeGame(state));
}

export function loadGame(storage: Pick<Storage, "getItem"> = localStorage): GameState | null {
  const raw = storage.getItem(SAVE_KEY);
  if (!raw) return null;
  return deserializeGame(raw);
}

export function clearSave(storage: Pick<Storage, "removeItem"> = localStorage): void {
  storage.removeItem(SAVE_KEY);
}

export function hasSave(storage: Pick<Storage, "getItem"> = localStorage): boolean {
  return Boolean(storage.getItem(SAVE_KEY));
}
