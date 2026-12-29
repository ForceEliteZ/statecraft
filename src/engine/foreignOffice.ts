import { clamp } from "./calendar";
import { interveneInWar } from "./conflicts";
import { hasPact } from "./pacts";
import { playerTruceWith } from "./peace-conference";
import { pick, randInt } from "./rng";
import { adjustRelation, allocId, defsOf, getRelation, nationName, pushNews } from "./state";
import type { DiplomaticRequest, GameAction, GameState, Reply, RequestKind } from "./types";
import { playerInWar, warSide } from "./warSides";

const stat = (n: number) => clamp(n, 0, 100);
function log(state: GameState, message: string) {
  const office = state.foreignOffice;
  office.record.unshift("Day " + state.dayIndex + " · " + message);
  office.record.length = Math.min(office.record.length, 8);
  pushNews(state, message, "major");
}

function opposing(state: GameState, id: string) {
  return state.wars.some(w => w.active && playerInWar(state,w) && warSide(w,id) &&
    warSide(w,id) !== warSide(w,state.player.nationId));
}

function eligible(state: GameState, request: DiplomaticRequest) {
  if (opposing(state,request.from)) return false;
  if (request.warId) return state.wars.some(w => w.id === request.warId && w.active && !playerInWar(state,w));
  if (request.standoffId) return state.standoffs.some(s => s.id === request.standoffId && s.active);
  return true;
}

function generate(state: GameState): DiplomaticRequest | null {
  const home = state.player.nationId;
  const office = state.foreignOffice;
  const request = (kind: RequestKind, from: string): DiplomaticRequest => ({
    id: allocId(state, "request"), kind, from, amount: randInt(state,9,18), due: state.dayIndex + 12,
  });
  const war = state.wars.find(w => w.active && !w.requestSent && !playerInWar(state,w) && w.days >= 1 && w.days < 45);
  if (war && office.recent[0] !== "war") {
    const friends = [war.defenderId,war.attackerId].filter(id => !opposing(state,id))
      .sort((a,b) => getRelation(state,home,b) - getRelation(state,home,a));
    if (friends.length) {
      war.requestSent = true;
      const from = friends[0];
      return { ...request("war", from), warId: war.id, against: from === war.attackerId ? war.defenderId : war.attackerId };
    }
  }
  const available = Object.values(state.nations).filter(n => n.id !== home && !opposing(state,n.id));
  if (!available.length) return null;
  const friendly = available.filter(n => getRelation(state,home,n.id) >= 0);
  const pool = friendly.length ? friendly : available;
  const tense = state.standoffs.filter(s => s.active && s.aggressorId !== home && s.targetId !== home && !opposing(state,s.targetId));
  const kinds: RequestKind[] = ["trade","summit","exchange","equipment","energy","border","debt","relief"];
  if (tense.length) kinds.push("mediation","mediation");
  const kind = pick(state,kinds.filter(k => !office.recent.includes(k)));
  if (kind === "mediation") {
    const s = pick(state,tense);
    return { ...request(kind,s.targetId), against: s.aggressorId, standoffId:s.id };
  }
  const candidates = [...pool];
  if (kind === "debt") candidates.sort((a,b) => a.treasury - b.treasury);
  if (kind === "relief") candidates.sort((a,b) => a.stability - b.stability);
  if (kind === "equipment") candidates.sort((a,b) => a.military - b.military);
  if (kind === "border") {
    const defs = defsOf(state);
    const regional = available.filter(n => defs[n.id].region === defs[home].region);
    if (regional.length) return request(kind,pick(state,regional).id);
  }
  return request(kind, pick(state, ["debt","relief","equipment"].includes(kind) ? candidates.slice(0,5) : pool).id);
}

export function tickForeignOffice(state: GameState) {
  if (state.gameOver) return;
  const office = state.foreignOffice;
  for (const loan of office.loans.filter(l => l.due <= state.dayIndex)) {
    const debtor = state.nations[loan.borrower];
    const paid = Math.min(loan.amount, Math.max(0, Math.floor(debtor.treasury)));
    debtor.treasury -= paid;
    state.nations[loan.lender].treasury += paid;
    adjustRelation(state,loan.borrower,loan.lender,paid === loan.amount ? 3 : -8);
    log(state,nationName(state,loan.borrower) + " repaid " + paid + " of " + loan.amount +
      " to " + nationName(state,loan.lender) + (paid < loan.amount ? ". The balance was written off." : "."));
  }
  office.loans = office.loans.filter(l => l.due > state.dayIndex);
  const pending = office.pending;
  if (pending && (!eligible(state,pending) || state.dayIndex >= pending.due)) {
    const expired = eligible(state,pending);
    if (expired) adjustRelation(state,state.player.nationId,pending.from,-3);
    log(state,nationName(state,pending.from) + (expired ? " received no reply. Relations −3." : " withdrew its request."));
    office.pending = null;
  }
  if (office.pending || state.dayIndex < office.nextDay || state.launch || state.hotline) return;
  const next = generate(state);
  if (!next) return;
  office.pending = next;
  office.recent = [next.kind,...office.recent].slice(0,3);
  office.nextDay = state.dayIndex + randInt(state,15,26);
  pushNews(state,nationName(state,next.from) + " requests talks. " + requestText(state,next).title, "major");
  if (state.autoPause.diplomacy && !state.pendingAutoPause) state.pendingAutoPause = "Diplomatic request";
}

export function requestText(state: GameState, r: DiplomaticRequest) {
  const against = r.against && nationName(state,r.against);
  const money = r.amount;
  const options: Record<RequestKind,[string,string,string,string]> = {
    war: ["Call to arms", "We are fighting " + against + ". Will you enter the conflict on our side?",
      "Join against " + against + " · Tension +8", "Send equipment · " + money + " treasury"],
    debt: ["Debt relief", "A bond payment is due. Lend us " + money + " for 45 days. A shortfall at maturity will be written off.",
      "Lend " + money + " · " + (money + 2) + " due", "Grant " + Math.ceil(money / 2) + " outright"],
    relief: ["Disaster appeal", "A storm has cut off rural settlements. We need money for shelter and repairs.",
      "Fund relief · " + money + " treasury", "Coordinate donors · 3 capital"],
    equipment: ["Military assistance", "Our defense reserves are depleted. Can you help us replace aging equipment?",
      "Supply equipment · " + money + " treasury", "Send instructors · 3 capital"],
    trade: ["Customs agreement", "Our exporters propose reciprocal inspections to shorten cargo queues.",
      "Open lanes · 5 capital · Economy +3", "Pilot one lane · 3 capital · Economy +1"],
    summit: ["Bilateral summit", "Our leaders could meet privately before the next round of international talks.",
      "Host summit · 5 capital · Tension −5", "Ministerial call · 3 capital · Tension −2"],
    border: ["Border talks", "A dispute over entry permits has stranded families at regional checkpoints.",
      "Recognize permits · 5 capital · Stability +2", "Temporary visas · 3 capital"],
    exchange: ["Academic exchange", "We propose scholarships and joint research between our universities.",
      "Fund scholarships · " + money + " treasury · Economy +2", "Exchange lecturers · 3 capital"],
    mediation: ["Request for mediation", "Tensions with " + against + " are rising. Can you arrange negotiations?",
      "Broker talks · 5 capital · Pressure −30", "Send observer · 3 capital · Pressure −10"],
    energy: ["Fuel shortage", "Our power stations are running short of fuel. We need emergency imports.",
      "Finance shipments · " + money + " treasury", "Share reserves · 3 capital · Economy −1"],
  };
  const [title,body,accept,limited] = options[r.kind];
  return { title,body,accept,limited,decline: "Decline · Relations −5" };
}

function costs(r: DiplomaticRequest, limited: boolean) {
  if (limited && r.kind === "debt") return [Math.ceil(r.amount / 2),0];
  if (r.kind === "war") return [limited ? r.amount : 0,0];
  if (limited) return [0,3];
  return ["trade","summit","border","mediation"].includes(r.kind) ? [0,5] : [r.amount,0];
}

export function replyBlock(state: GameState, r: DiplomaticRequest, reply: Reply) {
  if (!eligible(state,r) || state.dayIndex >= r.due) return "Request closed";
  if (reply === "decline") return null;
  if (reply === "accept" && r.kind === "war" && r.against && playerTruceWith(state,r.against)) return "Truce in force";
  const [funds,capital] = costs(r,reply === "limited");
  if (funds && state.nations[state.player.nationId].treasury < funds) return "Insufficient treasury";
  if (capital && state.player.politicalCapital < capital) return "Insufficient capital";
  return null;
}

function supply(state: GameState, target: string, strength: number) {
  const nation = state.nations[target];
  nation.military = stat(nation.military + strength);
  for (const unit of state.units) {
    if (unit.ownerId === target && unit.type !== "nuclear") unit.strength = stat(unit.strength + strength);
  }
}

export function answerRequest(state: GameState, id: string, reply: Reply) {
  const office = state.foreignOffice;
  const r = office.pending;
  if (!r || r.id !== id) return "That request is no longer pending.";
  const blocked = replyBlock(state,r,reply);
  if (blocked) return blocked;
  const home = state.player.nationId, local = state.nations[home], other = state.nations[r.from];
  const limited = reply === "limited";
  if (reply !== "decline") {
    const [funds,capital] = costs(r,limited);
    local.treasury -= funds;
    state.player.politicalCapital -= capital;
    switch (r.kind) {
      case "war":
        if (limited) supply(state,r.from,7);
        else {
          const war = state.wars.find(w => w.id === r.warId)!;
          const error = interveneInWar(state,war.id,war.attackerId === r.from ? "attacker" : "defender");
          if (error) return error;
          state.paused = true;
          state.pendingAutoPause = "War intervention";
        }
        break;
      case "equipment": supply(state,r.from,limited ? 3 : 7); break;
      case "debt":
        other.treasury += funds;
        if (!limited) office.loans.push({ borrower:r.from, lender:home, due:state.dayIndex + 45, amount:funds + 2 });
        break;
      case "relief": other.treasury += funds; other.stability = stat(other.stability + (limited ? 3 : 8)); break;
      case "trade": local.economy = stat(local.economy + (limited ? 1 : 3)); other.economy = stat(other.economy + 2); break;
      case "border": if (!limited) local.stability = stat(local.stability + 2); break;
      case "exchange": if (!limited) local.economy = stat(local.economy + 2); break;
      case "summit": state.worldTension = stat(state.worldTension - (limited ? 2 : 5)); break;
      case "mediation": {
        const dispute = state.standoffs.find(s => s.id === r.standoffId)!;
        dispute.intensity = Math.max(0,dispute.intensity - (limited ? 10 : 30));
        if (dispute.intensity < 16) dispute.active = false;
        break;
      }
      case "energy":
        other.economy = stat(other.economy + (limited ? 2 : 5));
        if (limited) local.economy = stat(local.economy - 1);
    }
  }
  adjustRelation(state,home,r.from,reply === "decline" ? -5 : limited ? 4 : 9);
  log(state,nationName(state,r.from) + " · " + requestText(state,r)[reply]);
  office.pending = null;
  return null;
}

export function askSupport(state: GameState, action: Extract<GameAction,{type:"ask_support"}>) {
  const { targetId:id, kind, warId } = action;
  const home = state.player.nationId, other = state.nations[id];
  const key = "assistance-" + id;
  if (!other || id === home || opposing(state,id)) return "No diplomatic channel.";
  if (state.player.cooldowns[key]) return "This government recently considered a request.";
  if (state.player.politicalCapital < 4) return "Insufficient capital.";
  const war = state.wars.find(w => w.active && w.id === warId && playerInWar(state,w));
  if (kind === "war" && (!war || warSide(war,id))) return "Choose an uninvolved country.";
  const relation = getRelation(state,home,id);
  const ally = hasPact(state,home,id,"alliance");
  state.player.politicalCapital -= 4;
  state.player.cooldowns[key] = 45;
  const friendly = ally || relation >= (kind === "war" ? 55 : 30);
  let accepted = false;
  if (friendly && kind === "loan" && other.treasury >= 25) {
    other.treasury -= 15;
    state.nations[home].treasury += 15;
    state.foreignOffice.loans.push({borrower:home,lender:id,due:state.dayIndex + 45,amount:17});
    accepted = true;
  } else if (friendly && kind === "equipment" && other.military >= 38) {
    other.military -= 4;
    supply(state,home,4);
    accepted = true;
  } else if (friendly && kind === "war" && war && other.warExhaustion < 55) {
    const side = warSide(war,home);
    const opponent = side === "attacker" ? war.defenderId : war.attackerId;
    if (getRelation(state,id,opponent) < relation && !hasPact(state,id,opponent)) {
      (side === "attacker" ? war.attackerAllies : war.defenderAllies).push(id);
      (war.expeditionary ??= []).push(id);
      adjustRelation(state,id,opponent,-20);
      state.worldTension = stat(state.worldTension + 4);
      accepted = true;
    }
  }
  log(state,nationName(state,id) + (accepted ? " accepted" : " declined") + " your request for " +
    (kind === "war" ? "war support." : kind === "equipment" ? "military aid." : "a loan."));
  return null;
}
