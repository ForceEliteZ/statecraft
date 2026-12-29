import { nationDefMap } from "./data/nations";
import { adjustRelation, getRelation, nationName, pushNews } from "./state";
import type { Era, GameState, Ideology, NationDef } from "./types";

export const IDEOLOGIES: Ideology[] = [
  "liberal_democracy",
  "authoritarian_republic",
  "nationalist_autocracy",
  "communist_state",
  "military_junta",
];

export const IDEOLOGY_LABEL: Record<Ideology, string> = {
  liberal_democracy: "Liberal democracy",
  authoritarian_republic: "Authoritarian republic",
  nationalist_autocracy: "Nationalist autocracy",
  communist_state: "Communist / state socialist",
  military_junta: "Military junta",
};

const TRANSITION_DAYS = 21;
const TRANSITION_CAPITAL = 12;

export function ideologyLabel(ideology: Ideology): string {
  return IDEOLOGY_LABEL[ideology];
}

export function isDemocraticIdeology(ideology: Ideology): boolean {
  return ideology === "liberal_democracy";
}

export function isAutocraticIdeology(ideology: Ideology): boolean {
  return ideology !== "liberal_democracy";
}

export function nationIdeology(state: GameState, nationId: string): Ideology {
  return state.ideologies[nationId] ?? defaultIdeologyFor(state.era, nationId);
}

export function defaultIdeologyFor(era: Era, nationId: string, def?: NationDef): Ideology {
  const nation = def ?? nationDefMap(era)[nationId];
  if (!nation) return "authoritarian_republic";
  if (nationId === "chn" || (nationId === "rus" && era === "coldwar") || nationId === "prk" || nationId === "cub" || nationId === "ddr" || nationId === "vnm") {
    return "communist_state";
  }
  if (nationId === "rus" && era === "modern") return "authoritarian_republic";
  const gov = nation.government.toLowerCase();
  if (gov.includes("military") || gov.includes("junta")) return "military_junta";
  if (gov.includes("single-party") || gov.includes("communist") || gov.includes("politburo") || gov.includes("soviet republic")) {
    return "communist_state";
  }
  if (gov.includes("absolute monarchy") || gov.includes("theocratic") || gov.includes("authoritarian")) {
    return gov.includes("theocratic") ? "authoritarian_republic" : "nationalist_autocracy";
  }
  if (gov === "monarchy" || (gov.includes("monarchy") && !gov.includes("parliamentary") && !gov.includes("federation"))) {
    return "authoritarian_republic";
  }
  if (gov.includes("dominant-party") || gov.includes("guided democracy") || gov.includes("minority")) {
    return "authoritarian_republic";
  }
  if (nation.start.civilLiberties < 30 || nation.start.institutionalIndependence < 30) {
    return "authoritarian_republic";
  }
  if (gov.includes("republic") || gov.includes("parliamentary") || gov.includes("monarchy") || gov.includes("federation") || gov.includes("presidential")) {
    return nation.start.civilLiberties >= 55 ? "liberal_democracy" : "authoritarian_republic";
  }
  return nation.start.civilLiberties >= 55 ? "liberal_democracy" : "authoritarian_republic";
}

export function initIdeologies(state: GameState): void {
  const defs = nationDefMap(state.era);
  state.ideologies ??= {};
  for (const nationId of Object.keys(state.nations)) {
    state.ideologies[nationId] ??= defaultIdeologyFor(state.era, nationId, defs[nationId]);
  }
  state.frozenAlliances ??= {};
}

export function ideologicalCamp(ideology: Ideology): "democratic" | "autocratic" {
  return isDemocraticIdeology(ideology) ? "democratic" : "autocratic";
}

export function ideologicalDistance(a: Ideology, b: Ideology): number {
  if (a === b) return 0;
  if (ideologicalCamp(a) === ideologicalCamp(b)) return 1;
  return 2;
}

export function commandMenuKind(state: GameState): "executive_order" | "dictator_decree" {
  const ideology = nationIdeology(state, state.player.nationId);
  if (isAutocraticIdeology(ideology)) return "dictator_decree";
  if (state.player.authoritarian >= 55 || state.player.electionsSuspended) return "dictator_decree";
  return "executive_order";
}

export function ideologyTransitionBlock(state: GameState, target: Ideology): string | null {
  if (!IDEOLOGIES.includes(target)) return "Unknown ideology.";
  const current = nationIdeology(state, state.player.nationId);
  if (current === target) return "The government already follows that regime type.";
  if (state.player.ideologyTransition) return "A regime transition is already underway.";
  if (state.player.politicalCapital < TRANSITION_CAPITAL) return "Insufficient political capital.";
  if (target !== "liberal_democracy" && state.player.authoritarian < 18 && current === "liberal_democracy") {
    return "Institutions still constrain a sudden break from constitutional rule.";
  }
  return null;
}

export function beginIdeologyTransition(state: GameState, target: Ideology): string | null {
  const blocked = ideologyTransitionBlock(state, target);
  if (blocked) return blocked;
  const current = nationIdeology(state, state.player.nationId);
  state.player.politicalCapital -= TRANSITION_CAPITAL;
  state.player.ideologyTransition = {
    from: current,
    target,
    daysLeft: TRANSITION_DAYS,
    startedOn: { ...state.date },
  };
  const nation = state.nations[state.player.nationId];
  if (nation) {
    nation.stability = clamp(nation.stability - 2);
  }
  pushNews(
    state,
    `${nationName(state, state.player.nationId)} opens a ${TRANSITION_DAYS}-day transition toward ${ideologyLabel(target).toLowerCase()}.`,
    "crisis",
  );
  if (state.autoPause.crises) state.pendingAutoPause = "Regime transition underway";
  return null;
}

export function cancelIdeologyTransition(state: GameState): string | null {
  if (!state.player.ideologyTransition) return "No regime transition is underway.";
  state.player.ideologyTransition = null;
  const nation = state.nations[state.player.nationId];
  if (nation) nation.approval = clamp(nation.approval - 2);
  pushNews(state, "The regime transition is halted and the previous constitutional order is reaffirmed.", "major");
  return null;
}

export function tickIdeology(state: GameState): void {
  const transition = state.player.ideologyTransition;
  if (!transition || state.gameOver) return;
  transition.daysLeft -= 1;
  const nation = state.nations[state.player.nationId];
  if (nation) {
    nation.stability = clamp(nation.stability - 0.08);
  }
  if (transition.daysLeft > 0) return;
  completeIdeologyTransition(state, transition.from, transition.target);
}

export function completeIdeologyTransition(state: GameState, from: Ideology, target: Ideology): void {
  const playerId = state.player.nationId;
  if(state.chronicle.argentinaOutcome==="restored" && target!=="nationalist_autocracy") {
    state.chronicle.argentinaOutcome="ended";
    if(target==="liberal_democracy") state.player.authoritarian=Math.min(40,state.player.authoritarian);
  }
  state.ideologies[playerId] = target;
  state.player.ideologyTransition = null;
  applyRegimeStats(state, target);
  applyWorldReactions(state, playerId, from, target);
  pushNews(
    state,
    `${nationName(state, playerId)} completes a regime change: ${ideologyLabel(from)} to ${ideologyLabel(target)}.`,
    "crisis",
  );
  if (state.autoPause.crises) state.pendingAutoPause = "World reaction to regime change";
}

export function applyWorldReactions(state: GameState, changerId: string, from: Ideology, to: Ideology): void {
  const defs = nationDefMap(state.era);
  const changerCamp = ideologicalCamp(to);
  const leftDemocracy = isDemocraticIdeology(from) && isAutocraticIdeology(to);
  const returnedToDemocracy = isAutocraticIdeology(from) && isDemocraticIdeology(to);

  for (const otherId of Object.keys(state.nations)) {
    if (otherId === changerId) continue;
    const otherIdeology = nationIdeology(state, otherId);
    const otherCamp = ideologicalCamp(otherIdeology);
    const def = defs[otherId];
    const democraticAlly = isDemocraticAlly(state, changerId, otherId, def);
    const similarAutocracy = isAutocraticIdeology(to) && otherIdeology === to;
    const sameCamp = otherCamp === changerCamp;

    if (to === otherIdeology) {
      adjustRelation(state, changerId, otherId, similarAutocracy ? 12 : 8);
      thawIfFrozen(state, changerId, otherId);
      if (def?.major || def?.playable) {
        pushNews(
          state,
          `${nationName(state, otherId)} signals warmer ties after ${nationName(state, changerId)} adopts a matching regime.`,
          "major",
        );
      }
      continue;
    }

    if (leftDemocracy && democraticAlly) {
      adjustRelation(state, changerId, otherId, -24);
      freezeAlliance(state, changerId, otherId);
      imposeSanction(state, otherId, changerId);
      const other = state.nations[otherId];
      if (other) other.intention = "Condemn regime break";
      pushNews(
        state,
        `${nationName(state, otherId)} condemns the ${nationName(state, changerId)} regime change, freezes alliance channels, and imposes sanctions.`,
        "crisis",
      );
      continue;
    }

    if (leftDemocracy && otherCamp === "democratic") {
      adjustRelation(state, changerId, otherId, -14);
      if ((def?.major || getRelation(state, changerId, otherId) > 20) && Math.abs(hash(otherId)) % 2 === 0) {
        imposeSanction(state, otherId, changerId);
      }
      pushNews(
        state,
        `${nationName(state, otherId)} alarms at the ${nationName(state, changerId)} shift away from constitutional democracy.`,
        "major",
      );
      continue;
    }

    if (returnedToDemocracy && otherCamp === "democratic") {
      adjustRelation(state, changerId, otherId, 10);
      thawIfFrozen(state, changerId, otherId);
      liftSanction(state, otherId, changerId);
      continue;
    }

    if (isAutocraticIdeology(to) && otherCamp === "autocratic") {
      adjustRelation(state, changerId, otherId, sameCamp ? 7 : 4);
      if (def?.major) {
        pushNews(
          state,
          `${nationName(state, otherId)} explores a diplomatic opening with the new ${nationName(state, changerId)} leadership.`,
          "info",
        );
      }
      continue;
    }

    if (ideologicalDistance(to, otherIdeology) === 2) {
      adjustRelation(state, changerId, otherId, -8);
    } else {
      adjustRelation(state, changerId, otherId, sameCamp ? 3 : -3);
    }
  }

  if (leftDemocracy) {
    state.worldTension = Math.min(100, state.worldTension + 8);
  } else if (returnedToDemocracy) {
    state.worldTension = Math.max(0, state.worldTension - 3);
  } else {
    state.worldTension = Math.min(100, state.worldTension + 3);
  }
}

export function isAllianceFrozen(state: GameState, a: string, b: string): boolean {
  return Boolean(state.frozenAlliances[a]?.includes(b) || state.frozenAlliances[b]?.includes(a));
}

function applyRegimeStats(state: GameState, target: Ideology): void {
  const nation = state.nations[state.player.nationId];
  if (!nation) return;
  const player = state.player;
  if (target === "liberal_democracy") {
    player.authoritarian = clamp(player.authoritarian - 18);
    player.pressControl = clamp(player.pressControl - 10);
    player.judiciary = clamp(player.judiciary + 8);
    player.parliament = clamp(player.parliament + 8);
    player.electionsSuspended = false;
    nation.civilLiberties = clamp(nation.civilLiberties + 10);
    nation.institutionalIndependence = clamp(nation.institutionalIndependence + 8);
    nation.approval = clamp(nation.approval - 1);
    return;
  }
  player.authoritarian = clamp(player.authoritarian + (target === "military_junta" ? 16 : 12));
  nation.institutionalIndependence = clamp(nation.institutionalIndependence - 8);
  nation.civilLiberties = clamp(nation.civilLiberties - 8);
  if (target === "communist_state") {
    nation.economy = clamp(nation.economy - 2);
    nation.legislativeSupport = clamp(nation.legislativeSupport + 4);
  }
  if (target === "military_junta") {
    nation.military = clamp(nation.military + 4);
    nation.stability = clamp(nation.stability + 2);
    player.coupRisk = clamp(player.coupRisk + 6);
  }
  if (target === "nationalist_autocracy") {
    nation.approval = clamp(nation.approval + 2);
    state.worldTension = Math.min(100, state.worldTension + 2);
  }
  if (target === "authoritarian_republic") {
    player.parliament = clamp(player.parliament - 4);
  }
}

function isDemocraticAlly(state: GameState, changerId: string, otherId: string, def?: NationDef): boolean {
  if (!isDemocraticIdeology(nationIdeology(state, otherId))) return false;
  const nato = def?.bloc === "NATO" || def?.bloc === "Western aligned";
  const close = getRelation(state, changerId, otherId) >= 45;
  const named = ["gbr", "can", "deu", "usa", "fra", "aus", "nld", "nor"].includes(otherId);
  return nato || close || named;
}

function freezeAlliance(state: GameState, a: string, b: string): void {
  state.frozenAlliances[a] ??= [];
  if (!state.frozenAlliances[a].includes(b)) state.frozenAlliances[a].push(b);
  if (getRelation(state, a, b) > 35) {
    adjustRelation(state, a, b, 35 - getRelation(state, a, b));
  }
}

function thawIfFrozen(state: GameState, a: string, b: string): void {
  if (state.frozenAlliances[a]) state.frozenAlliances[a] = state.frozenAlliances[a].filter((id) => id !== b);
  if (state.frozenAlliances[b]) state.frozenAlliances[b] = state.frozenAlliances[b].filter((id) => id !== a);
}

function imposeSanction(state: GameState, fromId: string, targetId: string): void {
  state.sanctions[fromId] ??= [];
  if (!state.sanctions[fromId].includes(targetId)) state.sanctions[fromId].push(targetId);
  const target = state.nations[targetId];
  if (target) target.economy = clamp(target.economy - 1.5);
}

function liftSanction(state: GameState, fromId: string, targetId: string): void {
  const list = state.sanctions[fromId];
  if (!list) return;
  state.sanctions[fromId] = list.filter((id) => id !== targetId);
}

function hash(value: string): number {
  let total = 0;
  for (let i = 0; i < value.length; i += 1) total = (total + value.charCodeAt(i) * (i + 3)) | 0;
  return total;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
