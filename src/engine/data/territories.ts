import { getNationDefs } from "./nations";
import type { Era, GameState, TerritoryDef } from "../types";

function buildTerritories(era: Era): TerritoryDef[] {
  return getNationDefs(era).flatMap((nation) => [
    {
      id: `${nation.id}-core`,
      nationId: nation.id,
      name: `${nation.capital} district`,
      kind: "core" as const,
    },
    {
      id: `${nation.id}-frontier`,
      nationId: nation.id,
      name: `${nation.short} frontier`,
      kind: "frontier" as const,
    },
  ]);
}

// Only the owner changes in play. Index the fixed geography once per era.
function geography(era: Era) {
  const all = buildTerritories(era);
  const byNation: Record<string, TerritoryDef[]> = {};
  const byId: Record<string, TerritoryDef> = {};
  for (const territory of all) {
    byId[territory.id] = territory;
    (byNation[territory.nationId] ??= []).push(territory);
  }
  return { all, byId, byNation };
}

const regions = { coldwar: geography("coldwar"), modern: geography("modern") };

export function territoriesFor(era: Era): TerritoryDef[] {
  return regions[era].all;
}

export function territoryMap(era: Era): Record<string, TerritoryDef> {
  return regions[era].byId;
}

export function territoriesOfNation(era: Era, nationId: string): TerritoryDef[] {
  return regions[era].byNation[nationId] ?? [];
}

export function territoryById(era: Era, territoryId: string): TerritoryDef | undefined {
  return territoryMap(era)[territoryId];
}

export function neighborNationIds(state: GameState, nationId: string): string[] {
  const defs = getNationDefs(state.era);
  const origin = defs.find((nation) => nation.id === nationId);
  if (!origin) return [];
  return defs
    .filter((nation) => nation.id !== nationId && nation.region === origin.region)
    .map((nation) => nation.id);
}

export function defaultTerritoryOwners(era: Era): Record<string, string> {
  const owners: Record<string, string> = {};
  for (const territory of territoriesFor(era)) {
    owners[territory.id] = territory.nationId;
  }
  return owners;
}
