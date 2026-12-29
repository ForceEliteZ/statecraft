import { defaultForcePosture, emptyBlackOps, seedStartingBases } from "./bases";
import { hydratePeaceState } from "./peace-state";
import { seedTech } from "./tech-espionage";
import type { GameState } from "./types";

export function ensureCampaignSystems(state: GameState): GameState {
  state.bases ??= [];
  state.force ??= defaultForcePosture();
  state.tech ??= {};
  state.blackOps ??= emptyBlackOps();
  state.blackOps.cyber ??= [];
  state.blackOps.embargoes ??= [];
  state.blackOps.proxies ??= [];
  state.blackOps.falseFlags ??= [];
  state.blackOps.casusBelli ??= null;
  seedTech(state);
  seedStartingBases(state);
  return hydratePeaceState(state);
}
