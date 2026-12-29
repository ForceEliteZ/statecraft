import { clamp } from "./calendar";
import { territoryById } from "./data/territories";
import { nationName } from "./state";
import { warSide } from "./warSides";
import type {
  GameState,
  PeaceOutcome,
  PostWarTally,
  PostWarTallyLine,
  War,
  WarJustification,
} from "./types";

export function justificationLabel(justification: WarJustification): string {
  if (justification === "defensive") return "Defensive war";
  if (justification === "casus_belli") return "Declared casus belli";
  if (justification === "false_flag") return "False-flag pretext";
  return "Unprovoked aggression";
}

export function classifyJustification(state: GameState, attackerId: string, defenderId: string): WarJustification {
  const player = state.player.nationId;
  if (defenderId === player && attackerId !== player) return "defensive";
  if (attackerId !== player) return "casus_belli";
  const covertDay = state.recentCovert[defenderId];
  const stagedFlag = state.blackOps?.falseFlags?.some(
    (item) => item.attributedId === defenderId && state.dayIndex - (item.dayIndex ?? state.dayIndex) <= 21,
  );
  if ((covertDay != null && state.dayIndex - covertDay <= 21) || stagedFlag) return "false_flag";
  const casus = state.blackOps?.casusBelli;
  if (casus && casus.againstId === defenderId && casus.daysLeft > 0) return "casus_belli";
  const relation = relationValue(state, attackerId, defenderId);
  if (relation <= -45) return "casus_belli";
  return "unprovoked";
}

function relationValue(state: GameState, a: string, b: string): number {
  if (a === b) return 100;
  const [x, y] = a < b ? [a, b] : [b, a];
  return state.relations[x]?.[y] ?? 0;
}

export function estimateCasualties(war: War): { military: number; civilian: number } {
  return {
    military: Math.max(0, Math.round(war.playerMilitaryCasualties ?? 0)),
    civilian: Math.max(0, Math.round(war.playerCivilianCasualties ?? 0)),
  };
}

export function tallyOpponentId(state: GameState, war: War | undefined): string | null {
  if (!war) return null;
  const side = warSide(war, state.player.nationId);
  if (side === "attacker") return war.defenderId;
  if (side === "defender") return war.attackerId;
  return war.attackerId === state.player.nationId ? war.defenderId : war.attackerId;
}

export function territoriesOwnedBy(state: GameState, ownerId: string, originalNationId?: string): string[] {
  return Object.entries(state.territoryOwners)
    .filter(([territoryId, currentOwner]) => {
      const territory = territoryById(state.era, territoryId);
      if (!territory) return false;
      if (currentOwner !== ownerId) return false;
      if (originalNationId && territory.nationId !== originalNationId) return false;
      return territory.nationId !== ownerId;
    })
    .map(([territoryId]) => territoryId);
}

export function buildPostWarTally(
  state: GameState,
  war: War,
  outcome: PeaceOutcome,
  gained: string[],
  lost: string[],
): PostWarTally {
  const player = state.nations[state.player.nationId];
  const approvalBefore = player?.approval ?? 0;
  const stabilityBefore = player?.stability ?? 0;
  const casualties = estimateCasualties(war);
  const exhaustion = player?.warExhaustion ?? 0;
  const justification = war.justification ?? classifyJustification(state, war.attackerId, war.defenderId);
  const lines: PostWarTallyLine[] = [];

  const justificationLine = justificationEffects(justification);
  lines.push(justificationLine);

  const casualtyApproval = -Math.min(12, casualties.military / 18 + casualties.civilian / 14);
  const casualtyStability = -Math.min(10, casualties.civilian / 16 + casualties.military / 28);
  lines.push({
    id: "casualties",
    label: "Military and civilian casualties",
    detail: `${casualties.military.toLocaleString()} military · ${casualties.civilian.toLocaleString()} civilian`,
    approvalDelta: round1(casualtyApproval),
    stabilityDelta: round1(casualtyStability),
  });

  const durationApproval = -Math.min(8, war.days * 0.07 + Math.max(0, war.days - 45) * 0.04);
  const durationStability = -Math.min(7, exhaustion * 0.06 + war.days * 0.03);
  lines.push({
    id: "duration",
    label: "War duration and exhaustion",
    detail: `${war.days} days · exhaustion ${Math.round(exhaustion)}`,
    approvalDelta: round1(durationApproval),
    stabilityDelta: round1(durationStability),
  });

  const gainApproval = gained.length > 0 ? gained.length * 2.4 + (outcome === "victory" ? 3.5 : outcome === "treaty" ? 1.2 : 0) : 0;
  const gainStability = gained.length > 0 ? gained.length * 0.8 + (outcome === "victory" ? 1.6 : 0) : 0;
  const lossApproval = lost.length * -4.2 + (outcome === "defeat" ? -5.5 : outcome === "ceasefire" ? -0.8 : 0);
  const lossStability = lost.length * -2.4 + (outcome === "defeat" ? -3.2 : 0);
  lines.push({
    id: "territory",
    label: "Territorial gains or losses",
    detail: territoryDetail(state, gained, lost, outcome),
    approvalDelta: round1(gainApproval + lossApproval),
    stabilityDelta: round1(gainStability + lossStability),
  });

  const netApproval = round1(lines.reduce((sum, line) => sum + line.approvalDelta, 0));
  const netStability = round1(lines.reduce((sum, line) => sum + line.stabilityDelta, 0));
  const approvalAfter = clamp(approvalBefore + netApproval, 0, 100);
  const stabilityAfter = clamp(stabilityBefore + netStability, 0, 100);

  return {
    warId: war.id,
    outcome,
    justification,
    durationDays: war.days,
    militaryCasualties: casualties.military,
    civilianCasualties: casualties.civilian,
    warExhaustion: exhaustion,
    territoriesGained: gained,
    territoriesLost: lost,
    lines,
    approvalBefore,
    approvalAfter,
    stabilityBefore,
    stabilityAfter,
    netApproval: round1(approvalAfter - approvalBefore),
    netStability: round1(stabilityAfter - stabilityBefore),
  };
}

export function applyPostWarTally(state: GameState, tally: PostWarTally): void {
  const player = state.nations[state.player.nationId];
  if (!player) return;
  player.approval = tally.approvalAfter;
  player.stability = tally.stabilityAfter;
  state.postWarTally = tally;
  state.paused = true;
  state.pendingAutoPause = "Post-war public opinion tally";
}

export function presentPostWarTally(
  state: GameState,
  war: War,
  outcome: PeaceOutcome,
  gained: string[],
  lost: string[],
): PostWarTally {
  const tally = buildPostWarTally(state, war, outcome, gained, lost);
  applyPostWarTally(state, tally);
  return tally;
}

function justificationEffects(justification: WarJustification): PostWarTallyLine {
  if (justification === "defensive") {
    return {
      id: "justification",
      label: "War justification",
      detail: "The public treats this as a defensive war.",
      approvalDelta: 5.5,
      stabilityDelta: 2.8,
    };
  }
  if (justification === "casus_belli") {
    return {
      id: "justification",
      label: "War justification",
      detail: "A declared casus belli gives the campaign a legal pretext.",
      approvalDelta: 1.8,
      stabilityDelta: 0.6,
    };
  }
  if (justification === "false_flag") {
    return {
      id: "justification",
      label: "War justification",
      detail: "A false-flag pretext splits opinion and invites suspicion.",
      approvalDelta: -2.4,
      stabilityDelta: -1.6,
    };
  }
  return {
    id: "justification",
    label: "War justification",
    detail: "Unprovoked aggression damages the government's standing.",
    approvalDelta: -7.6,
    stabilityDelta: -4.4,
  };
}

function territoryDetail(state: GameState, gained: string[], lost: string[], outcome: PeaceOutcome): string {
  const gainedNames = gained.map((id) => territoryById(state.era, id)?.name ?? id);
  const lostNames = lost.map((id) => territoryById(state.era, id)?.name ?? id);
  if (gainedNames.length === 0 && lostNames.length === 0) {
    return outcome === "ceasefire" ? "No territorial change. Ceasefire lines hold." : "No territorial change.";
  }
  const parts: string[] = [];
  if (gainedNames.length > 0) parts.push(`Gained ${gainedNames.join(", ")}`);
  if (lostNames.length > 0) parts.push(`Lost ${lostNames.join(", ")}`);
  return parts.join(" · ");
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function tallyHeadline(state: GameState, tally: PostWarTally): string {
  const war = state.wars.find((item) => item.id === tally.warId);
  const other = tallyOpponentId(state, war);
  const foe = other ? nationName(state, other) : "the opposing government";
  if (tally.outcome === "victory") return `Victory settlement with ${foe}`;
  if (tally.outcome === "defeat") return `Defeat settlement with ${foe}`;
  if (tally.outcome === "ceasefire") return `Ceasefire with ${foe}`;
  return `Peace treaty with ${foe}`;
}
