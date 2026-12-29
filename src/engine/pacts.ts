import { relationKey } from "./state";
import type { DiplomaticPact, GameState } from "./types";

export function pactBetween(
  state: GameState,
  a: string,
  b: string,
  kind?: DiplomaticPact["kind"],
): DiplomaticPact | undefined {
  const [x, y] = relationKey(a, b);
  return state.pacts.find((pact) => pact.a === x && pact.b === y && (kind == null || pact.kind === kind));
}

export function hasPact(state: GameState, a: string, b: string, kind?: DiplomaticPact["kind"]): boolean {
  return Boolean(pactBetween(state, a, b, kind));
}

export function addPact(state: GameState, a: string, b: string, kind: DiplomaticPact["kind"]): void {
  if (a === b) return;
  const [x, y] = relationKey(a, b);
  const existing = pactBetween(state, a, b);
  if (existing) {
    existing.kind = kind;
    return;
  }
  state.pacts.push({ a: x, b: y, kind });
}

export function breakPacts(state: GameState, a: string, b: string, kind?: DiplomaticPact["kind"]): boolean {
  const [x, y] = relationKey(a, b);
  const before = state.pacts.length;
  state.pacts = state.pacts.filter((pact) => !(pact.a === x && pact.b === y && (kind == null || pact.kind === kind)));
  return state.pacts.length !== before;
}

export function alliesOf(state: GameState, nationId: string): string[] {
  return state.pacts
    .filter((pact) => pact.kind === "alliance" && (pact.a === nationId || pact.b === nationId))
    .map((pact) => (pact.a === nationId ? pact.b : pact.a));
}
