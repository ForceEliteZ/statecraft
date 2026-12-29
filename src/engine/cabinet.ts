import { chance } from "./rng";
import { endGame, nationName, pushNews } from "./state";
import { commandMenuKind, nationIdeology } from "./ideology";
import type { CabinetMember, CabinetPost, Era, GameState } from "./types";

const POSTS: CabinetPost[] = ["defense", "intelligence", "interior", "finance"];

export function cabinetTitles(nationId: string, era: Era): Record<CabinetPost, string> {
  if (nationId === "usa") {
    return {
      defense: "Secretary of Defense",
      intelligence: era === "coldwar" ? "Director of Central Intelligence" : "Director of National Intelligence",
      interior: era === "coldwar" ? "Attorney General" : "Secretary of Homeland Security",
      finance: "Secretary of the Treasury",
    };
  }
  if (nationId === "gbr") {
    return {
      defense: "Secretary of State for Defence",
      intelligence: "Cabinet intelligence coordinator",
      interior: "Home Secretary",
      finance: "Chancellor of the Exchequer",
    };
  }
  if (nationId === "rus") {
    return {
      defense: "Minister of Defense",
      intelligence: era === "coldwar" ? "Chairman of State Security" : "Security Council secretary",
      interior: "Minister of Internal Affairs",
      finance: "Minister of Finance",
    };
  }
  if (nationId === "chn") {
    return {
      defense: "Minister of National Defense",
      intelligence: "State security minister",
      interior: "Public security minister",
      finance: "Finance minister",
    };
  }
  if (nationId === "can") {
    return {
      defense: "Minister of National Defence",
      intelligence: "National security advisor",
      interior: "Minister of Public Safety",
      finance: "Minister of Finance",
    };
  }
  return {
    defense: "Defense minister",
    intelligence: "Intelligence coordinator",
    interior: "Interior minister",
    finance: "Finance minister",
  };
}

export function createCabinet(nationId: string, era: Era, authoritarian: number): CabinetMember[] {
  const titles = cabinetTitles(nationId, era);
  const baseLoyalty = authoritarian >= 40 ? 62 : 54;
  const baseCompetence = 58;
  return POSTS.map((post, index) => ({
    id: `${nationId}-${post}`,
    post,
    title: titles[post],
    competence: clamp(baseCompetence + (index % 2 === 0 ? 6 : 2)),
    loyalty: clamp(baseLoyalty + (post === "defense" ? 4 : 0) - (post === "finance" ? 3 : 0)),
  }));
}

export function initCabinet(state: GameState): void {
  if (state.player.cabinet?.length === 4) return;
  state.player.cabinet = createCabinet(state.player.nationId, state.era, state.player.authoritarian);
  state.player.coupRisk ??= 8;
}

export function cabinetByPost(state: GameState, post: CabinetPost): CabinetMember | undefined {
  return state.player.cabinet.find((member) => member.post === post);
}

export function averageLoyalty(state: GameState, posts?: CabinetPost[]): number {
  const members = posts
    ? state.player.cabinet.filter((member) => posts.includes(member.post))
    : state.player.cabinet;
  if (members.length === 0) return 50;
  return members.reduce((sum, member) => sum + member.loyalty, 0) / members.length;
}

export function averageCompetence(state: GameState): number {
  if (state.player.cabinet.length === 0) return 50;
  return state.player.cabinet.reduce((sum, member) => sum + member.competence, 0) / state.player.cabinet.length;
}

export function securityLoyalty(state: GameState): number {
  return averageLoyalty(state, ["defense", "intelligence"]);
}

export function reshuffleCabinet(state: GameState, post: CabinetPost): string | null {
  const member = cabinetByPost(state, post);
  if (!member) return "Cabinet post not found.";
  if (state.player.politicalCapital < 6) return "Insufficient political capital.";
  state.player.politicalCapital -= 6;
  const loyalistBias = commandMenuKind(state) === "dictator_decree" ? 16 : 8;
  member.loyalty = clamp(Math.max(member.loyalty, 52) + loyalistBias);
  member.competence = clamp(member.competence - 4);
  state.player.coupRisk = clamp(state.player.coupRisk - 4);
  const nation = state.nations[state.player.nationId];
  if (nation) nation.stability = clamp(nation.stability - 1);
  pushNews(state, `${member.title} is replaced in a cabinet reshuffle.`, "major");
  return null;
}

export function applyDecreeCabinetShock(state: GameState, authoritarian: boolean, purge: boolean): void {
  for (const member of state.player.cabinet) {
    if (purge) {
      member.loyalty = clamp(member.loyalty + (member.post === "defense" || member.post === "intelligence" ? 10 : 6));
      member.competence = clamp(member.competence - 4);
      continue;
    }
    if (authoritarian) {
      const drift = member.loyalty >= 55 ? 3 : -5;
      member.loyalty = clamp(member.loyalty + drift);
    } else {
      member.loyalty = clamp(member.loyalty + (member.competence > 60 ? 1 : 0));
    }
  }
  if (authoritarian && securityLoyalty(state) < 42) {
    state.player.coupRisk = clamp(state.player.coupRisk + 12);
    pushNews(state, "Security chiefs signal unease after an unchecked executive order.", "crisis");
  } else if (authoritarian && securityLoyalty(state) >= 62) {
    state.player.authoritarian = clamp(state.player.authoritarian + 2);
    state.player.coupRisk = clamp(state.player.coupRisk - 3);
  }
}

export function tickCabinet(state: GameState): void {
  if (state.gameOver) return;
  initCabinet(state);
  const nation = state.nations[state.player.nationId];
  if (!nation) return;
  const approvalPull = (nation.approval - 50) * 0.02;
  const ideology = nationIdeology(state, state.player.nationId);
  for (const member of state.player.cabinet) {
    member.loyalty = clamp(member.loyalty + approvalPull + (member.competence - 50) * 0.005);
    if (ideology === "liberal_democracy" && state.player.authoritarian > 40 && member.post !== "finance") {
      member.loyalty = clamp(member.loyalty - 0.08);
    }
  }

  const security = securityLoyalty(state);
  if (commandMenuKind(state) === "dictator_decree" && security < 45) {
    state.player.coupRisk = clamp(state.player.coupRisk + 0.35);
  } else if (security >= 60) {
    state.player.coupRisk = clamp(state.player.coupRisk - 0.2);
  } else {
    state.player.coupRisk = clamp(state.player.coupRisk - 0.05);
  }

  if (state.player.coupRisk >= 72 && security < 38 && chance(state, 0.08)) {
    pushNews(state, "Disloyal security chiefs move against the palace.", "crisis");
    endGame(state, "coup", "Counter-coup removes the leadership");
    return;
  }

  if (state.player.coupRisk >= 55 && security < 42 && state.dayIndex % 7 === 0) {
    pushNews(
      state,
      `${nationName(state, state.player.nationId)} security council loyalty is thin. Coup risk is elevated.`,
      "major",
    );
    if (state.autoPause.crises) state.pendingAutoPause = "Cabinet loyalty crisis";
  }
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}
