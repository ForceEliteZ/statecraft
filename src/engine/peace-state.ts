import { defaultTerritoryOwners, territoriesFor } from "./data/territories";
import { getNationDefs } from "./data/nations";
import { hydratePuppets } from "./puppets";
import type { GameState, SovereigntyRecord, War } from "./types";

export function defaultSovereignty(state: Pick<GameState, "era" | "nations">): Record<string, SovereigntyRecord> {
  const records: Record<string, SovereigntyRecord> = {};
  for (const nationId of Object.keys(state.nations)) {
    records[nationId] = { nationId, ownerId: nationId, status: "sovereign", overlordId: null };
  }
  for (const def of getNationDefs(state.era)) {
    records[def.id] ??= { nationId: def.id, ownerId: def.id, status: "sovereign", overlordId: null };
  }
  return records;
}

export function hydrateWar(war: War, playerId: string): War {
  war.justification ??= war.defenderId === playerId ? "defensive" : war.attackerId === playerId ? "unprovoked" : "casus_belli";
  war.playerInitiated ??= war.attackerId === playerId;
  war.militaryCasualties ??= 0;
  war.civilianCasualties ??= 0;
  war.playerMilitaryCasualties ??= 0;
  war.playerCivilianCasualties ??= 0;
  war.playerCombatDays ??= 0;
  war.truceUntilDay ??= 0;
  war.attackerAllies ??= [];
  war.defenderAllies ??= [];
  return war;
}

export function hydratePeaceState(state: GameState): GameState {
  state.sovereignty ??= defaultSovereignty(state);
  state.territoryOwners ??= defaultTerritoryOwners(state.era);
  for (const territory of territoriesFor(state.era)) {
    state.territoryOwners[territory.id] ??= territory.nationId;
  }
  for (const nationId of Object.keys(state.nations)) {
    state.sovereignty[nationId] ??= {
      nationId,
      ownerId: nationId,
      status: "sovereign",
      overlordId: null,
    };
  }
  state.occupations ??= [];
  state.rebellions ??= [];
  state.peaceConference ??= null;
  state.postWarTally ??= null;
  state.recentCovert ??= {};
  state.puppets ??= {};
  state.nationDefcon ??= {};
  for (const nationId of Object.keys(state.nations)) {
    state.nationDefcon[nationId] ??= nationId === state.player.nationId ? state.player.defcon : 5;
  }
  if (state.hotline) {
    state.hotline.transcript ??= [];
    state.hotline.pendingProposal ??= null;
    state.hotline.awaitingPlayer ??= false;
    state.hotline.pickingCounter ??= false;
    state.hotline.initiatedBy ??= "player";
    state.hotline.settled ??= false;
  }
  hydratePuppets(state);
  for (const war of state.wars) hydrateWar(war, state.player.nationId);
  return state;
}
