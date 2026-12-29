import type { GameState, War } from "./types";

export function ensureWarSides(war: War): War {
  war.attackerAllies ??= [];
  war.defenderAllies ??= [];
  return war;
}

export function isWarParty(war: War, nationId: string): boolean {
  ensureWarSides(war);
  return (
    war.attackerId === nationId ||
    war.defenderId === nationId ||
    war.attackerAllies.includes(nationId) ||
    war.defenderAllies.includes(nationId)
  );
}

export function warSide(war: War, nationId: string): "attacker" | "defender" | null {
  ensureWarSides(war);
  if (war.attackerId === nationId || war.attackerAllies.includes(nationId)) return "attacker";
  if (war.defenderId === nationId || war.defenderAllies.includes(nationId)) return "defender";
  return null;
}

export function playerInWar(state: GameState, war: War): boolean {
  return isWarParty(war, state.player.nationId);
}

export function closeStandoffsForWar(state: GameState, attackerId: string, defenderId: string): void {
  for (const standoff of state.standoffs ?? []) {
    if (!standoff.active) continue;
    const pair =
      (standoff.aggressorId === attackerId && standoff.targetId === defenderId) ||
      (standoff.aggressorId === defenderId && standoff.targetId === attackerId);
    if (pair) standoff.active = false;
  }
}
