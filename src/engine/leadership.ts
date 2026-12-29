import { clamp } from "./calendar";
import { chance, pick } from "./rng";
import { adjustRelation, allocId, getRelation, nationName, pushNews } from "./state";
import type { GameState, InquiryAction, LeadershipCase } from "./types";

// One global lottery per 30 days, independent of nation count and crisis weights.
export function leadershipRoll(state: Pick<GameState, "rngState">) {
  if (!chance(state,1/120)) return null;
  return { home: chance(state,1/8), fatal: chance(state,1/5) };
}

function alert(state: GameState, line: string) {
  pushNews(state,line,"crisis","alert");
  if (state.autoPause.crises && !state.pendingAutoPause) state.pendingAutoPause = "Leadership inquiry";
}

export function openInquiry(state: GameState, victim: string, fatal: boolean) {
  const desk = state.leadership;
  if (desk.active || !state.nations[victim]) return;
  const home = state.player.nationId;
  const rivals = Object.keys(state.nations).filter(id => id !== victim && id !== home &&
    getRelation(state,id,victim) < -15 && state.sovereignty[id]?.status !== "annexed");
  const sponsor = rivals.length && chance(state,.6) ? pick(state,rivals) : null;
  desk.active = {
    id: allocId(state,"inquiry"), victim, fatal, sponsor, opened:state.dayIndex,
    phase:"briefing", due:state.dayIndex + 12, extended:false,
  };
  desk.nextCheck = state.dayIndex + 1095;
  const nation = state.nations[victim];
  nation.stability = Math.max(0,nation.stability - (fatal ? 12 : 5));
  state.worldTension = Math.min(100,state.worldTension + (fatal ? 6 : 2));
  if (fatal) {
    desk.successors[victim] = (desk.successors[victim] ?? 0) + 1;
    nation.legislativeSupport = Math.max(0,nation.legislativeSupport - 6);
    if (victim === home) {
      state.player.politicalCapital = Math.max(0,state.player.politicalCapital - 8);
      state.player.ideologyTransition = null;
    }
  }
  const name = nationName(state,victim);
  alert(state, fatal ? "The leader of " + name + " has been assassinated. A successor takes office."
    : "The leader of " + name + " survives an assassination attempt.");
}

function report(state: GameState, c: LeadershipCase) {
  const agency = state.player.cabinet.find(m => m.post === "intelligence");
  const coverage = state.networks.find(n => n.ownerId === state.player.nationId && n.targetId === c.sponsor)?.coverage ?? 0;
  const confidence = c.extended ? .92 : c.route === "commission" ? .8 :
    c.route === "local" ? .44 : Math.min(.94,.38 + (agency?.competence ?? 50)/300 + coverage/400 + state.player.budget.intelligence/250);
  c.phase = "report";
  c.due = state.dayIndex + 14;
  c.finding = !chance(state,confidence) ? "inconclusive" : c.sponsor ? "foreign" : "domestic";
  const victim = nationName(state,c.victim);
  if (c.finding === "foreign" && c.sponsor) {
    if(c.victim===state.player.nationId) state.chronicle.incidents[c.sponsor]={reason:"Leadership inquiry",until:state.dayIndex+45};
    adjustRelation(state,c.victim,c.sponsor,-18);
    if (c.victim !== state.player.nationId) {
      const sanctions = state.sanctions[c.victim] ??= [];
      if (!sanctions.includes(c.sponsor)) sanctions.push(c.sponsor);
    }
    alert(state,victim + " inquiry links the attack to " + nationName(state,c.sponsor) + ".");
  } else {
    alert(state,victim + (c.finding === "domestic" ? " inquiry identifies a domestic plot." : " inquiry ends without a confirmed attribution."));
  }
}

export function handleInquiry(state: GameState, id: string, decision: InquiryAction): string | null {
  const c = state.leadership.active;
  if (!c || c.id !== id) return "That case is closed.";
  const home = state.player.nationId;
  const nation = state.nations[home];
  if (decision === "commission" || decision === "intelligence" || decision === "local" || decision === "extend") {
    if (decision === "extend") {
      if (c.phase !== "report" || c.finding !== "inconclusive" || c.extended) return "No additional review available.";
    } else if (c.phase !== "briefing") return "An investigation is already underway.";
    const cost = decision === "commission" ? 9 : decision === "extend" ? 6 : 0;
    if (cost && nation.treasury < cost) return "Insufficient treasury.";
    if (decision === "intelligence" && state.player.politicalCapital < 4) return "Insufficient capital.";
    nation.treasury -= cost;
    if (decision === "intelligence") state.player.politicalCapital -= 4;
    if (decision === "extend") c.extended = true;
    else c.route = decision;
    c.phase = "investigating";
    c.due = state.dayIndex + (decision === "intelligence" ? 6 : decision === "commission" ? 12 : 9);
    delete c.finding;
    pushNews(state,"Investigators begin reviewing the leadership case in " + nationName(state,c.victim) + ".", "major");
    return null;
  }
  if (c.phase !== "report") return "Wait for the inquiry report.";
  const sponsor = c.finding === "foreign" ? c.sponsor : null;
  if (decision === "sanction") {
    if (!sponsor) return "Foreign responsibility has not been established.";
    const sanctions = state.sanctions[home] ??= [];
    if (sanctions.includes(sponsor)) return "Already under sanctions.";
    sanctions.push(sponsor);
    adjustRelation(state,home,sponsor,-12);
    state.nations[sponsor].economy = Math.max(0,state.nations[sponsor].economy - 3);
    state.worldTension = Math.min(100,state.worldTension + 4);
  } else if (decision === "publish") {
    nation.institutionalIndependence = Math.min(100,nation.institutionalIndependence + 3);
    nation.approval = clamp(nation.approval + (c.finding === "inconclusive" ? -1 : 3),0,100);
    if (sponsor) adjustRelation(state,home,sponsor,-6);
  } else if (decision === "quiet") {
    state.worldTension = Math.max(0,state.worldTension - 2);
    nation.approval = Math.max(0,nation.approval - 2);
  } else return "Unknown response.";
  const line = nationName(state,c.victim) + (c.fatal ? " · Assassination" : " · Attempt") + " · " +
    (sponsor ? "Sponsor confirmed by inquiry — " + nationName(state,sponsor) : c.finding === "domestic" ? "Domestic plot" : "Unresolved") +
    " · " + (decision === "quiet" ? "Private response" : decision === "publish" ? "Report published" : "Sanctions imposed");
  state.leadership.history = ["Day " + state.dayIndex + " · " + line,...state.leadership.history].slice(0,6);
  pushNews(state,line,"major");
  state.leadership.active = null;
  return null;
}

export function tickLeadership(state: GameState) {
  if (state.gameOver) return;
  const desk = state.leadership;
  const c = desk.active;
  if (c) {
    if (state.dayIndex < c.due) return;
    if (c.phase === "briefing") handleInquiry(state,c.id,"local");
    else if (c.phase === "investigating") report(state,c);
    else handleInquiry(state,c.id,"quiet");
    return;
  }
  if (state.chronicle.plot || state.dayIndex < desk.nextCheck || state.launch || state.hotline) return;
  desk.nextCheck = state.dayIndex + 30;
  const event = leadershipRoll(state);
  if (!event) return;
  const home = state.player.nationId;
  const eligible = Object.keys(state.nations).filter(id => id !== home && state.sovereignty[id]?.status !== "annexed");
  openInquiry(state,event.home || !eligible.length ? home : pick(state,eligible),event.fatal);
}
