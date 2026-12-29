import { nationDefMap } from "./data/nations";
import { allocId, getRelation, nationName, pushNews } from "./state";
import type { BaseKind, GameState, MilitaryBase, StrikeKind, StrikeVariant } from "./types";

export const BASE_BUILD_COST: Record<BaseKind, number> = {
  air: 28,
  naval: 32,
  missile_radar: 36,
};

export const BASE_MAINTENANCE: Record<BaseKind, number> = {
  air: 0.55,
  naval: 0.65,
  missile_radar: 0.75,
};

const BASE_LABEL: Record<BaseKind, string> = {
  air: "Air Base",
  naval: "Naval Station",
  missile_radar: "Missile/Radar Outpost",
};

const STARTING_HOSTS: Record<string, { hostId: string; kind: BaseKind }[]> = {
  usa: [
    { hostId: "usa", kind: "air" },
    { hostId: "usa", kind: "naval" },
    { hostId: "usa", kind: "missile_radar" },
    { hostId: "gbr", kind: "air" },
    { hostId: "deu", kind: "air" },
    { hostId: "jpn", kind: "naval" },
  ],
  gbr: [
    { hostId: "gbr", kind: "air" },
    { hostId: "gbr", kind: "naval" },
  ],
  rus: [
    { hostId: "rus", kind: "air" },
    { hostId: "rus", kind: "naval" },
    { hostId: "rus", kind: "missile_radar" },
  ],
  can: [{ hostId: "can", kind: "air" }],
  chn: [
    { hostId: "chn", kind: "air" },
    { hostId: "chn", kind: "naval" },
    { hostId: "chn", kind: "missile_radar" },
  ],
  deu: [{ hostId: "deu", kind: "air" }],
  fra: [
    { hostId: "fra", kind: "air" },
    { hostId: "fra", kind: "naval" },
  ],
  jpn: [
    { hostId: "jpn", kind: "air" },
    { hostId: "jpn", kind: "naval" },
  ],
  ind: [{ hostId: "ind", kind: "air" }],
};

export function defaultForcePosture(): GameState["force"] {
  return {
    fundingTier: 3,
    readinessSpend: 40,
    recruitmentSpend: 36,
    airDefenseSpend: 34,
    modernizationSpend: 32,
    readiness: 62,
    recruitmentCapacity: 48,
    airDefense: 44,
  };
}

export function emptyBlackOps(): GameState["blackOps"] {
  return {
    casusBelli: null,
    cyber: [],
    embargoes: [],
    proxies: [],
    falseFlags: [],
  };
}

function makeBase(state: GameState, ownerId: string, hostId: string, kind: BaseKind, readiness = 72): MilitaryBase {
  const host = nationName(state, hostId);
  return {
    id: allocId(state, "base"),
    ownerId,
    hostId,
    kind,
    name: `${ownerId.toUpperCase()} ${BASE_LABEL[kind]} · ${host}`,
    readiness,
    operational: true,
  };
}

export function seedStartingBases(state: GameState): void {
  if (state.bases.length > 0) return;
  const defs = nationDefMap(state.era);
  for (const [ownerId, hosts] of Object.entries(STARTING_HOSTS)) {
    if (!state.nations[ownerId]) continue;
    for (const entry of hosts) {
      if (!state.nations[entry.hostId] || !defs[entry.hostId]) continue;
      state.bases.push(makeBase(state, ownerId, entry.hostId, entry.kind, ownerId === state.player.nationId ? 76 : 68));
    }
  }
  for (const nationId of Object.keys(state.nations)) {
    const def = defs[nationId];
    if (!def?.major && !def?.playable) continue;
    if (state.bases.some((base) => base.ownerId === nationId && base.hostId === nationId)) continue;
    state.bases.push(makeBase(state, nationId, nationId, "air", 64));
  }
}

export function basesFor(state: GameState, ownerId: string): MilitaryBase[] {
  return state.bases.filter((base) => base.ownerId === ownerId);
}

export function operationalBases(state: GameState, ownerId: string): MilitaryBase[] {
  return state.bases.filter((base) => base.ownerId === ownerId && base.operational && base.readiness >= 20);
}

function groundPresent(state: GameState, ownerId: string, hostId: string) {
  return state.units.some(u => u.ownerId === ownerId && u.locationId === hostId && !u.transit && u.type === "ground");
}

export function isOccupiedBy(state: GameState, occupierId: string, hostId: string): boolean {
  if (occupierId === hostId) return false;
  const atWar = state.wars.some(
    (war) =>
      war.active &&
      ((war.attackerId === occupierId && war.defenderId === hostId) ||
        (war.attackerId === hostId && war.defenderId === occupierId)),
  );
  if (!atWar) return false;
  return state.units.some((unit) => unit.ownerId === occupierId && unit.locationId === hostId && unit.type === "ground");
}

export function hasBasingRights(state: GameState, ownerId: string, hostId: string): boolean {
  if (!state.nations[hostId]) return false;
  if (ownerId === hostId) return true;
  if (state.territoryOwners[hostId + "-frontier"] === ownerId) return true;
  if (state.puppets[hostId]?.overlordId === ownerId) return true;
  if (isOccupiedBy(state, ownerId, hostId)) return true;
  const relation = getRelation(state, ownerId, hostId);
  if (relation >= 45) return true;
  const defs = nationDefMap(state.era);
  const ownerBloc = defs[ownerId]?.bloc;
  const hostBloc = defs[hostId]?.bloc;
  if (ownerBloc && hostBloc && ownerBloc === hostBloc && relation >= 20) return true;
  return false;
}

export function basingReason(state: GameState, ownerId: string, hostId: string): string {
  if (ownerId === hostId) return "Domestic territory";
  if (state.territoryOwners[hostId + "-frontier"] === ownerId) return "Annexed frontier";
  if (state.puppets[hostId]?.overlordId === ownerId) return "Puppet basing rights";
  if (isOccupiedBy(state, ownerId, hostId)) return "Forward deployment";
  if (hasBasingRights(state, ownerId, hostId)) return "Allied basing rights";
  return "No basing rights";
}

export function buildBase(state: GameState, hostId: string, kind: BaseKind): string | null {
  const ownerId = state.player.nationId;
  const nation = state.nations[ownerId];
  if (!nation) return "Nation missing.";
  if (!state.nations[hostId]) return "Unknown host country.";
  if (!hasBasingRights(state, ownerId, hostId)) {
    return "Basing rights require domestic soil, an ally, or occupied territory.";
  }
  const existing = state.bases.filter((base) => base.ownerId === ownerId && base.hostId === hostId && base.kind === kind);
  if (existing.length >= 2) return "That host already has two bases of this type.";
  const cost = BASE_BUILD_COST[kind];
  if (nation.treasury < cost) return "Insufficient treasury.";
  nation.treasury -= cost;
  const base = makeBase(state, ownerId, hostId, kind, 58);
  if (isOccupiedBy(state, ownerId, hostId) && !groundPresent(state, ownerId, hostId)) {
    base.awaitingGround = true;
    base.operational = false;
  }
  state.bases.push(base);
  if (hostId !== ownerId) {
    state.worldTension = Math.min(100, state.worldTension + 1.5);
  }
  nation.military = Math.min(100, nation.military + 1);
  pushNews(state, `${base.name} is commissioned.`, hostId === ownerId ? "info" : "major");
  return null;
}

export function closeBase(state: GameState, baseId: string): string | null {
  const base = state.bases.find((item) => item.id === baseId);
  if (!base) return "Base not found.";
  if (base.ownerId !== state.player.nationId) return "You can only close your own bases.";
  state.bases = state.bases.filter((item) => item.id !== baseId);
  pushNews(state, `${base.name} is closed.`, "info");
  return null;
}

export function dailyBaseCost(state: GameState) {
  return basesFor(state, state.player.nationId).reduce((sum, base) => sum + BASE_MAINTENANCE[base.kind], 0);
}

export function tickBases(state: GameState): void {
  const playerId = state.player.nationId;
  const player = state.nations[playerId];
  const maintenance = dailyBaseCost(state);
  for (const base of state.bases) {
    if (base.awaitingGround && groundPresent(state, base.ownerId, base.hostId) && hasBasingRights(state, base.ownerId, base.hostId)) {
      delete base.awaitingGround;
      base.operational = true;
    }
    if (!hasBasingRights(state, base.ownerId, base.hostId) && base.hostId !== base.ownerId) {
      base.readiness = Math.max(0, base.readiness - 4);
      if (base.readiness < 18) base.operational = false;
      if (base.ownerId === playerId && base.readiness < 40) {
        pushNews(state, `${base.name} is losing host access.`, "major");
      }
    } else if (base.operational) {
      base.readiness = Math.min(100, base.readiness + 0.35);
    }
  }
  if (player) {
    player.treasury = Math.round((player.treasury - maintenance) * 10) / 10;
    if (player.treasury < 0) {
      for (const base of state.bases) {
        if (base.ownerId !== playerId) continue;
        base.readiness = Math.max(0, base.readiness - 1.4);
        if (base.readiness < 15) base.operational = false;
      }
    }
  }

  const playerBases = operationalBases(state, playerId);
  if (player && playerBases.length > 0) {
    const deterrence = Math.min(1.2, playerBases.length * 0.04);
    player.military = Math.min(100, player.military + deterrence * 0.02);
  }
}

export function haversineKm(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function strikeRangeKm(state: GameState, ownerId: string, kind: StrikeKind, variant: StrikeVariant): number {
  if (kind === "nuclear" && variant === "icbm") return 20000;
  const naval = navalBonus(state, ownerId);
  const subBonus = state.tech[ownerId]?.unlocked.includes("nuclear_submarines") ? 700 : 0;
  if (kind === "air") {
    if (variant === "strategic_bomber") return 7200 + naval * 0.3;
    return 3400 + naval * 0.2;
  }
  if (kind === "missile") {
    if (variant === "cruise") return 2800 + naval;
    return 4200;
  }
  return 3600 + subBonus;
}

function navalBonus(state: GameState, ownerId: string): number {
  const modern = state.tech[ownerId]?.unlocked.includes("drones_isr") ? 400 : 0;
  const subs = state.tech[ownerId]?.unlocked.includes("nuclear_submarines") ? 700 : 0;
  return modern + subs;
}

function relevantBases(state: GameState, ownerId: string, kind: StrikeKind, variant: StrikeVariant): MilitaryBase[] {
  const bases = operationalBases(state, ownerId);
  if (kind === "nuclear" && variant === "icbm") return bases;
  if (kind === "air" || (kind === "nuclear" && variant === "tactical")) {
    return bases.filter((base) => base.kind === "air" || base.kind === "missile_radar");
  }
  if (variant === "cruise") return bases.filter((base) => base.kind === "naval" || base.kind === "air");
  return bases.filter((base) => base.kind === "missile_radar" || base.kind === "air");
}

export function nearestLaunchDistanceKm(
  state: GameState,
  ownerId: string,
  targetId: string,
  kind: StrikeKind,
  variant: StrikeVariant,
): number {
  const defs = nationDefMap(state.era);
  const target = defs[targetId];
  if (!target) return Number.POSITIVE_INFINITY;
  const origins = relevantBases(state, ownerId, kind, variant);
  const fallback = defs[ownerId];
  const points = origins
    .map((base) => defs[base.hostId])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (points.length === 0 && fallback) points.push(fallback);
  let best = Number.POSITIVE_INFINITY;
  for (const point of points) {
    best = Math.min(best, haversineKm(point, target));
  }
  return best;
}

export function canReachTarget(
  state: GameState,
  ownerId: string,
  targetId: string,
  kind: StrikeKind,
  variant: StrikeVariant,
): boolean {
  if (kind === "nuclear" && variant === "icbm") return true;
  const distance = nearestLaunchDistanceKm(state, ownerId, targetId, kind, variant);
  return distance <= strikeRangeKm(state, ownerId, kind, variant);
}

export function rangeError(
  state: GameState,
  ownerId: string,
  targetId: string,
  kind: StrikeKind,
  variant: StrikeVariant,
): string | null {
  if (canReachTarget(state, ownerId, targetId, kind, variant)) return null;
  return "Target is outside operational range. Forward bases extend strike and sortie reach.";
}

export function airDefenseBonus(state: GameState, nationId: string): number {
  const bases = operationalBases(state, nationId).filter((base) => base.hostId === nationId || base.kind === "missile_radar");
  const radar = bases.filter((base) => base.kind === "missile_radar").length * 0.045;
  const air = bases.filter((base) => base.kind === "air").length * 0.02;
  const naval = bases.filter((base) => base.kind === "naval").length * 0.012;
  const posture = nationId === state.player.nationId ? state.force.airDefense / 800 : 0.02;
  const abm =
    state.tech[nationId]?.unlocked.includes("integrated_abm") || state.tech[nationId]?.unlocked.includes("sam_radar_defense")
      ? 0.05
      : 0;
  return radar + air + naval + posture + abm;
}

export function deterrenceScore(state: GameState, nationId: string): number {
  const bases = operationalBases(state, nationId);
  const nuclear = state.nations[nationId]?.nuclearReady ?? 0;
  return Math.min(100, bases.length * 6 + nuclear * 0.4 + (state.nations[nationId]?.military ?? 0) * 0.3);
}

export function baseKindLabel(kind: BaseKind): string {
  return BASE_LABEL[kind];
}
