import { applyEffects, pushNews } from "./state";
import { beginIdeologyTransition, nationIdeology } from "./ideology";
import type { Era, FocusNode, GameState, PlayableId } from "./types";

const SHARED_OPENERS: FocusNode[] = [
  {
    id: "civil_continuity",
    title: "Civil continuity planning",
    detail: "Stand up shelters, hospitals, and continuity staff over two weeks.",
    weeks: 2,
    branch: "State",
    prerequisites: [],
    effects: { stability: 3, treasury: -6, approval: 1 },
  },
  {
    id: "treasury_review",
    title: "Treasury review",
    detail: "Audit wartime accounts and free a modest reserve.",
    weeks: 2,
    branch: "State",
    prerequisites: [],
    effects: { treasury: 10, economy: 1 },
  },
];

function constitutionalBranch(nationLabel: string): FocusNode[] {
  return [
    {
      id: "constitutional_mandate",
      title: "Renew the constitutional mandate",
      detail: `Bind ${nationLabel} emergency powers to legislative oversight.`,
      weeks: 4,
      branch: "Regime",
      prerequisites: ["civil_continuity"],
      exclusiveWith: ["emergency_chancellery"],
      effects: { institutionalIndependence: 6, civilLiberties: 4, parliament: 5, authoritarian: -6, approval: 2 },
      ideologyTarget: "liberal_democracy",
    },
    {
      id: "emergency_chancellery",
      title: "Emergency executive authority",
      detail: "Concentrate crisis command in the executive and thin institutional checks.",
      weeks: 4,
      branch: "Regime",
      prerequisites: ["civil_continuity"],
      exclusiveWith: ["constitutional_mandate"],
      effects: { authoritarian: 10, parliament: -6, judiciary: -4, stability: 2, civilLiberties: -4 },
    },
    {
      id: "party_state_path",
      title: "Party-state consolidation",
      detail: "Fold competing institutions into a single ruling apparatus.",
      weeks: 5,
      branch: "Regime",
      prerequisites: ["emergency_chancellery"],
      exclusiveWith: ["junta_path", "national_revival"],
      effects: { authoritarian: 12, pressControl: 8, legislativeSupport: 6, civilLiberties: -6 },
      ideologyTarget: "communist_state",
    },
    {
      id: "junta_path",
      title: "Military directorate",
      detail: "Place the security council above civilian ministries.",
      weeks: 5,
      branch: "Regime",
      prerequisites: ["emergency_chancellery"],
      exclusiveWith: ["party_state_path", "national_revival"],
      effects: { military: 6, authoritarian: 12, institutionalIndependence: -8, civilLiberties: -5 },
      ideologyTarget: "military_junta",
    },
    {
      id: "national_revival",
      title: "National revival program",
      detail: "Recast the state around a nationalist executive and a managed public sphere.",
      weeks: 5,
      branch: "Regime",
      prerequisites: ["emergency_chancellery"],
      exclusiveWith: ["party_state_path", "junta_path"],
      effects: { approval: 3, authoritarian: 11, pressControl: 6, worldTension: 2 },
      ideologyTarget: "nationalist_autocracy",
    },
  ];
}

function militaryBranch(): FocusNode[] {
  return [
    {
      id: "force_modernization",
      title: "Force modernization",
      detail: "Refit formations and raise readiness over four weeks.",
      weeks: 4,
      branch: "Military",
      prerequisites: ["treasury_review"],
      effects: { military: 5, treasury: -14, warExhaustion: -2 },
    },
    {
      id: "strategic_alert_drill",
      title: "Strategic alert drill",
      detail: "Exercise command posts and nuclear custodians without a public crisis.",
      weeks: 3,
      branch: "Military",
      prerequisites: ["force_modernization"],
      effects: { military: 3, worldTension: 2 },
    },
  ];
}

function diplomaticBranch(partnerHint: string): FocusNode[] {
  return [
    {
      id: "alliance_consult",
      title: "Alliance consultation",
      detail: `Coordinate with ${partnerHint} and reassure partners.`,
      weeks: 3,
      branch: "Diplomacy",
      prerequisites: ["civil_continuity"],
      exclusiveWith: ["independent_course"],
      effects: { politicalCapital: 6, worldTension: -2, approval: 1 },
    },
    {
      id: "independent_course",
      title: "Independent course",
      detail: "Loosen bloc discipline and court non-aligned partners.",
      weeks: 3,
      branch: "Diplomacy",
      prerequisites: ["treasury_review"],
      exclusiveWith: ["alliance_consult"],
      effects: { politicalCapital: 4, worldTension: 1 },
    },
  ];
}

const NATION_FLAVOR: Record<PlayableId, { label: string; partner: string; unique: FocusNode[] }> = {
  usa: {
    label: "Washington",
    partner: "NATO capitals",
    unique: [
      {
        id: "usa_arsenal",
        title: "Arsenal of democracy",
        detail: "Expand industrial surge capacity for allied supply.",
        weeks: 4,
        branch: "National",
        prerequisites: ["force_modernization"],
        effects: { economy: 3, military: 3, treasury: -12 },
      },
    ],
  },
  gbr: {
    label: "Whitehall",
    partner: "Washington and Ottawa",
    unique: [
      {
        id: "gbr_commonwealth",
        title: "Commonwealth staff talks",
        detail: "Rebuild overseas staff links and diplomatic reach.",
        weeks: 3,
        branch: "National",
        prerequisites: ["alliance_consult"],
        effects: { politicalCapital: 5, approval: 1 },
      },
    ],
  },
  rus: {
    label: "the Kremlin",
    partner: "aligned capitals",
    unique: [
      {
        id: "rus_depth",
        title: "Strategic depth program",
        detail: "Harden interior lines and reserve formations.",
        weeks: 4,
        branch: "National",
        prerequisites: ["force_modernization"],
        effects: { military: 4, stability: 2, treasury: -10 },
      },
    ],
  },
  can: {
    label: "Ottawa",
    partner: "Washington and London",
    unique: [
      {
        id: "can_arctic",
        title: "Northern watch",
        detail: "Extend surveillance and logistics across the Arctic approaches.",
        weeks: 3,
        branch: "National",
        prerequisites: ["civil_continuity"],
        effects: { military: 2, stability: 2, treasury: -8 },
      },
    ],
  },
  chn: {
    label: "Zhongnanhai",
    partner: "regional partners",
    unique: [
      {
        id: "chn_industry",
        title: "Heavy industry drive",
        detail: "Direct plants toward strategic output.",
        weeks: 4,
        branch: "National",
        prerequisites: ["treasury_review"],
        effects: { economy: 3, military: 2, treasury: -10 },
      },
    ],
  },
  deu: {
    label: "the chancellery",
    partner: "NATO staffs",
    unique: [
      {
        id: "deu_frontline",
        title: "Frontline logistics",
        detail: "Harden depots, rail, and civil defense along the central front.",
        weeks: 4,
        branch: "National",
        prerequisites: ["force_modernization"],
        effects: { military: 3, stability: 2, treasury: -9 },
      },
    ],
  },
};

export function focusTreeFor(era: Era, nationId: string): FocusNode[] {
  const flavor = NATION_FLAVOR[nationId as PlayableId] ?? {
    label: "the capital",
    partner: "neighboring governments",
    unique: [],
  };
  const eraNote: FocusNode = {
    id: era === "coldwar" ? "bloc_discipline" : "multipolar_posture",
    title: era === "coldwar" ? "Bloc discipline" : "Multipolar posture",
    detail:
      era === "coldwar"
        ? "Align ministries with the logic of a bipolar contest."
        : "Prepare ministries for sanctions, drones, and shifting partners.",
    weeks: 3,
    branch: "National",
    prerequisites: ["alliance_consult"],
    effects: era === "coldwar" ? { stability: 2, worldTension: 1 } : { economy: 2, politicalCapital: 3 },
  };
  return [
    ...SHARED_OPENERS,
    ...constitutionalBranch(flavor.label),
    ...militaryBranch(),
    ...diplomaticBranch(flavor.partner),
    eraNote,
    ...flavor.unique,
  ];
}

export function initFocus(state: GameState): void {
  state.player.focus ??= { activeFocusId: null, daysRemaining: 0, completed: [] };
  state.player.focus.completed ??= [];
}

export function focusById(state: GameState, focusId: string): FocusNode | undefined {
  return focusTreeFor(state.era, state.player.nationId).find((node) => node.id === focusId);
}

export function focusStatus(
  state: GameState,
  node: FocusNode,
): "completed" | "active" | "available" | "locked" | "blocked" {
  initFocus(state);
  if (state.player.focus.completed.includes(node.id)) return "completed";
  if (state.player.focus.activeFocusId === node.id) return "active";
  if (node.exclusiveWith?.some((id) => state.player.focus.completed.includes(id) || state.player.focus.activeFocusId === id)) {
    return "blocked";
  }
  const ready = node.prerequisites.every((id) => state.player.focus.completed.includes(id));
  if (!ready) return "locked";
  if (state.player.focus.activeFocusId) return "locked";
  return "available";
}

export function focusStatusLabel(state: GameState, node: FocusNode): string {
  const status = focusStatus(state, node);
  if (status === "locked" && node.prerequisites.every((id) => state.player.focus.completed.includes(id)) && state.player.focus.activeFocusId) {
    return "waiting";
  }
  return status;
}

export function prerequisiteTitles(state: GameState, node: FocusNode): string[] {
  return node.prerequisites.map((id) => focusById(state, id)?.title ?? id);
}

export function startFocus(state: GameState, focusId: string): string | null {
  initFocus(state);
  const node = focusById(state, focusId);
  if (!node) return "Unknown national focus.";
  const status = focusStatus(state, node);
  if (status === "completed") return "That focus is already complete.";
  if (status === "blocked") return "A mutually exclusive focus already closed this path.";
  if (status === "active") return "That focus is already underway.";
  if (state.player.focus.activeFocusId) return "Finish or cancel the current focus first.";
  if (status !== "available") return "Prerequisites are not complete.";
  state.player.focus.activeFocusId = node.id;
  state.player.focus.daysRemaining = node.weeks * 7;
  pushNews(state, `National focus begun: ${node.title} (${node.weeks} weeks).`, "info");
  return null;
}

export function cancelFocus(state: GameState): string | null {
  initFocus(state);
  if (!state.player.focus.activeFocusId) return "No national focus is underway.";
  const node = focusById(state, state.player.focus.activeFocusId);
  state.player.focus.activeFocusId = null;
  state.player.focus.daysRemaining = 0;
  const nation = state.nations[state.player.nationId];
  if (nation) nation.approval = Math.max(0, nation.approval - 1);
  pushNews(state, `National focus cancelled${node ? `: ${node.title}` : ""}.`, "info");
  return null;
}

export function tickFocus(state: GameState): void {
  initFocus(state);
  if (!state.player.focus.activeFocusId || state.gameOver) return;
  state.player.focus.daysRemaining -= 1;
  if (state.player.focus.daysRemaining > 0) return;
  completeFocus(state, state.player.focus.activeFocusId);
}

function completeFocus(state: GameState, focusId: string): void {
  const node = focusById(state, focusId);
  state.player.focus.activeFocusId = null;
  state.player.focus.daysRemaining = 0;
  if (!node) return;
  if (!state.player.focus.completed.includes(node.id)) state.player.focus.completed.push(node.id);
  applyEffects(state, state.player.nationId, node.effects, true);
  pushNews(state, `National focus complete: ${node.title}.`, "major");
  if (node.ideologyTarget && nationIdeology(state, state.player.nationId) !== node.ideologyTarget) {
    if (!state.player.ideologyTransition) {
      const previousCapital = state.player.politicalCapital;
      state.player.politicalCapital = Math.max(state.player.politicalCapital, 12);
      const error = beginIdeologyTransition(state, node.ideologyTarget);
      if (error) state.player.politicalCapital = previousCapital;
    }
  }
  if (state.autoPause.crises) state.pendingAutoPause = `Focus complete: ${node.title}`;
}

export function focusWeeksLabel(node: FocusNode): string {
  return `${node.weeks} week${node.weeks === 1 ? "" : "s"}`;
}

export function activeFocusTitle(state: GameState): string | null {
  if (!state.player.focus?.activeFocusId) return null;
  return focusById(state, state.player.focus.activeFocusId)?.title ?? state.player.focus.activeFocusId;
}
