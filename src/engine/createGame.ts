import { newChronicle } from "./stories";
import { newIndustry } from "./industry";
import { initialPolicies } from "./policies";
import { defaultForcePosture, emptyBlackOps } from "./bases";
import { createCabinet } from "./cabinet";
import { seedOpeningStandoffs } from "./conflicts";
import { nationDefMap, firstElection, getNationDefs, startDate } from "./data/nations";
import { ensureCampaignSystems } from "./hydrate";
import { defaultIdeologyFor } from "./ideology";
import { hydratePeaceState } from "./peace-state";
import { setRelation } from "./state";
import { createUnState, initUn } from "./un";
import type { Era, GameState, Ideology, MilitaryUnit, NationState, PlayableId, UnitType } from "./types";

function startingNuclearReady(era: Era, nationId: string, nuclear: boolean): number {
  if (!nuclear) return 0;
  if (era === "coldwar") {
    if (nationId === "usa") return 74;
    if (nationId === "rus") return 72;
    if (nationId === "gbr") return 50;
    if (nationId === "fra") return 24;
    return 28;
  }
  if (nationId === "usa") return 70;
  if (nationId === "rus") return 64;
  if (nationId === "chn") return 60;
  if (nationId === "gbr" || nationId === "fra") return 48;
  return 36;
}

function blocAffinity(a: string, b: string): number {
  if (a === b) return 42;
  const west = new Set(["NATO", "Western aligned"]);
  const east = new Set(["Warsaw Pact", "Warsaw aligned", "Communist aligned"]);
  if (west.has(a) && west.has(b)) return 36;
  if (east.has(a) && east.has(b)) return 34;
  if ((west.has(a) && east.has(b)) || (east.has(a) && west.has(b))) return -38;
  if (a === "Non-Aligned" || b === "Non-Aligned" || a === "Neutral" || b === "Neutral") return 4;
  return 0;
}

export function makeUnits(ownerId: string, military: number, nuclear: boolean, era: Era): MilitaryUnit[] {
  const units: MilitaryUnit[] = [];
  const ground = Math.max(2, Math.round(military / 22));
  const air = Math.max(1, Math.round(military / 36));
  const naval = Math.max(1, Math.round(military / 40));
  for (let i = 0; i < ground; i += 1) {
    units.push(unit(ownerId, "ground", `${ownerId.toUpperCase()} Division ${i + 1}`, 62 + (i % 3) * 6));
  }
  for (let i = 0; i < air; i += 1) {
    units.push(unit(ownerId, "air", `${ownerId.toUpperCase()} Air Wing ${i + 1}`, 64));
  }
  for (let i = 0; i < naval; i += 1) {
    units.push(unit(ownerId, "naval", `${ownerId.toUpperCase()} Strike Group ${i + 1}`, 66));
  }
  if (nuclear) {
    units.push(unit(ownerId, "nuclear", era === "coldwar" ? "Strategic rocket forces" : "Strategic nuclear command", 80));
  }
  return units;
}

function unit(ownerId: string, type: UnitType, name: string, strength: number): MilitaryUnit {
  return {
    id: `${ownerId}-${type}-${name}`,
    ownerId,
    type,
    name,
    strength,
    locationId: ownerId,
    homeId: ownerId,
  };
}

export function createGame(options: { era: Era; nationId: PlayableId; seed?: number }): GameState {
  const era = options.era;
  const defs = getNationDefs(era);
  const defMap = nationDefMap(era);
  if (!defMap[options.nationId]?.playable) {
    throw new Error(`Nation ${options.nationId} is not playable`);
  }

  const seed = options.seed ?? (Date.now() % 1_000_000_000);
  const nations: Record<string, NationState> = {};
  for (const def of defs) {
    nations[def.id] = {
      id: def.id,
      policies: initialPolicies(def, era),
      stability: def.start.stability,
      economy: def.start.economy,
      approval: def.start.approval,
      treasury: def.start.treasury,
      military: def.start.military,
      warExhaustion: 0,
      legislativeSupport: def.start.legislativeSupport,
      institutionalIndependence: def.start.institutionalIndependence,
      civilLiberties: def.start.civilLiberties,
      nuclearReady: startingNuclearReady(era, def.id, def.nuclear),
      intention: "Maintain position",
    };
  }

  const state: GameState = {
    version: 1,
    industry: newIndustry(), exposures: [],
    seed,
    rngState: seed || 1,
    era,
    date: startDate(era),
    dayIndex: 0,
    paused: true,
    speed: 1,
    autoPause: { crises: true, wars: true, elections: true, bills: true },
    legislature: { nextDay: 26 + Math.abs(seed % 10), pending: null, history: [] },
    foreignOffice: { nextDay: 21 + Math.abs(seed % 9), pending: null, recent: [], loans: [], record: [] },
    chronicle: newChronicle(seed),
    leadership: { nextCheck: 90, active: null, successors: {}, history: [] },
    recentCrises: {},
    worldTension: era === "coldwar" ? 64 : 47,
    extremeTensionDays: 0,
    player: {
      nationId: options.nationId,
      politicalCapital: 42,
      budget: { defense: 24, intelligence: 14, social: 26, infrastructure: 20, diplomacy: 16 },
      taxRate: 32,
      defcon: era === "coldwar" ? 4 : 5,
      authoritarian: defMap[options.nationId].start.civilLiberties < 30 ? 28 : 8,
      electionsSuspended: false,
      pressControl: defMap[options.nationId].start.civilLiberties < 30 ? 40 : 8,
      judiciary: defMap[options.nationId].start.institutionalIndependence,
      parliament: defMap[options.nationId].start.legislativeSupport,
      removal: null,
      nextElection: firstElection(era, options.nationId),
      termYears: options.nationId === "chn" ? 5 : 4,
      crisesResolved: 0,
      decisionsTaken: 0,
      warsWon: 0,
      cooldowns: {},
      lastCrisisDay: -999,
      cabinet: createCabinet(
        options.nationId,
        era,
        defMap[options.nationId].start.civilLiberties < 30 ? 28 : 8,
      ),
      focus: { activeFocusId: null, daysRemaining: 0, completed: [] },
      ideologyTransition: null,
      coupRisk: defMap[options.nationId].start.civilLiberties < 30 ? 14 : 8,
      lastHotlineDay: -999,
      hotlineSettlements: 0,
      lastHotlineKinds: [],
    },
    nations,
    relations: {},
    crises: [],
    wars: [],
    standoffs: [],
    pacts: [],
    units: [],
    networks: [],
    news: [],
    sanctions: {},
    strikes: [],
    launch: null,
    retaliationPending: null,
    gameOver: null,
    pendingAutoPause: null,
    nextId: 1,
    sovereignty: {},
    territoryOwners: {},
    occupations: [],
    rebellions: [],
    peaceConference: null,
    postWarTally: null,
    recentCovert: {},
    bases: [],
    force: defaultForcePosture(),
    tech: {},
    blackOps: emptyBlackOps(),
    ideologies: {},
    frozenAlliances: {},
    hotline: null,
    un: createUnState(era, defs.map((def) => def.id)),
    diplomaticActs: [],
    aiResponseCooldowns: {},
    puppets: {},
    nationDefcon: {},
  };

  const ideologies: Record<string, Ideology> = {};
  for (const def of defs) {
    ideologies[def.id] = defaultIdeologyFor(era, def.id, def);
  }
  state.ideologies = ideologies;

  for (let i = 0; i < defs.length; i += 1) {
    for (let j = i + 1; j < defs.length; j += 1) {
      const a = defs[i];
      const b = defs[j];
      let value = blocAffinity(a.bloc, b.bloc);
      if ((a.id === "usa" && b.id === "can") || (a.id === "can" && b.id === "usa")) value = 72;
      if ((a.id === "usa" && b.id === "gbr") || (a.id === "gbr" && b.id === "usa")) value = 68;
      if ((a.id === "chn" && b.id === "rus") || (a.id === "rus" && b.id === "chn")) value = era === "coldwar" ? -8 : 28;
      if ((a.id === "ind" && b.id === "pak") || (a.id === "pak" && b.id === "ind")) value = -46;
      if ((a.id === "kor" && b.id === "prk") || (a.id === "prk" && b.id === "kor")) value = -70;
      if (era === "coldwar" && ((a.id === "deu" && b.id === "ddr") || (a.id === "ddr" && b.id === "deu"))) value = -55;
      if (era === "modern" && ((a.id === "rus" && b.id === "ukr") || (a.id === "ukr" && b.id === "rus"))) value = -62;
      if ((a.id === "chn" && b.id === "twn") || (a.id === "twn" && b.id === "chn")) value = -50;
      setRelation(state, a.id, b.id, value);
    }
  }

  for (const def of defs) {
    state.units.push(...makeUnits(def.id, def.start.military, def.nuclear, era));
  }

  ensureCampaignSystems(state);
  seedOpeningStandoffs(state);
  initUn(state);

  const playerName = defMap[options.nationId].name;
  state.news.push({
    id: "news-0",
    date: { ...state.date },
    headline:
      era === "coldwar"
        ? `${playerName} assumes command as the blocs harden. Berlin, Cuba, and Asia remain live flashpoints.`
        : `${playerName} assumes command in a multipolar world of sanctions, drones, and fragile supply lines.`,
    tone: "major",
    channel: "world",
  });

  return hydratePeaceState(state);
}
