import { nationDefMap } from "./data/nations";
import { isDemocraticIdeology, nationIdeology } from "./ideology";
import { chance } from "./rng";
import { adjustRelation, allocId, getRelation, nationName, pushNews } from "./state";
import type {
  DiplomaticAct,
  DiplomaticResponseKind,
  GameState,
  LegalDoctrine,
} from "./types";

export interface LegalProfile {
  nationId: string;
  doctrine: LegalDoctrine;
  label: string;
  constraints: string[];
  prefersMultilateral: boolean;
  humanitarianWeight: number;
  sanctionWillingness: number;
  militaryEscalation: number;
  mediationWeight: number;
}

const DOCTRINE_LABEL: Record<LegalDoctrine, string> = {
  constitutional_war_powers: "Constitutional war-powers limits",
  neutrality_humanitarian: "Neutrality and humanitarian law",
  interventionist: "Interventionist doctrine",
  autocratic_decree: "Autocratic decree authority",
  collective_defense: "Collective-defense obligation",
};

export function doctrineLabel(doctrine: LegalDoctrine): string {
  return DOCTRINE_LABEL[doctrine];
}

export function legalProfileFor(state: GameState, nationId: string): LegalProfile {
  const def = nationDefMap(state.era)[nationId];
  const ideology = nationIdeology(state, nationId);
  const liberties = state.nations[nationId]?.civilLiberties ?? def?.start.civilLiberties ?? 50;
  const independence = state.nations[nationId]?.institutionalIndependence ?? def?.start.institutionalIndependence ?? 50;
  const bloc = def?.bloc ?? "";
  const gov = (def?.government ?? "").toLowerCase();

  if (nationId === "irl" || (state.era === "coldwar" && (nationId === "swe" || nationId === "fin" || nationId === "yug"))) {
    return profile(nationId, "neutrality_humanitarian", [
      "Armed intervention abroad is barred except for UN-mandated humanitarian missions.",
      "Sanctions require a multilateral or UN legal basis.",
      "The government prefers mediation, aid, and formal protest.",
    ], true, 0.9, 0.35, 0.08, 0.85);
  }
  if (nationId === "can") {
    return profile(nationId, "neutrality_humanitarian", [
      "Peacekeeping and UN authorization are the preferred legal path.",
      "Unilateral war is politically costly without allied or UN cover.",
      "Sanctions are used with NATO or Commonwealth partners.",
    ], true, 0.82, 0.62, 0.22, 0.78);
  }
  if (nationId === "deu") {
    return profile(nationId, "constitutional_war_powers", [
      "The Basic Law tightly limits offensive deployments.",
      "Force requires parliamentary consent and usually a UN or NATO mandate.",
      "Berlin prefers sanctions, diplomacy, and humanitarian aid.",
    ], true, 0.8, 0.58, 0.16, 0.7);
  }
  if (nationId === "usa" || nationId === "gbr") {
    return profile(nationId, "constitutional_war_powers", [
      nationId === "usa"
        ? "War powers sit with Congress; weak legislative support slows military escalation."
        : "Cabinet and Parliament constrain open-ended war without allied backing.",
      "Sanctions and alliance diplomacy can move faster than a declaration of war.",
      "A UN mandate is useful but not always required for allies.",
    ], true, 0.55, 0.78, 0.48, 0.42);
  }
  if (nationId === "fra") {
    return profile(nationId, "interventionist", [
      "The executive can deploy rapidly, especially in former spheres of influence.",
      "Paris still prefers a UN or European legal cover when the Council is usable.",
      "Independent nuclear and diplomatic doctrine keeps France willing to abstain or veto.",
    ], false, 0.48, 0.6, 0.62, 0.4);
  }
  if (nationId === "rus" || nationId === "chn" || ideology === "communist_state" || ideology === "military_junta") {
    return profile(nationId, "autocratic_decree", [
      "The leadership can decree sanctions, protests, or force without a free legislature.",
      "Sovereignty claims override most humanitarian arguments.",
      "The UN is treated as a veto forum and a propaganda stage.",
    ], false, 0.18, 0.7, 0.78, 0.18);
  }
  if (
    ideology === "nationalist_autocracy" ||
    liberties < 28 ||
    independence < 28 ||
    gov.includes("absolute monarchy") ||
    gov.includes("theocratic") ||
    gov.includes("authoritarian") ||
    gov === "monarchy"
  ) {
    return profile(nationId, "autocratic_decree", [
      "Emergency decree authority lets the regime act without institutional checks.",
      "Domestic prestige often outweighs international legal process.",
    ], false, 0.22, 0.66, 0.7, 0.2);
  }
  if (bloc.includes("NATO") || bloc.includes("Warsaw")) {
    return profile(nationId, "collective_defense", [
      "Alliance commitments shape whether the government sanctions, condemns, or fights.",
      "Unilateral war is rare; bloc discipline is the legal and political default.",
    ], true, 0.45, 0.7, 0.5, 0.35);
  }
  if (gov.includes("neutral") || bloc === "Neutral" || bloc === "Non-Aligned") {
    return profile(nationId, "neutrality_humanitarian", [
      "Neutrality law limits military alignment.",
      "Humanitarian aid and UN channels are the lawful default.",
    ], true, 0.75, 0.4, 0.12, 0.72);
  }
  if (isDemocraticIdeology(ideology)) {
    return profile(nationId, "constitutional_war_powers", [
      "Legislative consent and public law constrain the use of force.",
      "Sanctions and condemnation are easier than a declaration of war.",
    ], true, 0.6, 0.55, 0.28, 0.55);
  }
  return profile(nationId, "interventionist", [
    "The executive has wide room to sanction, protest, or escalate.",
    "Legal process is thinner than in constitutional democracies.",
  ], false, 0.35, 0.58, 0.55, 0.3);
}

function profile(
  nationId: string,
  doctrine: LegalDoctrine,
  constraints: string[],
  prefersMultilateral: boolean,
  humanitarianWeight: number,
  sanctionWillingness: number,
  militaryEscalation: number,
  mediationWeight: number,
): LegalProfile {
  return {
    nationId,
    doctrine,
    label: DOCTRINE_LABEL[doctrine],
    constraints,
    prefersMultilateral,
    humanitarianWeight,
    sanctionWillingness,
    militaryEscalation,
    mediationWeight,
  };
}

export function recordDiplomaticAct(
  state: GameState,
  actorId: string,
  targetId: string,
  kind: DiplomaticResponseKind,
  summary: string,
): DiplomaticAct {
  const act: DiplomaticAct = {
    id: allocId(state, "diplo"),
    date: { ...state.date },
    actorId,
    targetId,
    kind,
    summary,
    doctrine: legalProfileFor(state, actorId).doctrine,
  };
  state.diplomaticActs.unshift(act);
  if (state.diplomaticActs.length > 48) state.diplomaticActs.length = 48;
  return act;
}

export function recentActsFor(state: GameState, nationId: string): DiplomaticAct[] {
  return (state.diplomaticActs ?? []).filter((act) => act.actorId === nationId || act.targetId === nationId).slice(0, 6);
}

function cooldownKey(nationId: string, eventKey: string): string {
  return `${nationId}:${eventKey}`;
}

function cooled(state: GameState, nationId: string, eventKey: string): boolean {
  return (state.aiResponseCooldowns[cooldownKey(nationId, eventKey)] ?? 0) > 0;
}

function setCooldown(state: GameState, nationId: string, eventKey: string, days: number): void {
  state.aiResponseCooldowns[cooldownKey(nationId, eventKey)] = days;
}

function applyAiSanction(state: GameState, actorId: string, targetId: string, multilateral: boolean): void {
  state.sanctions[actorId] ??= [];
  if (state.sanctions[actorId].includes(targetId)) return;
  state.sanctions[actorId].push(targetId);
  adjustRelation(state, actorId, targetId, multilateral ? -8 : -11);
  const target = state.nations[targetId];
  if (target) target.economy = Math.max(0, target.economy - (multilateral ? 1.6 : 1.1));
  state.worldTension = Math.min(100, state.worldTension + 1);
  const summary = multilateral
    ? `${nationName(state, actorId)} joins a multilateral sanctions package against ${nationName(state, targetId)}.`
    : `${nationName(state, actorId)} imposes unilateral sanctions on ${nationName(state, targetId)}.`;
  recordDiplomaticAct(state, actorId, targetId, "sanction", summary);
  pushNews(state, summary, "major");
}

function applyCondemn(state: GameState, actorId: string, targetId: string, protest: boolean): void {
  adjustRelation(state, actorId, targetId, protest ? -5 : -8);
  const summary = protest
    ? `${nationName(state, actorId)} lodges a formal diplomatic protest with ${nationName(state, targetId)}.`
    : `${nationName(state, actorId)} formally condemns ${nationName(state, targetId)}.`;
  recordDiplomaticAct(state, actorId, targetId, protest ? "protest" : "condemn", summary);
  pushNews(state, summary, "major");
}

function applyAid(state: GameState, actorId: string, targetId: string): void {
  const actor = state.nations[actorId];
  const target = state.nations[targetId];
  if (!actor || !target || actor.treasury < 6) return;
  actor.treasury = Math.max(0, actor.treasury - 6);
  target.stability = Math.min(100, target.stability + 1.4);
  target.economy = Math.min(100, target.economy + 0.6);
  adjustRelation(state, actorId, targetId, 6);
  const summary = `${nationName(state, actorId)} sends humanitarian and financial aid to ${nationName(state, targetId)}.`;
  recordDiplomaticAct(state, actorId, targetId, "aid", summary);
  pushNews(state, summary, "info");
}

function applyMediate(state: GameState, actorId: string, warId: string): void {
  const war = state.wars.find((item) => item.id === warId && item.active);
  if (!war) return;
  war.intensity = Math.max(8, war.intensity - 7);
  state.worldTension = Math.max(0, state.worldTension - 1.5);
  adjustRelation(state, actorId, war.attackerId, 2);
  adjustRelation(state, actorId, war.defenderId, 2);
  const summary = `${nationName(state, actorId)} offers mediation and a ceasefire channel between ${nationName(state, war.attackerId)} and ${nationName(state, war.defenderId)}.`;
  recordDiplomaticAct(state, actorId, war.defenderId, "mediate", summary);
  pushNews(state, summary, "major");
}

function applyEscalate(state: GameState, actorId: string, warId: string, side: "attacker" | "defender"): void {
  const war = state.wars.find((item) => item.id === warId && item.active);
  if (!war) return;
  if (war.attackerId === actorId || war.defenderId === actorId) return;
  war.attackerAllies ??= [];
  war.defenderAllies ??= [];
  if (war.attackerAllies.includes(actorId) || war.defenderAllies.includes(actorId)) return;
  if (side === "attacker") war.attackerAllies.push(actorId);
  else war.defenderAllies.push(actorId);
  const allyId = side === "attacker" ? war.attackerId : war.defenderId;
  const opponentId = side === "attacker" ? war.defenderId : war.attackerId;
  adjustRelation(state, actorId, allyId, 8);
  adjustRelation(state, actorId, opponentId, -14);
  state.worldTension = Math.min(100, state.worldTension + 4);
  const nation = state.nations[actorId];
  if (nation) nation.warExhaustion = Math.min(100, nation.warExhaustion + 3);
  const summary = `${nationName(state, actorId)} escalates militarily, entering the war beside ${nationName(state, allyId)}.`;
  recordDiplomaticAct(state, actorId, opponentId, "escalate", summary);
  pushNews(state, summary, "crisis");
}

export type ChosenResponse = "sanction" | "condemn" | "protest" | "mediate" | "aid" | "escalate" | "none";

export function chooseDiplomaticResponse(
  state: GameState,
  actorId: string,
  event: { kind: "war" | "standoff" | "crisis"; aggressorId: string; victimId: string; intensity: number },
): ChosenResponse {
  if (actorId === event.aggressorId || actorId === event.victimId) return "none";
  const profile = legalProfileFor(state, actorId);
  const relAggressor = getRelation(state, actorId, event.aggressorId);
  const relVictim = getRelation(state, actorId, event.victimId);
  const legislative = state.nations[actorId]?.legislativeSupport ?? 50;

  if (relAggressor >= 45 && relVictim < 10) {
    if (profile.militaryEscalation >= 0.6 && event.kind === "war" && relAggressor >= 55) return "escalate";
    return "none";
  }

  if (profile.doctrine === "neutrality_humanitarian") {
    if (event.kind === "war" && profile.mediationWeight > 0.7) return "mediate";
    if (relVictim > 0) return "aid";
    return "protest";
  }

  if (profile.doctrine === "constitutional_war_powers") {
    if (event.intensity >= 55 && relVictim >= 20 && profile.sanctionWillingness > 0.5) return "sanction";
    if (profile.mediationWeight > 0.6 && event.kind !== "crisis") return "mediate";
    if (legislative < 40 && event.kind === "war") return "condemn";
    if (relVictim >= 35 && profile.militaryEscalation >= 0.45 && event.intensity >= 70) return "escalate";
    return relAggressor < -10 ? "condemn" : "protest";
  }

  if (profile.doctrine === "collective_defense") {
    if (relVictim >= 40 && event.kind === "war" && profile.militaryEscalation >= 0.48) return "escalate";
    if (relVictim >= 15) return "sanction";
    return "condemn";
  }

  if (profile.doctrine === "autocratic_decree") {
    if (relVictim >= 30 && event.kind === "war") return "escalate";
    if (relAggressor <= -25) return "sanction";
    if (relAggressor >= 25) return "none";
    return "protest";
  }

  if (profile.humanitarianWeight > 0.5 && relVictim > 10) return "aid";
  if (profile.sanctionWillingness > 0.55 && relAggressor < 0) return "sanction";
  return "condemn";
}

function respondToEvent(
  state: GameState,
  actorId: string,
  eventKey: string,
  event: { kind: "war" | "standoff" | "crisis"; aggressorId: string; victimId: string; intensity: number; warId?: string },
): void {
  if (actorId === state.player.nationId) return;
  if (cooled(state, actorId, eventKey)) return;
  const choice = chooseDiplomaticResponse(state, actorId, event);
  if (choice === "none") {
    setCooldown(state, actorId, eventKey, 6);
    return;
  }
  const profile = legalProfileFor(state, actorId);
  if (choice === "sanction") applyAiSanction(state, actorId, event.aggressorId, profile.prefersMultilateral);
  if (choice === "condemn") applyCondemn(state, actorId, event.aggressorId, false);
  if (choice === "protest") applyCondemn(state, actorId, event.aggressorId, true);
  if (choice === "aid") applyAid(state, actorId, event.victimId);
  if (choice === "mediate" && event.warId) applyMediate(state, actorId, event.warId);
  if (choice === "escalate" && event.warId) {
    const relVictim = getRelation(state, actorId, event.victimId);
    const relAggressor = getRelation(state, actorId, event.aggressorId);
    applyEscalate(state, actorId, event.warId, relVictim >= relAggressor ? "defender" : "attacker");
  }
  const nation = state.nations[actorId];
  if (nation) nation.intention = intentionFor(choice);
  setCooldown(state, actorId, eventKey, 8);
}

function intentionFor(choice: ChosenResponse): string {
  if (choice === "sanction") return "Press a sanctions campaign";
  if (choice === "mediate") return "Broker a ceasefire";
  if (choice === "aid") return "Organize humanitarian relief";
  if (choice === "escalate") return "Prepare military intervention";
  if (choice === "condemn") return "Lead a diplomatic condemnation";
  if (choice === "protest") return "File a formal protest";
  return "Maintain position";
}

export function tickAiDiplomacy(state: GameState): void {
  state.diplomaticActs ??= [];
  state.aiResponseCooldowns ??= {};
  for (const key of Object.keys(state.aiResponseCooldowns)) {
    const left = (state.aiResponseCooldowns[key] ?? 0) - 1;
    if (left <= 0) delete state.aiResponseCooldowns[key];
    else state.aiResponseCooldowns[key] = left;
  }

  const actors = Object.keys(state.nations).filter((id) => id !== state.player.nationId);
  for (const war of state.wars.filter((item) => item.active)) {
    for (const actorId of actors) {
      if (!chance(state, war.days <= 2 ? 0.55 : 0.12)) continue;
      respondToEvent(state, actorId, `war:${war.id}`, {
        kind: "war",
        aggressorId: war.attackerId,
        victimId: war.defenderId,
        intensity: war.intensity,
        warId: war.id,
      });
    }
  }
  for (const standoff of state.standoffs.filter((item) => item.active && item.intensity >= 40)) {
    for (const actorId of actors) {
      if (!chance(state, 0.08)) continue;
      respondToEvent(state, actorId, `standoff:${standoff.id}`, {
        kind: "standoff",
        aggressorId: standoff.aggressorId,
        victimId: standoff.targetId,
        intensity: standoff.intensity,
      });
    }
  }
  for (const crisis of state.crises.filter((item) => !item.resolved && item.scope === "international" && !item.civilian && item.severity >= 4)) {
    const counterpart = crisis.counterpartId ?? crisis.nationId;
    for (const actorId of actors) {
      if (!chance(state, 0.06)) continue;
      respondToEvent(state, actorId, `crisis:${crisis.id}`, {
        kind: "crisis",
        aggressorId: counterpart,
        victimId: crisis.nationId,
        intensity: crisis.severity * 16,
      });
    }
  }
}

export function forceAiResponse(
  state: GameState,
  actorId: string,
  event: { kind: "war" | "standoff" | "crisis"; aggressorId: string; victimId: string; intensity: number; warId?: string },
): ChosenResponse {
  const choice = chooseDiplomaticResponse(state, actorId, event);
  respondToEvent(state, actorId, `forced:${event.kind}:${event.aggressorId}:${event.victimId}`, event);
  return choice;
}
