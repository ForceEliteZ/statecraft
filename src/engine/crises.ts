import type { Relief } from "./types";
import { canDispatch, reliefTeams } from "./relief";
import { regionalCoverage } from "./press";
import { eventMultiplier } from "./institutions";
import { policyWeight } from "./policies";
import { applyForceOption, attachForceOptions } from "./crisisForce";
import { templatesFor, type CrisisTemplate } from "./data/crises";
import { nationDefMap } from "./data/nations";
import { chance, pick, rand } from "./rng";
import { allocId, applyEffects, nationName, pushNews } from "./state";
import type { Crisis, Era, GameState } from "./types";

function weightFor(template: CrisisTemplate, state: GameState, nationId: string): number {
  const nation = state.nations[nationId];
  if (!nation) return 0;
  if (template.when && !template.when(state, nationId)) return 0;
  let weight = template.weight * policyWeight(nation, template.id) * eventMultiplier(state, nationId, template.id);
  if (template.scope === "international") weight *= 0.65 + state.worldTension / 150;
  if (["crash", "walkout", "energy", "harvest"].includes(template.id)) weight *= 1.6 - nation.economy / 90;
  if (["scandal", "insurgency", "separatist"].includes(template.id)) weight *= 1.6 - nation.stability / 90;
  if (template.id === "sanctions_wave" && Object.values(state.sanctions).some(ids => ids.includes(nationId))) weight *= 2;
  if (template.id === "border" && !state.standoffs.some(s => s.active && [s.targetId, s.aggressorId].includes(nationId))) weight *= 0.4;
  return Math.max(0.05, weight);
}

export function chooseTemplate(state: GameState, nationId: string): CrisisTemplate | null {
  if (!state.nations[nationId]) return null;
  const recent = state.recentCrises[nationId] ?? [];
  const templates = templatesFor(state.era).filter(template =>
    !recent.includes(template.id) && !state.crises.some(c => !c.resolved && c.nationId === nationId && c.templateId === template.id));
  if (templates.length === 0) return null;
  const weights = templates.map((template) => weightFor(template, state, nationId));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return null;
  let roll = rand(state) * total;
  for (let i = 0; i < templates.length; i += 1) {
    roll -= weights[i] ?? 0;
    if (roll < 0) return templates[i] ?? null;
  }
  return templates[templates.length - 1] ?? null;
}

export function spawnCrisis(state: GameState, nationId: string, templateId?: string): Crisis | null {
  const defs = nationDefMap(state.era);
  const nation = defs[nationId];
  if (!nation || !state.nations[nationId]) return null;
  const open = state.crises.filter((crisis) => crisis.nationId === nationId && !crisis.resolved);
  const cap = nationId === state.player.nationId ? 3 : 2;
  if (open.length >= cap) return null;

  const template =
    templateId ? templatesFor(state.era).find(item => item.id === templateId) : chooseTemplate(state, nationId);
  if (!template || (template.id.startsWith("local_") && template.when && !template.when(state, nationId))) return null;

  const crisis: Crisis = {
    id: allocId(state, "crisis"),
    templateId: template.id,
    nationId,
    title: template.title(nation, state.era),
    body: template.body(nation, state.era),
    severity: template.severity,
    scope: template.scope,
    daysLeft: 10 + template.severity * 2,
    options: template.options(nation, state.era, nation.agencies),
    resolved: false,
    playerFacing: nationId === state.player.nationId,
  };
  template.generate?.(state, nation, crisis);
  if (!template.generate) attachForceOptions(state, crisis);
  state.recentCrises[nationId] = [template.id, ...(state.recentCrises[nationId] ?? [])].slice(0, 5);
  state.crises.unshift(crisis);
  if (crisis.playerFacing) {
    state.player.lastCrisisDay = state.dayIndex;
    pushNews(state, `Needs decision: ${crisis.title}`, "crisis", "alert");
    if (state.autoPause.crises && crisis.severity >= 3) {
      state.pendingAutoPause = crisis.title;
    }
  } else if (crisis.severity >= 5) {
    pushNews(state, `${nationName(state, nationId)} faces ${crisis.title.toLowerCase()}.`, "major", "world");
  }
  return crisis;
}

export const PLAYER_CRISIS_GRACE_DAYS = 18;
export const PLAYER_CRISIS_COOLDOWN_DAYS = 10;
export const PLAYER_CRISIS_CAP = 3;

export function maybeSpawnCrises(state: GameState): void {
  const player = state.player.nationId;
  const playerNation = state.nations[player];
  const openPlayer = state.crises.filter((crisis) => crisis.playerFacing && !crisis.resolved).length;
  const cooled = state.dayIndex - state.player.lastCrisisDay >= PLAYER_CRISIS_COOLDOWN_DAYS;
  const playerChance =
    0.012 +
    state.worldTension / 3200 +
    (100 - (playerNation?.stability ?? 50)) / 5000 +
    Math.min(0.08, Math.max(0, state.dayIndex - Math.max(0, state.player.lastCrisisDay) - 38) * 0.003);
  if (
    state.dayIndex >= PLAYER_CRISIS_GRACE_DAYS &&
    cooled &&
    openPlayer < PLAYER_CRISIS_CAP &&
    chance(state, playerChance)
  ) {
    spawnCrisis(state, player);
  }

  if (state.dayIndex < PLAYER_CRISIS_GRACE_DAYS) return;

  for (const nationId of Object.keys(state.nations)) {
    if (nationId === player) continue;
    const nation = state.nations[nationId];
    const aiChance = 0.002 + (100 - (nation?.stability ?? 50)) / 16000 + state.worldTension / 12000;
    if (chance(state, aiChance)) spawnCrisis(state, nationId);
  }
}

export function resolveCrisis(state: GameState, crisisId: string, optionId: string, relief?: Relief): string | null {
  const crisis = state.crises.find((item) => item.id === crisisId);
  if (!crisis || crisis.resolved) return "Crisis is no longer active.";
  if (crisis.nationId !== state.player.nationId) return "Only domestic or player-facing crises can be directed.";
  if (state.launch?.response?.crisisId === crisisId) return "Finish or abort the pending order first.";
  const option = crisis.options.find((item) => item.id === optionId);
  if (!option) return "Unknown option.";
  const nation = state.nations[crisis.nationId];
  if (!nation) return "Nation missing.";
  if (option.treasuryCost && nation.treasury < option.treasuryCost) return "Insufficient treasury.";
  if (option.capitalCost && state.player.politicalCapital < option.capitalCost) return "Insufficient political capital.";

  if (relief) {
    if (!canDispatch(crisis) || !Object.hasOwn(reliefTeams,relief)) return "No relief dispatch available.";
    if (state.industry.supplies < reliefTeams[relief].cost) return "Insufficient relief supplies.";
  }
  const forceError = applyForceOption(state, option);
  if (forceError) return forceError;
  if (option.strikeTargetId && state.launch) {
    // Drafting an order does not settle a crisis or charge its political effects.
    state.launch.response = { crisisId, optionId };
    return null;
  }
  applyEffects(state, crisis.nationId, option.effects, true);
  if (relief) {
    const team = reliefTeams[relief];
    state.industry.supplies -= team.cost;
    applyEffects(state,crisis.nationId,team.effects,true);
    pushNews(state,team.name+" dispatched · "+team.cost+" reserve supplies committed to relief.","info","alert");
  }
  regionalCoverage(state, crisis, option.id);
  crisis.resolved = true;
  state.player.crisesResolved += 1;
  pushNews(state, `Resolved: ${crisis.title} — ${option.label}.`, "major", "alert");
  return null;
}

export function expireCrises(state: GameState): void {
  for (const crisis of state.crises) {
    if (crisis.resolved) continue;
    crisis.daysLeft -= 1;
    if (crisis.daysLeft > 0) continue;
    crisis.resolved = true;
    const nation = state.nations[crisis.nationId];
    if (!nation) continue;
    regionalCoverage(state, crisis, "expired");
    nation.stability = Math.max(0, nation.stability - crisis.severity * 1.4);
    nation.approval = Math.max(0, nation.approval - crisis.severity * 1.2);
    if (crisis.scope === "international") state.worldTension = Math.min(100, state.worldTension + crisis.severity);
    if (crisis.playerFacing) {
      pushNews(state, `Unresolved: ${crisis.title} damages stability and approval.`, "crisis");
    }
  }
  let archived = 0;
  state.crises = state.crises.filter(crisis => !crisis.resolved || ++archived <= 30);
}

export function autoResolveAiCrisis(state: GameState, crisis: Crisis): void {
  if (crisis.resolved || crisis.playerFacing) return;
  const options = crisis.region ? crisis.options.filter(o => !o.treasuryCost || o.treasuryCost <= state.nations[crisis.nationId].treasury) : crisis.options;
  const option = pick(state, options);
  regionalCoverage(state, crisis, option.id);
  applyEffects(state, crisis.nationId, option.effects, false);
  crisis.resolved = true;
  if (crisis.severity >= 4) {
    pushNews(state, `${nationName(state, crisis.nationId)} chooses: ${option.label}.`, "info");
  }
}

export function eraHasTemplate(era: Era, templateId: string): boolean {
  return templatesFor(era).some((template) => template.id === templateId);
}
