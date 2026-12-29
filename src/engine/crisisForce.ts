import { nationDefMap } from "./data/nations";
import { declareWar } from "./military";
import { beginLaunch, setLaunchDraft } from "./strikes";
import { getRelation, nationName } from "./state";
import type { Crisis, CrisisOption, GameState } from "./types";

const FORCE_TEMPLATES = new Set([
  "missile",
  "berlin",
  "cyber",
  "energy",
  "border",
  "proxy",
  "coup_plot",
  "drone",
  "sanctions_wave",
  "nuclear_alert",
]);

export function pickCounterpart(state: GameState, nationId: string, templateId: string): string | null {
  const others = Object.keys(state.nations).filter((id) => id !== nationId);
  if (others.length === 0) return null;

  if (templateId === "missile" || templateId === "nuclear_alert") {
    if (nationId === "usa" || nationId === "gbr" || nationId === "can" || nationId === "deu") {
      return state.nations.rus ? "rus" : worstRelation(state, nationId, others);
    }
    if (nationId === "rus") return state.nations.usa ? "usa" : worstRelation(state, nationId, others);
    if (nationId === "chn") return state.nations.usa ? "usa" : worstRelation(state, nationId, others);
  }
  if (templateId === "berlin") {
    if (nationId === "rus" || nationId === "ddr") return state.nations.usa ? "usa" : "deu";
    return state.nations.rus ? "rus" : worstRelation(state, nationId, others);
  }
  return worstRelation(state, nationId, others);
}

function worstRelation(state: GameState, nationId: string, others: string[]): string | null {
  let best: string | null = null;
  let score = 101;
  for (const id of others) {
    const relation = getRelation(state, nationId, id);
    if (relation < score) {
      score = relation;
      best = id;
    }
  }
  return best;
}

export function forceOptionsFor(state: GameState, counterpartId: string): CrisisOption[] {
  const name = nationName(state, counterpartId);
  return [
    {
      id: "declare_war_response",
      label: `Declare war on ${name}`,
      detail: "Present a case for war. Rejection leaves the crisis open.",
      warTargetId: counterpartId,
      effects: { worldTension: 8, approval: 2, warExhaustion: 2 },
    },
    {
      id: "air_strike_response",
      label: `Launch immediate air strikes on ${name}`,
      detail: "Open the strike console for an air package against the offending government.",
      strikeTargetId: counterpartId,
      strikeKind: "air",
      effects: { worldTension: 5, approval: 1, military: -1 },
    },
    {
      id: "missile_strike_response",
      label: `Launch immediate missile strikes on ${name}`,
      detail: "Open the strike console for a missile salvo against the offending government.",
      strikeTargetId: counterpartId,
      strikeKind: "missile",
      effects: { worldTension: 7, approval: 1, military: -1 },
    },
  ];
}

export function attachForceOptions(state: GameState, crisis: Crisis): void {
  if (!crisis.playerFacing || crisis.scope !== "international") return;
  if (!FORCE_TEMPLATES.has(crisis.templateId) && crisis.severity < 4) return;
  const counterpartId = crisis.counterpartId ?? pickCounterpart(state, crisis.nationId, crisis.templateId);
  if (!counterpartId || !state.nations[counterpartId]) return;
  crisis.counterpartId = counterpartId;
  const extras = forceOptionsFor(state, counterpartId).filter(
    (option) => !crisis.options.some((existing) => existing.id === option.id),
  );
  crisis.options = [...crisis.options, ...extras];
  const def = nationDefMap(state.era)[counterpartId];
  if (def && !crisis.body.includes(def.name)) {
    crisis.body = `${crisis.body} The immediate foreign actor is ${def.name}.`;
  }
}

export function applyForceOption(state: GameState, option: CrisisOption): string | null {
  if (option.warTargetId) {
    if (option.warTargetId === state.player.nationId) return "Cannot declare war on yourself.";
    const war = declareWar(state, state.player.nationId, option.warTargetId);
    if (!war) return "War could not be declared.";
  }
  if (option.strikeTargetId) {
    const opened = beginLaunch(state, option.strikeTargetId);
    if (opened) return opened;
    if (option.strikeKind && state.launch) {
      const drafted = setLaunchDraft(state, {
        kind: option.strikeKind,
        variant: option.strikeKind === "air" ? "tactical_airstrike" : "cruise",
        targetId: option.strikeTargetId,
        targetClass: "bases",
        salvo: 1,
      });
      if (drafted) return drafted;
    }
  }
  return null;
}
