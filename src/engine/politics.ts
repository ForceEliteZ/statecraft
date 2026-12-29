import { policyEffects } from "./policies";
import { addYears, compareDate, sameDate } from "./calendar";
import { electionTermYears, removalKind, removalLabel } from "./data/nations";
import { chance, rand } from "./rng";
import { isDemocraticIdeology, nationIdeology } from "./ideology";
import { endGame, nationName, pushNews } from "./state";
import type { GameState, PowerMove } from "./types";

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function isDemocratic(state: GameState): boolean {
  const nation = state.nations[state.player.nationId];
  const ideology = state.ideologies ? nationIdeology(state, state.player.nationId) : "liberal_democracy";
  return (
    isDemocraticIdeology(ideology) &&
    (nation?.civilLiberties ?? 50) >= 40 &&
    state.player.authoritarian < 70
  );
}

export function pollDrivers(state: GameState): [string,number][] {
  const nation = state.nations[state.player.nationId];
  const open = state.crises.filter(c => c.playerFacing && !c.resolved).length;
  const atWar = state.wars.some(w => w.active && (w.attackerId === nation.id || w.defenderId === nation.id));
  return [
    ["Policy", policyEffects(nation).support],
    ["Economy", (nation.economy - 50) * 0.28],
    ["Stability", (nation.stability - 50) * 0.22],
    ["Legislature", (nation.legislativeSupport - 50) * 0.08],
    ["Social spending", (state.player.budget.social - 20) * 0.12],
    ["War fatigue", -nation.warExhaustion * 0.16],
    ["Open crises", -open * 2.4],
    ["World tension", -Math.max(0, state.worldTension - 60) * 0.06],
    ["Tax rate", -(state.player.taxRate - 32) * 0.08],
    isDemocratic(state) ? ["Civil liberties", (nation.civilLiberties - 50) * 0.06] : ["Press control", state.player.pressControl * 0.04],
    ["At war", atWar ? -2 : 0],
    ["Deficit", nation.treasury < 0 ? -4 : 0],
  ];
}

export function pollingTarget(drivers: [string,number][]) {
  return clampStat(drivers.reduce((n,[,effect]) => n + effect, 34));
}

export function updatePolling(state: GameState): void {
  const nation = state.nations[state.player.nationId];
  if (!nation) return;
  const target = pollingTarget(pollDrivers(state));
  const noise = (rand(state) - 0.5) * 0.6;
  nation.approval = clampStat(nation.approval + (target - nation.approval) * 0.045 + noise);

  const eliteTarget = clampStat(
    nation.approval * 0.45 + nation.stability * 0.25 + state.player.parliament * 0.2 + state.player.authoritarian * 0.1,
  );
  nation.legislativeSupport = clampStat(nation.legislativeSupport + (eliteTarget - nation.legislativeSupport) * 0.03);
}

export function tickRemoval(state: GameState): void {
  const nation = state.nations[state.player.nationId];
  if (!nation || state.gameOver) return;

  const shielded = state.player.authoritarian >= 72 && nation.institutionalIndependence <= 35;
  if (!state.player.removal && nation.approval < 30 && !shielded) {
    state.player.removal = {
      kind: removalKind(state.player.nationId, state.era),
      label: removalLabel(state.player.nationId, state.era),
      daysLeft: 28,
      startedOn: { ...state.date },
    };
    pushNews(state, `${state.player.removal.label} opened after approval fell below 30%.`, "crisis");
    if (state.autoPause.elections) state.pendingAutoPause = state.player.removal.label;
  }

  const removal = state.player.removal;
  if (!removal) return;

  if (nation.approval >= 36) {
    pushNews(state, `${removal.label} collapses as approval recovers.`, "major");
    state.player.removal = null;
    return;
  }
  if (shielded) {
    pushNews(state, `${removal.label} is neutralized by consolidated executive control.`, "major");
    state.player.removal = null;
    return;
  }

  removal.daysLeft -= 1;
  if (removal.daysLeft > 0) return;

  const institutionalPower =
    nation.institutionalIndependence * 0.45 + state.player.judiciary * 0.2 + state.player.parliament * 0.2;
  const support = nation.legislativeSupport * 0.55 + nation.approval * 0.25 + state.player.authoritarian * 0.35;
  const survives = support + 8 >= institutionalPower || chance(state, state.player.authoritarian / 180);
  if (survives) {
    pushNews(state, `${nationName(state, nation.id)} survives the ${removal.label.toLowerCase()}.`, "major");
    state.player.removal = null;
    nation.legislativeSupport = clampStat(nation.legislativeSupport - 4);
    return;
  }

  endGame(state, "removed", `Removed from office: ${removal.label}`);
}

export function tickElection(state: GameState): void {
  if (state.gameOver) return;
  if (!sameDate(state.date, state.player.nextElection) && compareDate(state.date, state.player.nextElection) < 0) {
    return;
  }
  if (compareDate(state.date, state.player.nextElection) < 0) return;

  const nation = state.nations[state.player.nationId];
  if (!nation) return;

  if (state.player.electionsSuspended || state.player.authoritarian >= 85) {
    pushNews(state, "Scheduled contest is suspended under emergency political control.", "crisis");
    nation.stability = clampStat(nation.stability - 3);
    nation.civilLiberties = clampStat(nation.civilLiberties - 2);
    state.worldTension = Math.min(100, state.worldTension + 2);
    state.player.nextElection = addYears(state.player.nextElection, electionTermYears(state.player.nationId, state.era));
    return;
  }

  if (state.autoPause.elections) state.pendingAutoPause = "Election day";

  const congress = state.player.nationId === "chn" || (state.player.nationId === "rus" && state.era === "coldwar");
  const share =
    nation.approval * 0.62 +
    nation.legislativeSupport * 0.22 +
    nation.economy * 0.08 +
    (rand(state) - 0.5) * 8;
  const threshold = congress ? 46 : 49.5;
  const won = share >= threshold && nation.legislativeSupport >= 32;

  if (!won) {
    endGame(
      state,
      "election",
      congress ? "Leadership congress removes you from power" : "Election defeat",
    );
    return;
  }

  pushNews(
    state,
    congress
      ? `${nationName(state, nation.id)} leadership congress confirms your mandate.`
      : `${nationName(state, nation.id)} election returns you to office.`,
    "major",
  );
  nation.approval = clampStat(nation.approval + 3);
  state.player.politicalCapital = Math.min(100, state.player.politicalCapital + 10);
  state.player.nextElection = addYears(state.date, electionTermYears(state.player.nationId, state.era));
}

export function applyMandate(state: GameState, plan: "continuity" | "executive" | "oversight") {
  const player = state.player;
  const nation = state.nations[player.nationId];
  if (player.cooldowns.mandate || player.ideologyTransition) return "A political program is already underway.";
  if (player.politicalCapital < 8) return "Insufficient capital.";
  player.politicalCapital -= 8;
  player.cooldowns.mandate = 30;
  if (plan === "continuity") {
    nation.stability = clampStat(nation.stability + 5);
    nation.legislativeSupport = clampStat(nation.legislativeSupport + 5);
    pushNews(state,"The cabinet secures support for the existing government.", "major");
  } else {
    const change = plan === "executive" ? 1 : -1;
    player.authoritarian = clampStat(player.authoritarian + 12 * change);
    player.judiciary = clampStat(player.judiciary - 6 * change);
    player.parliament = clampStat(player.parliament - 6 * change);
    nation.institutionalIndependence = clampStat(nation.institutionalIndependence - 8 * change);
    nation.stability = clampStat(nation.stability - 3);
    pushNews(state,change > 0 ? "The executive takes over senior appointments." : "An independent commission gains appointment powers.", "major");
  }
  return null;
}

export function applyPowerMove(state: GameState, move: PowerMove): string | null {
  const nation = state.nations[state.player.nationId];
  if (!nation) return "Nation missing.";
  const player = state.player;
  if (player.politicalCapital < 6 && move !== "restore_elections") return "Insufficient political capital.";

  switch (move) {
    case "emergency_decree":
      player.politicalCapital -= 6;
      player.authoritarian = clampStat(player.authoritarian + 8);
      player.parliament = clampStat(player.parliament - 4);
      nation.institutionalIndependence = clampStat(nation.institutionalIndependence - 4);
      nation.stability = clampStat(nation.stability + 2);
      nation.civilLiberties = clampStat(nation.civilLiberties - 3);
      pushNews(state, "Emergency decree expands executive authority.", "major");
      break;
    case "weaken_courts":
      player.politicalCapital -= 7;
      player.judiciary = clampStat(player.judiciary - 10);
      player.authoritarian = clampStat(player.authoritarian + 9);
      nation.institutionalIndependence = clampStat(nation.institutionalIndependence - 8);
      nation.civilLiberties = clampStat(nation.civilLiberties - 3);
      nation.approval = clampStat(nation.approval - 2);
      pushNews(state, "Judicial independence is curtailed.", "major");
      break;
    case "weaken_parliament":
      player.politicalCapital -= 7;
      player.parliament = clampStat(player.parliament - 10);
      player.authoritarian = clampStat(player.authoritarian + 9);
      nation.legislativeSupport = clampStat(nation.legislativeSupport - 3);
      nation.institutionalIndependence = clampStat(nation.institutionalIndependence - 5);
      pushNews(state, "Legislative checks are weakened.", "major");
      break;
    case "state_media":
      player.politicalCapital -= 6;
      player.pressControl = clampStat(player.pressControl + 12);
      player.authoritarian = clampStat(player.authoritarian + 7);
      nation.civilLiberties = clampStat(nation.civilLiberties - 4);
      nation.approval = clampStat(nation.approval + 1);
      pushNews(state, "State direction of major media outlets expands.", "major");
      break;
    case "suspend_elections":
      if (player.authoritarian < 40) return "Authoritarian consolidation is too low to suspend elections.";
      player.politicalCapital -= 8;
      player.electionsSuspended = true;
      player.authoritarian = clampStat(player.authoritarian + 8);
      nation.civilLiberties = clampStat(nation.civilLiberties - 6);
      nation.approval = clampStat(nation.approval - 3);
      state.worldTension = Math.min(100, state.worldTension + 3);
      pushNews(state, "Elections are suspended.", "crisis");
      break;
    case "restore_elections":
      player.electionsSuspended = false;
      player.authoritarian = clampStat(player.authoritarian - 6);
      nation.civilLiberties = clampStat(nation.civilLiberties + 3);
      pushNews(state, "Electoral calendar is restored.", "major");
      break;
    case "consolidate_regime":
      if (player.authoritarian < 55) return "Consolidation requires a deeper authoritarian shift first.";
      player.politicalCapital -= 10;
      player.authoritarian = clampStat(player.authoritarian + 12);
      nation.institutionalIndependence = clampStat(nation.institutionalIndependence - 8);
      player.judiciary = clampStat(player.judiciary - 6);
      player.parliament = clampStat(player.parliament - 6);
      nation.stability = clampStat(nation.stability + 3);
      pushNews(
        state,
        state.player.nationId === "deu"
          ? "A nationalist emergency regime concentrates power in the chancellery."
          : "The leadership consolidates a dictatorial chain of command.",
        "crisis",
      );
      break;
    default:
      return "Unknown power move.";
  }
  return null;
}
