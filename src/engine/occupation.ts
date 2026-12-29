import { clamp } from "./calendar";
import { territoriesOfNation, territoryById } from "./data/territories";
import { allocId, nationName, pushNews } from "./state";
import type { GameState, Occupation, Rebellion, RebellionResponse, SovereigntyStatus } from "./types";

export const REBELLION_POPULARITY_THRESHOLD = 28;
export const REBELLION_RESISTANCE_THRESHOLD = 48;
export const GARRISON_DECAY_PER_DAY = 0.12;
export const RECONSTRUCTION_DECAY_PER_DAY = 0.06;

export function occupationOutlook(occupation: Occupation): string {
  const garrisonDays = occupation.garrison <= 0 ? 0 : Math.ceil(occupation.garrison / GARRISON_DECAY_PER_DAY);
  const rebellionRisk =
    occupation.popularity < REBELLION_POPULARITY_THRESHOLD && occupation.resistance > REBELLION_RESISTANCE_THRESHOLD
      ? "Rebellion threshold already crossed"
      : occupation.garrison < 18
        ? "Thin garrison raises rebellion risk"
        : "Garrison still holding";
  return `Garrison decays ${GARRISON_DECAY_PER_DAY.toFixed(2)}/day · about ${garrisonDays} days of cover left · ${rebellionRisk}`;
}

export function occupationForTerritory(state: GameState, territoryId: string): Occupation | undefined {
  return state.occupations.find((item) => item.territoryId === territoryId);
}

export function territoriesOwnedByPlayer(state: GameState): string[] {
  return Object.entries(state.territoryOwners)
    .filter(([territoryId, ownerId]) => ownerId === state.player.nationId && territoryById(state.era, territoryId)?.nationId !== state.player.nationId)
    .map(([territoryId]) => territoryId);
}

export function occupationsForNation(state: GameState, nationId: string): Occupation[] {
  return state.occupations.filter((item) => item.nationId === nationId);
}

export function activeRebellions(state: GameState): Rebellion[] {
  return state.rebellions.filter((item) => item.active);
}

export function ownerOfTerritory(state: GameState, territoryId: string): string {
  return state.territoryOwners[territoryId] ?? territoryById(state.era, territoryId)?.nationId ?? territoryId;
}

export function ownerOfNation(state: GameState, nationId: string): string {
  return state.sovereignty[nationId]?.ownerId ?? nationId;
}

export function playerTerritoryShare(state: GameState, nationId: string): { owned: number; total: number } {
  let owned = 0;
  let total = 0;
  for (const { id } of territoriesOfNation(state.era, nationId)) {
    if (state.territoryOwners[id] == null) continue;
    total++;
    if (state.territoryOwners[id] === state.player.nationId) owned++;
  }
  return { owned, total };
}

export function mapControllerId(state: GameState, nationId: string): string {
  const share = playerTerritoryShare(state, nationId);
  if (share.owned > 0 && nationId !== state.player.nationId) {
    return state.player.nationId;
  }
  return ownerOfNation(state, nationId);
}

export function nationHasRebellion(state: GameState, nationId: string): boolean {
  return state.rebellions.some((item) => item.active && item.nationId === nationId);
}

export function setNationStatus(
  state: GameState,
  nationId: string,
  ownerId: string,
  status: SovereigntyStatus,
  overlordId: string | null = null,
): void {
  state.sovereignty[nationId] = { nationId, ownerId, status, overlordId };
}

export function refreshNationSovereignty(state: GameState, nationId: string): void {
  const territories = Object.keys(state.territoryOwners).filter((territoryId) => {
    return territoryById(state.era, territoryId)?.nationId === nationId;
  });
  if (territories.length === 0) return;
  const owners = new Set(territories.map((territoryId) => state.territoryOwners[territoryId] ?? nationId));
  const current = state.sovereignty[nationId];
  const overlordId = current?.overlordId ?? null;
  if (owners.size === 1) {
    const ownerId = [...owners][0] ?? nationId;
    if (ownerId === nationId) {
      if (current?.status === "puppet" || current?.status === "demilitarized") return;
      setNationStatus(state, nationId, nationId, "sovereign");
      return;
    }
    setNationStatus(state, nationId, ownerId, "annexed");
    return;
  }
  const occupier = [...owners].find((ownerId) => ownerId !== nationId) ?? nationId;
  setNationStatus(state, nationId, occupier, "occupied", overlordId);
}

export function annexTerritory(state: GameState, territoryId: string, occupierId: string): Occupation | null {
  const territory = territoryById(state.era, territoryId);
  if (!territory) return null;
  const previousOwner = ownerOfTerritory(state, territoryId);
  state.territoryOwners[territoryId] = occupierId;
  refreshNationSovereignty(state, territory.nationId);

  const existing = occupationForTerritory(state, territoryId);
  if (existing) {
    existing.occupierId = occupierId;
    return existing;
  }

  const occupation: Occupation = {
    id: allocId(state, "occ"),
    territoryId,
    nationId: territory.nationId,
    occupierId,
    popularity: occupierId === previousOwner ? 62 : 34,
    resistance: occupierId === previousOwner ? 12 : 46,
    garrison: 14,
    reconstruction: 4,
    autonomy: 6,
    annexedOnDay: state.dayIndex,
  };
  state.occupations.push(occupation);
  return occupation;
}

export function releaseTerritory(state: GameState, territoryId: string): void {
  const territory = territoryById(state.era, territoryId);
  if (!territory) return;
  state.territoryOwners[territoryId] = territory.nationId;
  state.occupations = state.occupations.filter((item) => item.territoryId !== territoryId);
  for (const rebellion of state.rebellions) {
    if (rebellion.territoryId === territoryId) rebellion.active = false;
  }
  refreshNationSovereignty(state, territory.nationId);
}

export function shouldSpawnRebellion(occupation: Occupation): boolean {
  return (
    occupation.popularity < REBELLION_POPULARITY_THRESHOLD &&
    occupation.resistance > REBELLION_RESISTANCE_THRESHOLD
  );
}

export function spawnRebellion(state: GameState, occupation: Occupation): Rebellion | null {
  if (!shouldSpawnRebellion(occupation)) return null;
  const existing = state.rebellions.find(
    (item) => item.active && item.occupationId === occupation.id,
  );
  if (existing) return existing;
  const rebellion: Rebellion = {
    id: allocId(state, "reb"),
    occupationId: occupation.id,
    territoryId: occupation.territoryId,
    nationId: occupation.nationId,
    intensity: Math.min(100, 36 + occupation.resistance * 0.4),
    days: 0,
    active: true,
  };
  state.rebellions.unshift(rebellion);
  const territory = territoryById(state.era, occupation.territoryId);
  pushNews(
    state,
    `Border rebellion erupts in ${territory?.name ?? nationName(state, occupation.nationId)}.`,
    "crisis",
    occupation.occupierId === state.player.nationId ? "alert" : "world",
  );
  if (occupation.occupierId === state.player.nationId && state.autoPause.wars) {
    state.pendingAutoPause = "Border rebellion";
    state.paused = true;
  }
  return rebellion;
}

export function tickOccupations(state: GameState): void {
  for (const occupation of state.occupations) {
    if (occupation.occupierId !== state.player.nationId && occupation.occupierId !== occupation.nationId) {
      occupation.popularity = clamp(occupation.popularity + 0.04, 0, 100);
    }
    const garrisonHold = occupation.garrison * 0.02;
    const reconstructionGain = occupation.reconstruction * 0.03;
    const autonomyGain = occupation.autonomy * 0.025;
    const unrest = 0.55 + occupation.resistance * 0.012;
    occupation.popularity = clamp(
      occupation.popularity + garrisonHold * 0.08 + reconstructionGain + autonomyGain - unrest,
      0,
      100,
    );
    occupation.resistance = clamp(
      occupation.resistance + 0.42 - occupation.garrison * 0.018 - occupation.autonomy * 0.016 - occupation.reconstruction * 0.014,
      0,
      100,
    );
    occupation.garrison = clamp(occupation.garrison - GARRISON_DECAY_PER_DAY, 0, 100);
    occupation.reconstruction = clamp(occupation.reconstruction - RECONSTRUCTION_DECAY_PER_DAY, 0, 100);

    if (occupation.occupierId === state.player.nationId) {
      spawnRebellion(state, occupation);
    }
  }

  for (const rebellion of state.rebellions) {
    if (!rebellion.active) continue;
    rebellion.days += 1;
    const occupation = state.occupations.find((item) => item.id === rebellion.occupationId);
    if (!occupation) {
      rebellion.active = false;
      continue;
    }
    rebellion.intensity = clamp(rebellion.intensity + 0.6 - occupation.garrison * 0.02, 8, 100);
    occupation.resistance = clamp(occupation.resistance + 0.35, 0, 100);
    occupation.popularity = clamp(occupation.popularity - 0.25, 0, 100);
    if (rebellion.nationId && occupation.occupierId === state.player.nationId) {
      const player = state.nations[state.player.nationId];
      if (player) {
        player.stability = clamp(player.stability - 0.08 - rebellion.intensity * 0.001, 0, 100);
        player.approval = clamp(player.approval - 0.04, 0, 100);
      }
    }
    if (occupation.popularity >= 42 && occupation.resistance <= 36 && occupation.garrison >= 28) {
      rebellion.active = false;
      rebellion.intensity = 0;
      pushNews(
        state,
        `Insurgency in ${territoryById(state.era, rebellion.territoryId)?.name ?? nationName(state, rebellion.nationId)} is contained.`,
        "major",
        "alert",
      );
    }
  }
  state.rebellions = state.rebellions.filter((item) => item.active || item.days < 12).slice(0, 24);
}

export function respondToRebellion(
  state: GameState,
  rebellionId: string,
  response: RebellionResponse,
): string | null {
  const rebellion = state.rebellions.find((item) => item.id === rebellionId && item.active);
  if (!rebellion) return "No active rebellion.";
  const occupation = state.occupations.find((item) => item.id === rebellion.occupationId);
  if (!occupation) return "Occupation record missing.";
  if (occupation.occupierId !== state.player.nationId) return "You do not occupy this territory.";
  const player = state.nations[state.player.nationId];
  if (!player) return "Nation missing.";
  const territory = territoryById(state.era, occupation.territoryId);

  if (response === "garrison") {
    const unit = state.units.find(
      (item) => item.ownerId === state.player.nationId && item.type === "ground" && item.locationId !== occupation.nationId,
    ) ?? state.units.find((item) => item.ownerId === state.player.nationId && item.type === "ground");
    if (!unit) return "No ground unit is available for garrison duty.";
    delete unit.transit;
    delete unit.engagedIn;
    unit.locationId = occupation.nationId;
    occupation.garrison = clamp(occupation.garrison + 28, 0, 100);
    occupation.resistance = clamp(occupation.resistance - 16, 0, 100);
    occupation.popularity = clamp(occupation.popularity - 6, 0, 100);
    rebellion.intensity = clamp(rebellion.intensity - 22, 0, 100);
    player.military = clamp(player.military - 1, 0, 100);
    player.civilLiberties = clamp(player.civilLiberties - 1, 0, 100);
    pushNews(
      state,
      `Garrison crackdown deployed to ${territory?.name ?? nationName(state, occupation.nationId)}.`,
      "major",
      "alert",
    );
  } else if (response === "reconstruction") {
    if (player.treasury < 12) return "Insufficient treasury.";
    player.treasury -= 12;
    occupation.reconstruction = clamp(occupation.reconstruction + 26, 0, 100);
    occupation.autonomy = clamp(occupation.autonomy + 10, 0, 100);
    occupation.popularity = clamp(occupation.popularity + 14, 0, 100);
    occupation.resistance = clamp(occupation.resistance - 12, 0, 100);
    rebellion.intensity = clamp(rebellion.intensity - 16, 0, 100);
    player.approval = clamp(player.approval + 1, 0, 100);
    pushNews(
      state,
      `Reconstruction and autonomy funds reach ${territory?.name ?? nationName(state, occupation.nationId)}.`,
      "major",
      "alert",
    );
  } else if (response === "concession") {
    if (state.player.politicalCapital < 6) return "Insufficient political capital.";
    state.player.politicalCapital -= 6;
    occupation.autonomy = clamp(occupation.autonomy + 24, 0, 100);
    occupation.popularity = clamp(occupation.popularity + 16, 0, 100);
    occupation.resistance = clamp(occupation.resistance - 18, 0, 100);
    rebellion.intensity = clamp(rebellion.intensity - 20, 0, 100);
    player.legislativeSupport = clamp(player.legislativeSupport - 1, 0, 100);
    pushNews(
      state,
      `Concessions negotiated with local leaders in ${territory?.name ?? nationName(state, occupation.nationId)}.`,
      "major",
      "alert",
    );
  } else {
    return "Unknown rebellion response.";
  }

  if (occupation.popularity >= 40 && occupation.resistance <= 38) {
    rebellion.active = false;
    rebellion.intensity = 0;
    pushNews(
      state,
      `Rebellion in ${territory?.name ?? nationName(state, occupation.nationId)} subsides.`,
      "major",
      "alert",
    );
  }
  return null;
}

export function occupationSummary(state: GameState, nationId: string): {
  popularity: number | null;
  resistance: number | null;
  status: SovereigntyStatus;
  ownerId: string;
} {
  const records = occupationsForNation(state, nationId);
  const sovereignty = state.sovereignty[nationId];
  if (records.length === 0) {
    return {
      popularity: null,
      resistance: null,
      status: sovereignty?.status ?? "sovereign",
      ownerId: sovereignty?.ownerId ?? nationId,
    };
  }
  const popularity = records.reduce((sum, item) => sum + item.popularity, 0) / records.length;
  const resistance = records.reduce((sum, item) => sum + item.resistance, 0) / records.length;
  return {
    popularity,
    resistance,
    status: sovereignty?.status ?? "occupied",
    ownerId: sovereignty?.ownerId ?? nationId,
  };
}
