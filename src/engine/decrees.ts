import { applyDecreeCabinetShock } from "./cabinet";
import { commandMenuKind } from "./ideology";

export { commandMenuKind };
import { applyEffects, nationName, pushNews } from "./state";
import type { CommandMenuKind, DecreeDef, GameState } from "./types";

const EXECUTIVE_ORDERS: DecreeDef[] = [
  {
    id: "eo_military_directive",
    menu: "executive_order",
    title: "Military directive",
    detail: "Order a readiness surge. The legislature and courts can delay or dilute the order.",
    category: "military",
    cooldownDays: 12,
    capitalCost: 5,
    treasuryCost: 8,
  },
  {
    id: "eo_emergency_mobilization",
    menu: "executive_order",
    title: "Emergency mobilization",
    detail: "Call reserves and civil defense. Approval depends on legislative backing.",
    category: "emergency",
    cooldownDays: 18,
    capitalCost: 7,
    treasuryCost: 12,
  },
  {
    id: "eo_diplomatic_ultimatum",
    menu: "executive_order",
    title: "Diplomatic ultimatum",
    detail: "Issue a formal ultimatum to the selected foreign government, subject to cabinet review.",
    category: "diplomatic",
    cooldownDays: 14,
    capitalCost: 6,
    requiresTarget: true,
  },
  {
    id: "eo_domestic_order",
    menu: "executive_order",
    title: "Domestic emergency order",
    detail: "Direct agencies to restore order after unrest or disaster. Courts may narrow the scope.",
    category: "domestic",
    cooldownDays: 10,
    capitalCost: 4,
    treasuryCost: 6,
  },
];

const DICTATOR_DECREES: DecreeDef[] = [
  {
    id: "dd_sweeping_military",
    menu: "dictator_decree",
    title: "Sweeping military order",
    detail: "Bypass staff review and place forces on an offensive footing.",
    category: "military",
    cooldownDays: 10,
    capitalCost: 4,
    treasuryCost: 10,
  },
  {
    id: "dd_diplomatic_threat",
    menu: "dictator_decree",
    title: "Diplomatic threat",
    detail: "Issue an uncompromising threat to the selected foreign government.",
    category: "diplomatic",
    cooldownDays: 12,
    capitalCost: 3,
    requiresTarget: true,
  },
  {
    id: "dd_martial_law",
    menu: "dictator_decree",
    title: "Martial law",
    detail: "Place internal security under military command and suspend ordinary legal process.",
    category: "martial",
    cooldownDays: 24,
    capitalCost: 8,
  },
  {
    id: "dd_state_media",
    menu: "dictator_decree",
    title: "State media directive",
    detail: "Bind major outlets to the official line and tighten narrative control.",
    category: "media",
    cooldownDays: 16,
    capitalCost: 5,
  },
  {
    id: "dd_purge",
    menu: "dictator_decree",
    title: "Security purge",
    detail: "Remove unreliable officers and officials. Loyalty rises; competence can fall.",
    category: "purge",
    cooldownDays: 28,
    capitalCost: 7,
  },
  {
    id: "dd_suspend_elections",
    menu: "dictator_decree",
    title: "Suspend elections",
    detail: "Cancel the electoral calendar by decree.",
    category: "elections",
    cooldownDays: 40,
    capitalCost: 8,
  },
];

export function decreesFor(state: GameState): DecreeDef[] {
  return commandMenuKind(state) === "dictator_decree" ? DICTATOR_DECREES : EXECUTIVE_ORDERS;
}

export function decreeById(decreeId: string): DecreeDef | undefined {
  return [...EXECUTIVE_ORDERS, ...DICTATOR_DECREES].find((item) => item.id === decreeId);
}

export function commandMenuLabel(kind: CommandMenuKind): string {
  return kind === "dictator_decree" ? "Dictator Decrees" : "Executive Orders";
}

export function issueDecree(state: GameState, decreeId: string, targetId?: string): string | null {
  const decree = decreeById(decreeId);
  if (!decree) return "Unknown order.";
  const menu = commandMenuKind(state);
  if (decree.menu !== menu) {
    return menu === "executive_order"
      ? "That decree requires consolidated authoritarian rule."
      : "Constitutional orders are closed under dictatorial rule.";
  }
  if ((state.player.cooldowns[decree.id] ?? 0) > 0) return "That order is still on cooldown.";
  if (state.player.politicalCapital < decree.capitalCost) return "Insufficient political capital.";
  const nation = state.nations[state.player.nationId];
  if (!nation) return "Nation missing.";
  if (decree.treasuryCost && nation.treasury < decree.treasuryCost) return "Insufficient treasury.";
  if (decree.requiresTarget) {
    if (!targetId || targetId === state.player.nationId || !state.nations[targetId]) {
      return "Select a foreign country first.";
    }
  }

  if (decree.menu === "executive_order") {
    const blocked = institutionalCheck(state, decree);
    if (blocked) return blocked;
  }

  state.player.politicalCapital -= decree.capitalCost;
  if (decree.treasuryCost) nation.treasury -= decree.treasuryCost;
  state.player.cooldowns[decree.id] = decree.cooldownDays;
  applyDecreeEffects(state, decree, targetId);
  applyDecreeCabinetShock(state, decree.menu === "dictator_decree", decree.category === "purge");
  return null;
}

function institutionalCheck(state: GameState, decree: DecreeDef): string | null {
  const nation = state.nations[state.player.nationId];
  if (!nation) return "Nation missing.";
  if (nation.legislativeSupport < 32 && nation.institutionalIndependence > 48) {
    nation.approval = clamp(nation.approval - 2);
    pushNews(state, `The legislature withholds authorization for ${decree.title.toLowerCase()}.`, "major");
    return "Legislature withheld authorization.";
  }
  if (state.player.judiciary > 72 && (decree.category === "emergency" || decree.category === "domestic")) {
    nation.approval = clamp(nation.approval - 1);
    state.player.politicalCapital = Math.max(0, state.player.politicalCapital - 1);
    pushNews(state, `Courts narrow the scope of ${decree.title.toLowerCase()}.`, "info");
  }
  return null;
}

function applyDecreeEffects(state: GameState, decree: DecreeDef, targetId?: string): void {
  const nation = state.nations[state.player.nationId];
  if (!nation) return;
  const playerId = state.player.nationId;
  const checked = decree.menu === "executive_order";
  const diluted = checked && (nation.legislativeSupport < 45 || state.player.judiciary > 65);

  switch (decree.id) {
    case "eo_military_directive":
      applyEffects(
        state,
        playerId,
        {
          military: diluted ? 2 : 4,
          worldTension: 2,
          approval: nation.legislativeSupport >= 50 ? 1 : -1,
        },
        true,
      );
      pushNews(state, "An executive military directive raises readiness.", "major");
      break;
    case "eo_emergency_mobilization":
      applyEffects(
        state,
        playerId,
        {
          military: diluted ? 3 : 5,
          economy: -2,
          stability: 2,
          approval: nation.legislativeSupport >= 48 ? 2 : -2,
          worldTension: 3,
        },
        true,
      );
      pushNews(state, "Emergency mobilization is ordered under constitutional authority.", "crisis");
      break;
    case "eo_diplomatic_ultimatum":
      applyEffects(
        state,
        playerId,
        {
          relationTarget: targetId,
          relationDelta: -12,
          worldTension: 5,
          approval: 1,
        },
        true,
      );
      pushNews(
        state,
        `${nationName(state, playerId)} issues a formal ultimatum to ${nationName(state, targetId ?? "")}.`,
        "crisis",
      );
      break;
    case "eo_domestic_order":
      applyEffects(
        state,
        playerId,
        {
          stability: diluted ? 2 : 4,
          civilLiberties: diluted ? -1 : -2,
          approval: 1,
        },
        true,
      );
      pushNews(state, "A domestic emergency order directs civil agencies.", "major");
      break;
    case "dd_sweeping_military":
      applyEffects(
        state,
        playerId,
        { military: 6, warExhaustion: 2, worldTension: 4, authoritarian: 3, civilLiberties: -2 },
        true,
      );
      if (state.player.defcon > 2) state.player.defcon = (state.player.defcon - 1) as 1 | 2 | 3 | 4 | 5;
      pushNews(state, "A sweeping military decree bypasses ordinary staff review.", "crisis");
      break;
    case "dd_diplomatic_threat":
      applyEffects(
        state,
        playerId,
        { relationTarget: targetId, relationDelta: -16, worldTension: 7, authoritarian: 2 },
        true,
      );
      pushNews(
        state,
        `${nationName(state, playerId)} issues a dictatorial threat to ${nationName(state, targetId ?? "")}.`,
        "crisis",
      );
      break;
    case "dd_martial_law":
      applyEffects(
        state,
        playerId,
        {
          stability: 5,
          civilLiberties: -8,
          institutionalIndependence: -6,
          authoritarian: 8,
          judiciary: -6,
          approval: -2,
          worldTension: 3,
        },
        true,
      );
      pushNews(state, "Martial law is proclaimed by decree.", "crisis");
      break;
    case "dd_state_media":
      applyEffects(
        state,
        playerId,
        { pressControl: 12, civilLiberties: -4, authoritarian: 5, approval: 1 },
        true,
      );
      pushNews(state, "A state media directive binds national outlets to the official line.", "major");
      break;
    case "dd_purge":
      applyEffects(
        state,
        playerId,
        { stability: -2, authoritarian: 6, legislativeSupport: 3, approval: -1 },
        true,
      );
      pushNews(state, "A security purge removes officials judged unreliable.", "crisis");
      break;
    case "dd_suspend_elections":
      applyEffects(
        state,
        playerId,
        {
          suspendElections: true,
          civilLiberties: -6,
          authoritarian: 7,
          approval: -3,
          worldTension: 3,
        },
        true,
      );
      pushNews(state, "Elections are suspended by decree.", "crisis");
      break;
    default:
      break;
  }
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
