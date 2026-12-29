import { POLICIES, POLICY_AREAS, reformCost } from "./policies";
import { legislativeCoverage } from "./press";
import { addPressure } from "./institutions";
import { BILLS } from "./data/bills";
import { commandMenuKind, nationIdeology } from "./ideology";
import { pick, randInt } from "./rng";
import { allocId, applyEffects, pushNews } from "./state";
import type { Bill, GameState, Reform } from "./types";

export function chamber(state: GameState) {
  if (commandMenuKind(state) === "dictator_decree") {
    const id = state.player.nationId;
    const mode = nationIdeology(state, id);
    if (mode === "military_junta") return "Military Council";
    if (mode === "communist_state") return id === "rus" && state.era === "coldwar" ? "Politburo" : "Central Committee";
    if (id === "rus") return "Federal Assembly";
    return "State Council";
  }
  const names: Record<string, string> = {
    usa: "Congress", gbr: "Parliament", can: "Parliament", deu: "Bundestag",
    rus: state.era === "modern" ? "Federal Assembly" : "Supreme Soviet",
    chn: "National People's Congress",
  };
  return names[state.player.nationId] ?? "Assembly";
}

export function proposePolicy(state: GameState, reform: Reform): string | null {
  if (state.legislature.pending) return "Review the pending bill before proposing another.";
  const { area, choice } = reform;
  if (!POLICY_AREAS.includes(area) || ![0, 1, 2].includes(choice)) return "Unknown policy.";
  const home = state.nations[state.player.nationId];
  if (home.policies[area] === choice) return "That policy is already in force.";
  if (state.player.cooldowns["policy_" + area]) return "This policy is under review.";
  const cost = reformCost(home);
  if (state.player.politicalCapital < cost) return "Insufficient political capital.";
  const option = POLICIES[area].choices[choice];
  state.player.politicalCapital -= cost;
  const council = commandMenuKind(state) === "dictator_decree";
  const support = Math.min(95, Math.max(51, Math.round(38 + home.legislativeSupport * 0.5 + option.support * 2)));
  state.legislature.pending = {
    id: allocId(state, "bill"), title: option.name, chamber: chamber(state), council, support,
    reform: { area, choice }, summary: option.detail, deadline: state.dayIndex + 12,
    sign: { legislativeSupport: 1 }, veto: { legislativeSupport: -3 },
  };
  state.paused = true;
  state.pendingAutoPause = `${option.name} Bill`;
  pushNews(state, `${chamber(state)} approves the ${option.name} Bill for final review.`, "major");
  return null;
}

const percentage = (n: number) => Math.min(99, Math.max(1, Math.round(n)));

function draft(state: GameState): Bill {
  const { player, legislature: desk } = state;
  const home = state.nations[player.nationId];
  const priority = home.treasury < 15 ? "finance" : state.worldTension > 70 ? "defense"
    : home.stability < 55 ? "relief" : home.economy < 50 ? "industry" : "rights";
  const pool = BILLS.flatMap(plan => {
    const [title, theme, , , era, nation] = plan;
    if ((era && era !== state.era) || (nation && nation !== player.nationId) ||
      desk.history.slice(0, 8).some(item => item.title === title)) return [];
    const weight = theme === "oddity" ? 1 : (nation ? 7 : 2) + (theme === priority ? 3 : 0);
    return Array(weight).fill(plan) as typeof BILLS;
  });
  const [title, theme, summary, effects, , , inspiration] = pick(state, pool);
  const council = commandMenuKind(state) === "dictator_decree";
  const base = 54 + (home.legislativeSupport - 50) * 0.35 + (council ? 9 : 0)
    + (theme === priority ? 6 : 0) - (theme === "oddity" ? 5 : 0);
  const support = percentage(base + randInt(state, -11, 11));
  const senate = !council && home.id === "usa" ? percentage(base + randInt(state, -10, 10)) : undefined;
  return {
    id: allocId(state, "bill"), title, theme, inspiration, summary, chamber: chamber(state),
    council, support, senate, deadline: desk.nextDay,
    sign: { ...effects, legislativeSupport: 2 }, veto: { legislativeSupport: -3, politicalCapital: council ? -2 : -4 },
  };
}

export function lobbyBill(state: GameState, id: string, stance: "support" | "oppose") {
  const bill = state.legislature.proposal;
  if (!bill || id !== bill.id || state.dayIndex >= bill.deadline) return "Debate has closed.";
  if (bill.stance) return "You have already taken a position.";
  if (state.player.politicalCapital < 5) return "Insufficient political capital.";
  state.player.politicalCapital -= 5;
  state.player.decisionsTaken++;
  bill.stance = stance;
  const shift = stance === "support" ? 9 : -9;
  bill.support = percentage(bill.support + shift);
  if (bill.senate !== undefined) bill.senate = percentage(bill.senate + shift);
  return null;
}

function record(state: GameState, bill: Bill, decision: GameState["legislature"]["history"][number]["decision"]) {
  const { history } = state.legislature;
  const vote = bill.senate === undefined ? bill.chamber + " " + bill.support + "%"
    : "House " + bill.support + "% · Senate " + bill.senate + "%";
  history.unshift({ title: bill.title, day: state.dayIndex, decision, vote });
  history.length = Math.min(12, history.length);
  return vote;
}

export function tickLegislature(state: GameState) {
  const desk = state.legislature;
  if (state.gameOver) return;
  if (desk.pending && state.dayIndex >= desk.pending.deadline) decideBill(state, desk.pending.id, "lapsed");
  if (desk.pending || state.pendingAutoPause || state.launch || state.hotline) return;
  if (desk.proposal && desk.proposal.chamber !== chamber(state)) {
    delete desk.proposal;
    desk.nextDay = state.dayIndex + 8;
    pushNews(state, "The new government has called a fresh sitting.", "major");
  }
  if (state.dayIndex < desk.nextDay) {
    if (!desk.proposal && desk.nextDay - state.dayIndex <= 8) {
      const bill = desk.proposal = draft(state);
      pushNews(state, bill.chamber + " opens debate on the " + bill.title + " Bill.", "info", "alert");
    }
    return;
  }
  // Older campaigns can reach a scheduled signing day without a floor debate.
  const bill = desk.proposal ?? draft(state);
  const vote = (support: number) => desk.proposal ? percentage(support + randInt(state, -6, 6)) : Math.max(51, support);
  bill.support = vote(bill.support);
  if (bill.senate !== undefined) bill.senate = vote(bill.senate);
  delete desk.proposal;
  const passed = Math.min(bill.support, bill.senate ?? 100) > 50;
  if (bill.stance) {
    const won = (bill.stance === "support") === passed;
    applyEffects(state, state.player.nationId, { legislativeSupport: won ? 2 : -3 }, true);
  }
  if (!passed) {
    addPressure(state, 7);
    const result = record(state, bill, "failed");
    desk.nextDay = state.dayIndex + randInt(state, 19, 31);
    pushNews(state, bill.title + " Bill defeated · " + result, "major", "alert");
    return;
  }
  bill.veto.legislativeSupport = bill.support >= 67 ? -6 : -3;
  bill.deadline = state.dayIndex + 12;
  desk.pending = bill;
  pushNews(state, bill.chamber + " sends the " + bill.title + " Bill for review.", "major", "alert");
  if (state.autoPause.bills) state.pendingAutoPause = bill.title + " Bill";
}

export function decideBill(state: GameState, id: string, decision: "signed" | "vetoed" | "lapsed") {
  const desk = state.legislature;
  const bill = desk.pending;
  if (!bill || bill.id !== id) return "That bill is no longer pending.";
  const effects = decision === "signed" ? bill.sign : decision === "vetoed" ? bill.veto : { legislativeSupport: -4, approval: -2 };
  if (decision === "signed" && (effects.treasury ?? 0) < 0 && state.nations[state.player.nationId].treasury < -(effects.treasury ?? 0)) {
    return "Insufficient funds for this bill.";
  }
  if (decision === "signed" && bill.reform) {
    const { area, choice } = bill.reform;
    state.nations[state.player.nationId].policies[area] = choice;
    state.player.cooldowns["policy_" + area] = 30;
  }
  applyEffects(state, state.player.nationId, effects, true);
  if (decision !== "lapsed") state.player.decisionsTaken++;
  addPressure(state, decision === "signed" ? -4 : 6);
  record(state, bill, decision);
  legislativeCoverage(state, bill, decision);
  desk.pending = null;
  if (!bill.reform) desk.nextDay = state.dayIndex + randInt(state, 23, 36);
  if (state.pendingAutoPause === `${bill.title} Bill`) state.pendingAutoPause = null;
  pushNews(state, `${bill.title} Bill ${decision}.`, "major");
  return null;
}
